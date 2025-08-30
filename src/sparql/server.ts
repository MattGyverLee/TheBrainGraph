import { Request, Response, NextFunction } from 'express';
import sparqlEngine from './engine';
import { namespaces, getRDFPrefixes } from './mappings';
import logger from '../config/logging';

// SPARQL endpoint handler for GET requests
export async function handleSparqlGet(req: Request, res: Response): Promise<void> {
  try {
    const query = req.query.query as string;
    
    if (!query) {
      res.status(400).json({
        error: 'Missing SPARQL query',
        message: 'Please provide a SPARQL query in the "query" parameter',
        example: '/sparql?query=SELECT * WHERE { ?s ?p ?o } LIMIT 10'
      });
      return;
    }

    logger.info('SPARQL GET Query:', { query: query.substring(0, 200) + '...' });

    const result = await sparqlEngine.executeQuery(query);
    
    // Set appropriate content type based on Accept header
    const acceptHeader = req.get('Accept');
    if (acceptHeader?.includes('application/sparql-results+json')) {
      res.setHeader('Content-Type', 'application/sparql-results+json');
    } else {
      res.setHeader('Content-Type', 'application/json');
    }

    res.json(result);
  } catch (error) {
    logger.error('SPARQL GET query failed:', error);
    res.status(500).json({
      error: 'SPARQL query execution failed',
      message: error.message,
    });
  }
}

// SPARQL endpoint handler for POST requests
export async function handleSparqlPost(req: Request, res: Response): Promise<void> {
  try {
    let query: string;
    
    // Handle different content types
    const contentType = req.get('Content-Type');
    
    if (contentType?.includes('application/sparql-query')) {
      // Raw SPARQL query in body
      query = req.body;
    } else if (contentType?.includes('application/x-www-form-urlencoded')) {
      // Form-encoded query
      query = req.body.query;
    } else if (contentType?.includes('application/json')) {
      // JSON payload
      query = req.body.query;
    } else {
      // Default to treating body as raw query
      query = typeof req.body === 'string' ? req.body : req.body.query;
    }

    if (!query) {
      res.status(400).json({
        error: 'Missing SPARQL query',
        message: 'Please provide a SPARQL query in the request body',
        supportedFormats: [
          'application/sparql-query (raw SPARQL)',
          'application/json ({"query": "..."})',
          'application/x-www-form-urlencoded (query=...)'
        ]
      });
      return;
    }

    logger.info('SPARQL POST Query:', { 
      query: query.substring(0, 200) + '...',
      contentType 
    });

    const result = await sparqlEngine.executeQuery(query);

    // Set appropriate content type
    const acceptHeader = req.get('Accept');
    if (acceptHeader?.includes('application/sparql-results+json')) {
      res.setHeader('Content-Type', 'application/sparql-results+json');
    } else if (acceptHeader?.includes('application/rdf+xml')) {
      res.setHeader('Content-Type', 'application/rdf+xml');
    } else if (acceptHeader?.includes('text/turtle')) {
      res.setHeader('Content-Type', 'text/turtle');
    } else {
      res.setHeader('Content-Type', 'application/json');
    }

    res.json(result);
  } catch (error) {
    logger.error('SPARQL POST query failed:', error);
    res.status(500).json({
      error: 'SPARQL query execution failed',
      message: error.message,
    });
  }
}

// SPARQL DESCRIBE endpoint
export async function handleSparqlDescribe(req: Request, res: Response): Promise<void> {
  try {
    const uri = req.query.uri as string;
    
    if (!uri) {
      res.status(400).json({
        error: 'Missing URI',
        message: 'Please provide a URI to describe in the "uri" parameter',
        example: `/sparql/describe?uri=${namespaces.brain}thought/12345`
      });
      return;
    }

    const query = `
      PREFIX brain: <${namespaces.brain}>
      PREFIX rdfs: <${namespaces.rdfs}>
      PREFIX dcterms: <${namespaces.dcterms}>
      
      DESCRIBE <${uri}>
    `;

    logger.info('SPARQL DESCRIBE:', { uri });

    const result = await sparqlEngine.executeQuery(query);
    res.setHeader('Content-Type', 'application/json');
    res.json(result);
  } catch (error) {
    logger.error('SPARQL DESCRIBE failed:', error);
    res.status(500).json({
      error: 'SPARQL DESCRIBE failed',
      message: error.message,
    });
  }
}

