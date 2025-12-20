/**
 * Storage constants and configuration
 */

/**
 * GTD folder structure in the file system
 * Inbox items are now tasks with a special parent ID, stored in the tasks folder
 */
export const GTD_FOLDERS = {
  ROOT: 'gtd',
  TASKS: 'gtd/tasks', // All tasks including inbox items (hierarchy stored in metadata)
  REFERENCE: 'gtd/reference',
  REVIEWS: 'gtd/reviews',
} as const;

/**
 * Default contexts for GTD next actions
 */
export const DEFAULT_CONTEXTS = [
  { id: 'computer', name: 'Computer', icon: '💻' },
  { id: 'phone', name: 'Phone', icon: '📱' },
  { id: 'home', name: 'Home', icon: '🏠' },
  { id: 'office', name: 'Office', icon: '🏢' },
  { id: 'errands', name: 'Errands', icon: '🚗' },
  { id: 'anywhere', name: 'Anywhere', icon: '🌍' },
  { id: 'online', name: 'Online', icon: '🌐' },
  { id: 'reading', name: 'Reading', icon: '📚' },
] as const;

/**
 * File naming conventions
 */
export const FILE_EXTENSIONS = {
  MARKDOWN: '.md',
} as const;
