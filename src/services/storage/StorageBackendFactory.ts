/**
 * Factory for creating platform-specific storage backends
 */
import { Platform } from 'react-native';
import type { IStorageBackend } from './IStorageBackend';
import { WebStorageBackend } from './WebStorageBackend';
import { NativeStorageBackend } from './NativeStorageBackend';

/**
 * Create the appropriate storage backend for the current platform
 */
export function createStorageBackend(): IStorageBackend {
  if (Platform.OS === 'web') {
    return new WebStorageBackend();
  } else {
    return new NativeStorageBackend();
  }
}