// Get SPARQL service description
export function handleSparqlServiceDescription(req: Request, res: Response): void {
  const serviceDescription = {
    '@context': 'http://www.w3.org/ns/sparql-service-description#',
    '@id': `${req.protocol}://${req.get('host')}${req.baseUrl}`,
    '@type': 'Service',
    'endpoint': `${req.protocol}://${req.get('host')}${req.baseUrl}/sparql`,
    'supportedLanguage': 'http://www.w3.org/ns/sparql-service-description#SPARQL11Query',
    'resultFormat': [
      'application/sparql-results+json',
      'application/json',
      'application/rdf+xml',
      'text/turtle'
    ],
    'feature': [
      'http://www.w3.org/ns/sparql-service-description#BasicFederatedQuery',
      'http://www.w3.org/ns/sparql-service-description#EmptyGraphs'
    ],
    'defaultDataset': {
      '@type': 'Dataset',
      'namedGraph': [
        `${namespaces.brain}thoughts`,
        `${namespaces.brain}notes`,
        `${namespaces.brain}attachments`
      ]
    }
  };

  res.setHeader('Content-Type', 'application/json');
  res.json(serviceDescription);
}

// Get ontology/vocabulary
export function handleOntology(req: Request, res: Response): void {
  const ontology = `
${getRDFPrefixes()}

# Classes
brain:Thought a rdfs:Class ;
    rdfs:label "Thought" ;
    rdfs:comment "A node in the knowledge graph representing an idea, concept, or entity" .

brain:Note a rdfs:Class ;
    rdfs:label "Note" ;
    rdfs:comment "Text content associated with a thought" .

brain:Attachment a rdfs:Class ;
    rdfs:label "Attachment" ;
    rdfs:comment "A file or URL attachment associated with a thought" .

brain:Brain a rdfs:Class ;
    rdfs:label "Brain" ;
    rdfs:comment "A knowledge base or workspace containing thoughts" .

# Object Properties
brain:hasChild a rdf:Property ;
    rdfs:domain brain:Thought ;
    rdfs:range brain:Thought ;
    rdfs:label "has child" ;
    rdfs:comment "Indicates a parent-child relationship between thoughts" .

brain:hasParent a rdf:Property ;
    rdfs:domain brain:Thought ;
    rdfs:range brain:Thought ;
    rdfs:label "has parent" ;
    rdfs:comment "Indicates a child-parent relationship between thoughts" .

brain:hasNote a rdf:Property ;
    rdfs:domain brain:Thought ;
    rdfs:range brain:Note ;
    rdfs:label "has note" ;
    rdfs:comment "Associates a note with a thought" .

brain:hasAttachment a rdf:Property ;
    rdfs:domain brain:Thought ;
    rdfs:range brain:Attachment ;
    rdfs:label "has attachment" ;
    rdfs:comment "Associates an attachment with a thought" .

brain:inBrain a rdf:Property ;
    rdfs:domain brain:Thought ;
    rdfs:range brain:Brain ;
    rdfs:label "in brain" ;
    rdfs:comment "Indicates which brain contains the thought" .

brain:relatedTo a rdf:Property ;
    rdfs:domain brain:Thought ;
    rdfs:range brain:Thought ;
    rdfs:label "related to" ;
    rdfs:comment "Indicates a general relationship between thoughts" .

# Data Properties
brain:hasTag a rdf:Property ;
    rdfs:domain brain:Thought ;
    rdfs:range xsd:string ;
    rdfs:label "has tag" ;
    rdfs:comment "A tag or keyword associated with the thought" .

brain:hasColor a rdf:Property ;
    rdfs:domain brain:Thought ;
    rdfs:range xsd:string ;
    rdfs:label "has color" ;
    rdfs:comment "The display color of the thought" .

brain:hasLabel a rdf:Property ;
    rdfs:domain brain:Thought ;
    rdfs:range xsd:string ;
    rdfs:label "has label" ;
    rdfs:comment "An alternative label for the thought" .

brain:isType a rdf:Property ;
    rdfs:domain brain:Thought ;
    rdfs:range xsd:boolean ;
    rdfs:label "is type" ;
    rdfs:comment "Indicates if this thought represents a type/category" .

brain:hasContent a rdf:Property ;
    rdfs:domain brain:Note ;
    rdfs:range xsd:string ;
    rdfs:label "has content" ;
    rdfs:comment "The text content of the note" .

brain:hasFormat a rdf:Property ;
    rdfs:domain brain:Note ;
    rdfs:range xsd:string ;
    rdfs:label "has format" ;
    rdfs:comment "The format of the note content (markdown, html, plain_text)" .

brain:hasName a rdf:Property ;
    rdfs:domain brain:Attachment ;
    rdfs:range xsd:string ;
    rdfs:label "has name" ;
    rdfs:comment "The name of the attachment" .

brain:hasURL a rdf:Property ;
    rdfs:domain brain:Attachment ;
    rdfs:range xsd:anyURI ;
    rdfs:label "has URL" ;
    rdfs:comment "The URL of the attachment" .

brain:hasSize a rdf:Property ;
    rdfs:domain brain:Attachment ;
    rdfs:range xsd:integer ;
    rdfs:label "has size" ;
    rdfs:comment "The size of the attachment in bytes" .

brain:cachedAt a rdf:Property ;
    rdfs:range xsd:dateTime ;
    rdfs:label "cached at" ;
    rdfs:comment "When this data was cached locally" .
`;

  res.setHeader('Content-Type', 'text/turtle');
  res.send(ontology);
}

