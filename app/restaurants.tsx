import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Linking,
  Alert,
  Platform,
  Image,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { usePostHog } from '../contexts/PostHogContext';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { Colors } from '../constants/Colors';
import { sessionTracker } from '../utils/sessionTracker';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;

interface HourPeriod {
  day: number; // 0-6 (Monday-Sunday)
  start: string; // e.g., "0900"
  end: string; // e.g., "2200"
  is_overnight: boolean;
}

interface Restaurant {
  id: string;
  name: string;
  address: string;
  distance: number;
  distance_miles?: number;
  categories: string[];
  latitude: number;
  longitude: number;
  rating?: number;
  review_count?: number;
  user_ratings_total?: number;
  price?: string;
  price_level?: number;
  photo_url?: string;
  website?: string;
  hours?: HourPeriod[];
  phone?: string;
  yelp_url?: string;
  is_closed?: boolean;
  delivery_available?: {
    has_delivery: boolean;
    has_pickup: boolean;
    doordash: boolean;
    ubereats: boolean;
    grubhub: boolean;
  };
  takeout_available?: boolean;
  links: {
    yelp?: string;
    google_maps: string;
    doordash: string;
    ubereats: string;
    grubhub: string;
  };
}

const formatHours = (hours?: HourPeriod[]) => {
  if (!hours || hours.length === 0) return 'Hours not available';
  
  const daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const today = new Date().getDay(); // 0 = Sunday, 1 = Monday, etc.
  const todayAdjusted = today === 0 ? 6 : today - 1; // Adjust to 0 = Monday
  
  // Find today's hours
  const todayHours = hours.find(h => h.day === todayAdjusted);
  
  if (!todayHours) return 'Closed today';
  
  // Format time from "0900" to "9:00 AM"
  const formatTime = (time: string) => {
    const hour = parseInt(time.slice(0, 2));
    const minute = time.slice(2, 4);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour > 12 ? hour - 12 : (hour === 0 ? 12 : hour);
    return `${displayHour}:${minute} ${ampm}`;
  };
  
  return `${formatTime(todayHours.start)} - ${formatTime(todayHours.end)}`;
};

