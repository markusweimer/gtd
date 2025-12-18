/**
 * GTD (Getting Things Done) Domain Types
 * Based on David Allen's GTD methodology
 */

/**
 * GTD Item Types following the methodology
 */
export enum GTDItemType {
  INBOX = 'inbox',
  NEXT_ACTION = 'next_action',
  PROJECT = 'project',
  WAITING_FOR = 'waiting_for',
  SOMEDAY_MAYBE = 'someday_maybe',
  REFERENCE = 'reference',
}

/**
 * GTD Contexts - where/how an action can be done
 * Examples: @home, @computer, @phone, @errands, @office
 */
export interface GTDContext {
  id: string;
  name: string; // e.g., "computer", "home", "calls"
  icon?: string; // Optional icon for UI
  createdAt: Date;
}

/**
 * GTD Project - an outcome requiring multiple actions
 */
export interface GTDProject {
  id: string;
  title: string;
  description?: string;
  nextActions: string[]; // IDs of next actions
  status: 'active' | 'on_hold' | 'completed';
  desiredOutcome?: string; // The vision for this project
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
  filePath: string; // Path to markdown file
}

/**
 * GTD Next Action - a concrete, physical action
 */
export interface GTDNextAction {
  id: string;
  title: string;
  description?: string;
  context: string; // Context ID (e.g., "@computer")
  projectId?: string; // Optional link to project
  estimatedMinutes?: number; // Time estimate
  energyLevel?: 'high' | 'medium' | 'low'; // Required energy
  status: 'active' | 'completed';
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
  filePath: string; // Path to markdown file
}

/**
 * GTD Waiting For - delegated items you're tracking
 */
export interface GTDWaitingFor {
  id: string;
  title: string;
  description?: string;
  person?: string; // Who you're waiting for
  createdAt: Date;
  updatedAt: Date;
  resolvedAt?: Date;
  filePath: string;
}

/**
 * GTD Someday/Maybe - future possibilities
 */
export interface GTDSomedayMaybe {
  id: string;
  title: string;
  description?: string;
  category?: string; // e.g., "travel", "learning", "hobbies"
  createdAt: Date;
  updatedAt: Date;
  filePath: string;
}

/**
 * GTD Reference Material - supporting information
 */
export interface GTDReference {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  filePath: string;
}

/**
 * GTD Inbox Item - uncategorized item awaiting processing
 */
export interface GTDInboxItem {
  id: string;
  content: string;
  createdAt: Date;
  filePath: string;
}

/**
 * Union type for all GTD items
 */
export type GTDItem =
  | GTDInboxItem
  | GTDNextAction
  | GTDProject
  | GTDWaitingFor
  | GTDSomedayMaybe
  | GTDReference;

/**
 * GTD List - a collection of items
 */
export interface GTDList {
  type: GTDItemType;
  items: GTDItem[];
  lastSync?: Date;
}

/**
 * GTD Weekly Review data
 */
export interface GTDWeeklyReview {
  id: string;
  date: Date;
  notes: string;
  completedProjects: string[];
  newProjects: string[];
  filePath: string;
}
