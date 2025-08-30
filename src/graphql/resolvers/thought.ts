import { 
  Thought, 
  CreateThoughtInput, 
  UpdateThoughtInput,
  ThoughtConnection,
  ThoughtHierarchy 
} from '../../models/types';
import cacheService from '../../services/cache';
import theBrainApi from '../../services/thebrain-api';
import logger from '../../config/logging';

export const thoughtResolvers = {
  Query: {
    thought: async (_: any, { id }: { id: string }): Promise<Thought | null> => {
      try {
        return await cacheService.getOrFetchThought(id);
      } catch (error) {
        logger.error('Failed to get thought:', error);
        throw new Error(`Failed to retrieve thought: ${id}`);
      }
    },

    thoughts: async (_: any, { brainId, limit, offset }: { brainId: string; limit: number; offset: number }): Promise<Thought[]> => {
      try {
        // For now, fetch directly from API as we don't cache all thoughts
        const apiThoughts = await theBrainApi.getThoughts(brainId, limit, offset);
        
        // Cache the results
        for (const thought of apiThoughts) {
          await cacheService.cacheThought(thought);
        }
        
        return apiThoughts.map(t => ({ ...t, cached_at: new Date().toISOString() }));
      } catch (error) {
        logger.error('Failed to get thoughts:', error);
        throw new Error(`Failed to retrieve thoughts for brain: ${brainId}`);
      }
    },

    thoughtHierarchy: async (_: any, { thoughtId, depth }: { thoughtId: string; depth: number }): Promise<ThoughtHierarchy | null> => {
      try {
        const root = await cacheService.getOrFetchThought(thoughtId);
        if (!root) return null;

        const buildHierarchy = async (thought: Thought, currentDepth: number): Promise<ThoughtHierarchy> => {
          const children: ThoughtHierarchy[] = [];
          
          if (currentDepth < depth) {
            const childThoughts = await cacheService.getThoughtChildren(thought.id, 20);
            for (const child of childThoughts) {
              children.push(await buildHierarchy(child, currentDepth + 1));
            }
          }
          
          return {
            root: thought,
            children,
            depth: currentDepth,
          };
        };

        return await buildHierarchy(root, 0);
      } catch (error) {
        logger.error('Failed to build thought hierarchy:', error);
        throw new Error(`Failed to build hierarchy for thought: ${thoughtId}`);
      }
    },

    shortestPath: async (_: any, { fromId, toId }: { fromId: string; toId: string }): Promise<Thought[]> => {
      try {
        // Implement basic shortest path using Neo4j
        const result = await cacheService['database'].executeQuery(`
          MATCH path = shortestPath((start:Thought {id: $fromId})-[*]-(end:Thought {id: $toId}))
          RETURN nodes(path) as path
        `, { fromId, toId });

        if (result.records.length === 0) return [];

        const nodes = result.records[0].get('path');
        return nodes.map((node: any) => cacheService['nodeToThought'](node));
      } catch (error) {
        logger.error('Failed to find shortest path:', error);
        return [];
      }
    },

    relatedThoughts: async (_: any, { thoughtId, maxDistance, limit }: { thoughtId: string; maxDistance: number; limit: number }): Promise<ThoughtConnection[]> => {
      try {
        const result = await cacheService['database'].executeQuery(`
          MATCH path = (start:Thought {id: $thoughtId})-[*1..$maxDistance]-(related:Thought)
          WHERE related.id <> $thoughtId
          WITH related, path, length(path) as distance
          ORDER BY distance, related.name
          LIMIT $limit
          RETURN related, distance, nodes(path) as pathNodes
        `, { thoughtId, maxDistance, limit });

        const connections: ThoughtConnection[] = [];
        
        for (const record of result.records) {
          const relatedNode = record.get('related');
          const distance = record.get('distance').toNumber();
          const pathNodes = record.get('pathNodes');
          
          connections.push({
            thought: cacheService['nodeToThought'](relatedNode),
            distance,
            path: pathNodes.map((node: any) => cacheService['nodeToThought'](node)),
            relationship: 'connected', // Could be enhanced with actual relationship types
          });
        }

        return connections;
      } catch (error) {
        logger.error('Failed to get related thoughts:', error);
        return [];
      }
    },
  },

  Mutation: {
    createThought: async (_: any, { input }: { input: CreateThoughtInput }): Promise<Thought> => {
      try {
        const newThought = await theBrainApi.createThought(input);
        await cacheService.cacheThought(newThought);
        return { ...newThought, cached_at: new Date().toISOString() };
      } catch (error) {
        logger.error('Failed to create thought:', error);
        throw new Error('Failed to create thought');
      }
    },

    updateThought: async (_: any, { id, input }: { id: string; input: UpdateThoughtInput }): Promise<Thought> => {
      try {
        const updatedThought = await theBrainApi.updateThought(id, input);
        await cacheService.cacheThought(updatedThought);
        return { ...updatedThought, cached_at: new Date().toISOString() };
      } catch (error) {
        logger.error('Failed to update thought:', error);
        throw new Error(`Failed to update thought: ${id}`);
      }
    },

    deleteThought: async (_: any, { id }: { id: string }): Promise<boolean> => {
      try {
        const success = await theBrainApi.deleteThought(id);
        if (success) {
          await cacheService.invalidateThought(id);
        }
        return success;
      } catch (error) {
        logger.error('Failed to delete thought:', error);
        throw new Error(`Failed to delete thought: ${id}`);
      }
    },

    refreshCache: async (_: any, { thoughtId }: { thoughtId: string }): Promise<Thought> => {
      try {
        // Invalidate cache first
        await cacheService.invalidateThought(thoughtId);
        // Then fetch fresh data
        return await cacheService.getOrFetchThought(thoughtId);
      } catch (error) {
        logger.error('Failed to refresh cache:', error);
        throw new Error(`Failed to refresh cache for thought: ${thoughtId}`);
      }
    },

    invalidateCache: async (_: any, { thoughtId }: { thoughtId?: string }): Promise<boolean> => {
      try {
        if (thoughtId) {
          return await cacheService.invalidateThought(thoughtId);
        } else {
          await cacheService.cleanupExpired();
          return true;
        }
      } catch (error) {
        logger.error('Failed to invalidate cache:', error);
        return false;
      }
    },

    cleanupExpiredCache: async (): Promise<boolean> => {
      try {
        await cacheService.cleanupExpired();
        return true;
      } catch (error) {
        logger.error('Failed to cleanup expired cache:', error);
        return false;
      }
    },
  },

  // Field resolvers for Thought type
  Thought: {
    notes: async (parent: Thought): Promise<any[]> => {
      try {
        return await cacheService.getOrFetchNotes(parent.id);
      } catch (error) {
        logger.error(`Failed to get notes for thought ${parent.id}:`, error);
        return [];
      }
    },

    attachments: async (parent: Thought): Promise<any[]> => {
      try {
        return await cacheService.getOrFetchAttachments(parent.id);
      } catch (error) {
        logger.error(`Failed to get attachments for thought ${parent.id}:`, error);
        return [];
      }
    },

    children: async (parent: Thought, { limit }: { limit: number }): Promise<Thought[]> => {
      try {
        // First try cache
        let children = await cacheService.getThoughtChildren(parent.id, limit);
        
        // If no cached children, fetch from API
        if (children.length === 0) {
          const childIds = await theBrainApi.getThoughtChildren(parent.id, limit);
          
          // Fetch and cache each child
          for (const childId of childIds) {
            try {
              const child = await cacheService.getOrFetchThought(childId);
              children.push(child);
            } catch (error) {
              logger.warn(`Failed to fetch child thought ${childId}:`, error);
            }
          }
        }
        
        return children;
      } catch (error) {
        logger.error(`Failed to get children for thought ${parent.id}:`, error);
        return [];
      }
    },

    parents: async (parent: Thought, { limit }: { limit: number }): Promise<Thought[]> => {
      try {
        // First try cache
        let parents = await cacheService.getThoughtParents(parent.id, limit);
        
        // If no cached parents, fetch from API
        if (parents.length === 0) {
          const parentIds = await theBrainApi.getThoughtParents(parent.id, limit);
          
          // Fetch and cache each parent
          for (const parentId of parentIds) {
            try {
              const parentThought = await cacheService.getOrFetchThought(parentId);
              parents.push(parentThought);
            } catch (error) {
              logger.warn(`Failed to fetch parent thought ${parentId}:`, error);
            }
          }
        }
        
        return parents;
      } catch (error) {
        logger.error(`Failed to get parents for thought ${parent.id}:`, error);
        return [];
      }
    },

    siblings: async (parent: Thought, { limit }: { limit: number }): Promise<Thought[]> => {
      try {
        // Get siblings through common parents
        const result = await cacheService['database'].executeQuery(`
          MATCH (thought:Thought {id: $thoughtId})-[:HAS_PARENT]->(parent:Thought)-[:HAS_CHILD]->(sibling:Thought)
          WHERE sibling.id <> $thoughtId
          AND sibling.cached_at > datetime() - duration({milliseconds: $ttl})
          RETURN DISTINCT sibling
          ORDER BY sibling.name
          LIMIT $limit
        `, { 
          thoughtId: parent.id, 
          limit,
          ttl: 3600000 // 1 hour
        });

        return result.records.map(record => cacheService['nodeToThought'](record.get('sibling')));
      } catch (error) {
        logger.error(`Failed to get siblings for thought ${parent.id}:`, error);
        return [];
      }
    },

    related: async (parent: Thought, { maxDistance, limit }: { maxDistance: number; limit: number }): Promise<ThoughtConnection[]> => {
      try {
        return await thoughtResolvers.Query.relatedThoughts(null, {
          thoughtId: parent.id,
          maxDistance,
          limit,
        });
      } catch (error) {
        logger.error(`Failed to get related thoughts for ${parent.id}:`, error);
        return [];
      }
    },
  },
};