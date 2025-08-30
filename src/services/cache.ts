import { database } from '../config/database';
import { config } from '../config/environment';
import logger from '../config/logging';
import theBrainApi from './thebrain-api';
import { 
  Thought, 
  Note, 
  Attachment, 
  SearchResult,
  SearchInput,
  CacheError,
  TheBrainThought
} from '../models/types';

class CacheService {
  private stats = {
    hits: 0,
    misses: 0,
  };

  // Thought caching operations
  async getThought(thoughtId: string, maxAge?: number): Promise<Thought | null> {
    try {
      const ttl = maxAge || config.cache.ttl.thoughts;
      const result = await database.executeQuery(`
        MATCH (t:Thought {id: $thoughtId})
        WHERE t.cached_at > datetime() - duration({milliseconds: $ttl})
        RETURN t, t.cached_at as cached_at
      `, { thoughtId, ttl });

      if (result.records.length > 0) {
        this.stats.hits++;
        const node = result.records[0].get('t');
        return this.nodeToThought(node);
      }

      this.stats.misses++;
      return null;
    } catch (error) {
      logger.error('Cache get thought failed:', error);
      throw new CacheError(`Failed to get cached thought: ${thoughtId}`, error as Error);
    }
  }

  async cacheThought(thought: TheBrainThought): Promise<void> {
    try {
      await database.executeQuery(`
        MERGE (t:Thought {id: $id})
        SET t += $properties, t.cached_at = datetime()
        RETURN t
      `, {
        id: thought.id,
        properties: {
          ...thought,
          cached_at: new Date().toISOString(),
        }
      });

      logger.debug(`Cached thought: ${thought.id}`);
    } catch (error) {
      logger.error('Cache thought failed:', error);
      throw new CacheError(`Failed to cache thought: ${thought.id}`, error as Error);
    }
  }

  async getOrFetchThought(thoughtId: string, maxAge?: number): Promise<Thought> {
    // Try cache first
    let cached = await this.getThought(thoughtId, maxAge);
    if (cached) {
      return cached;
    }

    // Fetch from API
    const apiThought = await theBrainApi.getThought(thoughtId);
    await this.cacheThought(apiThought);

    // Also cache relationships
    await this.cacheThoughtRelationships(thoughtId);

    return this.thoughtFromApi(apiThought);
  }

  private async cacheThoughtRelationships(thoughtId: string): Promise<void> {
    try {
      // Get and cache children
      const children = await theBrainApi.getThoughtChildren(thoughtId);
      if (children.length > 0) {
        await database.executeQuery(`
          MATCH (parent:Thought {id: $parentId})
          WITH parent
          UNWIND $childIds as childId
          MERGE (child:Thought {id: childId})
          MERGE (parent)-[:HAS_CHILD]->(child)
          MERGE (child)-[:HAS_PARENT]->(parent)
        `, { parentId: thoughtId, childIds: children });
      }

      // Get and cache parents
      const parents = await theBrainApi.getThoughtParents(thoughtId);
      if (parents.length > 0) {
        await database.executeQuery(`
          MATCH (child:Thought {id: $childId})
          WITH child
          UNWIND $parentIds as parentId
          MERGE (parent:Thought {id: parentId})
          MERGE (parent)-[:HAS_CHILD]->(child)
          MERGE (child)-[:HAS_PARENT]->(parent)
        `, { childId: thoughtId, parentIds: parents });
      }

      logger.debug(`Cached relationships for thought: ${thoughtId}`);
    } catch (error) {
      logger.error('Failed to cache thought relationships:', error);
    }
  }

  // Note caching operations
  async getNotes(thoughtId: string, maxAge?: number): Promise<Note[]> {
    try {
      const ttl = maxAge || config.cache.ttl.notes;
      const result = await database.executeQuery(`
        MATCH (t:Thought {id: $thoughtId})-[:HAS_NOTE]->(n:Note)
        WHERE n.cached_at > datetime() - duration({milliseconds: $ttl})
        RETURN collect(n) as notes
      `, { thoughtId, ttl });

      if (result.records.length > 0) {
        const nodes = result.records[0].get('notes');
        return nodes.map((node: any) => this.nodeToNote(node));
      }

      return [];
    } catch (error) {
      logger.error('Cache get notes failed:', error);
      return [];
    }
  }

