import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { config } from '../config/environment';
import logger from '../config/logging';
import { 
  TheBrainThought, 
  TheBrainNote, 
  TheBrainAttachment, 
  TheBrainSearchResult,
  TheBrainApiError,
  CreateThoughtInput,
  UpdateThoughtInput,
  SearchInput
} from '../models/types';

class TheBrainApiClient {
  private client: AxiosInstance;
  private requestCount: number = 0;
  private lastRequestTime: number = 0;

  constructor() {
    this.client = axios.create({
      baseURL: config.thebrain.baseUrl,
      timeout: 30000,
      headers: {
        'Authorization': `Bearer ${config.thebrain.apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    });

    // Request interceptor for logging and rate limiting
    this.client.interceptors.request.use(
      async (config) => {
        await this.enforceRateLimit();
        logger.debug('TheBrain API Request:', {
          method: config.method,
          url: config.url,
          params: config.params,
        });
        return config;
      },
      (error) => {
        logger.error('TheBrain API Request Error:', error);
        return Promise.reject(error);
      }
    );

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => {
        logger.debug('TheBrain API Response:', {
          status: response.status,
          url: response.config.url,
        });
        return response;
      },
      (error) => {
        const apiError = new TheBrainApiError(
          error.response?.data?.message || error.message,
          error.response?.status || 500,
          error.response?.data
        );
        logger.error('TheBrain API Error:', {
          status: error.response?.status,
          message: error.message,
          url: error.config?.url,
        });
        return Promise.reject(apiError);
      }
    );
  }

  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    const minuteAgo = now - 60000;

    // Reset counter if it's been more than a minute
    if (this.lastRequestTime < minuteAgo) {
      this.requestCount = 0;
    }

    // Check rate limit
    if (this.requestCount >= config.rateLimit.thebrainPerMin) {
      const waitTime = 60000 - (now - this.lastRequestTime);
      if (waitTime > 0) {
        logger.warn(`Rate limit reached, waiting ${waitTime}ms`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
      this.requestCount = 0;
    }

    this.requestCount++;
    this.lastRequestTime = now;
  }

  // Health check
  async healthCheck(): Promise<boolean> {
    try {
      await this.client.get('/health', { timeout: 5000 });
      return true;
    } catch (error) {
      logger.error('TheBrain API health check failed:', error);
      return false;
    }
  }

  // Thought operations
  async getThought(thoughtId: string): Promise<TheBrainThought> {
    try {
      const response: AxiosResponse<TheBrainThought> = await this.client.get(`/thoughts/${thoughtId}`);
      return response.data;
    } catch (error) {
      throw new TheBrainApiError(`Failed to get thought ${thoughtId}`, 500, error);
    }
  }

  async getThoughts(brainId: string, limit: number = 50, offset: number = 0): Promise<TheBrainThought[]> {
    try {
      const response: AxiosResponse<{ thoughts: TheBrainThought[] }> = await this.client.get(`/thoughts`, {
        params: { brainId, limit, offset }
      });
      return response.data.thoughts || [];
    } catch (error) {
      throw new TheBrainApiError(`Failed to get thoughts for brain ${brainId}`, 500, error);
    }
  }

  async createThought(input: CreateThoughtInput): Promise<TheBrainThought> {
    try {
      const response: AxiosResponse<TheBrainThought> = await this.client.post(`/thoughts`, input);
      return response.data;
    } catch (error) {
      throw new TheBrainApiError('Failed to create thought', 500, error);
    }
  }

  async updateThought(thoughtId: string, input: UpdateThoughtInput): Promise<TheBrainThought> {
    try {
      const response: AxiosResponse<TheBrainThought> = await this.client.put(`/thoughts/${thoughtId}`, input);
      return response.data;
    } catch (error) {
      throw new TheBrainApiError(`Failed to update thought ${thoughtId}`, 500, error);
    }
  }

  async deleteThought(thoughtId: string): Promise<boolean> {
    try {
      await this.client.delete(`/thoughts/${thoughtId}`);
      return true;
    } catch (error) {
      throw new TheBrainApiError(`Failed to delete thought ${thoughtId}`, 500, error);
    }
  }

  // Note operations
  async getNotes(thoughtId: string): Promise<TheBrainNote[]> {
    try {
      const response: AxiosResponse<{ notes: TheBrainNote[] }> = await this.client.get(`/thoughts/${thoughtId}/notes`);
      return response.data.notes || [];
    } catch (error) {
      throw new TheBrainApiError(`Failed to get notes for thought ${thoughtId}`, 500, error);
    }
  }

  async createNote(thoughtId: string, content: string, format: string = 'markdown'): Promise<TheBrainNote> {
    try {
      const response: AxiosResponse<TheBrainNote> = await this.client.post(`/thoughts/${thoughtId}/notes`, {
        content,
        format
      });
      return response.data;
    } catch (error) {
      throw new TheBrainApiError(`Failed to create note for thought ${thoughtId}`, 500, error);
    }
  }

  async updateNote(noteId: string, content: string): Promise<TheBrainNote> {
    try {
      const response: AxiosResponse<TheBrainNote> = await this.client.put(`/notes/${noteId}`, { content });
      return response.data;
    } catch (error) {
      throw new TheBrainApiError(`Failed to update note ${noteId}`, 500, error);
    }
  }

  async deleteNote(noteId: string): Promise<boolean> {
    try {
      await this.client.delete(`/notes/${noteId}`);
      return true;
    } catch (error) {
      throw new TheBrainApiError(`Failed to delete note ${noteId}`, 500, error);
    }
  }

  // Attachment operations
  async getAttachments(thoughtId: string): Promise<TheBrainAttachment[]> {
    try {
      const response: AxiosResponse<{ attachments: TheBrainAttachment[] }> = await this.client.get(`/thoughts/${thoughtId}/attachments`);
      return response.data.attachments || [];
    } catch (error) {
      throw new TheBrainApiError(`Failed to get attachments for thought ${thoughtId}`, 500, error);
    }
  }

  // Search operations
  async search(input: SearchInput): Promise<TheBrainSearchResult> {
    try {
      const endpoint = input.brainId ? `/search/${input.brainId}` : '/search/accessible';
      const response: AxiosResponse<TheBrainSearchResult> = await this.client.get(endpoint, {
        params: {
          queryText: input.query,
          maxResults: input.limit || config.search.maxResults,
          onlySearchThoughtNames: input.thoughtNamesOnly || false,
        }
      });
      return response.data;
    } catch (error) {
      throw new TheBrainApiError('Search failed', 500, error);
    }
  }

  // Link operations
  async getThoughtLinks(thoughtId: string): Promise<any[]> {
    try {
      const response: AxiosResponse<{ links: any[] }> = await this.client.get(`/thoughts/${thoughtId}/links`);
      return response.data.links || [];
    } catch (error) {
      throw new TheBrainApiError(`Failed to get links for thought ${thoughtId}`, 500, error);
    }
  }

  async getThoughtChildren(thoughtId: string, limit: number = 50): Promise<string[]> {
    try {
      const links = await this.getThoughtLinks(thoughtId);
      return links
        .filter(link => link.direction === 'child')
        .slice(0, limit)
        .map(link => link.targetId);
    } catch (error) {
      logger.error(`Failed to get children for thought ${thoughtId}:`, error);
      return [];
    }
  }

  async getThoughtParents(thoughtId: string, limit: number = 50): Promise<string[]> {
    try {
      const links = await this.getThoughtLinks(thoughtId);
      return links
        .filter(link => link.direction === 'parent')
        .slice(0, limit)
        .map(link => link.targetId);
    } catch (error) {
      logger.error(`Failed to get parents for thought ${thoughtId}:`, error);
      return [];
    }
  }

  // Utility methods
  getRateLimitStatus(): { requestCount: number; resetTime: number } {
    const resetTime = this.lastRequestTime + 60000;
    return {
      requestCount: this.requestCount,
      resetTime,
    };
  }
}

// Create singleton instance
export const theBrainApi = new TheBrainApiClient();
export default theBrainApi;