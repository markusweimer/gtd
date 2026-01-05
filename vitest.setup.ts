/**
 * Vitest setup file - runs before all tests
 */
import { vi } from 'vitest';

interface PlatformSelectOptions {
  ios?: unknown;
  android?: unknown;
  default?: unknown;
}

// Hoist mocks to ensure they're applied before any imports
vi.mock('react-native', async () => {
  return {
    Platform: {
      OS: 'ios', // Test as native platform
      select: (options: PlatformSelectOptions) => options.ios || options.default,
    },
  };
});

vi.mock('expo-file-system/legacy', async () => {
  return {
    documentDirectory: '/mock/documents/',
    getInfoAsync: vi.fn(),
    makeDirectoryAsync: vi.fn(),
    writeAsStringAsync: vi.fn(),
    readAsStringAsync: vi.fn(),
    deleteAsync: vi.fn(),
  };
});
