import { thoughtResolvers } from './thought';
import { noteResolvers } from './note';
import { searchResolvers } from './search';
import { systemResolvers } from './system';
import { AttachmentType } from '../../models/types';
import cacheService from '../../services/cache';
import logger from '../../config/logging';

// Merge all resolvers
export const resolvers = {
  Query: {
    ...thoughtResolvers.Query,
    ...noteResolvers.Query,
    ...searchResolvers.Query,
    ...systemResolvers.Query,
  },
  
  Mutation: {
    ...thoughtResolvers.Mutation,
    ...noteResolvers.Mutation,
  },
  
  // Type resolvers
  Thought: thoughtResolvers.Thought,
  Note: noteResolvers.Note,
  
  // Attachment resolvers
  Attachment: {
    thought: async (parent: any) => {
      try {
        return await cacheService.getOrFetchThought(parent.thoughtId);
      } catch (error) {
        logger.error(`Failed to get thought for attachment ${parent.id}:`, error);
        return null;
      }
    },
    
    type: (parent: any): AttachmentType => {
      // Ensure we return a valid enum value
      return parent.type?.toLowerCase() === 'file' ? AttachmentType.FILE : AttachmentType.URL;
    },
  },
  
  // Custom scalar resolvers (if needed)
  // DateTime: new GraphQLScalarType({
  //   name: 'DateTime',
  //   serialize: (value) => value instanceof Date ? value.toISOString() : value,
  //   parseValue: (value) => new Date(value as string),
  //   parseLiteral: (ast) => new Date((ast as any).value),
  // }),
};