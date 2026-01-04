/**
 * Platform-agnostic storage backend interface
 * Implementations exist for web (localStorage) and native (file system)
 */
export interface IStorageBackend {
  /**
   * Read the entire database content as a string
   */
  read(): Promise<string>;

  /**
   * Write the entire database content
   */
  write(content: string): Promise<void>;

  /**
   * Get the size of the database in bytes
   */
  getSize(): Promise<number>;

  /**
   * Initialize the storage (create folders, check permissions, etc.)
   */
  initialize(): Promise<void>;

  /**
   * Get a human-readable path/identifier for the storage location
   */
  getLocation(): string;
}
