import { View, Text, StyleSheet } from 'react-native';

/**
 * Next Actions Screen
 * Shows all next actions organized by context
 */
export default function NextActionsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Next Actions</Text>
      <Text style={styles.description}>
        Your concrete, physical next actions organized by context (@computer,
        @home, @calls, etc.)
      </Text>
      <View style={styles.placeholder}>
        <Text style={styles.placeholderText}>
          Coming soon: View and manage your next actions
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 8,
    color: '#333',
  },
  description: {
    fontSize: 14,
    color: '#666',
    marginBottom: 24,
    lineHeight: 20,
  },
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
  },
});
