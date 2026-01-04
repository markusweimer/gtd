/**
 * Storage constants and configuration
 */

/**
 * GTD folder structure in the file system
 * Using JSON Lines format for data storage
 */
export const GTD_FOLDERS = {
  ROOT: 'gtd',
  REFERENCE: 'gtd/reference',
  REVIEWS: 'gtd/reviews',
} as const;

/**
 * GTD database file (JSON Lines format)
 */
export const GTD_DATABASE = {
  PATH: 'gtd/gtd.jsonl',
  TEMP_PATH: 'gtd/gtd.jsonl.tmp',
  BACKUP_PREFIX: 'gtd/backups/gtd-',
} as const;

/**
 * Compaction threshold - compact when file exceeds this size
 */
export const COMPACTION_THRESHOLD_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Default contexts for GTD next actions
 */
export const DEFAULT_CONTEXTS = [
  { id: '@computer', name: 'Computer', icon: '💻' },
  { id: '@phone', name: 'Phone', icon: '📱' },
  { id: '@home', name: 'Home', icon: '🏠' },
  { id: '@office', name: 'Office', icon: '🏢' },
  { id: '@errands', name: 'Errands', icon: '🚗' },
  { id: '@anywhere', name: 'Anywhere', icon: '🌍' },
  { id: '@online', name: 'Online', icon: '🌐' },
  { id: '@reading', name: 'Reading', icon: '📚' },
] as const;

/**
 * File naming conventions
 */
export const FILE_EXTENSIONS = {
  JSONL: '.jsonl',
  MARKDOWN: '.md',
} as const;
