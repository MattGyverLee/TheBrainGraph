// Custom procedures for common operations
CALL apoc.custom.asFunction(
  'thebrain.isStale',
  'RETURN $cached_at < datetime() - duration({milliseconds: $ttl})',
  'BOOLEAN',
  [['cached_at', 'DATETIME'], ['ttl', 'INTEGER']],
  false,
  'Check if a cached node is stale based on TTL'
);

CALL apoc.custom.asProcedure(
  'thebrain.cleanup.expired',
  'MATCH (n) WHERE n.cached_at < datetime() - duration({hours: 24}) DETACH DELETE n',
  'VOID',
  [],
  'Clean up nodes cached more than 24 hours ago'
);

CALL apoc.custom.asProcedure(
  'thebrain.stats.cache',
  'MATCH (t:Thought) RETURN count(*) as totalThoughts, 
   count(CASE WHEN t.cached_at > datetime() - duration({minutes: 60}) THEN 1 END) as recentlyCached,
   max(t.cached_at) as lastCached',
  'READ',
  [],
  'Get cache statistics'
);