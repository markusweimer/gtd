import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { initializeGTDFolders } from '../src/services/fileStorage';

/**
 * Root layout for the app
 * Initializes GTD folders on app start
 */
export default function RootLayout() {
  useEffect(() => {
    // Initialize GTD folder structure on app launch
    initializeGTDFolders().catch(error => {
      console.error('Failed to initialize GTD folders:', error);
    });
  }, []);

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}
