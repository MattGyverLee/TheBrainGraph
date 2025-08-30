import { Thought, Note, Attachment } from '../models/types';

// RDF namespace definitions
export const namespaces = {
  brain: 'http://thebrain.com/ontology#',
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  dcterms: 'http://purl.org/dc/terms/',
};

// Convert Thought to RDF triples
export function thoughtToRDF(thought: Thought): string[] {
  const thoughtUri = `<${namespaces.brain}thought/${thought.id}>`;
  const triples: string[] = [];

  // Basic properties
  triples.push(`${thoughtUri} <${namespaces.rdf}type> <${namespaces.brain}Thought> .`);
  triples.push(`${thoughtUri} <${namespaces.rdfs}label> "${escapeString(thought.name)}" .`);
  
  if (thought.label) {
    triples.push(`${thoughtUri} <${namespaces.brain}hasLabel> "${escapeString(thought.label)}" .`);
  }
  
  if (thought.color) {
    triples.push(`${thoughtUri} <${namespaces.brain}hasColor> "${thought.color}" .`);
  }
  
  if (thought.accessType) {
    triples.push(`${thoughtUri} <${namespaces.brain}hasAccessType> "${thought.accessType}" .`);
  }

  // Brain relationship
  triples.push(`${thoughtUri} <${namespaces.brain}inBrain> <${namespaces.brain}brain/${thought.brainId}> .`);

  // Type flag
  triples.push(`${thoughtUri} <${namespaces.brain}isType> "${thought.isType}"^^<${namespaces.xsd}boolean> .`);

  // Tags
  for (const tag of thought.tags) {
    triples.push(`${thoughtUri} <${namespaces.brain}hasTag> "${escapeString(tag)}" .`);
  }

  // Timestamps
  triples.push(`${thoughtUri} <${namespaces.dcterms}created> "${thought.creationDateTime}"^^<${namespaces.xsd}dateTime> .`);
  triples.push(`${thoughtUri} <${namespaces.dcterms}modified> "${thought.modificationDateTime}"^^<${namespaces.xsd}dateTime> .`);

  if (thought.cached_at) {
    triples.push(`${thoughtUri} <${namespaces.brain}cachedAt> "${thought.cached_at}"^^<${namespaces.xsd}dateTime> .`);
  }

  return triples;
}

// Convert Note to RDF triples
export function noteToRDF(note: Note): string[] {
  const noteUri = `<${namespaces.brain}note/${note.id}>`;
  const thoughtUri = `<${namespaces.brain}thought/${note.thoughtId}>`;
  const triples: string[] = [];

  // Basic properties
  triples.push(`${noteUri} <${namespaces.rdf}type> <${namespaces.brain}Note> .`);
  triples.push(`${noteUri} <${namespaces.brain}hasContent> "${escapeString(note.content)}" .`);
  triples.push(`${noteUri} <${namespaces.brain}hasFormat> "${note.format}" .`);

  // Relationship to thought
  triples.push(`${thoughtUri} <${namespaces.brain}hasNote> ${noteUri} .`);
  triples.push(`${noteUri} <${namespaces.brain}belongsToThought> ${thoughtUri} .`);

  // Timestamps
  if (note.createdAt) {
    triples.push(`${noteUri} <${namespaces.dcterms}created> "${note.createdAt}"^^<${namespaces.xsd}dateTime> .`);
  }
  
  if (note.modifiedAt) {
    triples.push(`${noteUri} <${namespaces.dcterms}modified> "${note.modifiedAt}"^^<${namespaces.xsd}dateTime> .`);
  }

  if (note.cached_at) {
    triples.push(`${noteUri} <${namespaces.brain}cachedAt> "${note.cached_at}"^^<${namespaces.xsd}dateTime> .`);
  }

  return triples;
}

