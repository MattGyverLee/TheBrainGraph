import { QueryEngine } from '@comunica/query-sparql';
import { DataFactory } from 'n3';
import { 
  thoughtToRDF, 
  noteToRDF, 
  attachmentToRDF, 
  relationshipToRDF,
  parseSPARQLQuery, 
  namespaces,
  getRDFPrefixes
} from './mappings';
import cacheService from '../services/cache';
import { database } from '../config/database';
import logger from '../config/logging';
import { Thought, Note, Attachment } from '../models/types';

const { namedNode, literal, quad } = DataFactory;

export class SPARQLEngine {
  private queryEngine: QueryEngine;

  constructor() {
    this.queryEngine = new QueryEngine();
  }

  async executeQuery(sparqlQuery: string): Promise<any> {
    try {
      // Parse the query to understand what data we need
      const queryInfo = parseSPARQLQuery(sparqlQuery);
      
      logger.debug('SPARQL Query Info:', queryInfo);

      // Generate RDF triples from cached data
      const rdfData = await this.generateRDFData(queryInfo);

      // Create an in-memory RDF store
      const rdfStore = await this.createRDFStore(rdfData);

      // Execute the SPARQL query against the RDF store
      const result = await this.queryEngine.query(sparqlQuery, {
        sources: [rdfStore],
      });

      return await this.formatResult(result, queryInfo.type);
    } catch (error) {
      logger.error('SPARQL query execution failed:', error);
      throw new Error(`SPARQL query failed: ${error.message}`);
    }
  }

  private async generateRDFData(queryInfo: any): Promise<string[]> {
    const triples: string[] = [];

    // Add namespace prefixes
    triples.push(getRDFPrefixes());

    if (queryInfo.entities.includes('thoughts')) {
      await this.addThoughtTriples(triples, queryInfo);
    }

    if (queryInfo.entities.includes('notes')) {
      await this.addNoteTriples(triples, queryInfo);
    }

    if (queryInfo.entities.includes('attachments')) {
      await this.addAttachmentTriples(triples, queryInfo);
    }

    return triples;
  }

  private async addThoughtTriples(triples: string[], queryInfo: any): Promise<void> {
    try {
      // Get cached thoughts from Neo4j
      const result = await database.executeQuery(`
        MATCH (t:Thought)
        WHERE t.cached_at > datetime() - duration({hours: 1})
        RETURN t
        ${queryInfo.limit ? `LIMIT ${queryInfo.limit}` : 'LIMIT 1000'}
      `);

      for (const record of result.records) {
        const thoughtNode = record.get('t');
        const thought: Thought = {
          id: thoughtNode.properties.id,
          name: thoughtNode.properties.name,
          label: thoughtNode.properties.label,
          color: thoughtNode.properties.color,
          accessType: thoughtNode.properties.accessType,
          brainId: thoughtNode.properties.brainId,
          creationDateTime: thoughtNode.properties.creationDateTime,
          modificationDateTime: thoughtNode.properties.modificationDateTime,
          isType: thoughtNode.properties.isType || false,
          tags: thoughtNode.properties.tags || [],
          cached_at: thoughtNode.properties.cached_at,
        };

        triples.push(...thoughtToRDF(thought));
      }

      // Add relationships
      await this.addRelationshipTriples(triples);
    } catch (error) {
      logger.error('Failed to add thought triples:', error);
    }
  }

  private async addRelationshipTriples(triples: string[]): Promise<void> {
    try {
      const result = await database.executeQuery(`
        MATCH (parent:Thought)-[:HAS_CHILD]->(child:Thought)
        RETURN parent.id as parentId, child.id as childId
        LIMIT 5000
      `);

      for (const record of result.records) {
        const parentId = record.get('parentId');
        const childId = record.get('childId');
        triples.push(...relationshipToRDF(parentId, childId, 'hasChild'));
      }
    } catch (error) {
      logger.error('Failed to add relationship triples:', error);
    }
  }

  private async addNoteTriples(triples: string[], queryInfo: any): Promise<void> {
    try {
      const result = await database.executeQuery(`
        MATCH (n:Note)
        WHERE n.cached_at > datetime() - duration({hours: 1})
        RETURN n
        ${queryInfo.limit ? `LIMIT ${queryInfo.limit}` : 'LIMIT 1000'}
      `);

      for (const record of result.records) {
        const noteNode = record.get('n');
        const note: Note = {
          id: noteNode.properties.id,
          thoughtId: noteNode.properties.thoughtId,
          content: noteNode.properties.content,
          format: noteNode.properties.format,
          createdAt: noteNode.properties.createdAt,
          modifiedAt: noteNode.properties.modifiedAt,
          cached_at: noteNode.properties.cached_at,
        };

        triples.push(...noteToRDF(note));
      }
    } catch (error) {
      logger.error('Failed to add note triples:', error);
    }
  }