// Example queries endpoint
export function handleExamples(req: Request, res: Response): void {
  const examples = {
    title: "TheBrain SPARQL Examples",
    description: "Common SPARQL queries for TheBrain knowledge graphs",
    endpoint: `${req.protocol}://${req.get('host')}${req.baseUrl}/sparql`,
    namespaces,
    examples: [
      {
        title: "Get all thoughts",
        description: "Retrieve all thoughts with their names and brain IDs",
        query: `PREFIX brain: <${namespaces.brain}>
PREFIX rdfs: <${namespaces.rdfs}>

SELECT ?thought ?name ?brainId WHERE {
  ?thought a brain:Thought ;
          rdfs:label ?name ;
          brain:inBrain ?brainId .
}
ORDER BY ?name
LIMIT 50`
      },
      {
        title: "Search thoughts by name",
        description: "Find thoughts containing a specific term",
        query: `PREFIX brain: <${namespaces.brain}>
PREFIX rdfs: <${namespaces.rdfs}>

SELECT ?thought ?name WHERE {
  ?thought a brain:Thought ;
          rdfs:label ?name .
  FILTER(CONTAINS(LCASE(?name), LCASE("AI")))
}
LIMIT 20`
      },
      {
        title: "Get thought hierarchy",
        description: "Find parent-child relationships",
        query: `PREFIX brain: <${namespaces.brain}>
PREFIX rdfs: <${namespaces.rdfs}>

SELECT ?parent ?parentName ?child ?childName WHERE {
  ?parent a brain:Thought ;
         rdfs:label ?parentName ;
         brain:hasChild ?child .
  ?child a brain:Thought ;
         rdfs:label ?childName .
}
LIMIT 100`
      },
      {
        title: "Find thoughts with notes",
        description: "Get thoughts that have associated notes",
        query: `PREFIX brain: <${namespaces.brain}>
PREFIX rdfs: <${namespaces.rdfs}>

SELECT ?thought ?name ?note ?content WHERE {
  ?thought a brain:Thought ;
          rdfs:label ?name ;
          brain:hasNote ?note .
  ?note brain:hasContent ?content .
}
LIMIT 50`
      },
      {
        title: "Search by tags",
        description: "Find thoughts with specific tags",
        query: `PREFIX brain: <${namespaces.brain}>
PREFIX rdfs: <${namespaces.rdfs}>

SELECT ?thought ?name ?tag WHERE {
  ?thought a brain:Thought ;
          rdfs:label ?name ;
          brain:hasTag ?tag .
  FILTER(CONTAINS(LCASE(?tag), LCASE("project")))
}
LIMIT 20`
      }
    ]
  };

  res.setHeader('Content-Type', 'application/json');
  res.json(examples);
}