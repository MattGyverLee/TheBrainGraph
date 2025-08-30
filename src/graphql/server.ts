import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { typeDefs } from './schema';
import { resolvers } from './resolvers';
import { config } from '../config/environment';
import logger from '../config/logging';
import { json } from 'express';
import cors from 'cors';

export async function createGraphQLServer(httpServer: any) {
  const server = new ApolloServer({
    typeDefs,
    resolvers,
    plugins: [
      ApolloServerPluginDrainHttpServer({ httpServer }),
      // Custom plugin for request logging
      {
        async requestDidStart() {
          return {
            async didResolveOperation(requestContext) {
              logger.debug('GraphQL Operation:', {
                operationName: requestContext.request.operationName,
                query: requestContext.request.query?.substring(0, 200) + '...',
              });
            },
            async didEncounterErrors(requestContext) {
              logger.error('GraphQL Errors:', {
                errors: requestContext.errors.map(error => ({
                  message: error.message,
                  path: error.path,
                  locations: error.locations,
                })),
              });
            },
          };
        },
      },
    ],
    formatError: (error) => {
      logger.error('GraphQL Error:', error);
      
      // Don't expose internal error details in production
      if (config.server.nodeEnv === 'production') {
        return new Error('Internal server error');
      }
      
      return error;
    },
    introspection: config.server.nodeEnv !== 'production',
    includeStacktraceInErrorResponses: config.server.nodeEnv !== 'production',
  });

  await server.start();

  return {
    server,
    middleware: expressMiddleware(server, {
      context: async ({ req }) => {
        // Add context for resolvers
        return {
          req,
          user: null, // Could add authentication context here
          startTime: Date.now(),
        };
      },
    }),
  };
}