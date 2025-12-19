import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';

/**
 * More Screen
 * Access to additional GTD lists and settings
 */
export default function MoreScreen() {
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
});
