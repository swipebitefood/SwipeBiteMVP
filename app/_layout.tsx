import { Stack } from 'expo-router';
import { AuthProvider } from '../contexts/AuthContext';
import { PostHogProvider } from '../contexts/PostHogContext';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PostHogProvider>
        <AuthProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="login" />
            <Stack.Screen name="register" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="recipe" options={{ presentation: 'modal', headerShown: true, title: 'Recipe' }} />
            <Stack.Screen name="restaurants" options={{ presentation: 'modal', headerShown: true, title: 'Restaurants Nearby' }} />
          </Stack>
        </AuthProvider>
      </PostHogProvider>
    </GestureHandlerRootView>
  );
}
