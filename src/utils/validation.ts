import Joi from 'joi';
import { ValidationError } from './errors';

// Common validation schemas
export const schemas = {
  thoughtId: Joi.string().required().min(1).max(100),
  noteId: Joi.string().required().min(1).max(100),
  brainId: Joi.string().required().min(1).max(100),
  
  createThought: Joi.object({
    name: Joi.string().required().min(1).max(500),
    label: Joi.string().optional().max(500),
    color: Joi.string().optional().pattern(/^#[0-9A-Fa-f]{6}$/),
    parentId: Joi.string().optional().min(1).max(100),
    brainId: Joi.string().required().min(1).max(100),
    tags: Joi.array().items(Joi.string().max(100)).optional(),
  }),

  updateThought: Joi.object({
    name: Joi.string().optional().min(1).max(500),
    label: Joi.string().optional().max(500),
    color: Joi.string().optional().pattern(/^#[0-9A-Fa-f]{6}$/),
    tags: Joi.array().items(Joi.string().max(100)).optional(),
  }),

  createNote: Joi.object({
    thoughtId: Joi.string().required().min(1).max(100),
    content: Joi.string().required().min(1).max(100000), // 100KB limit
    format: Joi.string().valid('markdown', 'html', 'plain_text').default('markdown'),
  }),

  updateNote: Joi.object({
    content: Joi.string().required().min(1).max(100000),
  }),

  search: Joi.object({
    query: Joi.string().required().min(1).max(1000),
    brainId: Joi.string().optional().min(1).max(100),
    limit: Joi.number().integer().min(1).max(1000).default(20),
    offset: Joi.number().integer().min(0).default(0),
    thoughtNamesOnly: Joi.boolean().default(false),
  }),

  sparqlQuery: Joi.string().required().min(1).max(50000), // 50KB limit for SPARQL queries
  
  pagination: Joi.object({
    limit: Joi.number().integer().min(1).max(1000).default(50),
    offset: Joi.number().integer().min(0).default(0),
  }),

  graphTraversal: Joi.object({
    thoughtId: Joi.string().required().min(1).max(100),
    depth: Joi.number().integer().min(1).max(10).default(3),
    maxDistance: Joi.number().integer().min(1).max(5).default(2),
    limit: Joi.number().integer().min(1).max(100).default(20),
  }),
};

// Validation middleware factory
export function validateRequest(schema: Joi.Schema, property: 'body' | 'query' | 'params' = 'body') {
  return (req: any, res: any, next: any) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      const validationError = new ValidationError(
        `Validation failed: ${error.details.map(d => d.message).join(', ')}`,
        error.details[0]?.path[0] as string
      );
      
      return res.status(400).json({
        error: validationError.message,
        code: validationError.code,
        details: error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message,
          value: detail.context?.value,
        })),
      });
    }

    // Replace the property with validated and cleaned value
    req[property] = value;
    next();
  };
}

// Validate function for use in resolvers
export function validate<T>(data: any, schema: Joi.Schema): T {
  const { error, value } = schema.validate(data, {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });

  if (error) {
    throw new ValidationError(
      `Validation failed: ${error.details.map(d => d.message).join(', ')}`,
      error.details[0]?.path[0] as string
    );
  }

  return value;
}

// Sanitize strings for SPARQL/Cypher queries
export function sanitizeString(str: string): string {
  if (typeof str !== 'string') return '';
  
  return str
    .replace(/[\\]/g, '\\\\')
    .replace(/["]/g, '\\"')
    .replace(/[']/g, "\\'")
    .replace(/[\n]/g, '\\n')
    .replace(/[\r]/g, '\\r')
    .replace(/[\t]/g, '\\t');
}

// Validate and sanitize SPARQL query
export function validateSparqlQuery(query: string): string {
  // Basic SPARQL query validation
  const trimmed = query.trim();
  
  if (!trimmed) {
    throw new ValidationError('SPARQL query cannot be empty');
  }

  // Check for dangerous operations in SPARQL
  const dangerousPatterns = [
    /DROP\s+/i,
    /CLEAR\s+/i,
    /CREATE\s+/i,
    /INSERT\s+DATA/i,
    /DELETE\s+DATA/i,
    /DELETE\s+WHERE/i,
    /LOAD\s+/i,
  ];

  for (const pattern of dangerousPatterns) {
    if (pattern.test(trimmed)) {
      throw new ValidationError('SPARQL query contains forbidden operations');
    }
  }

  // Limit query complexity (simple heuristic)
  const complexityScore = 
    (trimmed.match(/\{/g) || []).length + // Subqueries
    (trimmed.match(/UNION/gi) || []).length * 2 + // Unions
    (trimmed.match(/OPTIONAL/gi) || []).length + // Optional patterns
    (trimmed.match(/FILTER/gi) || []).length; // Filters

  if (complexityScore > 50) {
    throw new ValidationError('SPARQL query is too complex');
  }

  return trimmed;
}

// Validate Neo4j Cypher parameters
export function validateCypherParams(params: Record<string, any>): Record<string, any> {
  const cleaned: Record<string, any> = {};
  
  for (const [key, value] of Object.entries(params)) {
    // Sanitize parameter names
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
      throw new ValidationError(`Invalid parameter name: ${key}`);
    }
    
    // Convert and sanitize values
    if (typeof value === 'string') {
      cleaned[key] = sanitizeString(value);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      cleaned[key] = value;
    } else if (Array.isArray(value)) {
      cleaned[key] = value.map(v => typeof v === 'string' ? sanitizeString(v) : v);
    } else if (value === null || value === undefined) {
      cleaned[key] = null;
    } else {
      // For objects, convert to JSON string
      cleaned[key] = JSON.stringify(value);
    }
  }
  
  return cleaned;
}