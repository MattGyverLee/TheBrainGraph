import { Note, NoteFormat } from '../../models/types';
import cacheService from '../../services/cache';
import theBrainApi from '../../services/thebrain-api';
import logger from '../../config/logging';

export const noteResolvers = {
  Query: {
    note: async (_: any, { id }: { id: string }): Promise<Note | null> => {
      try {
        // For now, we'll need to search through cached notes
        // In a more sophisticated implementation, we might cache notes by ID
        const result = await cacheService['database'].executeQuery(`
          MATCH (n:Note {id: $id})
          WHERE n.cached_at > datetime() - duration({milliseconds: $ttl})
          RETURN n
        `, { 
          id, 
          ttl: 1800000 // 30 minutes
        });

        if (result.records.length > 0) {
          return cacheService['nodeToNote'](result.records[0].get('n'));
        }

        return null;
      } catch (error) {
        logger.error('Failed to get note:', error);
        return null;
      }
    },
  },

  Mutation: {
    createNote: async (_: any, { thoughtId, content, format }: { thoughtId: string; content: string; format: NoteFormat }): Promise<Note> => {
      try {
        const newNote = await theBrainApi.createNote(thoughtId, content, format);
        
        // Update cache with the new note
        const notes = await theBrainApi.getNotes(thoughtId);
        await cacheService.cacheNotes(thoughtId, notes);
        
        return {
          ...newNote,
          format: format || NoteFormat.MARKDOWN,
          cached_at: new Date().toISOString(),
        };
      } catch (error) {
        logger.error('Failed to create note:', error);
        throw new Error('Failed to create note');
      }
    },

    updateNote: async (_: any, { id, content }: { id: string; content: string }): Promise<Note> => {
      try {
        const updatedNote = await theBrainApi.updateNote(id, content);
        
        // Invalidate cache for the parent thought's notes
        // We would need to know the thoughtId to do this properly
        // For now, we'll just return the updated note
        
        return {
          ...updatedNote,
          cached_at: new Date().toISOString(),
        };
      } catch (error) {
        logger.error('Failed to update note:', error);
        throw new Error(`Failed to update note: ${id}`);
      }
    },

    deleteNote: async (_: any, { id }: { id: string }): Promise<boolean> => {
      try {
        const success = await theBrainApi.deleteNote(id);
        
        if (success) {
          // Remove from cache
          await cacheService['database'].executeQuery(`
            MATCH (n:Note {id: $id})
            DETACH DELETE n
          `, { id });
        }
        
        return success;
      } catch (error) {
        logger.error('Failed to delete note:', error);
        throw new Error(`Failed to delete note: ${id}`);
      }
    },
  },

  // Field resolvers for Note type
  Note: {
    thought: async (parent: Note) => {
      try {
        return await cacheService.getOrFetchThought(parent.thoughtId);
      } catch (error) {
        logger.error(`Failed to get thought for note ${parent.id}:`, error);
        return null;
      }
    },

    format: (parent: Note): NoteFormat => {
      // Ensure we return a valid enum value
      switch (parent.format?.toLowerCase()) {
        case 'html':
          return NoteFormat.HTML;
        case 'plain_text':
        case 'text':
          return NoteFormat.PLAIN_TEXT;
        default:
          return NoteFormat.MARKDOWN;
      }
    },
  },
};