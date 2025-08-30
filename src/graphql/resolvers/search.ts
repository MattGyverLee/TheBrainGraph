import { SearchInput, SearchResult, Thought } from '../../models/types';
import cacheService from '../../services/cache';
import logger from '../../config/logging';

export const searchResolvers = {
  Query: {
    search: async (_: any, { input }: { input: SearchInput }): Promise<SearchResult> => {
      try {
        return await cacheService.searchThoughts(input);
      } catch (error) {
        logger.error('Search failed:', error);
        throw new Error('Search operation failed');
      }
    },

    fuzzySearch: async (_: any, { query, brainId, limit }: { query: string; brainId?: string; limit: number }): Promise<Thought[]> => {
      try {
        let results = await cacheService.fuzzySearchCached(query, limit);
        
        // Filter by brainId if specified
        if (brainId) {
          results = results.filter(thought => thought.brainId === brainId);
        }
        
        return results;
      } catch (error) {
        logger.error('Fuzzy search failed:', error);
        return [];
      }
    },
  },
};