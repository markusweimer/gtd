import { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { getAllTasks, updateTask, getAllViews } from '../../src/services/jsonlStorage';
import type { GTDTask, GTDView, TaskId, ViewId } from '../../src/types/gtd';
import { TaskStatus, DEFAULT_VIEW_ALL, taskMatchesFilter } from '../../src/types/gtd';
import TaskEditModal from '../../src/components/TaskEditModal';
import AddChildTaskModal from '../../src/components/AddChildTaskModal';
import TaskTreeView from '../../src/components/TaskTreeView';

/**
 * Tasks Screen
 * Shows all tasks in a hierarchical tree view with collapse/expand capabilities
 */
export default function TasksScreen() {
  const [tasks, setTasks] = useState<GTDTask[]>([]);
  const [views, setViews] = useState<GTDView[]>([]);
  const [selectedViewId, setSelectedViewId] = useState<ViewId>(DEFAULT_VIEW_ALL);
  const [selectedTask, setSelectedTask] = useState<GTDTask | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddChildModal, setShowAddChildModal] = useState(false);
  const [draggedTask, setDraggedTask] = useState<GTDTask | null>(null);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, []),
  );

  const loadData = async () => {
    try {
      const [allTasks, allViews] = await Promise.all([
        getAllTasks(),
        getAllViews(),
      ]);
      setTasks(allTasks);
      setViews(allViews);
    } catch (error) {
      console.error('Failed to load data:', error);
    }
  };

  // Create a Map for efficient lookups
  const tasksMap = useMemo(() => {
    const map = new Map<TaskId, GTDTask>();
    tasks.forEach(task => map.set(task.id, task));
    return map;
  }, [tasks]);

  // Get the selected view
  const selectedView = useMemo(
    () => views.find(v => v.id === selectedViewId) || views[0],
    [views, selectedViewId],
  );

  // Filter tasks based on the selected view
  const filteredTasks = useMemo(() => {
    if (!selectedView) return tasks;
    return tasks.filter(task => taskMatchesFilter(task, selectedView.filter, tasksMap));
  }, [tasks, selectedView, tasksMap]);

  const handleTaskPress = (task: GTDTask) => {
    setSelectedTask(task);
    setShowEditModal(true);
  };

  const handleAddChildPress = (task: GTDTask) => {
    setSelectedTask(task);
    setShowAddChildModal(true);
  };

  const handleTaskLongPress = (task: GTDTask) => {
    // Start drag operation
    setDraggedTask(task);
    Alert.alert(
      'Reparent Task',
      `"${task.title}" is ready to be moved. Tap on another task to make it the parent, or tap Cancel.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => setDraggedTask(null),
        },
      ],
    );
  };

  const handleDropOnTask = async (targetTask: GTDTask) => {
    if (!draggedTask) return;

    if (draggedTask.id === targetTask.id) {
      Alert.alert('Error', 'Cannot make a task its own parent');
      setDraggedTask(null);
      return;
    }

    // Check for circular reference
    const targetIsDescendant = getDescendantIds(draggedTask, tasksMap).includes(
      targetTask.id,
    );
    if (targetIsDescendant) {
      Alert.alert(
        'Error',
        'Cannot move a task under one of its descendants (this would create a circular reference)',
      );
      setDraggedTask(null);
      return;
    }

    try {
      const updatedTask: GTDTask = {
        ...draggedTask,
        parentId: targetTask.id,
      };
      await updateTask(updatedTask);
      await loadData();
      Alert.alert(
        'Success',
        `"${draggedTask.title}" is now a subtask of "${targetTask.title}"`,
      );
      setDraggedTask(null);
    } catch (error) {
      console.error('Failed to reparent task:', error);
      Alert.alert('Error', 'Failed to reparent task');
    }
  };

  const handleTaskComplete = async (task: GTDTask) => {
    try {
      const updatedTask: GTDTask = {
        ...task,
        status:
          task.status === TaskStatus.COMPLETED
            ? TaskStatus.ACTIVE
            : TaskStatus.COMPLETED,
      };
      await updateTask(updatedTask);
      await loadData();
    } catch (error) {
      console.error('Failed to update task status:', error);
      Alert.alert('Error', 'Failed to update task status');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.filterContainer}>
        {views.map(view => {
          const viewTasks = tasks.filter(task =>
            taskMatchesFilter(task, view.filter, tasksMap),
          );
          return (
            <TouchableOpacity
              key={view.id}
              style={[
                styles.filterButton,
                selectedViewId === view.id && styles.filterButtonActive,
              ]}
              onPress={() => setSelectedViewId(view.id)}
            >
              <Text
                style={[
                  styles.filterButtonText,
                  selectedViewId === view.id && styles.filterButtonTextActive,
                ]}
              >
                {view.name} ({viewTasks.length})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {draggedTask && (
        <View style={styles.dragBanner}>
          <Text style={styles.dragBannerText}>
            Moving: &ldquo;{draggedTask.title}&rdquo; - Tap a task to make it the parent
          </Text>
        </View>
      )}

      <TaskTreeView
        tasks={filteredTasks}
        filter={selectedView?.filter.hasChildren === false ? 'actions' : 'all'}
        onTaskPress={handleTaskPress}
        onTaskLongPress={handleTaskLongPress}
        onAddChildPress={handleAddChildPress}
        onTaskComplete={handleTaskComplete}
        draggedTask={draggedTask}
        onDropOnTask={handleDropOnTask}
      />

      <TaskEditModal
        visible={showEditModal}
        task={selectedTask}
        onClose={() => {
          setShowEditModal(false);
          setSelectedTask(null);
        }}
        onTaskUpdated={loadData}
      />

      <AddChildTaskModal
        visible={showAddChildModal}
        parentTask={selectedTask}
        onClose={() => {
          setShowAddChildModal(false);
          setSelectedTask(null);
        }}
        onTaskAdded={loadData}
      />
    </View>
  );
}

// Helper function to get all descendant IDs
function getDescendantIds(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): TaskId[] {
  const descendants: TaskId[] = [];

  function collectDescendants(taskId: TaskId) {
    for (const [id, t] of allTasks.entries()) {
      if (t.parentId === taskId) {
        descendants.push(id);
        collectDescendants(id);
      }
    }
  }

  collectDescendants(task.id);
  return descendants;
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
  dragBanner: {
    backgroundColor: '#FFB800',
    padding: 12,
  },
  dragBannerText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
