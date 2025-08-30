import { HealthStatus, CacheStats, RateLimitStatus } from '../../models/types';
import { database } from '../../config/database';
import theBrainApi from '../../services/thebrain-api';
import cacheService from '../../services/cache';
import logger from '../../config/logging';

const startTime = Date.now();

export const systemResolvers = {
  Query: {
    health: async (): Promise<HealthStatus> => {
      try {
        // Check Neo4j health
        const neo4jHealthy = await database.healthCheck();
        
        // Check TheBrain API health
        const apiHealthy = await theBrainApi.healthCheck();
        
        // Get cache statistics
        const dbStats = await database.getStats();
        const cacheStats = cacheService.getCacheStats();
        
        // Determine overall status
        let status: 'healthy' | 'degraded' | 'unhealthy';
        if (neo4jHealthy && apiHealthy) {
          status = 'healthy';
        } else if (neo4jHealthy || apiHealthy) {
          status = 'degraded';
        } else {
          status = 'unhealthy';
        }
        
        // Get memory usage
        const memoryUsage = process.memoryUsage();
        const memory = {
          used: `${Math.round(memoryUsage.heapUsed / 1024 / 1024)}MB`,
          available: `${Math.round(memoryUsage.heapTotal / 1024 / 1024)}MB`,
        };
        
        return {
          status,
          services: {
            neo4j: neo4jHealthy,
            thebrain_api: apiHealthy,
          },
          cache: {
            totalNodes: dbStats.totalNodes,
            cacheHitRate: cacheStats.hitRate,
            lastSync: dbStats.lastCached,
            hits: cacheStats.hits,
            misses: cacheStats.misses,
          },
          uptime: Math.floor((Date.now() - startTime) / 1000),
          memory,
        };
      } catch (error) {
        logger.error('Health check failed:', error);
        return {
          status: 'unhealthy',
          services: {
            neo4j: false,
            thebrain_api: false,
          },
          cache: {
            totalNodes: 0,
            hits: 0,
            misses: 0,
          },
          uptime: Math.floor((Date.now() - startTime) / 1000),
        };
      }
    },

    rateLimitStatus: async (): Promise<RateLimitStatus> => {
      try {
        const status = theBrainApi.getRateLimitStatus();
        return {
          windowMs: 60000, // 1 minute window
          max: 60, // From config
          current: status.requestCount,
          remaining: Math.max(0, 60 - status.requestCount),
          resetTime: new Date(status.resetTime).toISOString(),
        };
      } catch (error) {
        logger.error('Failed to get rate limit status:', error);
        return {
          windowMs: 60000,
          max: 60,
          current: 0,
          remaining: 60,
          resetTime: new Date(Date.now() + 60000).toISOString(),
        };
      }
    },

    cacheStats: async (): Promise<CacheStats> => {
      try {
        const dbStats = await database.getStats();
        const cacheStats = cacheService.getCacheStats();
        
        return {
          totalNodes: dbStats.totalNodes,
          cacheHitRate: cacheStats.hitRate,
          lastSync: dbStats.lastCached,
          hits: cacheStats.hits,
          misses: cacheStats.misses,
        };
      } catch (error) {
        logger.error('Failed to get cache stats:', error);
        return {
          totalNodes: 0,
          hits: 0,
          misses: 0,
        };
      }
    },
  },
};