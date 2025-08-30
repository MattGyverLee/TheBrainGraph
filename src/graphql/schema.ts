import { gql } from 'graphql-tag';

export const typeDefs = gql`
  # Core Types
  type Thought {
    id: ID!
    name: String!
    label: String
    color: String
    accessType: String
    brainId: ID!
    isType: Boolean!
    tags: [String!]!
    creationDateTime: String!
    modificationDateTime: String!
    
    # Relationships (resolved by GraphQL resolvers)
    notes: [Note!]!
    attachments: [Attachment!]!
    children(limit: Int = 50): [Thought!]!
    parents(limit: Int = 50): [Thought!]!
    siblings(limit: Int = 50): [Thought!]!
    
    # Graph traversal
    related(maxDistance: Int = 2, limit: Int = 20): [ThoughtConnection!]!
    
    # Metadata
    cached_at: String
  }

  type Note {
    id: ID!
    thoughtId: ID!
    content: String!
    format: NoteFormat!
    createdAt: String
    modifiedAt: String
    cached_at: String
    
    # Parent thought
    thought: Thought!
  }

  type Attachment {
    id: ID!
    name: String!
    url: String
    type: AttachmentType!
    size: Int
    thoughtId: ID!
    cached_at: String
    
    # Parent thought
    thought: Thought!
  }

  type ThoughtConnection {
    thought: Thought!
    distance: Int!
    path: [Thought!]!
    relationship: String
  }

  # Enums
  enum NoteFormat {
    MARKDOWN
    HTML
    PLAIN_TEXT
  }

  enum AttachmentType {
    FILE
    URL
  }

  # Input Types
  input CreateThoughtInput {
    name: String!
    label: String
    color: String
    parentId: ID
    brainId: ID!
    tags: [String!]
  }

  input UpdateThoughtInput {
    name: String
    label: String
    color: String
    tags: [String!]
  }

  input SearchInput {
    query: String!
    brainId: ID
    limit: Int = 20
    offset: Int = 0
    thoughtNamesOnly: Boolean = false
  }

  # Complex Types
  type SearchResult {
    thoughts: [Thought!]!
    totalCount: Int!
    hasMore: Boolean!
  }

  type ThoughtHierarchy {
    root: Thought!
    children: [ThoughtHierarchy!]!
    depth: Int!
  }

  type HealthStatus {
    status: String!
    services: ServiceHealth!
    cache: CacheStats!
    uptime: Int!
    memory: MemoryStats
  }

  type ServiceHealth {
    neo4j: Boolean!
    thebrain_api: Boolean!
  }

  type CacheStats {
    totalNodes: Int!
    cacheHitRate: Float
    lastSync: String
    hits: Int!
    misses: Int!
  }

  type MemoryStats {
    used: String!
    available: String!
  }

  type RateLimitStatus {
    windowMs: Int!
    max: Int!
    current: Int!
    remaining: Int!
    resetTime: String!
  }

  # Root Types
  type Query {
    # Single entity queries
    thought(id: ID!): Thought
    thoughts(brainId: ID!, limit: Int = 50, offset: Int = 0): [Thought!]!
    note(id: ID!): Note
    
    # Search queries
    search(input: SearchInput!): SearchResult!
    fuzzySearch(query: String!, brainId: ID, limit: Int = 10): [Thought!]!
    
    # Graph queries
    thoughtHierarchy(thoughtId: ID!, depth: Int = 3): ThoughtHierarchy
    shortestPath(fromId: ID!, toId: ID!): [Thought!]!
    relatedThoughts(thoughtId: ID!, maxDistance: Int = 2, limit: Int = 20): [ThoughtConnection!]!
    
    # System queries
    health: HealthStatus!
    rateLimitStatus: RateLimitStatus!
    
    # Cache queries
    cacheStats: CacheStats!
  }

  type Mutation {
    # Thought operations
    createThought(input: CreateThoughtInput!): Thought!
    updateThought(id: ID!, input: UpdateThoughtInput!): Thought!
    deleteThought(id: ID!): Boolean!
    
    # Note operations
    createNote(thoughtId: ID!, content: String!, format: NoteFormat = MARKDOWN): Note!
    updateNote(id: ID!, content: String!): Note!
    deleteNote(id: ID!): Boolean!
    
    # Cache operations
    invalidateCache(thoughtId: ID): Boolean!
    refreshCache(thoughtId: ID!): Thought!
    cleanupExpiredCache: Boolean!
  }

  # Subscriptions for real-time updates (future enhancement)
  type Subscription {
    thoughtUpdated(thoughtId: ID!): Thought!
    cacheStatsUpdated: CacheStats!
  }
`;