/**
 * Mock expo-file-system for tests
 */
import { vi } from 'vitest';

export const documentDirectory = '/mock/documents/';
export const getInfoAsync = vi.fn();
export const makeDirectoryAsync = vi.fn();
export const writeAsStringAsync = vi.fn();
export const readAsStringAsync = vi.fn();
export const deleteAsync = vi.fn();