// Convert Attachment to RDF triples
export function attachmentToRDF(attachment: Attachment): string[] {
  const attachmentUri = `<${namespaces.brain}attachment/${attachment.id}>`;
  const thoughtUri = `<${namespaces.brain}thought/${attachment.thoughtId}>`;
  const triples: string[] = [];

  // Basic properties
  triples.push(`${attachmentUri} <${namespaces.rdf}type> <${namespaces.brain}Attachment> .`);
  triples.push(`${attachmentUri} <${namespaces.brain}hasName> "${escapeString(attachment.name)}" .`);
  triples.push(`${attachmentUri} <${namespaces.brain}hasType> "${attachment.type}" .`);

  if (attachment.url) {
    triples.push(`${attachmentUri} <${namespaces.brain}hasURL> <${attachment.url}> .`);
  }

  if (attachment.size) {
    triples.push(`${attachmentUri} <${namespaces.brain}hasSize> "${attachment.size}"^^<${namespaces.xsd}integer> .`);
  }

  // Relationship to thought
  triples.push(`${thoughtUri} <${namespaces.brain}hasAttachment> ${attachmentUri} .`);
  triples.push(`${attachmentUri} <${namespaces.brain}belongsToThought> ${thoughtUri} .`);

  if (attachment.cached_at) {
    triples.push(`${attachmentUri} <${namespaces.brain}cachedAt> "${attachment.cached_at}"^^<${namespaces.xsd}dateTime> .`);
  }

  return triples;
}

// Add relationship triples
export function relationshipToRDF(parentId: string, childId: string, relationship: string = 'hasChild'): string[] {
  const parentUri = `<${namespaces.brain}thought/${parentId}>`;
  const childUri = `<${namespaces.brain}thought/${childId}>`;
  const triples: string[] = [];

  switch (relationship) {
    case 'hasChild':
      triples.push(`${parentUri} <${namespaces.brain}hasChild> ${childUri} .`);
      triples.push(`${childUri} <${namespaces.brain}hasParent> ${parentUri} .`);
      break;
    case 'hasParent':
      triples.push(`${parentUri} <${namespaces.brain}hasParent> ${childUri} .`);
      triples.push(`${childUri} <${namespaces.brain}hasChild> ${parentUri} .`);
      break;
    case 'relatedTo':
      triples.push(`${parentUri} <${namespaces.brain}relatedTo> ${childUri} .`);
      triples.push(`${childUri} <${namespaces.brain}relatedTo> ${parentUri} .`);
      break;
  }

  return triples;
}

// Escape string for RDF/SPARQL
function escapeString(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

// Parse SPARQL query to extract requested entities
export interface QueryInfo {
  type: 'SELECT' | 'CONSTRUCT' | 'ASK' | 'DESCRIBE';
  entities: string[];
  filters: string[];
  limit?: number;
  offset?: number;
}

export function parseSPARQLQuery(query: string): QueryInfo {
  const queryUpper = query.toUpperCase();
  let type: QueryInfo['type'] = 'SELECT';
  
  if (queryUpper.includes('CONSTRUCT')) type = 'CONSTRUCT';
  else if (queryUpper.includes('ASK')) type = 'ASK';
  else if (queryUpper.includes('DESCRIBE')) type = 'DESCRIBE';

  const entities: string[] = [];
  const filters: string[] = [];

  // Extract brain:Thought patterns
  const thoughtPattern = /brain:Thought|<[^>]*Thought>/gi;
  if (thoughtPattern.test(query)) entities.push('thoughts');

  // Extract brain:Note patterns
  const notePattern = /brain:Note|<[^>]*Note>/gi;
  if (notePattern.test(query)) entities.push('notes');

  // Extract brain:Attachment patterns
  const attachmentPattern = /brain:Attachment|<[^>]*Attachment>/gi;
  if (attachmentPattern.test(query)) entities.push('attachments');

  // Extract LIMIT
  const limitMatch = query.match(/LIMIT\s+(\d+)/i);
  const limit = limitMatch ? parseInt(limitMatch[1]) : undefined;

  // Extract OFFSET
  const offsetMatch = query.match(/OFFSET\s+(\d+)/i);
  const offset = offsetMatch ? parseInt(offsetMatch[1]) : undefined;

  return {
    type,
    entities: [...new Set(entities)], // Remove duplicates
    filters,
    limit,
    offset,
  };
}

// Generate RDF prefixes for SPARQL responses
export function getRDFPrefixes(): string {
  return Object.entries(namespaces)
    .map(([prefix, uri]) => `@prefix ${prefix}: <${uri}> .`)
    .join('\n') + '\n\n';
}