  private async addAttachmentTriples(triples: string[], queryInfo: any): Promise<void> {
    try {
      const result = await database.executeQuery(`
        MATCH (a:Attachment)
        WHERE a.cached_at > datetime() - duration({hours: 1})
        RETURN a
        ${queryInfo.limit ? `LIMIT ${queryInfo.limit}` : 'LIMIT 1000'}
      `);

      for (const record of result.records) {
        const attachmentNode = record.get('a');
        const attachment: Attachment = {
          id: attachmentNode.properties.id,
          name: attachmentNode.properties.name,
          url: attachmentNode.properties.url,
          type: attachmentNode.properties.type,
          size: attachmentNode.properties.size,
          thoughtId: attachmentNode.properties.thoughtId,
          cached_at: attachmentNode.properties.cached_at,
        };

        triples.push(...attachmentToRDF(attachment));
      }
    } catch (error) {
      logger.error('Failed to add attachment triples:', error);
    }
  }

  private async createRDFStore(rdfData: string[]): Promise<any> {
    // Create a simple in-memory RDF store
    const store = {
      match: () => {
        // This is a simplified implementation
        // In a real implementation, you'd parse the RDF data properly
        return rdfData.map(triple => {
          // Parse each triple and create quad objects
          // This is simplified - you'd use a proper RDF parser
          return quad(
            namedNode('http://example.org/subject'),
            namedNode('http://example.org/predicate'),
            literal('object')
          );
        });
      }
    };

    return store;
  }

  private async formatResult(result: any, queryType: string): Promise<any> {
    if (queryType === 'SELECT') {
      const bindings: any[] = [];
      
      for await (const binding of result) {
        const bindingObj: any = {};
        
        for (const [variable, term] of binding.entries()) {
          bindingObj[variable] = {
            type: term.termType,
            value: term.value,
            datatype: term.datatype?.value,
          };
        }
        
        bindings.push(bindingObj);
      }

      return {
        head: {
          vars: Array.from(result.variables || [])
        },
        results: {
          bindings
        }
      };
    } else if (queryType === 'CONSTRUCT') {
      const triples: any[] = [];
      
      for await (const quad of result) {
        triples.push({
          subject: { type: quad.subject.termType, value: quad.subject.value },
          predicate: { type: quad.predicate.termType, value: quad.predicate.value },
          object: { 
            type: quad.object.termType, 
            value: quad.object.value,
            datatype: quad.object.datatype?.value 
          }
        });
      }

      return { triples };
    } else if (queryType === 'ASK') {
      return { boolean: await result };
    } else if (queryType === 'DESCRIBE') {
      const triples: any[] = [];
      
      for await (const quad of result) {
        triples.push({
          subject: { type: quad.subject.termType, value: quad.subject.value },
          predicate: { type: quad.predicate.termType, value: quad.predicate.value },
          object: { 
            type: quad.object.termType, 
            value: quad.object.value,
            datatype: quad.object.datatype?.value 
          }
        });
      }

      return { triples };
    }

    return result;
  }

  // Common SPARQL queries for TheBrain data
  async getAllThoughts(limit: number = 50): Promise<any> {
    const query = `
      PREFIX brain: <${namespaces.brain}>
      PREFIX rdfs: <${namespaces.rdfs}>
      
      SELECT ?thought ?name ?brainId ?isType WHERE {
        ?thought a brain:Thought ;
                rdfs:label ?name ;
                brain:inBrain ?brainId ;
                brain:isType ?isType .
      }
      ORDER BY ?name
      LIMIT ${limit}
    `;

    return this.executeQuery(query);
  }

  async getThoughtsByTag(tag: string, limit: number = 20): Promise<any> {
    const query = `
      PREFIX brain: <${namespaces.brain}>
      PREFIX rdfs: <${namespaces.rdfs}>
      
      SELECT ?thought ?name ?tag WHERE {
        ?thought a brain:Thought ;
                rdfs:label ?name ;
                brain:hasTag ?tag .
        FILTER(CONTAINS(LCASE(?tag), LCASE("${tag}")))
      }
      ORDER BY ?name
      LIMIT ${limit}
    `;

    return this.executeQuery(query);
  }

  async getThoughtHierarchy(thoughtId: string, depth: number = 2): Promise<any> {
    const query = `
      PREFIX brain: <${namespaces.brain}>
      PREFIX rdfs: <${namespaces.rdfs}>
      
      SELECT ?parent ?parentName ?child ?childName WHERE {
        ?parent a brain:Thought ;
               rdfs:label ?parentName ;
               brain:hasChild+ ?child .
        ?child a brain:Thought ;
               rdfs:label ?childName .
        
        {
          SELECT ?parent WHERE {
            VALUES ?parent { <${namespaces.brain}thought/${thoughtId}> }
          }
        }
      }
      LIMIT 100
    `;

    return this.executeQuery(query);
  }

  async searchThoughtsByName(searchTerm: string, limit: number = 20): Promise<any> {
    const query = `
      PREFIX brain: <${namespaces.brain}>
      PREFIX rdfs: <${namespaces.rdfs}>
      
      SELECT ?thought ?name ?brainId WHERE {
        ?thought a brain:Thought ;
                rdfs:label ?name ;
                brain:inBrain ?brainId .
        FILTER(CONTAINS(LCASE(?name), LCASE("${searchTerm}")))
      }
      ORDER BY ?name
      LIMIT ${limit}
    `;

    return this.executeQuery(query);
  }
}

// Create singleton instance
export const sparqlEngine = new SPARQLEngine();
export default sparqlEngine;