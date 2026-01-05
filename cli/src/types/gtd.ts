/**
 * GTD Domain Types for CLI
 * 
 * Re-exports all types and utilities from the shared package.
 * This file provides backwards compatibility for CLI modules
 * that were importing from './types/gtd.js'.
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
