import { Redirect } from 'expo-router';

/**
 * Root index - redirects to the inbox tab
 */
export default function Index() {
  return <Redirect href="/(tabs)" />;
}
