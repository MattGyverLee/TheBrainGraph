import express from 'express';
import cors from 'cors';
import http from 'http';
import { json, urlencoded } from 'express';
import { config } from './config/environment';
import logger from './config/logging';
import { database } from './config/database';
import { createGraphQLServer } from './graphql/server';
import { 
  handleSparqlGet, 
  handleSparqlPost, 
  handleSparqlDescribe,
  handleSparqlServiceDescription,
  handleOntology,
  handleExamples
} from './sparql/server';
import {
  clientRateLimit,
  graphqlRateLimit,
  sparqlRateLimit,
  requestLogger,
  getRateLimitStatus
} from './services/rate-limiter';
import { handleError, TheBrainError } from './utils/errors';
import { generateCorrelationId, getClientIp } from './utils/helpers';
import theBrainApi from './services/thebrain-api';

export async function createServer() {
  const app = express();
  const httpServer = http.createServer(app);

  // Trust proxy for accurate IP addresses
  app.set('trust proxy', 1);

  // CORS configuration
  app.use(cors({
    origin: config.server.nodeEnv === 'production' 
      ? false // Disable in production, configure as needed
      : true, // Allow all origins in development
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
  }));

  // Request parsing middleware
  app.use(json({ limit: '10mb' }));
  app.use(urlencoded({ extended: true, limit: '10mb' }));

  // Request correlation and logging
  app.use((req, res, next) => {
    req.correlationId = generateCorrelationId();
    req.clientIp = getClientIp(req);
    
    res.setHeader('X-Correlation-ID', req.correlationId);
    res.setHeader('X-Powered-By', 'TheBrain GraphQL Gateway');
    
    next();
  });

  app.use(requestLogger);

  // Global rate limiting
  app.use(clientRateLimit);

  // Health check endpoint (no rate limiting)
  app.get(config.paths.health, async (req, res) => {
    try {
      const neo4jHealthy = await database.healthCheck();
      const apiHealthy = await theBrainApi.healthCheck();
      const dbStats = await database.getStats();

      const status = neo4jHealthy && apiHealthy ? 'healthy' : 
                   neo4jHealthy || apiHealthy ? 'degraded' : 'unhealthy';

      const memoryUsage = process.memoryUsage();
      
      const health = {
        status,
        timestamp: new Date().toISOString(),
        services: {
          neo4j: neo4jHealthy,
          thebrain_api: apiHealthy,
        },
        cache: {
          totalNodes: dbStats.totalNodes,
          lastCached: dbStats.lastCached,
        },
        uptime: process.uptime(),
        memory: {
          used: Math.round(memoryUsage.heapUsed / 1024 / 1024),
          total: Math.round(memoryUsage.heapTotal / 1024 / 1024),
          external: Math.round(memoryUsage.external / 1024 / 1024),
        },
        version: process.env.npm_package_version || '1.0.0',
      };

      res.status(status === 'healthy' ? 200 : status === 'degraded' ? 200 : 503).json(health);
    } catch (error) {
      logger.error('Health check failed:', error);
      res.status(503).json({
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: 'Health check failed',
      });
    }
  });

  // Rate limit status endpoint
  app.get('/rate-limit', getRateLimitStatus);

  // Root endpoint with API information
  app.get('/', (req, res) => {
    res.json({
      name: 'TheBrain GraphQL/SPARQL Gateway',
      version: process.env.npm_package_version || '1.0.0',
      description: 'Bilingual query interface for TheBrain REST API with Neo4j caching',
      endpoints: {
        graphql: `${req.protocol}://${req.get('host')}${config.paths.graphql}`,
        sparql: `${req.protocol}://${req.get('host')}${config.paths.sparql}`,
        health: `${req.protocol}://${req.get('host')}${config.paths.health}`,
        ontology: `${req.protocol}://${req.get('host')}${config.paths.sparql}/ontology`,
        examples: `${req.protocol}://${req.get('host')}${config.paths.sparql}/examples`,
      },
      documentation: {
        graphql_playground: config.server.nodeEnv !== 'production' 
          ? `${req.protocol}://${req.get('host')}${config.paths.graphql}`
          : 'Disabled in production',
        sparql_examples: `${req.protocol}://${req.get('host')}${config.paths.sparql}/examples`,
        ontology: `${req.protocol}://${req.get('host')}${config.paths.sparql}/ontology`,
      },
      features: [
        'GraphQL queries with intelligent caching',
        'SPARQL queries with RDF mapping',
        'Rate limiting and request monitoring',
        'Neo4j lazy caching strategy',
        'Fuzzy search on cached data',
        'Health monitoring and metrics',
      ],
    });
  });

  // GraphQL endpoint
  const { server: graphqlServer, middleware: graphqlMiddleware } = await createGraphQLServer(httpServer);
  app.use(config.paths.graphql, graphqlRateLimit, graphqlMiddleware);

  // SPARQL endpoints
  const sparqlRouter = express.Router();
  
  // Apply SPARQL rate limiting to all SPARQL routes
  sparqlRouter.use(sparqlRateLimit);
  
  // Main SPARQL endpoint
  sparqlRouter.get('/', handleSparqlGet);
  sparqlRouter.post('/', handleSparqlPost);
  
  // SPARQL service description (supports content negotiation)
  sparqlRouter.get('/service', handleSparqlServiceDescription);
  
  // SPARQL DESCRIBE endpoint
  sparqlRouter.get('/describe', handleSparqlDescribe);
  
  // Ontology endpoint
  sparqlRouter.get('/ontology', handleOntology);
  
  // Examples endpoint
  sparqlRouter.get('/examples', handleExamples);
  
  app.use(config.paths.sparql, sparqlRouter);

  // 404 handler
  app.use('*', (req, res) => {
    res.status(404).json({
      error: 'Not Found',
      message: `The requested endpoint ${req.method} ${req.baseUrl} does not exist`,
      availableEndpoints: [
        config.paths.graphql,
        config.paths.sparql,
        config.paths.health,
        '/',
      ],
    });
  });

  // Global error handler
  app.use((error: any, req: any, res: any, next: any) => {
    const correlationId = req.correlationId;
    
    logger.error('Unhandled error:', {
      correlationId,
      error: error.message,
      stack: error.stack,
      url: req.url,
      method: req.method,
      ip: req.clientIp,
    });

    const { status, message, code } = handleError(error);
    
    res.status(status).json({
      error: message,
      code,
      correlationId,
      timestamp: new Date().toISOString(),
    });
  });

  return { app, httpServer, graphqlServer };
}

// Graceful shutdown handler
export function setupGracefulShutdown(httpServer: http.Server, graphqlServer: any) {
  const shutdown = async (signal: string) => {
    logger.info(`${signal} received, starting graceful shutdown...`);
    
    // Stop accepting new connections
    httpServer.close(async (error) => {
      if (error) {
        logger.error('Error during HTTP server shutdown:', error);
      }
      
      try {
        // Stop GraphQL server
        await graphqlServer.stop();
        logger.info('GraphQL server stopped');
        
        // Close database connection
        await database.close();
        logger.info('Database connection closed');
        
        logger.info('Graceful shutdown completed');
        process.exit(0);
      } catch (shutdownError) {
        logger.error('Error during shutdown:', shutdownError);
        process.exit(1);
      }
    });
    
    // Force exit after 30 seconds
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 30000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  
  // Handle uncaught exceptions and unhandled rejections
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception:', error);
    shutdown('UNCAUGHT_EXCEPTION');
  });
  
  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection:', { reason, promise });
    shutdown('UNHANDLED_REJECTION');
  });
}

// Extend Express Request interface for TypeScript
declare global {
  namespace Express {
    interface Request {
      correlationId?: string;
      clientIp?: string;
    }
  }
}