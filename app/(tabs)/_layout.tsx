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
        name="next-actions"
        options={{
          title: 'Next Actions',
          tabBarLabel: 'Actions',
          headerTitle: 'Next Actions',
        }}
      />
      <Tabs.Screen
        name="projects"
        options={{
          title: 'Projects',
          tabBarLabel: 'Projects',
          headerTitle: 'Projects',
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
