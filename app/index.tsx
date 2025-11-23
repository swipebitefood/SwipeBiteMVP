import { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { Colors } from '../constants/Colors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Onboarding from '../components/Onboarding';

export default function Index() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState<boolean | null>(null);
  const [checkingOnboarding, setCheckingOnboarding] = useState(true);

  // Check if user has seen the app tour onboarding
  useEffect(() => {
    const checkOnboardingStatus = async () => {
      try {
        const onboardingStatus = await AsyncStorage.getItem('hasSeenOnboarding');
        setHasSeenOnboarding(onboardingStatus === 'true');
      } catch (error) {
        console.error('Error checking onboarding status:', error);
        setHasSeenOnboarding(false);
      } finally {
        setCheckingOnboarding(false);
      }
    };

    checkOnboardingStatus();
  }, []);

  // Handle navigation after onboarding is complete
  useEffect(() => {
    if (!loading && !checkingOnboarding && hasSeenOnboarding) {
      if (user) {
        // Check if user has completed preference onboarding
        if (user.preferences.cuisines.length === 0) {
          router.replace('/onboarding');
        } else {
          router.replace('/(tabs)');
        }
      } else {
        router.replace('/login');
      }
    }
  }, [user, loading, hasSeenOnboarding, checkingOnboarding]);

  // Show app tour onboarding if user hasn't seen it yet
  if (!checkingOnboarding && hasSeenOnboarding === false) {
    return (
      <Onboarding
        onComplete={() => {
          setHasSeenOnboarding(true);
        }}
      />
    );
  }

  // Show loading spinner while checking
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={Colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.cream,
  },
});
