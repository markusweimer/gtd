import { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Alert,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  addToInbox,
  getInboxItems,
  initializeGTDFolders,
} from '../../src/services/jsonlStorage';
import type { GTDTask } from '../../src/types/gtd';

/**
 * Inbox Screen
 * First step in GTD: capture everything
 */
export default function InboxScreen() {
  const [inboxText, setInboxText] = useState('');
  const [inboxItems, setInboxItems] = useState<GTDTask[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Initialize database and load inbox items when screen is focused
  useFocusEffect(
    useCallback(() => {
      initializeAndLoadInbox();
    }, []),
  );

  const initializeAndLoadInbox = async () => {
    try {
      // Initialize database folders
      await initializeGTDFolders();

      // Load inbox items
      await loadInboxItems();
    } catch (error) {
      console.error('Failed to initialize:', error);
      Alert.alert('Error', 'Failed to initialize database');
    }
  };

  const loadInboxItems = async () => {
    try {
      const items = await getInboxItems();
      setInboxItems(items);
    } catch (error) {
      console.error('Failed to load inbox items:', error);
      Alert.alert('Error', 'Failed to load inbox items');
    }
  };

  const handleAddToInbox = async () => {
    if (!inboxText.trim()) {
      return;
    }

    setIsLoading(true);
    try {
      await addToInbox(inboxText.trim());
      setInboxText('');
      await loadInboxItems();
      // Success feedback without annoying alert
    } catch (error) {
      console.error('Failed to add to inbox:', error);
      Alert.alert('Error', 'Failed to add to inbox');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.inputContainer}>
        <Text style={styles.label}>Capture your thoughts:</Text>
        <TextInput
          style={styles.input}
          placeholder="What's on your mind?"
          placeholderTextColor="#999"
          value={inboxText}
          onChangeText={setInboxText}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
        <TouchableOpacity
          style={[styles.button, isLoading && styles.buttonDisabled]}
          onPress={handleAddToInbox}
          disabled={isLoading || !inboxText.trim()}
        >
          <Text style={styles.buttonText}>
            {isLoading ? 'Adding...' : 'Add to Inbox'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.listContainer}>
        <Text style={styles.listTitle}>
          Inbox Items ({inboxItems.length})
        </Text>
        {inboxItems.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateText}>
              Your inbox is empty. {'\n'}
              Great job! Keep capturing new items as they come up.
            </Text>
          </View>
        ) : (
          <FlatList
            data={inboxItems}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <View style={styles.inboxItem}>
                <Text style={styles.inboxItemTitle}>{item.title}</Text>
                {item.description && (
                  <Text style={styles.inboxItemDescription} numberOfLines={2}>
                    {item.description}
                  </Text>
                )}
              </View>
            )}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  inputContainer: {
    backgroundColor: 'white',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
    color: '#333',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fafafa',
    minHeight: 80,
  },
  button: {
    backgroundColor: '#007AFF',
    padding: 14,
    borderRadius: 8,
    marginTop: 12,
    alignItems: 'center',
  },
  buttonDisabled: {
    backgroundColor: '#ccc',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  listContainer: {
    flex: 1,
    padding: 16,
  },
  listTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
    color: '#333',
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
  inboxItem: {
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 8,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
  },
  inboxItemTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  inboxItemDescription: {
    fontSize: 15,
    color: '#666',
    lineHeight: 20,
  },
});
