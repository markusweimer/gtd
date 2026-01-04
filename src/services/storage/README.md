# Storage Backend Architecture

This directory contains the platform-agnostic storage layer for the GTD app, following the **Strategy Pattern** with **Dependency Injection**.

## Pattern Overview

The storage layer uses interface-based polymorphism to handle platform differences (similar to Java/C# patterns):

```
IStorageBackend (interface)
    ├── WebStorageBackend (implements IStorageBackend using localStorage)
    └── NativeStorageBackend (implements IStorageBackend using expo-file-system)
```

## Files

- **IStorageBackend.ts** - Interface defining the storage contract
- **WebStorageBackend.ts** - Implementation for web browsers (uses localStorage)
- **NativeStorageBackend.ts** - Implementation for iOS/Android (uses file system)
- **StorageBackendFactory.ts** - Factory to create the appropriate backend based on platform

## Benefits of This Approach

1. **Separation of Concerns**: Storage implementation details are isolated from business logic
2. **Testability**: Easy to mock the IStorageBackend interface in tests
3. **Extensibility**: Adding new storage backends (e.g., SQLite, IndexedDB) is straightforward
4. **Type Safety**: TypeScript enforces that all implementations satisfy the contract
5. **Familiar Pattern**: Follows OOP principles common in Java/C# codebases

## Usage Example

```typescript
import { createStorageBackend } from './storage/StorageBackendFactory';

// Factory automatically selects the right implementation based on platform
const backend = createStorageBackend();

// Use the interface - works the same on all platforms
await backend.initialize();
const data = await backend.read();
await backend.write(data);
```

## Adding a New Storage Backend

1. Create a new class that implements `IStorageBackend`
2. Implement all required methods: `read()`, `write()`, `getSize()`, `initialize()`, `getLocation()`
3. Update `StorageBackendFactory` to include your new backend
4. Add tests for your implementation

## Dependency Injection

The `jsonlStorage.ts` service uses dependency injection via the factory pattern:

```typescript
// Singleton storage backend instance
let storageBackend: IStorageBackend | null = null;

function getStorageBackend(): IStorageBackend {
  if (!storageBackend) {
    storageBackend = createStorageBackend(); // Factory injection
  }
  return storageBackend;
}
```

This allows for easy testing by injecting mock implementations when needed.
