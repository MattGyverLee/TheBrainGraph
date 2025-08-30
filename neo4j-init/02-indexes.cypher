// Create full-text search indexes for content search
CREATE FULLTEXT INDEX thoughtSearch IF NOT EXISTS
FOR (t:Thought) ON EACH [t.name, t.label];

CREATE FULLTEXT INDEX noteContentSearch IF NOT EXISTS  
FOR (n:Note) ON EACH [n.content];

CREATE FULLTEXT INDEX thoughtTagSearch IF NOT EXISTS
FOR (t:Thought) ON EACH [t.tags];

// Create composite indexes for performance
CREATE INDEX thought_name_brain IF NOT EXISTS FOR (t:Thought) ON (t.name, t.brainId);
CREATE INDEX thought_type_brain IF NOT EXISTS FOR (t:Thought) ON (t.isType, t.brainId);