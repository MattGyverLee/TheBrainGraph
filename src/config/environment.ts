import Joi from 'joi';

const envSchema = Joi.object({
  // TheBrain API
  THEBRAIN_API_KEY: Joi.string().required(),
  THEBRAIN_BASE_URL: Joi.string().uri().default('https://api.bra.in/v1'),

  // Server
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('production'),
  PORT: Joi.number().default(4000),
  LOG_LEVEL: Joi.string().valid('error', 'warn', 'info', 'debug').default('info'),

  // Neo4j
  NEO4J_URI: Joi.string().default('bolt://localhost:7687'),
  NEO4J_USERNAME: Joi.string().default('neo4j'),
  NEO4J_PASSWORD: Joi.string().required(),
  NEO4J_DATABASE: Joi.string().default('thebrain'),
  NEO4J_MAX_POOL_SIZE: Joi.number().default(50),
  NEO4J_ACQUISITION_TIMEOUT: Joi.number().default(60000),

  // Caching TTL (milliseconds)
  CACHE_TTL_THOUGHTS: Joi.number().default(3600000), // 1 hour
  CACHE_TTL_NOTES: Joi.number().default(1800000), // 30 minutes
  CACHE_TTL_SEARCH: Joi.number().default(300000), // 5 minutes
  CACHE_TTL_ATTACHMENTS: Joi.number().default(7200000), // 2 hours

  // Rate Limiting
  RATE_LIMIT_THEBRAIN_PER_MIN: Joi.number().default(60),
  RATE_LIMIT_CLIENT_PER_HOUR: Joi.number().default(1000),
  RATE_LIMIT_WINDOW_MS: Joi.number().default(3600000),

  // Search
  SEARCH_MAX_RESULTS: Joi.number().default(50),
  SEARCH_MIN_SCORE: Joi.number().default(0.1),
  FUZZY_SEARCH_ENABLED: Joi.boolean().default(true),

  // API Paths
  GRAPHQL_PATH: Joi.string().default('/graphql'),
  SPARQL_PATH: Joi.string().default('/sparql'),
  HEALTH_PATH: Joi.string().default('/health'),
});

const { error, value: env } = envSchema.validate(process.env, {
  allowUnknown: true,
  stripUnknown: true,
});

if (error) {
  throw new Error(`Environment validation error: ${error.message}`);
}

export interface Config {
  thebrain: {
    apiKey: string;
    baseUrl: string;
  };
  server: {
    nodeEnv: string;
    port: number;
    logLevel: string;
  };
  neo4j: {
    uri: string;
    username: string;
    password: string;
    database: string;
    maxPoolSize: number;
    acquisitionTimeout: number;
  };
  cache: {
    ttl: {
      thoughts: number;
      notes: number;
      search: number;
      attachments: number;
    };
  };
  rateLimit: {
    thebrainPerMin: number;
    clientPerHour: number;
    windowMs: number;
  };
  search: {
    maxResults: number;
    minScore: number;
    fuzzyEnabled: boolean;
  };
  paths: {
    graphql: string;
    sparql: string;
    health: string;
  };
}

export const config: Config = {
  thebrain: {
    apiKey: env.THEBRAIN_API_KEY,
    baseUrl: env.THEBRAIN_BASE_URL,
  },
  server: {
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
  },
  neo4j: {
    uri: env.NEO4J_URI,
    username: env.NEO4J_USERNAME,
    password: env.NEO4J_PASSWORD,
    database: env.NEO4J_DATABASE,
    maxPoolSize: env.NEO4J_MAX_POOL_SIZE,
    acquisitionTimeout: env.NEO4J_ACQUISITION_TIMEOUT,
  },
  cache: {
    ttl: {
      thoughts: env.CACHE_TTL_THOUGHTS,
      notes: env.CACHE_TTL_NOTES,
      search: env.CACHE_TTL_SEARCH,
      attachments: env.CACHE_TTL_ATTACHMENTS,
    },
  },
  rateLimit: {
    thebrainPerMin: env.RATE_LIMIT_THEBRAIN_PER_MIN,
    clientPerHour: env.RATE_LIMIT_CLIENT_PER_HOUR,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  },
  search: {
    maxResults: env.SEARCH_MAX_RESULTS,
    minScore: env.SEARCH_MIN_SCORE,
    fuzzyEnabled: env.FUZZY_SEARCH_ENABLED,
  },
  paths: {
    graphql: env.GRAPHQL_PATH,
    sparql: env.SPARQL_PATH,
    health: env.HEALTH_PATH,
  },
};