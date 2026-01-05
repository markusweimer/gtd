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
  Switch,
} from 'react-native';
import type { GTDView, TaskFilter } from '../types/gtd';
import { TaskStatus } from '../types/gtd';
import { createView, updateView, deleteView } from '../services/jsonlStorage';

interface ViewEditModalProps {
  visible: boolean;
  view: GTDView | null;
  onClose: () => void;
  onViewChanged: () => void;
}

/**
 * Modal for creating and editing views
 * Allows configuring view name, filter criteria, and order
 */
export default function ViewEditModal({
  visible,
  view,
  onClose,
  onViewChanged,
}: ViewEditModalProps) {
  const [name, setName] = useState('');
  const [order, setOrder] = useState('10');
  const [filterActiveStatus, setFilterActiveStatus] = useState(true);
  const [filterCompletedStatus, setFilterCompletedStatus] = useState(false);
  const [filterOnHoldStatus, setFilterOnHoldStatus] = useState(false);
  const [filterCancelledStatus, setFilterCancelledStatus] = useState(false);
  const [filterHasChildren, setFilterHasChildren] = useState<'any' | 'true' | 'false'>('any');
  const [contextsText, setContextsText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const isEditMode = !!view;
  const isDefaultView = view?.id.startsWith('__VIEW_');

  // Reset form when view changes
  useEffect(() => {
    if (view) {
      setName(view.name);
      setOrder(view.order.toString());

      // Status filters
      const statusFilters = view.filter.status || [];
      setFilterActiveStatus(statusFilters.includes(TaskStatus.ACTIVE));
      setFilterCompletedStatus(statusFilters.includes(TaskStatus.COMPLETED));
      setFilterOnHoldStatus(statusFilters.includes(TaskStatus.ON_HOLD));
      setFilterCancelledStatus(statusFilters.includes(TaskStatus.CANCELLED));

      // HasChildren filter
      if (view.filter.hasChildren === true) {
        setFilterHasChildren('true');
      } else if (view.filter.hasChildren === false) {
        setFilterHasChildren('false');
      } else {
        setFilterHasChildren('any');
      }

      // Contexts and tags
      setContextsText(view.filter.contexts?.join(', ') || '');
      setTagsText(view.filter.tags?.join(', ') || '');
    } else {
      // Reset for new view
      setName('');
      setOrder('10');
      setFilterActiveStatus(true);
      setFilterCompletedStatus(false);
      setFilterOnHoldStatus(false);
      setFilterCancelledStatus(false);
      setFilterHasChildren('any');
      setContextsText('');
      setTagsText('');
    }
  }, [view]);

  const buildFilter = (): TaskFilter => {
    const filter: TaskFilter = {};

    // Status filter
    const statuses: TaskStatus[] = [];
    if (filterActiveStatus) statuses.push(TaskStatus.ACTIVE);
    if (filterCompletedStatus) statuses.push(TaskStatus.COMPLETED);
    if (filterOnHoldStatus) statuses.push(TaskStatus.ON_HOLD);
    if (filterCancelledStatus) statuses.push(TaskStatus.CANCELLED);
    if (statuses.length > 0) {
      filter.status = statuses;
    }

    // HasChildren filter
    if (filterHasChildren === 'true') {
      filter.hasChildren = true;
    } else if (filterHasChildren === 'false') {
      filter.hasChildren = false;
    }

    // Contexts filter
    const contexts = contextsText
      .split(',')
      .map(c => c.trim())
      .filter(c => c.length > 0);
    if (contexts.length > 0) {
      filter.contexts = contexts;
    }

    // Tags filter
    const tags = tagsText
      .split(',')
      .map(t => t.trim())
      .filter(t => t.length > 0);
    if (tags.length > 0) {
      filter.tags = tags;
    }

    return filter;
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'View name is required');
      return;
    }

    const orderNum = parseInt(order, 10);
    if (isNaN(orderNum)) {
      Alert.alert('Error', 'Order must be a number');
      return;
    }

    setIsSaving(true);
    try {
      const filter = buildFilter();

      if (isEditMode && view) {
        // Update existing view
        await updateView({
          ...view,
          name: name.trim(),
          filter,
          order: orderNum,
        });
      } else {
        // Create new view
        await createView({
          name: name.trim(),
          filter,
          order: orderNum,
        });
      }

      onViewChanged();
      onClose();
    } catch (error) {
      console.error('Failed to save view:', error);
      Alert.alert('Error', (error as Error).message || 'Failed to save view');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    if (!view) return;

    Alert.alert(
      'Delete View',
      `Are you sure you want to delete the view "${view.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteView(view.id);
              onViewChanged();
              onClose();
            } catch (error) {
              console.error('Failed to delete view:', error);
              Alert.alert('Error', (error as Error).message || 'Failed to delete view');
            }
          },
        },
      ],
    );
  };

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
          <Text style={styles.headerTitle}>
            {isEditMode ? 'Edit View' : 'New View'}
          </Text>
          <TouchableOpacity onPress={handleSave} disabled={isSaving || isDefaultView}>
            <Text
              style={[
                styles.saveButton,
                (isSaving || isDefaultView) && styles.buttonDisabled,
              ]}
            >
              {isSaving ? 'Saving...' : 'Save'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content}>
          {isDefaultView && (
            <View style={styles.warningBanner}>
              <Text style={styles.warningText}>
                Default views cannot be edited or deleted
              </Text>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.label}>View Name *</Text>
            <TextInput
              style={[styles.input, isDefaultView && styles.inputDisabled]}
              value={name}
              onChangeText={setName}
              placeholder="e.g., Urgent Tasks, Home Actions"
              placeholderTextColor="#999"
              editable={!isDefaultView}
              autoFocus={!isEditMode}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Display Order</Text>
            <Text style={styles.hint}>Lower numbers appear first</Text>
            <TextInput
              style={[styles.input, isDefaultView && styles.inputDisabled]}
              value={order}
              onChangeText={setOrder}
              placeholder="10"
              placeholderTextColor="#999"
              keyboardType="numeric"
              editable={!isDefaultView}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Filter Criteria</Text>
            <Text style={styles.hint}>Select which tasks to show in this view</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Task Status</Text>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Active</Text>
              <Switch
                value={filterActiveStatus}
                onValueChange={setFilterActiveStatus}
                disabled={isDefaultView}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Completed</Text>
              <Switch
                value={filterCompletedStatus}
                onValueChange={setFilterCompletedStatus}
                disabled={isDefaultView}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>On Hold</Text>
              <Switch
                value={filterOnHoldStatus}
                onValueChange={setFilterOnHoldStatus}
                disabled={isDefaultView}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Cancelled</Text>
              <Switch
                value={filterCancelledStatus}
                onValueChange={setFilterCancelledStatus}
                disabled={isDefaultView}
              />
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Task Type</Text>
            <View style={styles.segmentedControl}>
              <TouchableOpacity
                style={[
                  styles.segmentButton,
                  filterHasChildren === 'any' && styles.segmentButtonActive,
                ]}
                onPress={() => !isDefaultView && setFilterHasChildren('any')}
                disabled={isDefaultView}
              >
                <Text
                  style={[
                    styles.segmentButtonText,
                    filterHasChildren === 'any' && styles.segmentButtonTextActive,
                  ]}
                >
                  All
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.segmentButton,
                  filterHasChildren === 'true' && styles.segmentButtonActive,
                ]}
                onPress={() => !isDefaultView && setFilterHasChildren('true')}
                disabled={isDefaultView}
              >
                <Text
                  style={[
                    styles.segmentButtonText,
                    filterHasChildren === 'true' && styles.segmentButtonTextActive,
                  ]}
                >
                  Projects Only
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.segmentButton,
                  filterHasChildren === 'false' && styles.segmentButtonActive,
                ]}
                onPress={() => !isDefaultView && setFilterHasChildren('false')}
                disabled={isDefaultView}
              >
                <Text
                  style={[
                    styles.segmentButtonText,
                    filterHasChildren === 'false' && styles.segmentButtonTextActive,
                  ]}
                >
                  Actions Only
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Contexts (Optional)</Text>
            <Text style={styles.hint}>
              Comma-separated. Show only tasks with these contexts.
            </Text>
            <TextInput
              style={[styles.input, isDefaultView && styles.inputDisabled]}
              value={contextsText}
              onChangeText={setContextsText}
              placeholder="e.g., @computer, @home"
              placeholderTextColor="#bbb"
              editable={!isDefaultView}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Tags (Optional)</Text>
            <Text style={styles.hint}>
              Comma-separated. Show only tasks with these tags.
            </Text>
            <TextInput
              style={[styles.input, isDefaultView && styles.inputDisabled]}
              value={tagsText}
              onChangeText={setTagsText}
              placeholder="e.g., urgent, work"
              placeholderTextColor="#bbb"
              editable={!isDefaultView}
            />
          </View>

          {isEditMode && !isDefaultView && (
            <View style={styles.section}>
              <TouchableOpacity style={styles.deleteButton} onPress={handleDelete}>
                <Text style={styles.deleteButtonText}>Delete View</Text>
              </TouchableOpacity>
            </View>
          )}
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
  warningBanner: {
    backgroundColor: '#FFB80020',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#FFB800',
    marginBottom: 16,
  },
  warningText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginBottom: 4,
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
  inputDisabled: {
    backgroundColor: '#f5f5f5',
    color: '#999',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: 'white',
    borderRadius: 8,
    marginBottom: 8,
  },
  switchLabel: {
    fontSize: 16,
    color: '#333',
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 4,
    gap: 4,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
  segmentButtonActive: {
    backgroundColor: '#007AFF',
  },
  segmentButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  segmentButtonTextActive: {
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
