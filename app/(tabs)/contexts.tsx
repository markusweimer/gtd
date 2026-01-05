import { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  getAllContexts,
  getDefinedContextIds,
  createContext,
  saveContext,
  deleteContext,
} from '../../src/services/jsonlStorage';
import type { GTDContext, ContextId } from '../../src/types/gtd';

/**
 * Contexts Screen
 * Manage GTD contexts (@home, @computer, @errands, etc.)
 */
export default function ContextsScreen() {
  const [contexts, setContexts] = useState<GTDContext[]>([]);
  const [definedIds, setDefinedIds] = useState<Set<ContextId>>(new Set());
  const [showModal, setShowModal] = useState(false);
  const [editingContext, setEditingContext] = useState<GTDContext | null>(null);
  const [contextId, setContextId] = useState('');
  const [contextName, setContextName] = useState('');
  const [contextIcon, setContextIcon] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadContexts();
    }, []),
  );

  const loadContexts = async () => {
    try {
      const [allContexts, defined] = await Promise.all([
        getAllContexts(),
        getDefinedContextIds(),
      ]);
      setDefinedIds(defined);
      // Sort alphabetically by name
      setContexts(allContexts.sort((a, b) => a.name.localeCompare(b.name)));
    } catch (error) {
      console.error('Failed to load contexts:', error);
      Alert.alert('Error', 'Failed to load contexts');
    }
  };

  const openAddModal = () => {
    setEditingContext(null);
    setContextId('@');
    setContextName('');
    setContextIcon('');
    setShowModal(true);
  };

  const openEditModal = (context: GTDContext) => {
    setEditingContext(context);
    setContextId(context.id);
    setContextName(context.name);
    setContextIcon(context.icon || '');
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingContext(null);
    setContextId('');
    setContextName('');
    setContextIcon('');
  };

  const handleSave = async () => {
    const trimmedId = contextId.trim();
    const trimmedName = contextName.trim();

    if (!trimmedId || !trimmedName) {
      Alert.alert('Error', 'Context ID and name are required');
      return;
    }

    // Validate ID format (should start with @)
    if (!trimmedId.startsWith('@')) {
      Alert.alert('Error', 'Context ID should start with @');
      return;
    }

    setIsLoading(true);
    try {
      if (editingContext) {
        // Update existing context
        await saveContext({
          id: editingContext.id,
          name: trimmedName,
          icon: contextIcon.trim() || undefined,
        });
      } else {
        // Check for duplicate ID
        const existing = contexts.find(c => c.id === trimmedId);
        if (existing) {
          Alert.alert('Error', `Context with ID "${trimmedId}" already exists`);
          setIsLoading(false);
          return;
        }

        // Create new context
        await createContext(
          trimmedId,
          trimmedName,
          contextIcon.trim() || undefined,
        );
      }

      closeModal();
      await loadContexts();
    } catch (error) {
      console.error('Failed to save context:', error);
      Alert.alert('Error', 'Failed to save context');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = (context: GTDContext) => {
    Alert.alert(
      'Delete Context',
      `Are you sure you want to delete "${context.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteContext(context.id);
              await loadContexts();
            } catch (error) {
              const message = error instanceof Error ? error.message : 'Failed to delete context';
              Alert.alert('Cannot Delete', message);
            }
          },
        },
      ],
    );
  };

  const renderContext = ({ item }: { item: GTDContext }) => {
    const isAdHoc = !definedIds.has(item.id);
    
    return (
      <TouchableOpacity
        style={[styles.contextItem, isAdHoc && styles.contextItemAdHoc]}
        onPress={() => openEditModal(item)}
        onLongPress={() => handleDelete(item)}
      >
        <View style={[styles.contextIcon, isAdHoc && styles.contextIconAdHoc]}>
          <Text style={styles.contextIconText}>{item.icon || '🏷️'}</Text>
        </View>
        <View style={styles.contextInfo}>
          <View style={styles.contextNameRow}>
            <Text style={styles.contextName}>{item.name}</Text>
            {isAdHoc && (
              <View style={styles.adHocBadge}>
                <Text style={styles.adHocBadgeText}>ad-hoc</Text>
              </View>
            )}
          </View>
          <Text style={styles.contextId}>{item.id}</Text>
        </View>
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => handleDelete(item)}
        >
          <Text style={styles.deleteButtonText}>×</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerText}>
          Contexts define where or how tasks can be done
        </Text>
        <TouchableOpacity style={styles.addButton} onPress={openAddModal}>
          <Text style={styles.addButtonText}>+ Add Context</Text>
        </TouchableOpacity>
      </View>

      {contexts.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>🏷️</Text>
          <Text style={styles.emptyTitle}>No Contexts Yet</Text>
          <Text style={styles.emptyText}>
            Add contexts like @home, @computer, @errands to organize where you can do tasks
          </Text>
        </View>
      ) : (
        <FlatList
          data={contexts}
          renderItem={renderContext}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
        />
      )}

      {/* Add/Edit Modal */}
      <Modal
        visible={showModal}
        animationType="slide"
        transparent={true}
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {editingContext ? 'Edit Context' : 'New Context'}
            </Text>

            <Text style={styles.inputLabel}>ID (e.g., @home)</Text>
            <TextInput
              style={[styles.input, editingContext && styles.inputDisabled]}
              placeholder="@context-id"
              placeholderTextColor="#999"
              value={contextId}
              onChangeText={setContextId}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!editingContext}
            />

            <Text style={styles.inputLabel}>Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Context name"
              placeholderTextColor="#999"
              value={contextName}
              onChangeText={setContextName}
            />

            <Text style={styles.inputLabel}>Icon (emoji, optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="🏠"
              placeholderTextColor="#999"
              value={contextIcon}
              onChangeText={setContextIcon}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={closeModal}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, isLoading && styles.buttonDisabled]}
                onPress={handleSave}
                disabled={isLoading}
              >
                <Text style={styles.saveButtonText}>
                  {isLoading ? 'Saving...' : 'Save'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: 'white',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  headerText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
  },
  addButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  addButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  list: {
    padding: 16,
  },
  contextItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 8,
    marginBottom: 8,
  },
  contextIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  contextIconText: {
    fontSize: 24,
  },
  contextInfo: {
    flex: 1,
  },
  contextNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contextName: {
    fontSize: 17,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  contextId: {
    fontSize: 14,
    color: '#666',
  },
  contextItemAdHoc: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderStyle: 'dashed',
    backgroundColor: '#fafafa',
  },
  contextIconAdHoc: {
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderStyle: 'dashed',
  },
  adHocBadge: {
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  adHocBadgeText: {
    fontSize: 11,
    color: '#888',
    fontWeight: '500',
  },
  deleteButton: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButtonText: {
    fontSize: 24,
    color: '#999',
    fontWeight: '300',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 24,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: 'white',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    paddingBottom: 40,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#333',
    marginBottom: 20,
    textAlign: 'center',
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: 'white',
  },
  inputDisabled: {
    backgroundColor: '#f5f5f5',
    color: '#999',
  },
  modalButtons: {
    flexDirection: 'row',
    marginTop: 24,
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  saveButton: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#007AFF',
    alignItems: 'center',
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
