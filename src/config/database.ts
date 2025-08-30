import neo4j, { Driver, Session } from 'neo4j-driver';
import { config } from './environment';
import logger from './logging';

class Neo4jDatabase {
  private driver: Driver;
  private isConnected: boolean = false;

  constructor() {
    this.driver = neo4j.driver(
      config.neo4j.uri,
      neo4j.auth.basic(config.neo4j.username, config.neo4j.password),
      {
        maxConnectionPoolSize: config.neo4j.maxPoolSize,
        connectionAcquisitionTimeout: config.neo4j.acquisitionTimeout,
        encrypted: config.neo4j.uri.startsWith('bolt+s://') ? 'ENCRYPTION_ON' : 'ENCRYPTION_OFF',
      }
    );
  }

  async connect(): Promise<void> {
    try {
      await this.driver.verifyConnectivity();
      this.isConnected = true;
      logger.info('Connected to Neo4j database successfully');
      
      // Initialize database
      await this.initializeDatabase();
    } catch (error) {
      logger.error('Failed to connect to Neo4j:', error);
      throw error;
    }
  }

  private async initializeDatabase(): Promise<void> {
    const session = this.getSession();
    try {
      // Create database if it doesn't exist
      const result = await session.run(`SHOW DATABASES`);
      const databases = result.records.map(record => record.get('name'));
      
      if (!databases.includes(config.neo4j.database)) {
        await session.run(`CREATE DATABASE $database`, { database: config.neo4j.database });
        logger.info(`Created database: ${config.neo4j.database}`);
      }

      logger.info('Database initialization completed');
    } catch (error) {
      logger.error('Database initialization failed:', error);
      throw error;
    } finally {
      await session.close();
    }
  }

  getSession(): Session {
    if (!this.isConnected) {
      throw new Error('Database not connected. Call connect() first.');
    }
    return this.driver.session({ database: config.neo4j.database });
  }

  async executeQuery(cypher: string, parameters: Record<string, any> = {}): Promise<any> {
    const session = this.getSession();
    try {
      const result = await session.run(cypher, parameters);
      return result;
    } catch (error) {
      logger.error('Query execution failed:', { cypher, parameters, error });
      throw error;
    } finally {
      await session.close();
    }
  }

  async executeTransaction<T>(
    work: (tx: any) => Promise<T>
  ): Promise<T> {
    const session = this.getSession();
    try {
      return await session.executeWrite(work);
    } catch (error) {
      logger.error('Transaction execution failed:', error);
      throw error;
    } finally {
      await session.close();
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const session = this.getSession();
      await session.run('MATCH () RETURN count(*) as count');
      await session.close();
      return true;
    } catch (error) {
      logger.error('Neo4j health check failed:', error);
      return false;
    }
  }

  async close(): Promise<void> {
    if (this.driver) {
      await this.driver.close();
      this.isConnected = false;
      logger.info('Neo4j connection closed');
    }
  }

  async getStats(): Promise<{ totalNodes: number; lastCached?: string; cacheHitRate?: number }> {
    try {
      const result = await this.executeQuery(`
        MATCH (n) 
        RETURN count(*) as totalNodes,
               max(n.cached_at) as lastCached
      `);
      
      if (result.records.length > 0) {
        const record = result.records[0];
        return {
          totalNodes: record.get('totalNodes').toNumber(),
          lastCached: record.get('lastCached')?.toString(),
        };
      }
      
      return { totalNodes: 0 };
    } catch (error) {
      logger.error('Failed to get database stats:', error);
      return { totalNodes: 0 };
    }
  }
}

// Create singleton instance
export const database = new Neo4jDatabase();
export default database;