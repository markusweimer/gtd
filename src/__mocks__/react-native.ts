/**
 * Mock for react-native module
 * Used by vitest to avoid parsing Flow syntax in react-native
 */

interface PlatformSelectOptions {
  ios?: unknown;
  android?: unknown;
  web?: unknown;
  default?: unknown;
}

export const Platform = {
  OS: 'ios' as const,
  select: <T>(options: PlatformSelectOptions): T => 
    (options.ios ?? options.default) as T,
};

export default {
  Platform,
};
