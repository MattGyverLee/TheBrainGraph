import 'dotenv/config';
import { createServer, setupGracefulShutdown } from './server';
import { database } from './config/database';
import { config } from './config/environment';
import logger from './config/logging';
import cacheService from './services/cache';

async function startServer() {
  try {
    logger.info('Starting TheBrain GraphQL/SPARQL Gateway...');
    logger.info(`Environment: ${config.server.nodeEnv}`);
    logger.info(`Log Level: ${config.server.logLevel}`);
    
    // Connect to database
    logger.info('Connecting to Neo4j database...');
    await database.connect();
    logger.info('Database connection established');

    // Create and start server
    logger.info('Creating HTTP server...');
    const { app, httpServer, graphqlServer } = await createServer();
    
    // Setup graceful shutdown
    setupGracefulShutdown(httpServer, graphqlServer);
    
    // Start listening
    httpServer.listen(config.server.port, () => {
      logger.info(`🚀 Server ready at http://localhost:${config.server.port}`);
      logger.info(`🔍 GraphQL endpoint: http://localhost:${config.server.port}${config.paths.graphql}`);
      logger.info(`🌐 SPARQL endpoint: http://localhost:${config.server.port}${config.paths.sparql}`);
      logger.info(`❤️  Health check: http://localhost:${config.server.port}${config.paths.health}`);
      
      if (config.server.nodeEnv !== 'production') {
        logger.info(`🎮 GraphQL Playground: http://localhost:${config.server.port}${config.paths.graphql}`);
        logger.info(`📚 SPARQL Examples: http://localhost:${config.server.port}${config.paths.sparql}/examples`);
        logger.info(`🔗 Ontology: http://localhost:${config.server.port}${config.paths.sparql}/ontology`);
      }
    });

    // Setup periodic cache cleanup
    const cleanupInterval = setInterval(async () => {
      try {
        await cacheService.cleanupExpired();
        logger.debug('Cache cleanup completed');
      } catch (error) {
        logger.error('Cache cleanup failed:', error);
      }
    }, 24 * 60 * 60 * 1000); // Run every 24 hours

    // Cleanup interval on shutdown
    process.on('SIGTERM', () => clearInterval(cleanupInterval));
    process.on('SIGINT', () => clearInterval(cleanupInterval));

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
startServer().catch((error) => {
  logger.error('Startup error:', error);
  process.exit(1);
});