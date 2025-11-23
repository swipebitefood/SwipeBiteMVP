import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  Image,
  StatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Swiper from 'react-native-swiper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePostHog } from '../contexts/PostHogContext';
import { Colors } from '../constants/Colors';

const { width, height } = Dimensions.get('window');

interface OnboardingProps {
  onComplete: () => void;
}

export default function Onboarding({ onComplete }: OnboardingProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const swiperRef = useRef<any>(null);
  const posthog = usePostHog();
  const router = useRouter();

  const handleComplete = async () => {
    // Mark onboarding as seen
    await AsyncStorage.setItem('hasSeenOnboarding', 'true');
    
    // Track completion
    if (posthog) {
      posthog.capture('Onboarding Completed', {
        slides_viewed: activeIndex + 1,
        completed_via: 'button',
      });
    }
    
    onComplete();
  };

  const handleSkip = async () => {
    // Mark onboarding as seen
    await AsyncStorage.setItem('hasSeenOnboarding', 'true');
    
    // Track skip
    if (posthog) {
      posthog.capture('Onboarding Skipped', {
        slides_viewed: activeIndex + 1,
        skipped_at_slide: activeIndex + 1,
      });
    }
    
    onComplete();
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      
      {/* Skip Button */}
      {activeIndex < 2 && (
        <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      )}

      <Swiper
        ref={swiperRef}
        loop={false}
        dot={<View style={styles.dot} />}
        activeDot={<View style={styles.activeDot} />}
        paginationStyle={styles.pagination}
        onIndexChanged={(index) => setActiveIndex(index)}
      >
        {/* Slide 1: Swipe Right */}
        <View style={styles.slide}>
          <View style={styles.contentContainer}>
            <Text style={styles.title}>Swipe right if you{'\n'}want to eat it</Text>
            
            <View style={styles.imageContainer}>
              <View style={styles.cardPreview}>
                <Image
                  source={{ uri: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=800' }}
                  style={styles.dishImage}
                  resizeMode="cover"
                />
                <View style={styles.cardOverlay}>
                  <Text style={styles.dishName}>🌮 Beef Tacos</Text>
                </View>
              </View>
              
              {/* Swipe Arrows */}
              <View style={styles.arrowsContainer}>
                <View style={styles.leftArrow}>
                  <Ionicons name="close-circle" size={60} color="#FF6B6B" />
                  <Text style={styles.arrowLabel}>No thanks</Text>
                </View>
                <View style={styles.rightArrow}>
                  <Ionicons name="checkmark-circle" size={60} color="#4ECDC4" />
                  <Text style={styles.arrowLabel}>Yes please!</Text>
                </View>
              </View>
            </View>
            
            <Text style={styles.subtitle}>
              Left = no thanks · Right = yes please!
            </Text>
          </View>
        </View>

        {/* Slide 2: Two Magic Options */}
        <View style={styles.slide}>
          <View style={styles.contentContainer}>
            <Text style={styles.title}>Two magic options</Text>
            
            <View style={styles.splitContainer}>
              {/* Cook It Side */}
              <View style={styles.splitOption}>
                <View style={styles.optionCard}>
                  <Ionicons name="restaurant" size={48} color={Colors.primary} />
                  <Text style={styles.optionTitle}>Cook It</Text>
                  <Image
                    source={{ uri: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=400' }}
                    style={styles.optionImage}
                    resizeMode="cover"
                  />
                  <Text style={styles.optionDesc}>Full recipe{'\n'}+ ingredients</Text>
                </View>
              </View>
              
              {/* Go Eat It Side */}
              <View style={styles.splitOption}>
                <View style={styles.optionCard}>
                  <Ionicons name="location" size={48} color="#4ECDC4" />
                  <Text style={styles.optionTitle}>Go Eat It</Text>
                  <Image
                    source={{ uri: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400' }}
                    style={styles.optionImage}
                    resizeMode="cover"
                  />
                  <Text style={styles.optionDesc}>Restaurants{'\n'}near you</Text>
                </View>
              </View>
            </View>
            
            <Text style={styles.subtitle}>
              Cook it yourself · or order it from a real restaurant near you
            </Text>
          </View>
        </View>

        {/* Slide 3: Ready to Eat */}
        <View style={styles.slide}>
          <View style={styles.contentContainer}>
            <Text style={styles.title}>Ready to never be{'\n'}hungry again?</Text>
            
            <View style={styles.deliveryPreview}>
              <View style={styles.phoneFrame}>
                <Image
                  source={{ uri: 'https://images.unsplash.com/photo-1526367790999-0150786686a2?w=600' }}
                  style={styles.deliveryImage}
                  resizeMode="cover"
                />
                <View style={styles.deliveryApps}>
                  <View style={styles.appIcon}>
                    <Ionicons name="bicycle" size={32} color="#FF3008" />
                    <Text style={styles.appName}>DoorDash</Text>
                  </View>
                  <View style={styles.appIcon}>
                    <Ionicons name="fast-food" size={32} color="#06C167" />
                    <Text style={styles.appName}>Uber Eats</Text>
                  </View>
                  <View style={styles.appIcon}>
                    <Ionicons name="restaurant" size={32} color="#F63440" />
                    <Text style={styles.appName}>Grubhub</Text>
                  </View>
                </View>
              </View>
            </View>
            
            <Text style={styles.subtitle}>
              One tap sends you straight to delivery apps · we even earn a small commission when you order (win-win!)
            </Text>
            
            {/* Big CTA Button */}
            <TouchableOpacity style={styles.ctaButton} onPress={handleComplete}>
              <Text style={styles.ctaText}>Let's eat! 🍕</Text>
              <Ionicons name="arrow-forward" size={24} color="white" />
            </TouchableOpacity>
          </View>
        </View>
      </Swiper>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a1a',
  },
  skipButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 100,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  skipText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  slide: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  contentContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: 'white',
    textAlign: 'center',
    marginBottom: 40,
    lineHeight: 40,
  },
  subtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    marginTop: 30,
    lineHeight: 24,
    paddingHorizontal: 20,
  },
  imageContainer: {
    width: width * 0.8,
    alignItems: 'center',
    marginVertical: 20,
  },
  cardPreview: {
    width: width * 0.7,
    height: height * 0.35,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#2a2a2a',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  dishImage: {
    width: '100%',
    height: '100%',
  },
  cardOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    padding: 16,
  },
  dishName: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
  },
  arrowsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginTop: 30,
  },
  leftArrow: {
    alignItems: 'center',
  },
  rightArrow: {
    alignItems: 'center',
  },
  arrowLabel: {
    color: 'white',
    fontSize: 14,
    marginTop: 8,
    fontWeight: '600',
  },
  splitContainer: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-between',
    gap: 12,
  },
  splitOption: {
    flex: 1,
  },
  optionCard: {
    backgroundColor: '#2a2a2a',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  optionTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 12,
    marginBottom: 12,
  },
  optionImage: {
    width: '100%',
    height: 120,
    borderRadius: 12,
    marginBottom: 12,
  },
  optionDesc: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  deliveryPreview: {
    alignItems: 'center',
    marginVertical: 20,
  },
  phoneFrame: {
    width: width * 0.7,
    height: height * 0.4,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#2a2a2a',
    borderWidth: 4,
    borderColor: '#3a3a3a',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  deliveryImage: {
    width: '100%',
    height: '70%',
  },
  deliveryApps: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    padding: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  appIcon: {
    alignItems: 'center',
    gap: 8,
  },
  appName: {
    color: 'white',
    fontSize: 11,
    fontWeight: '600',
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 18,
    paddingHorizontal: 40,
    borderRadius: 30,
    marginTop: 40,
    gap: 12,
    elevation: 6,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  ctaText: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
  },
  pagination: {
    bottom: 40,
  },
  dot: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
  },
  activeDot: {
    backgroundColor: Colors.primary,
    width: 24,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
  },
});
