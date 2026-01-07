# GTD Mobile App Specification

## Overview

A React Native mobile application implementing the Getting Things Done (GTD) methodology. Built with Expo and React Navigation for cross-platform iOS/Android support with file-based routing.

## Technology Stack

- **Framework**: React Native 0.81+ with Expo 54
- **Language**: TypeScript 5.9 (strict mode, exactOptionalPropertyTypes)
- **Navigation**: Expo Router (file-based routing)
- **State Management**: React useState/useCallback hooks
- **Storage**: JSONL file via platform-specific backends
- **Styling**: React Native StyleSheet (inline styles)

## Architecture

```
app/                      # Expo Router pages
├── _layout.tsx          # Root layout (Stack navigator)
├── index.tsx            # Root redirect to tabs
└── (tabs)/              # Tab navigation group
    ├── _layout.tsx      # Tab navigator configuration
    ├── index.tsx        # Inbox screen
    ├── tasks.tsx        # Tasks screen (tree view)
    ├── contexts.tsx     # Contexts management screen
    └── more.tsx         # Settings and additional lists

src/                     # Application source code
├── components/          # Reusable UI components
├── services/            # Data access layer
├── types/               # TypeScript type definitions
└── constants/           # Application constants
```

## Navigation Structure

### Root Layout (`app/_layout.tsx`)
```typescript
export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}
```

### Tab Layout (`app/(tabs)/_layout.tsx`)
Four main tabs:
1. **Inbox** - Capture new items
2. **Tasks** - View all tasks in tree structure
3. **Contexts** - Manage GTD contexts
4. **More** - Additional lists and settings

## Screens

### 1. Inbox Screen (`app/(tabs)/index.tsx`)

**Purpose**: GTD capture - quick entry point for new items.

**Features**:
- Multi-line text input for capturing thoughts
- Submit button with loading state
- List of inbox items with title and description preview
- Empty state message when inbox is clear

**State**:
```typescript
const [inboxText, setInboxText] = useState('');
const [inboxItems, setInboxItems] = useState<GTDTask[]>([]);
const [isLoading, setIsLoading] = useState(false);
```

**Key Functions**:
- `initializeAndLoadInbox()` - Initialize DB and load items
- `loadInboxItems()` - Fetch inbox items from storage
- `handleAddToInbox()` - Add new item and refresh list

**Lifecycle**: Uses `useFocusEffect` to refresh data when screen gains focus.

### 2. Tasks Screen (`app/(tabs)/tasks.tsx`)

**Purpose**: View and manage all tasks in a hierarchical tree structure.

**Features**:
- Horizontal scrolling view filter bar
- Custom views with task counts
- Hierarchical task tree with expand/collapse
- Drag-and-drop reparenting (long-press to start)
- Task completion toggle
- Quick add child task
- View creation and editing

**State**:
```typescript
const [tasks, setTasks] = useState<GTDTask[]>([]);
const [views, setViews] = useState<GTDView[]>([]);
const [selectedViewId, setSelectedViewId] = useState<ViewId>(DEFAULT_VIEW_ALL);
const [selectedTask, setSelectedTask] = useState<GTDTask | null>(null);
const [viewToEdit, setViewToEdit] = useState<GTDView | null>(null);
const [showEditModal, setShowEditModal] = useState(false);
const [showAddChildModal, setShowAddChildModal] = useState(false);
const [showViewEditModal, setShowViewEditModal] = useState(false);
const [draggedTask, setDraggedTask] = useState<GTDTask | null>(null);
```

**Task Reparenting Flow**:
1. Long-press task to start drag
2. Display banner with instructions
3. Tap target task to reparent
4. Validate no circular references
5. Update task parentId and refresh

### 3. Contexts Screen (`app/(tabs)/contexts.tsx`)

**Purpose**: Manage GTD contexts (e.g., @home, @computer, @errands).

**Features**:
- List all contexts (both defined and ad-hoc)
- Visual distinction for ad-hoc contexts (from tasks)
- Add new context modal
- Edit existing context
- Delete context (with in-use protection)
- Icon customization

**Context Types**:
- **Defined**: Explicitly created contexts stored in database
- **Ad-hoc**: Contexts referenced in tasks but not formally defined

**Modal Fields**:
- Context ID (must start with `@`)
- Display name
- Icon (emoji)

### 4. More Screen (`app/(tabs)/more.tsx`)

**Purpose**: Additional GTD lists, settings, and data management.

**Features**:
- Placeholder links for Waiting For, Someday/Maybe, Reference, Weekly Review
- Settings placeholder
- **Export Database**: Download/share JSONL backup
- Database location display

**Export Flow**:
- **Web**: Creates Blob, triggers download via anchor element
- **Native**: Writes to cache directory, uses `expo-sharing`

## Components

### TaskEditModal (`src/components/TaskEditModal.tsx`)

**Purpose**: Full-featured task editing interface.

**Props**:
```typescript
interface TaskEditModalProps {
  visible: boolean;
  task: GTDTask | null;
  onClose: () => void;
  onTaskUpdated: () => void;
}
```

