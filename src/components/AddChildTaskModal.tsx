import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  Alert,
} from 'react-native';
import type { GTDTask } from '../types/gtd';
import { createTask } from '../services/jsonlStorage';
import { TaskStatus } from '../types/gtd';

interface AddChildTaskModalProps {
  visible: boolean;
  parentTask: GTDTask | null;
  onClose: () => void;
  onTaskAdded: () => void;
}

/**
 * Modal for adding a child task to a parent task
 */
export default function AddChildTaskModal({
  visible,
  parentTask,
  onClose,
  onTaskAdded,
}: AddChildTaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const handleAdd = async () => {
    if (!parentTask || !title.trim()) {
      Alert.alert('Error', 'Title is required');
      return;
    }

    setIsAdding(true);
    try {
      await createTask(title.trim(), {
        description: description.trim() || undefined,
        parentId: parentTask.id,
        contexts: [], // Child task starts with no contexts
        status: TaskStatus.ACTIVE,
      });

      // Reset form
      setTitle('');
      setDescription('');

      onTaskAdded();
      onClose();
    } catch (error) {
      console.error('Failed to add child task:', error);
      Alert.alert('Error', 'Failed to add child task');
    } finally {
      setIsAdding(false);
    }
  };

  if (!parentTask) return null;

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
          <Text style={styles.headerTitle}>Add Subtask</Text>
          <TouchableOpacity onPress={handleAdd} disabled={isAdding}>
            <Text style={[styles.addButton, isAdding && styles.buttonDisabled]}>
              {isAdding ? 'Adding...' : 'Add'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.content}>
          <View style={styles.parentInfo}>
            <Text style={styles.parentLabel}>Parent Task:</Text>
            <Text style={styles.parentTitle}>{parentTask.title}</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Subtask Title *</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Enter subtask title"
              placeholderTextColor="#999"
              autoFocus
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Description (Optional)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={description}
              onChangeText={setDescription}
              placeholder="Add details about this subtask..."
              placeholderTextColor="#999"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.hint}>
            <Text style={styles.hintText}>
              The subtask will be created under &ldquo;{parentTask.title}&rdquo;. You can
              edit contexts and other details after creation.
            </Text>
          </View>
        </View>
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
  addButton: {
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
  parentInfo: {
    backgroundColor: '#007AFF20',
    padding: 12,
    borderRadius: 8,
    marginBottom: 24,
  },
  parentLabel: {
    fontSize: 13,
    color: '#007AFF',
    fontWeight: '600',
    marginBottom: 4,
  },
  parentTitle: {
    fontSize: 16,
    color: '#333',
    fontWeight: '600',
  },
  section: {
    marginBottom: 24,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: 'white',
  },
  textArea: {
    minHeight: 100,
  },
  hint: {
    backgroundColor: '#FFF9E6',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#FFB800',
  },
  hintText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
});