export default function RestaurantsScreen() {
  const { dishId, dishName, maxDistance } = useLocalSearchParams();
  const { token } = useAuth();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  // Convert miles to km (1 mile = 1.60934 km)
  const maxDistanceMiles = maxDistance ? parseFloat(maxDistance as string) : 10;
  const maxDistanceKm = maxDistanceMiles * 1.60934;

  useEffect(() => {
    getLocationAndFetchRestaurants();
  }, []);

  const getLocationAndFetchRestaurants = async () => {
    try {
      // Check current permission status
      const { status: existingStatus } = await Location.getForegroundPermissionsAsync();
      
      let finalStatus = existingStatus;
      
      // If not granted, request permission with explanation
      if (existingStatus !== 'granted') {
        Alert.alert(
          '📍 Share Your Location',
          'SwipeBite needs your location to find restaurants near you serving this delicious dish!\n\nWe only use your location to show nearby dining options.',
          [
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => {
                setLoading(false);
              }
            },
            {
              text: 'Share Location',
              onPress: async () => {
                const { status } = await Location.requestForegroundPermissionsAsync();
                finalStatus = status;
                if (status === 'granted') {
                  await getAndUseLocation();
                } else {
                  Alert.alert(
                    'Permission Denied',
                    'To find nearby restaurants, please enable location access in your device Settings → SwipeBite → Location.',
                    [{ text: 'OK', onPress: () => setLoading(false) }]
                  );
                }
              }
            }
          ]
        );
        return;
      }
      
      // Permission already granted, get location
      await getAndUseLocation();
      
    } catch (error) {
      console.error('Error getting location:', error);
      Alert.alert(
        'Location Error',
        'Unable to access your location. Please make sure location services are enabled on your device.',
        [{ text: 'OK', onPress: () => setLoading(false) }]
      );
    }
  };

  const getAndUseLocation = async () => {
    try {
      // Get current location with high accuracy
      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      
      console.log('✅ Using user location:', {
        latitude: currentLocation.coords.latitude,
        longitude: currentLocation.coords.longitude
      });
      
      setLocation(currentLocation);
      await fetchRestaurants(currentLocation.coords.latitude, currentLocation.coords.longitude);
    } catch (error) {
      console.error('Error fetching location:', error);
      Alert.alert(
        'Location Error',
        'Could not determine your location. Please check that location services are enabled.',
        [{ text: 'OK', onPress: () => setLoading(false) }]
      );
    }
  };

  const fetchRestaurants = async (latitude: number, longitude: number) => {
    try {
      // Get user's timezone (e.g., "America/New_York")
      const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      console.log(`🕐 User timezone: ${userTimezone}`);
      
      const response = await axios.get(
        `${API_URL}/api/dishes/${dishId}/restaurants`,
        {
          params: { 
            latitude, 
            longitude,
            user_timezone: userTimezone
          },
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      
      // Filter restaurants by max distance
      const allRestaurants = response.data.restaurants || [];
      console.log(`📍 Found ${allRestaurants.length} restaurants from API`);
      console.log(`🔍 Max distance filter: ${maxDistanceMiles} miles (${maxDistanceKm.toFixed(2)} km)`);
      
      const filteredRestaurants = allRestaurants.filter((restaurant: Restaurant) => {
        const distanceInKm = restaurant.distance / 1000;
        const distanceInMiles = distanceInKm * 0.621371; // Convert km to miles
        console.log(`   ${restaurant.name}: ${distanceInMiles.toFixed(2)} mi (${distanceInKm.toFixed(2)} km) - ${distanceInKm <= maxDistanceKm ? '✅ INCLUDED' : '❌ FILTERED OUT'}`);
        return distanceInKm <= maxDistanceKm;
      });
      
      console.log(`✅ Showing ${filteredRestaurants.length} restaurants after filtering`);
      
      if (filteredRestaurants.length === 0) {
        console.log('⚠️ No restaurants found after filtering');
      }
      
      setRestaurants(filteredRestaurants);
    } catch (error) {
      console.error('❌ Error fetching restaurants:', error);
      if (axios.isAxiosError(error)) {
        console.error('Response data:', error.response?.data);
        console.error('Response status:', error.response?.status);
      }
      Alert.alert('Error', 'Failed to load restaurants. Please try again.');
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  };

  const openLink = (url: string) => {
    Linking.openURL(url).catch(() => {
      Alert.alert('Error', 'Could not open link');
    });
  };

  const posthog = usePostHog();

  const openDeliveryLink = (provider: 'DoorDash' | 'UberEats' | 'Grubhub', url: string, restaurantName: string, hasDeliveryFlag: boolean) => {
    // Track delivery provider click
    sessionTracker.trackDeliveryClick();
    
    if (posthog) {
      posthog.capture('Delivery Provider Clicked', {
        provider,
        dish_name: dishName,
        restaurant_name: restaurantName,
        has_delivery_flag: hasDeliveryFlag,
        session_id: sessionTracker.getSessionId(),
      });
    }
    
    Linking.openURL(url).catch(() => {
      Alert.alert('Error', `Could not open ${provider} link`);
    });
  };

  const openMaps = (restaurant: Restaurant) => {
    const scheme = Platform.select({
      ios: 'maps:',
      android: 'geo:',
    });
    const url = Platform.select({
      ios: `${scheme}?q=${restaurant.latitude},${restaurant.longitude}`,
      android: `${scheme}${restaurant.latitude},${restaurant.longitude}?q=${encodeURIComponent(restaurant.name)}`,
    });

    if (url) {
      Linking.openURL(url).catch(() => {
        Alert.alert('Error', 'Could not open maps');
      });
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF6B6B" />
        <Text style={styles.loadingText}>Finding restaurants near you...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Restaurants Nearby</Text>
        <Text style={styles.subtitle}>Serving {dishName}</Text>
        {location && (
          <View style={styles.locationBadge}>
            <Ionicons name="location" size={14} color="#4ECDC4" />
            <Text style={styles.locationText}>
              Using your current location
            </Text>
          </View>
        )}
      </View>

      {restaurants.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="time-outline" size={64} color="#FF6B6B" />
          <Text style={styles.emptyText}>No Restaurants Currently Open</Text>
          <Text style={styles.emptySubtext}>
            All nearby restaurants serving {dishName} are currently closed.
          </Text>
          <Text style={styles.emptySubtext2}>
            Try again during business hours or select a different dish.
          </Text>
        </View>
      ) : (
        restaurants.map((restaurant, index) => (
          <View key={restaurant.id || index} style={styles.restaurantCard}>
            {restaurant.photo_url && (
              <Image
                source={{ uri: restaurant.photo_url }}
                style={styles.restaurantImage}
                resizeMode="cover"
              />
            )}
            <View style={styles.restaurantHeader}>
              <View style={styles.restaurantInfo}>
                <Text style={styles.restaurantName}>{restaurant.name}</Text>
                <Text style={styles.restaurantAddress}>{restaurant.address}</Text>
                
                {restaurant.hours && (
                  <View style={styles.hoursRow}>
                    <Ionicons name="time" size={16} color="#4CAF50" />
                    <Text style={styles.hoursText}>{formatHours(restaurant.hours)}</Text>
                  </View>
                )}
                
                {restaurant.phone && (
                  <TouchableOpacity
                    style={styles.contactRow}
                    onPress={() => Linking.openURL(`tel:${restaurant.phone}`)}
                  >
                    <Ionicons name="call" size={16} color="#FF5A42" />
                    <Text style={styles.contactText}>{restaurant.phone}</Text>
                  </TouchableOpacity>
                )}
                
                {restaurant.website && (
                  <TouchableOpacity
                    style={styles.contactRow}
                    onPress={() => Linking.openURL(restaurant.website!)}
                  >
                    <Ionicons name="globe" size={16} color="#FF5A42" />
                    <Text style={styles.contactText}>Visit Website</Text>
                  </TouchableOpacity>
                )}
                
                {(restaurant.delivery_available || restaurant.takeout_available) && (
                  <View style={styles.optionsRow}>
                    {restaurant.delivery_available && (
                      <View style={styles.optionBadge}>
                        <Ionicons name="bicycle" size={14} color="#4CAF50" />
                        <Text style={styles.optionText}>Delivery</Text>
                      </View>
                    )}
                    {restaurant.takeout_available && (
                      <View style={styles.optionBadge}>
                        <Ionicons name="bag-handle" size={14} color="#4CAF50" />
                        <Text style={styles.optionText}>Takeout</Text>
                      </View>
                    )}
                  </View>
                )}
                {restaurant.categories && restaurant.categories.length > 0 && (
                  <View style={styles.categoriesContainer}>
                    {restaurant.categories.slice(0, 3).map((cat, i) => (
                      <Text key={i} style={styles.categoryText}>
                        {cat}
                        {i < Math.min(restaurant.categories.length - 1, 2) && ' • '}
                      </Text>
                    ))}
                  </View>
                )}
              </View>
              <View style={styles.distanceContainer}>
                <Ionicons name="walk" size={16} color="#666" />
                <Text style={styles.distanceText}>
                  {((restaurant.distance / 1000) * 0.621371).toFixed(1)} mi
                </Text>
              </View>
            </View>

            <View style={styles.actionsContainer}>
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => openMaps(restaurant)}
              >
                <Ionicons name="navigate" size={20} color="#FFF" />
                <Text style={styles.primaryButtonText}>Get Directions</Text>
              </TouchableOpacity>
              
              {/* Only show delivery apps if restaurant has delivery available */}
              {restaurant.delivery_available && (
                restaurant.delivery_available.doordash || 
                restaurant.delivery_available.ubereats || 
                restaurant.delivery_available.grubhub
              ) && (
                <View style={styles.deliveryAppsContainer}>
                  <Text style={styles.deliveryAppsTitle}>Order for Delivery:</Text>
                  <View style={styles.deliveryAppsRow}>
                    {restaurant.delivery_available?.doordash && (
                      <TouchableOpacity
                        style={styles.deliveryAppButton}
                        onPress={() => openDeliveryLink('DoorDash', restaurant.links.doordash, restaurant.name, restaurant.delivery_available?.has_delivery || false)}
                      >
                        <Ionicons name="bicycle" size={18} color="#FF3008" />
                        <Text style={styles.deliveryAppText}>DoorDash</Text>
                      </TouchableOpacity>
                    )}
                    
                    {restaurant.delivery_available?.ubereats && (
                      <TouchableOpacity
                        style={styles.deliveryAppButton}
                        onPress={() => openDeliveryLink('UberEats', restaurant.links.ubereats, restaurant.name, restaurant.delivery_available?.has_delivery || false)}
                      >
                        <Ionicons name="fast-food" size={18} color="#06C167" />
                        <Text style={styles.deliveryAppText}>Uber Eats</Text>
                      </TouchableOpacity>
                    )}
                    
                    {restaurant.delivery_available?.grubhub && (
                      <TouchableOpacity
                        style={styles.deliveryAppButton}
                        onPress={() => openDeliveryLink('Grubhub', restaurant.links.grubhub, restaurant.name, restaurant.delivery_available?.has_delivery || false)}
                      >
                        <Ionicons name="restaurant" size={18} color="#F63440" />
                        <Text style={styles.deliveryAppText}>Grubhub</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}
              
              {/* Show pickup option if no delivery but pickup available */}
              {restaurant.delivery_available && 
               !restaurant.delivery_available.has_delivery && 
               restaurant.delivery_available.has_pickup && (
                <View style={styles.pickupContainer}>
                  <View style={styles.pickupHeader}>
                    <Ionicons name="bag-handle" size={20} color="#4CAF50" />
                    <Text style={styles.pickupTitle}>Pickup Available</Text>
                  </View>
                  <Text style={styles.pickupSubtext}>
                    Order ahead and pick up at this location
                  </Text>
                </View>
              )}
              
              {/* Show call option if no delivery and no pickup */}
              {restaurant.delivery_available && 
               !restaurant.delivery_available.has_delivery && 
               !restaurant.delivery_available.has_pickup && 
               restaurant.phone && (
                <TouchableOpacity
                  style={styles.callButton}
                  onPress={() => Linking.openURL(`tel:${restaurant.phone}`)}
                >
                  <Ionicons name="call" size={20} color="#FF6B6B" />
                  <Text style={styles.callButtonText}>Call to Order</Text>
                  <Text style={styles.phoneText}>{restaurant.phone}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))
      )}
      
      {/* Powered by Yelp footer */}
      {restaurants.length > 0 && (
        <View style={styles.yelpFooter}>
          <Text style={styles.yelpText}>Powered by Yelp</Text>
        </View>
      )}
    </ScrollView>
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
    backgroundColor: Colors.white,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: Colors.darkGray,
  },
  header: {
    backgroundColor: Colors.white,
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.charcoal,
  },
  subtitle: {
    fontSize: 14,
    color: Colors.darkGray,
    marginTop: 4,
  },
  locationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#E8F8F7',
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  locationText: {
    fontSize: 12,
    color: '#4ECDC4',
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 64,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#999',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  emptySubtext2: {
    fontSize: 13,
    color: '#ccc',
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  restaurantCard: {
    backgroundColor: Colors.white,
    margin: 16,
    marginTop: 12,
    padding: 16,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  restaurantImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: '#f0f0f0',
  },
  restaurantImage: {
    width: '100%',
    height: 150,
    borderRadius: 12,
    marginBottom: 16,
  },
  restaurantHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  restaurantInfo: {
    flex: 1,
  },
  restaurantName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: Colors.charcoal,
    marginBottom: 4,
  },
  restaurantAddress: {
    fontSize: 14,
    color: Colors.darkGray,
    marginBottom: 8,
  },
  categoriesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  categoryText: {
    fontSize: 12,
    color: '#999',
  },
  distanceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  distanceText: {
    fontSize: 14,
    color: '#666',
  },
  actionsContainer: {
    marginTop: 12,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    padding: 16,
    borderRadius: 12,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  primaryButtonText: {
    marginLeft: 8,
    fontSize: 16,
    color: Colors.white,
    fontWeight: '600',
  },
  deliveryHint: {
    marginTop: 12,
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    fontStyle: 'italic',
    paddingHorizontal: 16,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 6,
  },
  contactText: {
    fontSize: 14,
    color: '#FF5A42',
    textDecorationLine: 'underline',
  },
  hoursRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 6,
  },
  hoursText: {
    fontSize: 14,
    color: '#4CAF50',
    fontWeight: '500',
  },
  optionsRow: {
    flexDirection: 'row',
    marginTop: 12,
    gap: 8,
  },
  optionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  optionText: {
    fontSize: 12,
    color: '#4CAF50',
    fontWeight: '600',
  },
  deliveryAppsContainer: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  deliveryAppsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  deliveryAppsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  deliveryAppButton: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    gap: 6,
  },
  deliveryAppText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#333',
    textAlign: 'center',
  },
  yelpFooter: {
    alignItems: 'center',
    paddingVertical: 20,
    paddingBottom: 30,
    marginTop: 10,
  },
  yelpText: {
    fontSize: 12,
    color: '#999',
    fontStyle: 'italic',
  },
  pickupContainer: {
    backgroundColor: '#f0f9f0',
    borderRadius: 8,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#4CAF50',
  },
  pickupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  pickupTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#4CAF50',
  },
  pickupSubtext: {
    fontSize: 13,
    color: '#666',
    marginTop: 4,
  },
  callButton: {
    backgroundColor: '#fff0f0',
    borderRadius: 8,
    padding: 16,
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#FF6B6B',
  },
  callButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FF6B6B',
    flex: 1,
  },
  phoneText: {
    fontSize: 14,
    color: '#666',
  },
});
