import { Tabs } from 'expo-router';

/**
 * Tab navigation layout
 * Provides bottom tab navigation for main GTD lists
 */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: '#007AFF',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Inbox',
          tabBarLabel: 'Inbox',
          headerTitle: 'Inbox',
        }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: 'Tasks',
          tabBarLabel: 'Tasks',
          headerTitle: 'All Tasks',
        }}
      />
      <Tabs.Screen
        name="contexts"
        options={{
          title: 'Contexts',
          tabBarLabel: 'Contexts',
          headerTitle: 'Contexts',
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarLabel: 'More',
          headerTitle: 'More Lists',
        }}
      />
    </Tabs>
  );
}
