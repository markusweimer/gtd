import { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { readAllTasks } from '../../src/services/fileStorage';
import type { GTDTask, TaskId } from '../../src/types/gtd';
import { isProject, isNextAction, getChildIds } from '../../src/types/gtd';

/**
 * Tasks Screen
 * Shows all tasks in a hierarchical view
 */
export default function TasksScreen() {
  const [tasks, setTasks] = useState<GTDTask[]>([]);
  const [filter, setFilter] = useState<'all' | 'projects' | 'actions'>('all');

  useFocusEffect(
    useCallback(() => {
      loadTasks();
    }, []),
  );

  const loadTasks = async () => {
    try {
      const allTasks = await readAllTasks();
      setTasks(allTasks);
    } catch (error) {
      console.error('Failed to load tasks:', error);
    }
  };

  // Create a Map for efficient lookups
  const tasksMap = useMemo(() => {
    const map = new Map<TaskId, GTDTask>();
    tasks.forEach(task => map.set(task.id, task));
    return map;
  }, [tasks]);

  const filteredTasks = tasks.filter(task => {
    if (filter === 'projects') return isProject(task, tasksMap);
    if (filter === 'actions') return isNextAction(task, tasksMap);
    return true;
  });

  const renderTask = ({ item }: { item: GTDTask }) => {
    const taskIsProject = isProject(item, tasksMap);
    const taskIsAction = isNextAction(item, tasksMap);

    return (
      <TouchableOpacity style={styles.taskItem}>
        <View style={styles.taskHeader}>
          <Text style={styles.taskTitle}>
            {taskIsProject && '📁 '}
            {taskIsAction && '✓ '}
            {item.title}
          </Text>
          {item.contexts.length > 0 && (
            <View style={styles.contextBadge}>
              <Text style={styles.contextText}>
                {item.contexts.join(', ')}
              </Text>
            </View>
          )}
        </View>
        {item.description && (
          <Text style={styles.taskDescription} numberOfLines={2}>
            {item.description}
          </Text>
        )}
        {taskIsProject && (
          <Text style={styles.taskMeta}>
            {getChildIds(item, tasksMap).length} subtask
            {getChildIds(item, tasksMap).length !== 1 ? 's' : ''}
          </Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.filterContainer}>
        <TouchableOpacity
          style={[styles.filterButton, filter === 'all' && styles.filterButtonActive]}
          onPress={() => setFilter('all')}
        >
          <Text
            style={[
              styles.filterButtonText,
              filter === 'all' && styles.filterButtonTextActive,
            ]}
          >
            All ({tasks.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.filterButton,
            filter === 'projects' && styles.filterButtonActive,
          ]}
          onPress={() => setFilter('projects')}
        >
          <Text
            style={[
              styles.filterButtonText,
              filter === 'projects' && styles.filterButtonTextActive,
            ]}
          >
            Projects ({tasks.filter(t => isProject(t, tasksMap)).length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.filterButton,
            filter === 'actions' && styles.filterButtonActive,
          ]}
          onPress={() => setFilter('actions')}
        >
          <Text
            style={[
              styles.filterButtonText,
              filter === 'actions' && styles.filterButtonTextActive,
            ]}
          >
            Actions ({tasks.filter(t => isNextAction(t, tasksMap)).length})
          </Text>
        </TouchableOpacity>
      </View>

      {filteredTasks.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>
            {filter === 'all' && 'No tasks yet.\nProcess your inbox items to create tasks.'}
            {filter === 'projects' && 'No projects.\nTasks with subtasks are projects.'}
            {filter === 'actions' && 'No actions.\nAdd contexts to tasks to make them actionable.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredTasks}
          keyExtractor={item => item.id}
          renderItem={renderTask}
          contentContainerStyle={styles.listContent}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  filterContainer: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    gap: 8,
  },
  filterButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: 'white',
    alignItems: 'center',
  },
  filterButtonActive: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  filterButtonTextActive: {
    color: 'white',
  },
  listContent: {
    padding: 16,
  },
  taskItem: {
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
  },
  taskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  taskTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#333',
    flex: 1,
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
