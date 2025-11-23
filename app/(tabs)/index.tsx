import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Image,
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  ScrollView,
  AppState,
  RefreshControl,
  Share,
  Platform,
} from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { usePostHog } from '../../contexts/PostHogContext';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import Swiper from 'react-native-deck-swiper';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors } from '../../constants/Colors';
import { sessionTracker } from '../../utils/sessionTracker';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const { width, height } = Dimensions.get('window');

interface Dish {
  id: string;
  name: string;
  description: string;
  image_url: string;
  cuisine: string;
  meal_type: string;
  tags: string[];
  dietary_info: string[];
  price_range: string;
  closest_restaurant_distance?: number;
  closest_restaurant_name?: string;
  closest_restaurant_rating?: number;
}

interface YelpOverlayData {
  rating: number;
  distance: number; // in miles
}

export default function HomeScreen() {
  const { token } = useAuth();
  const posthog = usePostHog();
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [yelpDataCache, setYelpDataCache] = useState<{[key: string]: YelpOverlayData}>({});
  const [showActionModal, setShowActionModal] = useState(false);
  const [selectedDish, setSelectedDish] = useState<Dish | null>(null);
  const [showFiltersModal, setShowFiltersModal] = useState(false);
  const [filters, setFilters] = useState({
    cuisine: '',
    mealType: '',
    dietary: '',
    spicy: '',
    quickMeal: false,
    protein: false,
    familyFriendly: false,
    shareable: false,
    priceRange: '',
    maxDistance: '',
    excludeDairy: false,
    excludeEggs: false,
    excludeNuts: false,
    excludeShellfish: false,
    excludeGluten: false,
    excludeSoy: false,
  });
  const [userLocation, setUserLocation] = useState<{latitude: number, longitude: number} | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [swipeCount, setSwipeCount] = useState(0);
  const [dailySwipeCount, setDailySwipeCount] = useState(0);
  const [savedDishes, setSavedDishes] = useState<Set<string>>(new Set());
  const [deckExhausted, setDeckExhausted] = useState(false);
  const [forceUpdate, setForceUpdate] = useState(0);
  const [closestRestaurants, setClosestRestaurants] = useState<{[key: string]: {name: string, distance: string, rating?: number}}>({});
  const [pendingRightSwipe, setPendingRightSwipe] = useState(false);
  const swiperRef = useRef<any>(null);
  const router = useRouter();

  // Track dish views when currentIndex changes
  useEffect(() => {
    if (dishes.length > 0 && currentIndex < dishes.length) {
      const dish = dishes[currentIndex];
      
      // Track dish view
      sessionTracker.trackDishView();
      
      if (posthog) {
        posthog.capture('Dish Viewed', {
          dish_name: dish.name,
          source: 'unsplash',
          session_position: currentIndex + 1,
          session_id: sessionTracker.getSessionId(),
        });
      }
    }
  }, [currentIndex, dishes]);

  useEffect(() => {
    // Start session and track App Opened
    const session_id = sessionTracker.startSession();
    
    fetchDishes();
    getUserLocation();

    // Track Session End when app goes to background
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'background' || nextAppState === 'inactive') {
        const metrics = sessionTracker.endSession();
        if (metrics && posthog) {
          posthog.capture('Session Ended', metrics);
        }
      } else if (nextAppState === 'active') {
        // Restart session if returning to active
        sessionTracker.startSession();
      }
    });

    return () => {
      subscription.remove();
      // Track final session end
      const metrics = sessionTracker.endSession();
      if (metrics && posthog) {
        posthog.capture('Session Ended', metrics);
      }
    };
  }, [filters]);

  // Initialize notifications and load saved data
  useEffect(() => {
    setupNotifications();
    loadDailySwipeCount();
  }, []);
  
  // Load saved dishes after token is available
  useEffect(() => {
    if (token) {
      loadSavedDishes();
    }
  }, [token]);

  const setupNotifications = async () => {
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      
      if (finalStatus === 'granted') {
        // Schedule daily notification
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Hungry yet? 🍕',
            body: 'Swipe 3 new dishes waiting for you!',
            data: { type: 'daily_reminder' },
          },
          trigger: {
            hour: 12,
            minute: 0,
            repeats: true,
          },
        });
      }
    } catch (error) {
      console.log('Notification setup error:', error);
    }
  };

  const loadSavedDishes = async () => {
    try {
      // Load from AsyncStorage first
      const saved = await AsyncStorage.getItem('savedDishes');
      if (saved) {
        setSavedDishes(new Set(JSON.parse(saved)));
      }
      
      // If user is logged in, sync with backend favorites
      if (token) {
        try {
          const response = await axios.get(`${API_URL}/api/favorites`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          
          if (response.data && Array.isArray(response.data)) {
            const favoriteIds = response.data.map((fav: any) => fav.dish_id);
            const mergedSet = new Set([...Array.from(savedDishes), ...favoriteIds]);
            setSavedDishes(mergedSet);
            await AsyncStorage.setItem('savedDishes', JSON.stringify(Array.from(mergedSet)));
            console.log(`✅ Loaded ${favoriteIds.length} favorites from backend`);
          }
        } catch (backendError) {
          console.log('Could not load backend favorites, using local only');
        }
      }
    } catch (error) {
      console.error('Error loading saved dishes:', error);
    }
  };

  const loadDailySwipeCount = async () => {
    try {
      const today = new Date().toDateString();
      const stored = await AsyncStorage.getItem('swipeData');
      if (stored) {
        const { date, count } = JSON.parse(stored);
        if (date === today) {
          setDailySwipeCount(count);
        } else {
          // Reset for new day
          await AsyncStorage.setItem('swipeData', JSON.stringify({ date: today, count: 0 }));
          setDailySwipeCount(0);
        }
      } else {
        await AsyncStorage.setItem('swipeData', JSON.stringify({ date: today, count: 0 }));
      }
    } catch (error) {
      console.error('Error loading swipe count:', error);
    }
  };

  const incrementDailySwipeCount = async () => {
    const newCount = dailySwipeCount + 1;
    setDailySwipeCount(newCount);
    const today = new Date().toDateString();
    await AsyncStorage.setItem('swipeData', JSON.stringify({ date: today, count: newCount }));
  };

  const toggleSaveDish = async (dish: Dish) => {
    try {
      const newSaved = new Set(savedDishes);
      const isSaving = !newSaved.has(dish.id);
      
      // Update local state FIRST for immediate UI feedback
      if (isSaving) {
        newSaved.add(dish.id);
        console.log(`❤️ Saved ${dish.name} (ID: ${dish.id})`);
      } else {
        newSaved.delete(dish.id);
        console.log(`💔 Unsaved ${dish.name} (ID: ${dish.id})`);
      }
      
      setSavedDishes(newSaved);
      setForceUpdate(prev => prev + 1); // Force re-render
      await AsyncStorage.setItem('savedDishes', JSON.stringify(Array.from(newSaved)));
      
      // Haptic feedback for instant response
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      
      if (isSaving) {
        // Track in PostHog
        if (posthog) {
          posthog.capture('Dish Saved', {
            dish_name: dish.name,
            dish_cuisine: dish.cuisine,
            session_id: sessionTracker.getSessionId(),
            source: 'heart_button',
          });
        }
        
        // Save to backend if user is logged in
        if (token) {
          try {
            await axios.post(
              `${API_URL}/api/favorites`,
              {
                dish_id: dish.id,
                action: 'save'
              },
              {
                headers: { Authorization: `Bearer ${token}` }
              }
            );
          } catch (backendError) {
            console.log('Backend save failed, but local save succeeded');
          }
        }
        
        // Show "Cook it or Eat it" modal after saving
        setSelectedDish(dish);
        setShowActionModal(true);
        
      } else {
        // Remove from backend if user is logged in
        if (token) {
          try {
            await axios.delete(`${API_URL}/api/favorites/${dish.id}`, {
              headers: { Authorization: `Bearer ${token}` }
            });
          } catch (backendError) {
            console.log('Backend delete failed, but local delete succeeded');
          }
        }
      }
      
    } catch (error) {
      console.error('Error toggling save:', error);
      Alert.alert('Error', 'Failed to save dish. Please try again.');
    }
  };

  const getUserLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      const granted = status === 'granted';
      
      if (granted) {
        const location = await Location.getCurrentPositionAsync({});
        const latitude = location.coords.latitude;
        const longitude = location.coords.longitude;
        
        setUserLocation({ latitude, longitude });
        
        // Get city/country for analytics
        try {
          const geocode = await Location.reverseGeocodeAsync({ latitude, longitude });
          const city = geocode[0]?.city || 'Unknown';
          const country = geocode[0]?.country || 'Unknown';
          
          console.log('✅ Using user location:', { latitude, longitude, city, country });
          
          // Track App Opened with location data
          if (posthog) {
            posthog.capture('App Opened', {
              city,
              country,
              session_id: sessionTracker.getSessionId(),
            });
            
            // Track Location Permission
            posthog.capture('Location Permission', {
              granted: true,
              city,
            });
          }
        } catch (geocodeError) {
          console.log('Could not get city/country:', geocodeError);
          
          // Track without city/country
          if (posthog) {
            posthog.capture('App Opened', {
              city: 'Unknown',
              country: 'Unknown',
              session_id: sessionTracker.getSessionId(),
            });
            
            posthog.capture('Location Permission', {
              granted: true,
              city: 'Unknown',
            });
          }
        }
      } else {
        console.log('❌ Location permission denied, using default location');
        
        // Track denied location permission
        if (posthog) {
          posthog.capture('Location Permission', {
            granted: false,
            city: 'Unknown',
          });
        }
      }
    } catch (error) {
      console.error('Error getting location:', error);
    }
  };

  const fetchClosestRestaurant = async (dishId: string) => {
    if (!userLocation) return null;
    
    try {
      const response = await axios.get(
        `${API_URL}/api/dishes/${dishId}/restaurants`,
        {
          params: { 
            latitude: userLocation.latitude,
            longitude: userLocation.longitude,
            user_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
          },
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      
      const restaurants = response.data.restaurants || [];
      if (restaurants.length > 0) {
        const closest = restaurants[0];
        const distanceInMiles = (closest.distance / 1000) * 0.621371;
        return {
          name: closest.name,
          distance: distanceInMiles.toFixed(1),
          rating: closest.rating
        };
      }
    } catch (error) {
      console.log(`Could not fetch restaurant for dish ${dishId}`);
    }
    return null;
  };

  const fetchYelpDataForDish = async (dish: Dish) => {
    if (!userLocation) return;
    
    const cacheKey = `${dish.name}_${Math.floor(userLocation.latitude * 100)}_${Math.floor(userLocation.longitude * 100)}`;
    
    // Check cache first
    if (yelpDataCache[cacheKey]) {
      return;
    }
    
    try {
      const response = await axios.get(`${API_URL}/api/yelp/quick-search`, {
        params: {
          term: dish.name,
          latitude: userLocation.latitude,
          longitude: userLocation.longitude,
        },
        headers: { Authorization: `Bearer ${token}` },
      });
      
      if (response.data && response.data.rating) {
        setYelpDataCache(prev => ({
          ...prev,
          [cacheKey]: {
            rating: response.data.rating,
            distance: response.data.distance,
          }
        }));
      }
    } catch (error) {
      // Silently fail - just don't show overlay
      console.log(`No Yelp data for ${dish.name}`);
    }
  };

  const fetchDishes = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (filters.cuisine) params.cuisine = filters.cuisine;
      if (filters.mealType) params.meal_type = filters.mealType;
      if (filters.dietary) params.dietary = filters.dietary;

      // Add allergen exclusions - only send if true
      if (filters.excludeDairy === true) params.excludeDairy = true;
      if (filters.excludeEggs === true) params.excludeEggs = true;
      if (filters.excludeNuts === true) params.excludeNuts = true;
      if (filters.excludeShellfish === true) params.excludeShellfish = true;
      if (filters.excludeGluten === true) params.excludeGluten = true;
      if (filters.excludeSoy === true) params.excludeSoy = true;

      // Add location and distance filtering if available
      if (userLocation && filters.maxDistance) {
        params.latitude = userLocation.latitude;
        params.longitude = userLocation.longitude;
        params.maxDistance = filters.maxDistance;
        console.log(`🔍 Filtering dishes within ${filters.maxDistance} miles of current location`);
      }

      const response = await axios.get(`${API_URL}/api/dishes`, {
        headers: { Authorization: `Bearer ${token}` },
        params
      });
      
      console.log(`✅ Received ${response.data.length} dishes from backend`);
      
      // Track dishes loaded
      posthog?.capture('dishes_loaded', {
        dish_count: response.data.length,
        has_location: !!userLocation,
        has_distance_filter: !!filters.maxDistance,
        active_filters: Object.entries(filters)
          .filter(([key, value]) => {
            if (typeof value === 'boolean') return value === true;
            if (typeof value === 'string') return value !== '';
            return false;
          })
          .map(([key, value]) => key),
        cuisine_filter: filters.cuisine,
        meal_type_filter: filters.mealType,
        dietary_filter: filters.dietary,
        max_distance_filter: filters.maxDistance
      });
      
      setDishes(response.data);
      setCurrentIndex(0);
      
      // Fetch closest restaurant for first few dishes if location is available
      if (userLocation) {
        response.data.slice(0, 5).forEach(async (dish: Dish) => {
          fetchYelpDataForDish(dish);
          
          // Fetch closest restaurant
          const restaurantInfo = await fetchClosestRestaurant(dish.id);
          if (restaurantInfo) {
            setClosestRestaurants(prev => ({
              ...prev,
              [dish.id]: restaurantInfo
            }));
          }
        });
      }
    } catch (error: any) {
      console.error('Error fetching dishes:', error);
      Alert.alert('Error', 'Failed to load dishes');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchDishes();
    setRefreshing(false);
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: 'Check out SwipeBite! Swipe through delicious dishes and find your next meal. Download now!',
        title: 'SwipeBite - Never be hungry again!',
      });
      
      if (posthog) {
        posthog.capture('Share Tapped', {
          location: 'deck_exhausted_screen',
          session_id: sessionTracker.getSessionId(),
        });
      }
    } catch (error) {
      console.error('Share error:', error);
    }
  };

  const applyFilters = (newFilters: any) => {
    // Track filter usage
    const activeFilters = Object.entries(newFilters)
      .filter(([key, value]) => {
        if (typeof value === 'boolean') return value === true;
        if (typeof value === 'string') return value !== '';
        return false;
      })
      .map(([key, value]) => key);

    if (activeFilters.length > 0) {
      posthog?.capture('filters_applied', {
        active_filters: activeFilters,
        filter_count: activeFilters.length,
        cuisine: newFilters.cuisine,
        meal_type: newFilters.mealType,
        dietary: newFilters.dietary,
        price_range: newFilters.priceRange,
        max_distance: newFilters.maxDistance,
        has_allergen_filters: !!(newFilters.excludeDairy || newFilters.excludeEggs || 
          newFilters.excludeNuts || newFilters.excludeShellfish || 
          newFilters.excludeGluten || newFilters.excludeSoy),
        allergen_filters: [
          newFilters.excludeDairy && 'dairy',
          newFilters.excludeEggs && 'eggs',
          newFilters.excludeNuts && 'nuts',
          newFilters.excludeShellfish && 'shellfish',
          newFilters.excludeGluten && 'gluten',
          newFilters.excludeSoy && 'soy'
        ].filter(Boolean)
      });
    }

    setFilters(newFilters);
    setShowFiltersModal(false);
  };

  const clearFilters = () => {
    // Track filter clearing
    posthog?.capture('filters_cleared', {
      had_active_filters: !!(filters.cuisine || filters.mealType || filters.dietary || 
        filters.priceRange || filters.maxDistance || filters.excludeDairy || 
        filters.excludeEggs || filters.excludeNuts || filters.excludeShellfish || 
        filters.excludeGluten || filters.excludeSoy || filters.quickMeal || 
        filters.protein || filters.familyFriendly || filters.shareable)
    });

    setFilters({
      cuisine: '',
      mealType: '',
      dietary: '',
      spicy: '',
      quickMeal: false,
      protein: false,
      familyFriendly: false,
      shareable: false,
      priceRange: '',
      maxDistance: '',
      excludeDairy: false,
      excludeEggs: false,
      excludeNuts: false,
      excludeShellfish: false,
      excludeGluten: false,
      excludeSoy: false,
    });
    setShowFiltersModal(false);
  };

  const handleSwipeRight = async (index: number) => {
    console.log(`🚀 handleSwipeRight called - index: ${index}`);
    
    // Check rate limit for non-logged users
    if (!token && dailySwipeCount >= 50) {
      Alert.alert(
        'Daily Limit Reached',
        'Get unlimited swipes by creating a free account!',
        [
          { text: 'Maybe Later', style: 'cancel' },
          { text: 'Sign Up', onPress: () => router.push('/register') }
        ]
      );
      return;
    }

    const dish = dishes[index];
    console.log(`✅ Swiped right on: ${dish.name}`);
    
    // Haptic feedback - makes it feel addictive!
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    // Increment swipe counts
    setSwipeCount(swipeCount + 1);
    await incrementDailySwipeCount();
    
    // Track swipe right
    sessionTracker.trackSwipe('right');
    if (posthog) {
      posthog.capture('Dish Swiped Right', {
        dish_name: dish.name,
        conversion_from_view: true,
        session_id: sessionTracker.getSessionId(),
        daily_swipe_count: dailySwipeCount + 1,
      });
    }
    
    // Check if deck exhausted (30 swipes)
    if (swipeCount + 1 >= 30) {
      setDeckExhausted(true);
      if (posthog) {
        posthog.capture('Deck Exhausted', {
          total_swipes: swipeCount + 1,
          session_id: sessionTracker.getSessionId(),
        });
      }
    }
    
    setSelectedDish(dish);
    
    // Delay modal opening slightly to ensure state is set
    setTimeout(() => {
      setShowActionModal(true);
      console.log(`✅ Modal opened after delay`);
    }, 100);
  };

  const handleSwipeLeft = async (index: number) => {
    // Check rate limit for non-logged users
    if (!token && dailySwipeCount >= 50) {
      Alert.alert(
        'Daily Limit Reached',
        'Get unlimited swipes by creating a free account!',
        [
          { text: 'Maybe Later', style: 'cancel' },
          { text: 'Sign Up', onPress: () => router.push('/register') }
        ]
      );
      return;
    }

    const dish = dishes[index];
    console.log(`Swiped left on: ${dish.name} at index ${index}`);
    
    // Haptic feedback on left swipe too
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    // Increment swipe counts
    setSwipeCount(swipeCount + 1);
    await incrementDailySwipeCount();
    
    // Track swipe left
    sessionTracker.trackSwipe('left');
    if (posthog) {
      posthog.capture('Dish Swiped Left', {
        dish_name: dish.name,
        session_id: sessionTracker.getSessionId(),
        daily_swipe_count: dailySwipeCount + 1,
      });
    }
    
    // Check if deck exhausted (30 swipes)
    if (swipeCount + 1 >= 30) {
      setDeckExhausted(true);
      if (posthog) {
        posthog.capture('Deck Exhausted', {
          total_swipes: swipeCount + 1,
          session_id: sessionTracker.getSessionId(),
        });
      }
    }
  };

  const handleHeartPress = async (dish: Dish) => {
    setSelectedDish(dish);
    
    // Track heart press event
    posthog?.capture('dish_favorited', {
      dish_id: dish.id,
      dish_name: dish.name,
      cuisine: dish.cuisine,
      meal_type: dish.meal_type,
      price_range: dish.price_range,
      has_distance: !!dish.closest_restaurant_distance,
      distance: dish.closest_restaurant_distance,
      dietary_info: dish.dietary_info,
      tags: dish.tags,
      source: 'heart_button'
    });
    
    // Save to favorites when heart is pressed
    try {
      await axios.post(
        `${API_URL}/api/favorites`,
        {
          dish_id: dish.id,
          action: 'save'  // Just saving, no action yet
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      Alert.alert('Saved!', `${dish.name} added to favorites`);
    } catch (error) {
      console.error('Error saving favorite:', error);
      Alert.alert('Error', 'Failed to save favorite');
    }
    
    // Then show action modal
    setShowActionModal(true);
  };

  const handleCookIt = async () => {
    setShowActionModal(false);
    
    if (selectedDish) {
      // Track Cook It action
      sessionTracker.trackCookIt();
      
      // Get recipe to count ingredients
      try {
        const response = await axios.get(`${API_URL}/api/dishes/${selectedDish.id}/recipe`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const ingredientCount = response.data.recipe?.ingredients?.length || 0;
        
        if (posthog) {
          posthog.capture('Cook It Opened', {
            dish_name: selectedDish.name,
            ingredient_count: ingredientCount,
            session_id: sessionTracker.getSessionId(),
          });
        }
      } catch (error) {
        console.log('Could not fetch recipe for tracking');
      }
      
      router.push({
        pathname: '/recipe',
        params: { dishId: selectedDish.id, dishName: selectedDish.name },
      });
    }
  };

  const handleGoEatIt = async () => {
    console.log(`🍽️ handleGoEatIt called from swipe screen!`);
    setShowActionModal(false);
    
    if (!selectedDish) {
      Alert.alert('Error', 'No dish selected');
      return;
    }
    
    if (!userLocation) {
      setShowActionModal(false);
      Alert.alert(
        'Location Required',
        'To find nearby restaurants, we need your location. Please enable location access.',
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Enable Location', 
            onPress: async () => {
              await requestLocation();
            }
          }
        ]
      );
      return;
    }
    
    // Close modal and navigate
    setShowActionModal(false);
    
    console.log(`✅ Navigating to: /restaurants with dish ${selectedDish.name}`);
    console.log(`   dishId: ${selectedDish.id}`);
    console.log(`   location: ${userLocation.latitude}, ${userLocation.longitude}`);
    
    router.push({
      pathname: '/restaurants',
      params: {
        dishId: selectedDish.id,
        dishName: selectedDish.name,
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
      },
    });
  };

  const renderCard = (dish: Dish) => {
    const cacheKey = userLocation ? 
      `${dish.name}_${Math.floor(userLocation.latitude * 100)}_${Math.floor(userLocation.longitude * 100)}` 
      : null;
    const yelpData = cacheKey ? yelpDataCache[cacheKey] : null;
    const imageUrl = dish.image_url;
    
    return (
      <View style={styles.card}>
        <Image
          source={{ uri: imageUrl }}
          style={styles.cardImage}
        />
        
        {/* Yelp Rating & Distance Overlay */}
        {yelpData && yelpData.rating && (
          <View style={styles.yelpOverlay}>
            <Text style={styles.yelpRating}>
              {yelpData.rating} ★
            </Text>
            <Text style={styles.yelpDistance}>
              • {yelpData.distance} mi
            </Text>
          </View>
        )}
        
        <TouchableOpacity
          style={styles.heartButton}
          onPress={() => toggleSaveDish(dish)}
          activeOpacity={0.8}
        >
          <Ionicons 
            name={savedDishes.has(dish.id) ? "heart" : "heart-outline"} 
            size={32} 
            color={savedDishes.has(dish.id) ? "#FF6B6B" : "#999999"} 
          />
        </TouchableOpacity>
        
        {/* Saved Indicator */}
        {savedDishes.has(dish.id) && (
          <View style={styles.savedIndicator}>
            <Text style={styles.savedIndicatorText}>Saved ❤️</Text>
          </View>
        )}
        
        <View style={styles.cardContent}>
          <Text style={styles.cardTitle}>{dish.name}</Text>
          <Text style={styles.cardDescription}>{dish.description}</Text>
          <View style={styles.tagsContainer}>
            <View style={styles.tag}>
              <Ionicons name="restaurant-outline" size={14} color="#666" />
              <Text style={styles.tagText}>{dish.cuisine}</Text>
            </View>
            <View style={styles.tag}>
              <Ionicons name="time-outline" size={14} color="#666" />
              <Text style={styles.tagText}>{dish.meal_type}</Text>
            </View>
            <View style={styles.tag}>
              <Text style={styles.tagText}>{dish.price_range}</Text>
            </View>
          </View>
          
          {/* Closest Restaurant Preview - Only if location shared */}
          {userLocation && closestRestaurants[dish.id] && (
            <TouchableOpacity 
              style={styles.restaurantPreview}
              onPress={() => {
                router.push({
                  pathname: '/restaurants',
                  params: { dishId: dish.id, dishName: dish.name }
                });
              }}
              activeOpacity={0.7}
            >
              <View style={styles.restaurantPreviewContent}>
                <Ionicons name="location" size={16} color="#4ECDC4" />
                <Text style={styles.restaurantPreviewText} numberOfLines={1}>
                  Available at {closestRestaurants[dish.id].name}
                </Text>
                <Text style={styles.restaurantDistanceText}>
                  {closestRestaurants[dish.id].distance} mi
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#999" />
            </TouchableOpacity>
          )}
          {dish.dietary_info.length > 0 && (
            <View style={styles.dietaryContainer}>
              {dish.dietary_info.map((info, i) => (
                <View key={i} style={styles.dietaryTag}>
                  <Text style={styles.dietaryText}>{info}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderNoMoreCards = () => {
    return (
      <View style={styles.noMoreCards}>
        <Ionicons name="pizza-outline" size={64} color="#ccc" />
        <Text style={styles.noMoreCardsText}>No more SwipeBites!</Text>
        <TouchableOpacity style={styles.reloadButton} onPress={fetchDishes}>
          <Text style={styles.reloadButtonText}>Reload</Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF6B6B" />
        <Text style={styles.loadingText}>
          {userLocation && filters.maxDistance 
            ? 'Finding dishes available near you...' 
            : 'Loading dishes...'}
        </Text>
      </View>
    );
  }

  const hasActiveAllergenFilters = () => {
    return filters.excludeDairy || filters.excludeEggs || filters.excludeNuts || 
           filters.excludeShellfish || filters.excludeGluten || filters.excludeSoy;
  };

  // Deck exhausted screen
  if (deckExhausted) {
    return (
      <View style={styles.exhaustedContainer}>
        <Text style={styles.exhaustedEmoji}>🍕</Text>
        <Text style={styles.exhaustedTitle}>No more SwipeBites!</Text>
        <Text style={styles.exhaustedSubtitle}>
          You've swiped through 30+ dishes
        </Text>
        <Text style={styles.exhaustedInvite}>Want more?</Text>
        <Text style={styles.exhaustedInviteSubtitle}>Invite a friend!</Text>
        
        <TouchableOpacity 
          style={styles.shareButton}
          onPress={handleShare}
        >
          <Ionicons name="share-social" size={24} color="white" />
          <Text style={styles.shareButtonText}>Share SwipeBite</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.resetButton}
          onPress={() => {
            setDeckExhausted(false);
            setSwipeCount(0);
            fetchDishes();
          }}
        >
          <Text style={styles.resetButtonText}>Start Fresh</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>SwipeBite</Text>
        <View style={styles.headerIcons}>
          <TouchableOpacity 
            style={styles.iconButton}
            onPress={() => setShowFiltersModal(true)}
          >
            <Ionicons name="options-outline" size={24} color="#333" />
          </TouchableOpacity>
        </View>
      </View>

      {hasActiveAllergenFilters() && (
        <View style={styles.allergenWarningBanner}>
          <Ionicons name="warning" size={20} color="#FF6B6B" />
          <Text style={styles.allergenWarningBannerText}>
            ⚠️ Always verify with the restaurant that your food does not contain allergens
          </Text>
        </View>
      )}

      {dishes.length > 0 ? (
        <ScrollView
          contentContainerStyle={styles.swiperContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
            />
          }
        >
          <Swiper
            ref={swiperRef}
            cards={dishes}
            renderCard={renderCard}
            onSwiped={(cardIndex) => {
              console.log(`✅ Card swiped at index: ${cardIndex}, moving to ${cardIndex + 1}`);
              setCurrentIndex(cardIndex + 1);
            }}
            onSwipedRight={handleSwipeRight}
            onSwipedLeft={handleSwipeLeft}
            onSwipedAll={() => console.log('All cards swiped')}
            cardIndex={currentIndex}
            backgroundColor="transparent"
            stackSize={3}
            stackSeparation={15}
            infinite={false}
            verticalSwipe={false}
            disableBottomSwipe={true}
            disableTopSwipe={true}
            horizontalThreshold={width * 0.25}
            verticalThreshold={height * 0.8}
            swipeAnimationDuration={250}
            cardVerticalMargin={60}
            cardHorizontalMargin={20}
            outputRotationRange={["-10deg", "0deg", "10deg"]}
            overlayLabels={{
              left: {
                title: 'NOPE',
                style: {
                  label: {
                    backgroundColor: '#FF6B6B',
                    borderColor: '#FF6B6B',
                    color: '#fff',
                    borderWidth: 1,
                    fontSize: 24,
                    fontWeight: 'bold',
                    padding: 10,
                    borderRadius: 10,
                  },
                  wrapper: {
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    justifyContent: 'flex-start',
                    marginTop: 30,
                    marginLeft: -30,
                  }
                }
              },
              right: {
                title: 'LIKE',
                style: {
                  label: {
                    backgroundColor: '#4ECDC4',
                    borderColor: '#4ECDC4',
                    color: '#fff',
                    borderWidth: 1,
                    fontSize: 24,
                    fontWeight: 'bold',
                    padding: 10,
                    borderRadius: 10,
                  },
                  wrapper: {
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    justifyContent: 'flex-start',
                    marginTop: 30,
                    marginLeft: 30,
                  }
                }
              }
            }}
            animateOverlayLabelsOpacity
            animateCardOpacity
            swipeBackCard
          >
            {renderNoMoreCards()}
          </Swiper>
        </ScrollView>
      ) : (
        renderNoMoreCards()
      )}

      <Modal
        visible={showActionModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowActionModal(false)}
      >
        <TouchableWithoutFeedback onPress={() => {
          console.log('Overlay tapped - closing modal');
          setShowActionModal(false);
        }}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback onPress={(e) => {
              console.log('Modal content tapped - preventing close');
              e.stopPropagation();
            }}>
              <View style={styles.modalContent}>
            {selectedDish && savedDishes.has(selectedDish.id) && (
              <Text style={styles.savedToFavoritesText}>✓ Saved to favorites</Text>
            )}
            <Text style={styles.modalTitle}>{selectedDish?.name}</Text>
            <Text style={styles.modalDescription}>Choose how you want to enjoy this dish:</Text>

            <TouchableOpacity
              style={[styles.modalButton, styles.cookButton]}
              onPress={handleCookIt}
            >
              <Ionicons name="home" size={24} color="#fff" />
              <Text style={styles.modalButtonText}>Cook It</Text>
              <Text style={styles.modalButtonSubtext}>Get the recipe</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalButton, styles.eatButton]}
              onPress={handleGoEatIt}
            >
              <Ionicons name="location" size={24} color="#fff" />
              <Text style={styles.modalButtonText}>Go Eat It</Text>
              <Text style={styles.modalButtonSubtext}>Find nearby restaurants</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalCancelButton}
              onPress={() => setShowActionModal(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal
        visible={showFiltersModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFiltersModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Filter Dishes</Text>
            <ScrollView style={styles.filterScrollView} showsVerticalScrollIndicator={false}>
            
            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Cuisine</Text>
              <View style={styles.filterOptions}>
                {['', 'Japanese', 'Indian', 'Mexican', 'American', 'Thai', 'Italian', 'Chinese'].map((cuisine) => (
                  <TouchableOpacity
                    key={cuisine}
                    style={[
                      styles.filterOption,
                      filters.cuisine === cuisine && styles.filterOptionActive,
                    ]}
                    onPress={() => setFilters({...filters, cuisine})}
                  >
                    <Text style={[
                      styles.filterOptionText,
                      filters.cuisine === cuisine && styles.filterOptionTextActive,
                    ]}>
                      {cuisine || 'All'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Meal Type</Text>
              <View style={styles.filterOptions}>
                {['', 'breakfast', 'lunch', 'dinner', 'snack', 'dessert'].map((meal) => (
                  <TouchableOpacity
                    key={meal}
                    style={[
                      styles.filterOption,
                      filters.mealType === meal && styles.filterOptionActive,
                    ]}
                    onPress={() => setFilters({...filters, mealType: meal})}
                  >
                    <Text style={[
                      styles.filterOptionText,
                      filters.mealType === meal && styles.filterOptionTextActive,
                    ]}>
                      {meal ? meal.charAt(0).toUpperCase() + meal.slice(1) : 'All'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Dietary</Text>
              <View style={styles.filterOptions}>
                {['', 'vegetarian', 'vegan', 'gluten-free'].map((diet) => (
                  <TouchableOpacity
                    key={diet}
                    style={[
                      styles.filterOption,
                      filters.dietary === diet && styles.filterOptionActive,
                    ]}
                    onPress={() => setFilters({...filters, dietary: diet})}
                  >
                    <Text style={[
                      styles.filterOptionText,
                      filters.dietary === diet && styles.filterOptionTextActive,
                    ]}>
                      {diet ? diet.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'All'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Price Range</Text>
              <View style={styles.filterOptions}>
                {['', '$', '$$', '$$$', '$$$$'].map((price) => (
                  <TouchableOpacity
                    key={price || 'all'}
                    style={[
                      styles.filterOption,
                      filters.priceRange === price && styles.filterOptionActive,
                    ]}
                    onPress={() => setFilters({...filters, priceRange: price})}
                  >
                    <Text style={[
                      styles.filterOptionText,
                      filters.priceRange === price && styles.filterOptionTextActive,
                    ]}>
                      {price || 'All'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Spice Level</Text>
              <View style={styles.filterOptions}>
                {[
                  { value: '', label: 'All' },
                  { value: 'mild', label: 'Mild' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'hot', label: 'Hot 🌶️' },
                  { value: 'extra-hot', label: 'Extra Hot 🔥' }
                ].map((spice) => (
                  <TouchableOpacity
                    key={spice.value}
                    style={[
                      styles.filterOption,
                      filters.spicy === spice.value && styles.filterOptionActive,
                    ]}
                    onPress={() => setFilters({...filters, spicy: spice.value})}
                  >
                    <Text style={[
                      styles.filterOptionText,
                      filters.spicy === spice.value && styles.filterOptionTextActive,
                    ]}>
                      {spice.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Distance from Restaurant</Text>
              <View style={styles.filterOptions}>
                {[
                  { value: '', label: 'Any Distance' },
                  { value: '1', label: 'Within 1 mile' },
                  { value: '3', label: 'Within 3 miles' },
                  { value: '5', label: 'Within 5 miles' },
                  { value: '10', label: 'Within 10 miles' }
                ].map((distance) => (
                  <TouchableOpacity
                    key={distance.value}
                    style={[
                      styles.filterOption,
                      filters.maxDistance === distance.value && styles.filterOptionActive,
                    ]}
                    onPress={() => setFilters({...filters, maxDistance: distance.value})}
                  >
                    <Text style={[
                      styles.filterOptionText,
                      filters.maxDistance === distance.value && styles.filterOptionTextActive,
                    ]}>
                      {distance.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>🚫 Exclude Allergens</Text>
              <View style={styles.allergenWarning}>
                <Ionicons name="warning" size={20} color="#FF6B6B" />
                <Text style={styles.allergenWarningText}>
                  Always verify with the restaurant that your food does not contain allergens. This filter is a guide only.
                </Text>
              </View>
              <View style={styles.filterOptions}>
                <TouchableOpacity
                  style={[
                    styles.filterOption,
                    styles.toggleOption,
                    filters.excludeDairy && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({...filters, excludeDairy: !filters.excludeDairy})}
                >
                  <Ionicons 
                    name={filters.excludeDairy ? "checkmark-circle" : "ellipse-outline"} 
                    size={16} 
                    color={filters.excludeDairy ? "#fff" : "#666"} 
                  />
                  <Text style={[
                    styles.filterOptionText,
                    filters.excludeDairy && styles.filterOptionTextActive,
                  ]}>
                    Dairy
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOption,
                    styles.toggleOption,
                    filters.excludeEggs && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({...filters, excludeEggs: !filters.excludeEggs})}
                >
                  <Ionicons 
                    name={filters.excludeEggs ? "checkmark-circle" : "ellipse-outline"} 
                    size={16} 
                    color={filters.excludeEggs ? "#fff" : "#666"} 
                  />
                  <Text style={[
                    styles.filterOptionText,
                    filters.excludeEggs && styles.filterOptionTextActive,
                  ]}>
                    Eggs
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOption,
                    styles.toggleOption,
                    filters.excludeNuts && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({...filters, excludeNuts: !filters.excludeNuts})}
                >
                  <Ionicons 
                    name={filters.excludeNuts ? "checkmark-circle" : "ellipse-outline"} 
                    size={16} 
                    color={filters.excludeNuts ? "#fff" : "#666"} 
                  />
                  <Text style={[
                    styles.filterOptionText,
                    filters.excludeNuts && styles.filterOptionTextActive,
                  ]}>
                    Nuts
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOption,
                    styles.toggleOption,
                    filters.excludeShellfish && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({...filters, excludeShellfish: !filters.excludeShellfish})}
                >
                  <Ionicons 
                    name={filters.excludeShellfish ? "checkmark-circle" : "ellipse-outline"} 
                    size={16} 
                    color={filters.excludeShellfish ? "#fff" : "#666"} 
                  />
                  <Text style={[
                    styles.filterOptionText,
                    filters.excludeShellfish && styles.filterOptionTextActive,
                  ]}>
                    Shellfish
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOption,
                    styles.toggleOption,
                    filters.excludeGluten && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({...filters, excludeGluten: !filters.excludeGluten})}
                >
                  <Ionicons 
                    name={filters.excludeGluten ? "checkmark-circle" : "ellipse-outline"} 
                    size={16} 
                    color={filters.excludeGluten ? "#fff" : "#666"} 
                  />
                  <Text style={[
                    styles.filterOptionText,
                    filters.excludeGluten && styles.filterOptionTextActive,
                  ]}>
                    Gluten
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOption,
                    styles.toggleOption,
                    filters.excludeSoy && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({...filters, excludeSoy: !filters.excludeSoy})}
                >
                  <Ionicons 
                    name={filters.excludeSoy ? "checkmark-circle" : "ellipse-outline"} 
                    size={16} 
                    color={filters.excludeSoy ? "#fff" : "#666"} 
                  />
                  <Text style={[
                    styles.filterOptionText,
                    filters.excludeSoy && styles.filterOptionTextActive,
                  ]}>
                    Soy
                  </Text>
                </TouchableOpacity>
              </View>
            </View>


            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Quick Filters</Text>
              <View style={styles.filterOptions}>
                <TouchableOpacity
                  style={[
                    styles.filterOption,
                    styles.toggleOption,
                    filters.quickMeal && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({...filters, quickMeal: !filters.quickMeal})}
                >
                  <Ionicons 
                    name={filters.quickMeal ? "checkmark-circle" : "ellipse-outline"} 
                    size={16} 
                    color={filters.quickMeal ? "#fff" : "#666"} 
                  />
                  <Text style={[
                    styles.filterOptionText,
                    filters.quickMeal && styles.filterOptionTextActive,
                  ]}>
                    Quick Meal (&lt;30 min)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOption,
                    styles.toggleOption,
                    filters.protein && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({...filters, protein: !filters.protein})}
                >
                  <Ionicons 
                    name={filters.protein ? "checkmark-circle" : "ellipse-outline"} 
                    size={16} 
                    color={filters.protein ? "#fff" : "#666"} 
                  />
                  <Text style={[
                    styles.filterOptionText,
                    filters.protein && styles.filterOptionTextActive,
                  ]}>
                    High Protein
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOption,
                    styles.toggleOption,
                    filters.familyFriendly && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({...filters, familyFriendly: !filters.familyFriendly})}
                >
                  <Ionicons 
                    name={filters.familyFriendly ? "checkmark-circle" : "ellipse-outline"} 
                    size={16} 
                    color={filters.familyFriendly ? "#fff" : "#666"} 
                  />
                  <Text style={[
                    styles.filterOptionText,
                    filters.familyFriendly && styles.filterOptionTextActive,
                  ]}>
                    Family-Friendly
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterOption,
                    styles.toggleOption,
                    filters.shareable && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({...filters, shareable: !filters.shareable})}
                >
                  <Ionicons 
                    name={filters.shareable ? "checkmark-circle" : "ellipse-outline"} 
                    size={16} 
                    color={filters.shareable ? "#fff" : "#666"} 
                  />
                  <Text style={[
                    styles.filterOptionText,
                    filters.shareable && styles.filterOptionTextActive,
                  ]}>
                    Shareable
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
            </ScrollView>

            <View style={styles.filterButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.clearButton]}
                onPress={clearFilters}
              >
                <Ionicons name="close-circle-outline" size={20} color="#666" />
                <Text style={styles.clearButtonText}>Clear All</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, styles.cookButton]}
                onPress={() => setShowFiltersModal(false)}
              >
                <Ionicons name="checkmark-circle" size={20} color="#fff" />
                <Text style={styles.modalButtonText}>Confirm Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.lightGray,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: Colors.darkGray,
    textAlign: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 16,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.primary,
  },
  headerIcons: {
    flexDirection: 'row',
    gap: 16,
  },
  iconButton: {
    padding: 8,
  },
  swiperContainer: {
    flex: 1,
    paddingTop: 20,
  },
  card: {
    height: height * 0.65,
    borderRadius: 20,
    backgroundColor: Colors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  cardImage: {
    width: '100%',
    height: '60%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  heartButton: {
    position: 'absolute',
    top: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
    zIndex: 10,
  },
  cardContent: {
    padding: 20,
  },
  cardTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.charcoal,
    marginBottom: 8,
  },
  cardDescription: {
    fontSize: 14,
    color: Colors.darkGray,
    marginBottom: 16,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    gap: 4,
  },
  tagText: {
    fontSize: 12,
    color: '#666',
  },
  distanceTag: {
    backgroundColor: '#E8F8F7',
    borderColor: '#4ECDC4',
  },
  distanceText: {
    fontSize: 12,
    color: '#4ECDC4',
    fontWeight: '600',
  },
  yelpOverlay: {
    position: 'absolute',
    bottom: '41%',
    left: 12,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  yelpRating: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  yelpDistance: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '500',
    opacity: 0.95,
  },
  dietaryContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dietaryTag: {
    backgroundColor: '#E8F5E9',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  dietaryText: {
    fontSize: 11,
    color: '#4CAF50',
    fontWeight: '500',
  },
  buttonsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 32,
    paddingVertical: 24,
  },
  actionButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  dislikeButton: {
    backgroundColor: '#fff',
  },
  likeButton: {
    backgroundColor: '#fff',
  },
  noMoreCards: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noMoreCardsText: {
    fontSize: 18,
    color: Colors.mediumGray,
    marginTop: 16,
  },
  reloadButton: {
    marginTop: 24,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 24,
  },
  reloadButtonText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.charcoal,
    textAlign: 'center',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 16,
    color: Colors.darkGray,
    textAlign: 'center',
    marginBottom: 8,
  },
  modalDescription: {
    fontSize: 14,
    color: Colors.mediumGray,
    textAlign: 'center',
    marginBottom: 24,
  },
  modalButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
    gap: 16,
  },
  cookButton: {
    backgroundColor: Colors.primary,
  },
  eatButton: {
    backgroundColor: '#4ECDC4',
  },
  modalButtonText: {
    flex: 1,
    fontSize: 18,
    fontWeight: 'bold',
    color: Colors.white,
  },
  modalButtonSubtext: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  modalCancelButton: {
    padding: 16,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 16,
    color: '#666',
  },
  filterScrollView: {
    maxHeight: 400,
  },
  filterSection: {
    marginBottom: 24,
  },
  filterLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.charcoal,
    marginBottom: 12,
  },
  filterOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterOption: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: Colors.white,
  },
  filterOptionActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterOptionText: {
    fontSize: 14,
    color: Colors.darkGray,
  },
  filterOptionTextActive: {
    color: Colors.white,
    fontWeight: '600',
  },
  toggleOption: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  filterButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  clearButton: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  clearButtonText: {
    color: '#333',
    fontSize: 16,
    fontWeight: 'bold',
  },
  allergenWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFF3CD',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#FFC107',
  },
  allergenWarningText: {
    flex: 1,
    fontSize: 13,
    color: '#856404',
    lineHeight: 18,
  },
  allergenWarningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3CD',
    padding: 12,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 8,
    borderRadius: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: '#FFC107',
  },
  allergenWarningBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#856404',
    fontWeight: '600',
    lineHeight: 18,
  },
  photoCreditBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  photoCreditText: {
    color: Colors.white,
    fontSize: 10,
    fontWeight: '500',
    opacity: 0.9,
  },
  savedIndicator: {
    position: 'absolute',
    top: 60,
    right: 20,
    backgroundColor: 'rgba(255, 107, 107, 0.9)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    zIndex: 10,
  },
  savedIndicatorText: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  restaurantPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8F9FA',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E9ECEF',
  },
  restaurantPreviewContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  restaurantPreviewText: {
    fontSize: 13,
    color: '#333',
    fontWeight: '500',
    flex: 1,
  },
  restaurantDistanceText: {
    fontSize: 12,
    color: '#4ECDC4',
    fontWeight: '600',
  },

  exhaustedContainer: {
    flex: 1,
    backgroundColor: Colors.cream,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  exhaustedEmoji: {
    fontSize: 80,
    marginBottom: 24,
  },
  exhaustedTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: Colors.darkGray,
    marginBottom: 8,
  },
  exhaustedSubtitle: {
    fontSize: 16,
    color: Colors.mediumGray,
    marginBottom: 32,
    textAlign: 'center',
  },
  exhaustedInvite: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.darkGray,
    marginBottom: 8,
  },
  exhaustedInviteSubtitle: {
    fontSize: 18,
    color: Colors.mediumGray,
    marginBottom: 32,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
    marginBottom: 16,
    gap: 8,
  },
  shareButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  resetButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  resetButtonText: {
    color: Colors.mediumGray,
    fontSize: 16,
  },
  savedToFavoritesText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
});
