// Create unique constraints for core entities
CREATE CONSTRAINT thought_id IF NOT EXISTS ON (t:Thought) ASSERT t.id IS UNIQUE;
CREATE CONSTRAINT note_id IF NOT EXISTS ON (n:Note) ASSERT n.id IS UNIQUE;
CREATE CONSTRAINT attachment_id IF NOT EXISTS ON (a:Attachment) ASSERT a.id IS UNIQUE;

// Create indexes for common queries
CREATE INDEX thought_brain_id IF NOT EXISTS FOR (t:Thought) ON (t.brainId);
CREATE INDEX thought_modification_date IF NOT EXISTS FOR (t:Thought) ON (t.modificationDateTime);
CREATE INDEX thought_cached_at IF NOT EXISTS FOR (t:Thought) ON (t.cached_at);
CREATE INDEX note_thought_id IF NOT EXISTS FOR (n:Note) ON (n.thoughtId);
CREATE INDEX attachment_thought_id IF NOT EXISTS FOR (a:Attachment) ON (a.thoughtId);