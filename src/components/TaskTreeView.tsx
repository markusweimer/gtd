import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import type { GTDTask, TaskId } from '../types/gtd';
import { isProject, isActionable, getChildIds, TaskStatus } from '../types/gtd';

interface TaskTreeNode {
  task: GTDTask;
  level: number;
  hasChildren: boolean;
  isExpanded: boolean;
}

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

/**
 * Hierarchical tree view for tasks with collapsible nodes
 */
export default function TaskTreeView({
  tasks,
  onTaskPress,
  onTaskLongPress,
  onAddChildPress,
  onTaskComplete,
  draggedTask,
  onDropOnTask,
  filter = 'all',
}: TaskTreeViewProps) {
  const [expandedNodes, setExpandedNodes] = useState<Set<TaskId>>(new Set());

  // Create a Map for efficient lookups
  const tasksMap = useMemo(() => {
    const map = new Map<TaskId, GTDTask>();
    tasks.forEach(task => map.set(task.id, task));
    return map;
  }, [tasks]);

  // Get parent task title for display
  const getParentTitle = (task: GTDTask): string | null => {
    if (!task.parentId) return null;
    const parent = tasksMap.get(task.parentId);
    return parent ? parent.title : null;
  };

  // Build tree structure
  const treeNodes = useMemo(() => {
    const nodes: TaskTreeNode[] = [];

    // For actions filter, show flat list with no indentation
    if (filter === 'actions') {
      tasks.forEach(task => {
        if (isActionable(task, tasksMap)) {
          nodes.push({
            task,
            level: 0, // No indentation for actions
            hasChildren: false, // Actions by definition have no children
            isExpanded: false,
          });
        }
      });
      return nodes;
    }

    // Find root tasks (tasks with no parent or parent not in the list)
    const rootTasks = tasks.filter(
      task => !task.parentId || !tasksMap.has(task.parentId),
    );

    // Recursively build tree
    const buildTree = (task: GTDTask, level: number) => {
      const hasChildren = isProject(task, tasksMap);
      const isExpanded = expandedNodes.has(task.id);

      // Apply filter
      const taskIsProject = isProject(task, tasksMap);

      let includeTask = true;
      if (filter === 'projects') includeTask = taskIsProject;

      if (includeTask) {
        nodes.push({
          task,
          level,
          hasChildren,
          isExpanded,
        });
      }

      // Add children if expanded (or if filtering)
      if ((isExpanded || filter !== 'all') && hasChildren) {
        const childIds = getChildIds(task, tasksMap);
        childIds.forEach(childId => {
          const child = tasksMap.get(childId);
          if (child) {
            buildTree(child, level + 1);
          }
        });
      }
    };

    rootTasks.forEach(task => buildTree(task, 0));

    return nodes;
  }, [tasks, tasksMap, expandedNodes, filter]);

  const toggleExpand = (taskId: TaskId) => {
    setExpandedNodes(prev => {
      const newSet = new Set(prev);
      if (newSet.has(taskId)) {
        newSet.delete(taskId);
      } else {
        newSet.add(taskId);
      }
      return newSet;
    });
  };

  const renderTreeNode = ({ item }: { item: TaskTreeNode }) => {
    const { task, level, hasChildren, isExpanded } = item;
    const isDragging = draggedTask?.id === task.id;
    const canDrop = draggedTask && draggedTask.id !== task.id;
    const taskIsProject = isProject(task, tasksMap);
    const taskIsAction = isActionable(task, tasksMap);
    const parentTitle = filter === 'actions' ? getParentTitle(task) : null;
    const isCompleted = task.status === TaskStatus.COMPLETED;

    return (
      <View style={styles.nodeContainer}>
        <TouchableOpacity
          style={[
            styles.taskItem,
            { marginLeft: level * 24 },
            isDragging && styles.taskItemDragging,
            canDrop && styles.taskItemDropTarget,
            isCompleted && styles.taskItemCompleted,
          ]}
          onPress={() => {
            if (canDrop) {
              onDropOnTask(task);
            } else if (!draggedTask) {
              onTaskPress(task);
            }
          }}
          onLongPress={() => onTaskLongPress(task)}
          delayLongPress={500}
        >
          <View style={styles.taskContent}>
            <TouchableOpacity
              style={styles.checkbox}
              onPress={e => {
                e.stopPropagation();
                onTaskComplete(task);
              }}
            >
              <View
                style={[
                  styles.checkboxInner,
                  isCompleted && styles.checkboxChecked,
                ]}
              >
                {isCompleted && <Text style={styles.checkmark}>✓</Text>}
              </View>
            </TouchableOpacity>

            {hasChildren && filter !== 'actions' && (
              <TouchableOpacity
                style={styles.expandButton}
                onPress={e => {
                  e.stopPropagation();
                  toggleExpand(task.id);
                }}
              >
                <Text style={styles.expandIcon}>
                  {isExpanded ? '▼' : '▶'}
                </Text>
              </TouchableOpacity>
            )}

            <View style={styles.taskInfo}>
              <View style={styles.taskHeader}>
                <View style={styles.taskTitleContainer}>
                  <Text style={styles.taskTitle}>{task.title}</Text>
                  {parentTitle && (
                    <Text style={styles.parentTitle}>({parentTitle})</Text>
                  )}
                </View>
                {task.contexts.length > 0 && (
                  <View style={styles.contextBadge}>
                    <Text style={styles.contextText}>
                      {task.contexts.join(', ')}
                    </Text>
                  </View>
                )}
              </View>

              {task.description && (
                <Text style={styles.taskDescription} numberOfLines={2}>
                  {task.description}
                </Text>
              )}

              {taskIsProject && filter !== 'actions' && (
                <Text style={styles.taskMeta}>
                  {getChildIds(task, tasksMap).length} subtask
                  {getChildIds(task, tasksMap).length !== 1 ? 's' : ''}
                </Text>
              )}

              {!draggedTask && (
                <View style={styles.taskActions}>
                  <TouchableOpacity
                    style={styles.actionButton}
                    onPress={e => {
                      e.stopPropagation();
                      onAddChildPress(task);
                    }}
                  >
                    <Text style={styles.actionButtonText}>+ Add Subtask</Text>
                  </TouchableOpacity>
                </View>
              )}

              {canDrop && (
                <View style={styles.dropHint}>
                  <Text style={styles.dropHintText}>
                    Tap to make this the parent
                  </Text>
                </View>
              )}
            </View>
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  if (treeNodes.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyStateText}>
          {filter === 'all' &&
            'No tasks yet.\nProcess your inbox items to create tasks.'}
          {filter === 'projects' &&
            'No projects.\nTasks with subtasks are projects.'}
          {filter === 'actions' &&
            'No actionable tasks.\nTasks without children are executable actions.'}
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      data={treeNodes}
      keyExtractor={item => `${item.task.id}-${item.level}`}
      renderItem={renderTreeNode}
      contentContainerStyle={styles.listContent}
    />
  );
}

const styles = StyleSheet.create({
  listContent: {
    padding: 16,
  },
  nodeContainer: {
    marginBottom: 8,
  },
  taskItem: {
    backgroundColor: 'white',
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
  },
  taskItemDragging: {
    opacity: 0.5,
    borderLeftColor: '#FFB800',
  },
  taskItemDropTarget: {
    borderWidth: 2,
    borderColor: '#34C759',
    borderStyle: 'dashed',
  },
  taskItemCompleted: {
    opacity: 0.6,
    backgroundColor: '#f9f9f9',
  },
  taskContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  checkbox: {
    padding: 16,
    paddingRight: 8,
    justifyContent: 'center',
  },
  checkboxInner: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#007AFF',
    backgroundColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  checkmark: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  expandButton: {
    padding: 16,
    paddingRight: 8,
    paddingLeft: 0,
    justifyContent: 'center',
  },
  expandIcon: {
    fontSize: 12,
    color: '#666',
    width: 16,
    textAlign: 'center',
  },
  taskInfo: {
    flex: 1,
    padding: 16,
    paddingLeft: 0,
  },
  taskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  taskTitleContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 6,
  },
  taskTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#333',
  },
  parentTitle: {
    fontSize: 15,
    fontWeight: '400',
    color: '#999',
    fontStyle: 'italic',
  },
  taskDescription: {
    fontSize: 15,
    color: '#666',
    lineHeight: 20,
    marginBottom: 8,
  },
  taskMeta: {
    fontSize: 13,
    color: '#999',
    marginBottom: 8,
  },
  contextBadge: {
    backgroundColor: '#007AFF20',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    marginLeft: 8,
  },
  contextText: {
    fontSize: 12,
    color: '#007AFF',
    fontWeight: '600',
  },
  taskActions: {
    flexDirection: 'row',
    marginTop: 8,
    gap: 8,
  },
  actionButton: {
    backgroundColor: '#007AFF20',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  actionButtonText: {
    color: '#007AFF',
    fontSize: 13,
    fontWeight: '600',
  },
  dropHint: {
    backgroundColor: '#34C75920',
    padding: 8,
    borderRadius: 4,
    marginTop: 8,
  },
  dropHintText: {
    color: '#34C759',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyStateText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
    lineHeight: 24,
  },
});
