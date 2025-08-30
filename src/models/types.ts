// Core TheBrain data types
export interface Thought {
  id: string;
  name: string;
  label?: string;
  color?: string;
  accessType?: string;
  brainId: string;
  creationDateTime: string;
  modificationDateTime: string;
  isType: boolean;
  tags: string[];
  // Cached metadata
  cached_at?: string;
}

export interface Note {
  id: string;
  thoughtId: string;
  content: string;
  format: NoteFormat;
  createdAt?: string;
  modifiedAt?: string;
  cached_at?: string;
}

export interface Attachment {
  id: string;
  name: string;
  url?: string;
  type: AttachmentType;
  size?: number;
  thoughtId: string;
  cached_at?: string;
}

export interface Link {
  id: string;
  sourceId: string;
  targetId: string;
  relation?: string;
  direction: LinkDirection;
  thickness?: number;
}

// Enums
export enum NoteFormat {
  MARKDOWN = 'markdown',
  HTML = 'html',
  PLAIN_TEXT = 'plain_text',
}

export enum AttachmentType {
  FILE = 'file',
  URL = 'url',
}

export enum LinkDirection {
  CHILD = 'child',
  PARENT = 'parent',
  SIBLING = 'sibling',
  JUMP = 'jump',
}

// Search types
export interface SearchInput {
  query: string;
  brainId?: string;
  limit?: number;
  offset?: number;
  thoughtNamesOnly?: boolean;
}

export interface SearchResult {
  thoughts: Thought[];
  totalCount: number;
  hasMore: boolean;
}

// GraphQL types
export interface ThoughtConnection {
  thought: Thought;
  distance: number;
  path: Thought[];
}

export interface ThoughtHierarchy {
  root: Thought;
  children: ThoughtHierarchy[];
  depth: number;
}

// Input types
export interface CreateThoughtInput {
  name: string;
  label?: string;
  color?: string;
  parentId?: string;
  brainId: string;
  tags?: string[];
}

export interface UpdateThoughtInput {
  name?: string;
  label?: string;
  color?: string;
  tags?: string[];
}

// Health monitoring
export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  services: ServiceHealth;
  cache: CacheStats;
  uptime: number;
  memory?: {
    used: string;
    available: string;
  };
}

export interface ServiceHealth {
  neo4j: boolean;
  thebrain_api: boolean;
}

export interface CacheStats {
  totalNodes: number;
  cacheHitRate?: number;
  lastSync?: string;
}

// API Response types from TheBrain
export interface TheBrainThought {
  id: string;
  name: string;
  label?: string;
  color?: string;
  accessType?: string;
  brainId: string;
  creationDateTime: string;
  modificationDateTime: string;
  isType: boolean;
  tags: string[];
}

export interface TheBrainNote {
  id: string;
  thoughtId: string;
  content: string;
  format: string;
}

export interface TheBrainAttachment {
  id: string;
  name: string;
  url?: string;
  type: string;
  size?: number;
}

export interface TheBrainSearchResult {
  thoughts: TheBrainThought[];
  totalCount: number;
}

// Error types
export class TheBrainApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public response?: any
  ) {
    super(message);
    this.name = 'TheBrainApiError';
  }
}

export class CacheError extends Error {
  constructor(message: string, public cause?: Error) {
    super(message);
    this.name = 'CacheError';
  }
}

export class ValidationError extends Error {
  constructor(message: string, public field?: string) {
    super(message);
    this.name = 'ValidationError';
  }
}