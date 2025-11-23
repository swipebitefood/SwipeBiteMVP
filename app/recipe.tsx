import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Linking,
  Image,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { usePostHog } from '../contexts/PostHogContext';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import Constants from 'expo-constants';
import { Colors } from '../constants/Colors';
import { sessionTracker } from '../utils/sessionTracker';

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;

interface Recipe {
  name: string;
  image: string;
  ingredients: string[];
  instructions: string[];
  servings: number;
  readyInMinutes: number;
}

export default function RecipeScreen() {
  const { dishId, dishName } = useLocalSearchParams();
  const { token } = useAuth();
  const posthog = usePostHog();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    fetchRecipe();
  }, []);

  const fetchRecipe = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/dishes/${dishId}/recipe`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setRecipe(response.data);
    } catch (error) {
      console.error('Error fetching recipe:', error);
      Alert.alert('Error', 'Failed to load recipe');
    } finally {
      setLoading(false);
    }
  };

  const openInstacart = async () => {
    const searchQuery = encodeURIComponent(dishName as string);
    
    // Use Instacart web URL - works on all platforms and will prompt to open app if installed
    const instacartUrl = `https://www.instacart.com/store/s?k=${searchQuery}`;
    
    console.log('Opening Instacart with URL:', instacartUrl);
    
    // Track Instacart Cart Filled
    if (posthog && recipe) {
      const ingredientCount = recipe.ingredients?.length || 0;
      
      posthog.capture('Instacart Cart Filled', {
        dish_name: dishName,
        ingredient_count: ingredientCount,
        session_id: sessionTracker.getSessionId(),
      });
    }

    try {
      const supported = await Linking.canOpenURL(instacartUrl);
      console.log('Can open URL:', supported);
      
      if (supported) {
        await Linking.openURL(instacartUrl);
        console.log('Successfully opened Instacart');
      } else {
        throw new Error('URL not supported');
      }
    } catch (error) {
      console.error('Error opening Instacart:', error);
      Alert.alert(
        'Unable to Open Link',
        'Could not open Instacart. Please check your internet connection and try again.',
        [{ text: 'OK' }]
      );
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF6B6B" />
      </View>
    );
  }

  if (!recipe) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Recipe not found</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      {recipe.image && (
        <Image source={{ uri: recipe.image }} style={styles.image} />
      )}

      <View style={styles.content}>
        <Text style={styles.title}>{recipe.name}</Text>

        <View style={styles.metaContainer}>
          <View style={styles.metaItem}>
            <Ionicons name="people-outline" size={20} color="#666" />
            <Text style={styles.metaText}>{recipe.servings} servings</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="time-outline" size={20} color="#666" />
            <Text style={styles.metaText}>{recipe.readyInMinutes} min</Text>
          </View>
          {recipe.difficulty && (
            <View style={styles.metaItem}>
              <Ionicons name="bar-chart-outline" size={20} color="#666" />
              <Text style={styles.metaText}>{recipe.difficulty}</Text>
            </View>
          )}
          {recipe.calories && (
            <View style={styles.metaItem}>
              <Ionicons name="flame-outline" size={20} color="#666" />
              <Text style={styles.metaText}>{recipe.calories} cal</Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ingredients</Text>
          {recipe.ingredients.map((ingredient, index) => (
            <View key={index} style={styles.ingredientItem}>
              <View style={styles.bullet} />
              <Text style={styles.ingredientText}>{ingredient}</Text>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Instructions</Text>
          {recipe.instructions.map((instruction, index) => (
            <View key={index} style={styles.instructionItem}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>{index + 1}</Text>
              </View>
              <Text style={styles.instructionText}>{instruction}</Text>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Get Ingredients Delivered</Text>
          <Text style={styles.sectionSubtitle}>
            Order all ingredients with same-day delivery:
          </Text>

          <TouchableOpacity
            style={styles.instacartButtonFull}
            onPress={openInstacart}
          >
            <View style={styles.instacartContent}>
              <View style={styles.instacartIconContainer}>
                <Ionicons name="cart" size={32} color="#43B02A" />
              </View>
              <View style={styles.instacartTextContainer}>
                <Text style={styles.instacartTitle}>Shop on Instacart</Text>
                <Text style={styles.instacartSubtitle}>Same-day delivery • Fresh ingredients</Text>
              </View>
              <Ionicons name="chevron-forward" size={24} color="#43B02A" />
            </View>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.white,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.white,
  },
  errorText: {
    fontSize: 16,
    color: Colors.mediumGray,
  },
  image: {
    width: '100%',
    height: 250,
  },
  content: {
    padding: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.charcoal,
    marginBottom: 16,
  },
  metaContainer: {
    flexDirection: 'row',
    gap: 24,
    marginBottom: 24,
    paddingBottom: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 14,
    color: '#666',
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: Colors.charcoal,
    marginBottom: 16,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: Colors.darkGray,
    marginBottom: 16,
  },
  ingredientItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
    marginTop: 7,
    marginRight: 12,
  },
  ingredientText: {
    flex: 1,
    fontSize: 16,
    color: Colors.charcoal,
    lineHeight: 24,
  },
  instructionItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  stepNumber: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  stepNumberText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: Colors.white,
  },
  instructionText: {
    flex: 1,
    fontSize: 16,
    color: Colors.charcoal,
    lineHeight: 24,
  },
  instacartButtonFull: {
    backgroundColor: '#F7F9F6',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#43B02A',
    padding: 20,
    marginTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  instacartContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  instacartIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#43B02A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  instacartTextContainer: {
    flex: 1,
  },
  instacartTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#43B02A',
    marginBottom: 4,
  },
  instacartSubtitle: {
    fontSize: 14,
    color: Colors.darkGray,
    fontWeight: '500',
  },
});
