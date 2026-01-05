import { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, Alert } from 'react-native';
import { exportDatabase, getDatabaseStats, getDatabasePath } from '../../src/services/jsonlStorage';

/**
 * Download database content as a file (web) or share (native)
 */
async function downloadDatabase(): Promise<void> {
  try {
    const content = await exportDatabase();
    const stats = await getDatabaseStats();
    const filename = `gtd-backup-${new Date().toISOString().split('T')[0]}.jsonl`;

    if (Platform.OS === 'web') {
      // Web: Create and trigger download
      const blob = new Blob([content], { type: 'application/jsonl' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      Alert.alert(
        'Download Started',
        `Downloading ${filename}\n\n${stats.tasks} tasks, ${stats.contexts} contexts`,
      );
    } else {
      // Native: Use expo-sharing
      const { shareAsync } = await import('expo-sharing');
      const FileSystem = await import('expo-file-system/legacy');
      
      if (!FileSystem.cacheDirectory) {
        throw new Error('Cache directory not available');
      }
      
      const tempPath = `${FileSystem.cacheDirectory}${filename}`;
      await FileSystem.writeAsStringAsync(tempPath, content);
      await shareAsync(tempPath, {
        mimeType: 'application/jsonl',
        dialogTitle: 'Export GTD Database',
        UTI: 'public.json',
      });
    }
  } catch (error) {
    console.error('Failed to export database:', error);
    Alert.alert('Export Failed', 'Could not export the database. Please try again.');
  }
}

/**
 * More Screen
 * Access to additional GTD lists and settings
 */
export default function MoreScreen() {
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await downloadDatabase();
    } finally {
      setIsExporting(false);
    }
  };

  const lists = [
    {
      title: 'Contexts',
      description: 'Manage task contexts (@home, @computer, etc.)',
      icon: '🏷️',
    },
    {
      title: 'Waiting For',
      description: 'Tasks waiting on others (filtered view)',
      icon: '⏳',
    },
    {
      title: 'Someday/Maybe',
      description: 'Future possibilities (filtered view)',
      icon: '💭',
    },
    {
      title: 'Reference',
      description: 'Supporting information',
      icon: '📚',
    },
    {
      title: 'Weekly Review',
      description: 'Review notes and reflections',
      icon: '📝',
    },
  ];

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.header}>GTD Lists</Text>
      {lists.map((list, index) => (
        <TouchableOpacity key={index} style={styles.listItem}>
          <Text style={styles.listIcon}>{list.icon}</Text>
          <View style={styles.listInfo}>
            <Text style={styles.listTitle}>{list.title}</Text>
            <Text style={styles.listDescription}>{list.description}</Text>
          </View>
        </TouchableOpacity>
      ))}

      <Text style={[styles.header, styles.headerMarginTop]}>Settings</Text>
      <TouchableOpacity style={styles.listItem}>
        <Text style={styles.listIcon}>⚙️</Text>
        <View style={styles.listInfo}>
          <Text style={styles.listTitle}>Settings</Text>
          <Text style={styles.listDescription}>
            Configure your GTD system
          </Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.listItem}>
        <Text style={styles.listIcon}>ℹ️</Text>
        <View style={styles.listInfo}>
          <Text style={styles.listTitle}>About GTD</Text>
          <Text style={styles.listDescription}>
            Learn about Getting Things Done
          </Text>
        </View>
      </TouchableOpacity>

      <Text style={[styles.header, styles.headerMarginTop]}>Data</Text>
      <TouchableOpacity 
        style={[styles.listItem, isExporting && styles.listItemDisabled]} 
        onPress={handleExport}
        disabled={isExporting}
      >
        <Text style={styles.listIcon}>📥</Text>
        <View style={styles.listInfo}>
          <Text style={styles.listTitle}>
            {isExporting ? 'Exporting...' : 'Export Database'}
          </Text>
          <Text style={styles.listDescription}>
            Download your GTD data as a JSONL file
          </Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.listItem}>
        <Text style={styles.listIcon}>📍</Text>
        <View style={styles.listInfo}>
          <Text style={styles.listTitle}>Database Location</Text>
          <Text style={[styles.listDescription, styles.pathText]} numberOfLines={2}>
            {getDatabasePath()}
          </Text>
        </View>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 12,
    marginHorizontal: 16,
    color: '#333',
  },
  headerMarginTop: {
    marginTop: 32,
  },
  listItem: {
    flexDirection: 'row',
    backgroundColor: 'white',
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  listIcon: {
    fontSize: 32,
    marginRight: 16,
  },
  listInfo: {
    flex: 1,
  },
  listTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  listDescription: {
    fontSize: 14,
    color: '#666',
  },
  listItemDisabled: {
    opacity: 0.6,
  },
  pathText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 12,
  },
});
