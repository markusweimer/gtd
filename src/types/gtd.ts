/**
 * GTD (Getting Things Done) Domain Types
 * 
 * Re-exports all types and utilities from the shared package.
 * This file provides backwards compatibility for app modules
 * that were importing from './types/gtd'.
 */

export {
  // Type aliases
  type TaskId,
  type ContextId,
  type ViewId,
  
  // Enums
  TaskStatus,
  
  // Interfaces
  type GTDContext,
  type GTDTask,
  type TaskFilter,
  type GTDView,
  
  // Constants
  INBOX_PARENT_ID,
  DEFAULT_VIEWS,
  DEFAULT_VIEW_ALL,
  DEFAULT_VIEW_PROJECTS,
  DEFAULT_VIEW_ACTIONS,
  
  // Helper functions
  isInboxItem,
  isProject,
  isActionable,
  isNextAction,
  getChildIds,
  getAncestorIds,
  getDescendantIds,
  taskMatchesFilter,
} from '@gtd/shared';