  async cacheNotes(thoughtId: string, notes: any[]): Promise<void> {
    try {
      if (notes.length === 0) return;

      await database.executeQuery(`
        MATCH (t:Thought {id: $thoughtId})
        // Remove existing notes
        OPTIONAL MATCH (t)-[r:HAS_NOTE]->(n:Note)
        DELETE r, n
        WITH t
        // Add new notes
        UNWIND $notes as note
        CREATE (t)-[:HAS_NOTE]->(n:Note)
        SET n = note, n.cached_at = datetime()
      `, { thoughtId, notes: notes.map(note => ({ ...note, thoughtId })) });

      logger.debug(`Cached ${notes.length} notes for thought: ${thoughtId}`);
    } catch (error) {
      logger.error('Cache notes failed:', error);
    }
  }

  async getOrFetchNotes(thoughtId: string, maxAge?: number): Promise<Note[]> {
    // Try cache first
    let cached = await this.getNotes(thoughtId, maxAge);
    if (cached.length > 0) {
      return cached;
    }

    // Fetch from API
    const apiNotes = await theBrainApi.getNotes(thoughtId);
    await this.cacheNotes(thoughtId, apiNotes);

    return apiNotes.map(note => ({
      ...note,
      cached_at: new Date().toISOString(),
    }));
  }

  // Attachment caching operations
  async getAttachments(thoughtId: string, maxAge?: number): Promise<Attachment[]> {
    try {
      const ttl = maxAge || config.cache.ttl.attachments;
      const result = await database.executeQuery(`
        MATCH (t:Thought {id: $thoughtId})-[:HAS_ATTACHMENT]->(a:Attachment)
        WHERE a.cached_at > datetime() - duration({milliseconds: $ttl})
        RETURN collect(a) as attachments
      `, { thoughtId, ttl });

      if (result.records.length > 0) {
        const nodes = result.records[0].get('attachments');
        return nodes.map((node: any) => this.nodeToAttachment(node));
      }

      return [];
    } catch (error) {
      logger.error('Cache get attachments failed:', error);
      return [];
    }
  }

  async cacheAttachments(thoughtId: string, attachments: any[]): Promise<void> {
    try {
      if (attachments.length === 0) return;

      await database.executeQuery(`
        MATCH (t:Thought {id: $thoughtId})
        // Remove existing attachments
        OPTIONAL MATCH (t)-[r:HAS_ATTACHMENT]->(a:Attachment)
        DELETE r, a
        WITH t
        // Add new attachments
        UNWIND $attachments as attachment
        CREATE (t)-[:HAS_ATTACHMENT]->(a:Attachment)
        SET a = attachment, a.cached_at = datetime()
      `, { thoughtId, attachments: attachments.map(att => ({ ...att, thoughtId })) });

      logger.debug(`Cached ${attachments.length} attachments for thought: ${thoughtId}`);
    } catch (error) {
      logger.error('Cache attachments failed:', error);
    }
  }

  async getOrFetchAttachments(thoughtId: string, maxAge?: number): Promise<Attachment[]> {
    // Try cache first
    let cached = await this.getAttachments(thoughtId, maxAge);
    if (cached.length > 0) {
      return cached;
    }

    // Fetch from API
    const apiAttachments = await theBrainApi.getAttachments(thoughtId);
    await this.cacheAttachments(thoughtId, apiAttachments);

    return apiAttachments.map(att => ({
      ...att,
      cached_at: new Date().toISOString(),
    }));
  }

  // Search operations
  async searchThoughts(input: SearchInput): Promise<SearchResult> {
    // First try REST API search
    const restResult = await theBrainApi.search(input);
    
    // Cache the results
    for (const thought of restResult.thoughts) {
      await this.cacheThought(thought);
    }

    // If we have fuzzy search enabled and didn't get enough results, supplement with cached data
    let thoughts = restResult.thoughts.map(t => this.thoughtFromApi(t));
    
    if (config.search.fuzzyEnabled && thoughts.length < (input.limit || 20)) {
      const fuzzyResults = await this.fuzzySearchCached(input.query, (input.limit || 20) - thoughts.length);
      
      // Deduplicate results
      const existingIds = new Set(thoughts.map(t => t.id));
      const newFuzzyResults = fuzzyResults.filter(t => !existingIds.has(t.id));
      
      thoughts = [...thoughts, ...newFuzzyResults];
    }

    return {
      thoughts,
      totalCount: restResult.totalCount,
      hasMore: thoughts.length < restResult.totalCount,
    };
  }

