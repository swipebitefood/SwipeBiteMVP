import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { Ionicons } from '@expo/vector-icons';

const CUISINES = [
  'American', 'Italian', 'Japanese', 'Chinese', 'Mexican',
  'Thai', 'Indian', 'Mediterranean', 'French', 'Korean',
  'Vietnamese', 'Spanish', 'Greek'
];

const DIETARY = [
  'Vegetarian', 'Vegan', 'Gluten-Free', 'Dairy-Free',
  'Nut-Free', 'Halal', 'Kosher', 'Keto', 'Paleo'
];

const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Dessert', 'Snacks'];

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [selectedCuisines, setSelectedCuisines] = useState<string[]>([]);
  const [selectedDietary, setSelectedDietary] = useState<string[]>([]);
  const [selectedMealTypes, setSelectedMealTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { updatePreferences } = useAuth();

  const toggleSelection = (item: string, list: string[], setList: (list: string[]) => void) => {
    if (list.includes(item)) {
      setList(list.filter(i => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const handleNext = () => {
    if (step === 1 && selectedCuisines.length === 0) {
      Alert.alert('Selection Required', 'Please select at least one cuisine');
      return;
    }
    if (step < 3) {
      setStep(step + 1);
    } else {
      handleComplete();
    }
  };

  const handleComplete = async () => {
    if (selectedMealTypes.length === 0) {
      Alert.alert('Selection Required', 'Please select at least one meal type');
      return;
    }

    setLoading(true);
    try {
      await updatePreferences({
        cuisines: selectedCuisines,
        dietary_restrictions: selectedDietary,
        allergies: [],
        meal_types: selectedMealTypes,
      });
      router.replace('/(tabs)');
    } catch (error) {
      Alert.alert('Error', 'Failed to save preferences');
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 1:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepHeader}>
              <Ionicons name="restaurant" size={48} color="#FF6B6B" />
              <Text style={styles.stepTitle}>What cuisines do you like?</Text>
              <Text style={styles.stepSubtitle}>Select all that apply</Text>
            </View>
            <View style={styles.optionsGrid}>
              {CUISINES.map(cuisine => (
                <TouchableOpacity
                  key={cuisine}
                  style={[
                    styles.option,
                    selectedCuisines.includes(cuisine) && styles.optionSelected,
                  ]}
                  onPress={() => toggleSelection(cuisine, selectedCuisines, setSelectedCuisines)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      selectedCuisines.includes(cuisine) && styles.optionTextSelected,
                    ]}
                  >
                    {cuisine}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        );
      case 2:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepHeader}>
              <Ionicons name="leaf" size={48} color="#FF6B6B" />
              <Text style={styles.stepTitle}>Dietary preferences</Text>
              <Text style={styles.stepSubtitle}>Optional - skip if none apply</Text>
            </View>
            <View style={styles.optionsGrid}>
              {DIETARY.map(diet => (
                <TouchableOpacity
                  key={diet}
                  style={[
                    styles.option,
                    selectedDietary.includes(diet) && styles.optionSelected,
                  ]}
                  onPress={() => toggleSelection(diet, selectedDietary, setSelectedDietary)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      selectedDietary.includes(diet) && styles.optionTextSelected,
                    ]}
                  >
                    {diet}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        );
      case 3:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepHeader}>
              <Ionicons name="time" size={48} color="#FF6B6B" />
              <Text style={styles.stepTitle}>What meals are you looking for?</Text>
              <Text style={styles.stepSubtitle}>Select all that apply</Text>
            </View>
            <View style={styles.optionsGrid}>
              {MEAL_TYPES.map(meal => (
                <TouchableOpacity
                  key={meal}
                  style={[
                    styles.option,
                    selectedMealTypes.includes(meal) && styles.optionSelected,
                  ]}
                  onPress={() => toggleSelection(meal, selectedMealTypes, setSelectedMealTypes)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      selectedMealTypes.includes(meal) && styles.optionTextSelected,
                    ]}
                  >
                    {meal}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        );
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.progressBar}>
        {[1, 2, 3].map(i => (
          <View
            key={i}
            style={[
              styles.progressDot,
              i <= step && styles.progressDotActive,
            ]}
          />
        ))}
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        {renderStep()}
      </ScrollView>

      <View style={styles.footer}>
        {step > 1 && (
          <TouchableOpacity
            style={[styles.button, styles.buttonSecondary]}
            onPress={() => setStep(step - 1)}
          >
            <Text style={styles.buttonSecondaryText}>Back</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.button, styles.buttonPrimary, step === 1 && { flex: 1 }]}
          onPress={handleNext}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonPrimaryText}>
              {step === 3 ? 'Get Started' : 'Next'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  progressBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 8,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ddd',
  },
  progressDotActive: {
    backgroundColor: '#FF6B6B',
    width: 24,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 24,
  },
  stepContainer: {
    flex: 1,
  },
  stepHeader: {
    alignItems: 'center',
    marginBottom: 32,
  },
  stepTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 16,
    textAlign: 'center',
  },
  stepSubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 8,
    textAlign: 'center',
  },
  optionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  option: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#ddd',
    backgroundColor: '#fff',
  },
  optionSelected: {
    borderColor: '#FF6B6B',
    backgroundColor: '#FF6B6B',
  },
  optionText: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
  },
  optionTextSelected: {
    color: '#fff',
  },
  footer: {
    flexDirection: 'row',
    padding: 24,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  button: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonPrimary: {
    backgroundColor: '#FF6B6B',
  },
  buttonPrimaryText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  buttonSecondary: {
    backgroundColor: '#f5f5f5',
  },
  buttonSecondaryText: {
    color: '#333',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