**Fields**:
- Title (required)
- Description (optional)
- Contexts (comma-separated)
- Tags (comma-separated)
- Status (ACTIVE, COMPLETED, ON_HOLD, CANCELLED)

**Actions**:
- Save changes
- Delete task (with confirmation)
- Cancel

### TaskTreeView (`src/components/TaskTreeView.tsx`)

**Purpose**: Hierarchical tree display of tasks with collapse/expand.

**Props**:
```typescript
interface TaskTreeViewProps {
  tasks: GTDTask[];
  onTaskPress: (task: GTDTask) => void;
  onTaskLongPress: (task: GTDTask) => void;
  onAddChildPress: (task: GTDTask) => void;
  onTaskComplete: (task: GTDTask) => void;
  draggedTask: GTDTask | null;
  onDropOnTask: (task: GTDTask) => void;
  filter?: 'all' | 'projects' | 'actions';
}
```

**Tree Building Algorithm**:
1. Find root tasks (no parent or parent not in list)
2. Recursively build nodes with level tracking
3. Mark nodes as expandable if they have children
4. Track expanded state per task ID
5. Apply filter (all, projects, actions)

**Node Display**:
- Indentation based on tree level (24px per level)
- Expand/collapse icon for projects
- Checkbox for completion toggle
- Project/action indicators
- Context badges
- Add child button

### AddChildTaskModal (`src/components/AddChildTaskModal.tsx`)

**Purpose**: Quick creation of subtasks under a parent task.

**Fields**:
- Title
- Description (optional)

### ViewEditModal (`src/components/ViewEditModal.tsx`)

**Purpose**: Create and edit custom task views (filters).

**Fields**:
- View name
- Status filter (multi-select)
- Context filter
- Has children filter (projects vs actions)

## Services

### jsonlStorage.ts (Facade)

**Purpose**: Backward compatibility layer delegating to GTDRepository.

**Pattern**: Singleton repository instance with lazy initialization.

**API** (all async):
```typescript
// Initialization
getDatabasePath(): string
initializeGTDFolders(): Promise<void>
loadDatabase(): Promise<GTDDatabase>

// Tasks
saveTask(task: GTDTask): Promise<void>
deleteTask(taskId: TaskId): Promise<void>
createTask(title: string, options?: CreateTaskOptions): Promise<GTDTask>
updateTask(task: GTDTask): Promise<void>
getAllTasks(): Promise<GTDTask[]>
getInboxItems(): Promise<GTDTask[]>
addToInbox(title: string): Promise<GTDTask>

// Contexts
saveContext(context: GTDContext): Promise<void>
createContext(id: ContextId, name: string, icon?: string): Promise<GTDContext>
getAllContexts(): Promise<GTDContext[]>
getDefinedContextIds(): Promise<Set<ContextId>>
deleteContext(contextId: ContextId): Promise<void>

// Views
getView(viewId: ViewId): Promise<GTDView | undefined>
getAllViews(): Promise<GTDView[]>
createView(view: Omit<GTDView, 'id'>): Promise<GTDView>
updateView(view: GTDView): Promise<void>
deleteView(viewId: ViewId): Promise<void>

// Data Management
exportDatabase(): Promise<string>
getDatabaseStats(): Promise<{ tasks: number; contexts: number }>
```

### GTDRepository.ts

**Purpose**: Main data access implementation with platform-specific storage.

**Features**:
- Auto-creates context entries for ad-hoc contexts
- Maintains default views
- Handles entity ID generation
- JSONL append-only operations

### Storage Backends

**Interface** (`IStorageBackend`):
```typescript
interface IStorageBackend {
  exists(path: string): Promise<boolean>;
  readFile(path: string): Promise<string>;
  appendFile(path: string, data: string): Promise<void>;
  writeFile(path: string, data: string): Promise<void>;
  ensureDirectory(path: string): Promise<void>;
}
```

**Implementations**:
- **NativeStorageBackend**: Uses `expo-file-system` for iOS/Android
- **WebStorageBackend**: Uses localStorage for web (with 5MB limit consideration)

## Data Model

See `@gtd/shared` package spec for complete type definitions.

**Key Types**:
- `GTDTask` - Hierarchical task with status, contexts, tags
- `GTDContext` - Context definition with icon
- `GTDView` - Saved filter configuration

**Special Constants**:
- `INBOX_PARENT_ID = '__INBOX__'` - Parent ID for inbox items

## Styling Conventions

- iOS-style blue accent color (`#007AFF`)
- Light gray background (`#f5f5f5`)
- White card backgrounds
- Consistent spacing (8, 16, 24px)
- 17px standard font size
- 32px emoji icons

## Error Handling

- Alert.alert for user-facing errors
- console.error for debug logging
- Loading states for async operations
- Disabled buttons during operations

## Performance Considerations

- useMemo for expensive computations (task maps, filtered lists)
- useCallback for stable callbacks
- FlatList for virtualized scrolling
- Efficient tree building with Map lookups

## Testing

- Vitest for unit tests
- React Native Testing Library for components
- Mock implementations for expo-file-system
- 60+ tests with DOM environment configuration