  async fuzzySearchCached(query: string, limit: number = 10): Promise<Thought[]> {
    try {
      const result = await database.executeQuery(`
        CALL db.index.fulltext.queryNodes("thoughtSearch", $query + "*")
        YIELD node, score
        WHERE score > $minScore
        RETURN node
        ORDER BY score DESC
        LIMIT $limit
      `, { 
        query, 
        minScore: config.search.minScore,
        limit 
      });

      return result.records.map(record => this.nodeToThought(record.get('node')));
    } catch (error) {
      logger.error('Fuzzy search failed:', error);
      return [];
    }
  }

  // Graph traversal operations
  async getThoughtChildren(thoughtId: string, limit: number = 50): Promise<Thought[]> {
    try {
      const result = await database.executeQuery(`
        MATCH (parent:Thought {id: $thoughtId})-[:HAS_CHILD]->(child:Thought)
        WHERE child.cached_at > datetime() - duration({milliseconds: $ttl})
        RETURN child
        ORDER BY child.name
        LIMIT $limit
      `, { thoughtId, limit, ttl: config.cache.ttl.thoughts });

      return result.records.map(record => this.nodeToThought(record.get('child')));
    } catch (error) {
      logger.error('Get thought children failed:', error);
      return [];
    }
  }

  async getThoughtParents(thoughtId: string, limit: number = 50): Promise<Thought[]> {
    try {
      const result = await database.executeQuery(`
        MATCH (child:Thought {id: $thoughtId})-[:HAS_PARENT]->(parent:Thought)
        WHERE parent.cached_at > datetime() - duration({milliseconds: $ttl})
        RETURN parent
        ORDER BY parent.name
        LIMIT $limit
      `, { thoughtId, limit, ttl: config.cache.ttl.thoughts });

      return result.records.map(record => this.nodeToThought(record.get('parent')));
    } catch (error) {
      logger.error('Get thought parents failed:', error);
      return [];
    }
  }

  // Cache management
  async invalidateThought(thoughtId: string): Promise<boolean> {
    try {
      await database.executeQuery(`
        MATCH (t:Thought {id: $thoughtId})
        DETACH DELETE t
      `, { thoughtId });

      logger.info(`Invalidated cache for thought: ${thoughtId}`);
      return true;
    } catch (error) {
      logger.error('Cache invalidation failed:', error);
      return false;
    }
  }

  async cleanupExpired(): Promise<void> {
    try {
      const result = await database.executeQuery(`
        MATCH (n)
        WHERE n.cached_at < datetime() - duration({hours: 24})
        DETACH DELETE n
        RETURN count(n) as deletedCount
      `);

      const deletedCount = result.records[0]?.get('deletedCount')?.toNumber() || 0;
      if (deletedCount > 0) {
        logger.info(`Cleaned up ${deletedCount} expired cache entries`);
      }
    } catch (error) {
      logger.error('Cache cleanup failed:', error);
    }
  }

  getCacheStats() {
    const total = this.stats.hits + this.stats.misses;
    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      hitRate: total > 0 ? this.stats.hits / total : 0,
    };
  }

  // Helper methods for node conversion
  private nodeToThought(node: any): Thought {
    const properties = node.properties;
    return {
      id: properties.id,
      name: properties.name,
      label: properties.label,
      color: properties.color,
      accessType: properties.accessType,
      brainId: properties.brainId,
      creationDateTime: properties.creationDateTime,
      modificationDateTime: properties.modificationDateTime,
      isType: properties.isType || false,
      tags: properties.tags || [],
      cached_at: properties.cached_at,
    };
  }

  private nodeToNote(node: any): Note {
    const properties = node.properties;
    return {
      id: properties.id,
      thoughtId: properties.thoughtId,
      content: properties.content,
      format: properties.format,
      createdAt: properties.createdAt,
      modifiedAt: properties.modifiedAt,
      cached_at: properties.cached_at,
    };
  }

  private nodeToAttachment(node: any): Attachment {
    const properties = node.properties;
    return {
      id: properties.id,
      name: properties.name,
      url: properties.url,
      type: properties.type,
      size: properties.size,
      thoughtId: properties.thoughtId,
      cached_at: properties.cached_at,
    };
  }

  private thoughtFromApi(apiThought: TheBrainThought): Thought {
    return {
      ...apiThought,
      cached_at: new Date().toISOString(),
    };
  }
}

// Create singleton instance
export const cacheService = new CacheService();
export default cacheService;