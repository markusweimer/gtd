import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import type { GTDTask, ContextId } from '../types/gtd';
import { TaskStatus } from '../types/gtd';
import { updateTask, deleteTask } from '../services/jsonlStorage';

interface TaskEditModalProps {
  visible: boolean;
  task: GTDTask | null;
  onClose: () => void;
  onTaskUpdated: () => void;
}

/**
 * Modal for editing task details
 * Supports editing title, description, contexts, tags, and status
 */
export default function TaskEditModal({
  visible,
  task,
  onClose,
  onTaskUpdated,
}: TaskEditModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contextsText, setContextsText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [status, setStatus] = useState<TaskStatus>(TaskStatus.ACTIVE);
  const [isSaving, setIsSaving] = useState(false);

  // Reset form when task changes
  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || '');
      setContextsText(task.contexts.join(', '));
      setTagsText(task.tags?.join(', ') || '');
      setStatus(task.status);
    }
  }, [task]);

  const handleSave = async () => {
    if (!task || !title.trim()) {
      Alert.alert('Error', 'Title is required');
      return;
    }

    setIsSaving(true);
    try {
      // Parse contexts and tags from comma-separated strings
      const contexts = contextsText
        .split(',')
        .map(c => c.trim())
        .filter(c => c.length > 0) as ContextId[];

      const tags = tagsText
        .split(',')
        .map(t => t.trim())
        .filter(t => t.length > 0);

      const updatedTask: GTDTask = {
        ...task,
        title: title.trim(),
        description: description.trim() || undefined,
        contexts,
        tags: tags.length > 0 ? tags : undefined,
        status,
      };

      await updateTask(updatedTask);
      onTaskUpdated();
      onClose();
    } catch (error) {
      console.error('Failed to update task:', error);
      Alert.alert('Error', 'Failed to update task');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    if (!task) return;

    Alert.alert(
      'Delete Task',
      'Are you sure you want to delete this task? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTask(task.id);
              onTaskUpdated();
              onClose();
            } catch (error) {
              console.error('Failed to delete task:', error);
              Alert.alert('Error', 'Failed to delete task');
            }
          },
        },
      ],
    );
  };

  const handleStatusChange = (newStatus: TaskStatus) => {
    setStatus(newStatus);
  };

  if (!task) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.cancelButton}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Edit Task</Text>
          <TouchableOpacity onPress={handleSave} disabled={isSaving}>
            <Text style={[styles.saveButton, isSaving && styles.buttonDisabled]}>
              {isSaving ? 'Saving...' : 'Save'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content}>
          <View style={styles.section}>
            <Text style={styles.label}>Title *</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Task title"
              placeholderTextColor="#999"
              autoFocus
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={description}
              onChangeText={setDescription}
              placeholder="Add details about this task..."
              placeholderTextColor="#999"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Contexts</Text>
            <Text style={styles.hint}>
              Comma-separated (e.g., @computer, @home)
            </Text>
            <TextInput
              style={styles.input}
              value={contextsText}
              onChangeText={setContextsText}
              placeholder="e.g., @computer, @home"
              placeholderTextColor="#bbb"
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Tags</Text>
            <Text style={styles.hint}>Comma-separated (e.g., urgent, work)</Text>
            <TextInput
              style={styles.input}
              value={tagsText}
              onChangeText={setTagsText}
              placeholder="e.g., urgent, work"
              placeholderTextColor="#bbb"
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Status</Text>
            <View style={styles.statusButtons}>
              <TouchableOpacity
                style={[
                  styles.statusButton,
                  status === TaskStatus.ACTIVE && styles.statusButtonActive,
                ]}
                onPress={() => handleStatusChange(TaskStatus.ACTIVE)}
              >
                <Text
                  style={[
                    styles.statusButtonText,
                    status === TaskStatus.ACTIVE && styles.statusButtonTextActive,
                  ]}
                >
                  Active
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.statusButton,
                  status === TaskStatus.COMPLETED && styles.statusButtonActive,
                ]}
                onPress={() => handleStatusChange(TaskStatus.COMPLETED)}
              >
                <Text
                  style={[
                    styles.statusButtonText,
                    status === TaskStatus.COMPLETED &&
                      styles.statusButtonTextActive,
                  ]}
                >
                  Completed
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.statusButton,
                  status === TaskStatus.ON_HOLD && styles.statusButtonActive,
                ]}
                onPress={() => handleStatusChange(TaskStatus.ON_HOLD)}
              >
                <Text
                  style={[
                    styles.statusButtonText,
                    status === TaskStatus.ON_HOLD && styles.statusButtonTextActive,
                  ]}
                >
                  On Hold
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.statusButton,
                  status === TaskStatus.CANCELLED && styles.statusButtonActive,
                ]}
                onPress={() => handleStatusChange(TaskStatus.CANCELLED)}
              >
                <Text
                  style={[
                    styles.statusButtonText,
                    status === TaskStatus.CANCELLED &&
                      styles.statusButtonTextActive,
                  ]}
                >
                  Cancelled
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.section}>
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={handleDelete}
            >
              <Text style={styles.deleteButtonText}>Delete Task</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  cancelButton: {
    fontSize: 16,
    color: '#007AFF',
  },
  saveButton: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
  buttonDisabled: {
    color: '#ccc',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  section: {
    marginBottom: 24,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  hint: {
    fontSize: 13,
    color: '#999',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: 'white',
    color: '#333',
  },
  textArea: {
    minHeight: 100,
  },
  statusButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  statusButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: 'white',
  },
  statusButtonActive: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  statusButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  statusButtonTextActive: {
    color: 'white',
  },
  deleteButton: {
    backgroundColor: '#FF3B30',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  deleteButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
});
