import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Colors } from '../../constants/Colors';
import { usePostHog } from '../../contexts/PostHogContext';

export default function AboutScreen() {
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const posthog = usePostHog();
  const version = Constants.expoConfig?.version || '1.0';

  React.useEffect(() => {
    if (posthog) {
      posthog.capture('About Screen Viewed');
    }
  }, []);

  const openPrivacyPolicy = () => {
    setShowPrivacyModal(true);
    if (posthog) {
      posthog.capture('Privacy Policy Viewed');
    }
  };

  const openTermsOfService = () => {
    setShowTermsModal(true);
    if (posthog) {
      posthog.capture('Terms Viewed');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Ionicons name="restaurant" size={60} color="#FF6B6B" />
          <Text style={styles.appName}>SwipeBite</Text>
          <Text style={styles.trademark}>™ Trademark Pending</Text>
          <Text style={styles.tagline}>Discover. Swipe. Eat.</Text>
        </View>

        {/* Legal Section */}
        <View style={styles.legalSection}>
          <TouchableOpacity
            style={styles.legalRow}
            onPress={openPrivacyPolicy}
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="shield-checkmark" size={24} color="#4CAF50" />
              <Text style={styles.legalText}>Privacy Policy</Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color={Colors.mediumGray} />
          </TouchableOpacity>

          <View style={styles.legalSeparator} />

          <TouchableOpacity
            style={styles.legalRow}
            onPress={openTermsOfService}
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="document-text" size={24} color={Colors.primary} />
              <Text style={styles.legalText}>Terms of Service</Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color={Colors.mediumGray} />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <View style={styles.iconHeader}>
            <Ionicons name="restaurant-outline" size={24} color="#FF6B6B" />
            <Text style={styles.sectionTitle}>About SwipeBite</Text>
          </View>
          <Text style={styles.sectionText}>
            SwipeBite helps you discover delicious dishes and find nearby restaurants. Swipe through curated food options, save your favorites, get recipes, and discover local restaurants powered by Yelp.
          </Text>
        </View>

        <View style={styles.section}>
          <View style={styles.iconHeader}>
            <Ionicons name="people" size={24} color="#FF6B6B" />
            <Text style={styles.sectionTitle}>Our Team</Text>
          </View>
          <Text style={styles.sectionText}>
            Co-founders: Layne Larson & Ian Strum
          </Text>
        </View>

        <View style={styles.section}>
          <View style={styles.iconHeader}>
            <Ionicons name="mail" size={24} color="#FF6B6B" />
            <Text style={styles.sectionTitle}>Contact Us</Text>
          </View>
          <Text style={styles.sectionText}>
            Email: SwipeBiteFood@gmail.com
          </Text>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Made with ❤️ in Denver
          </Text>
          <Text style={styles.versionText}>Version {version}</Text>
          <Text style={styles.poweredBy}>
            Restaurant data powered by Yelp
          </Text>
        </View>
      </ScrollView>

      {/* Privacy Policy Modal */}
      <Modal
        visible={showPrivacyModal}
        animationType="slide"
        presentationStyle="fullScreen"
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Privacy Policy</Text>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowPrivacyModal(false)}
            >
              <Ionicons name="close" size={28} color={Colors.darkGray} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalContent}>
            <Text style={styles.modalText}>
              We use your location to show nearby restaurants.
              {'\n\n'}
              We earn a small commission when you order via DoorDash, Uber Eats, Grubhub, or shop ingredients on Instacart — at no extra cost to you.
              {'\n\n'}
              Analytics are anonymized via PostHog. No personal data is sold.
              {'\n\n'}
              Full policy: https://swipebite.app/privacy
            </Text>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Terms of Service Modal */}
      <Modal
        visible={showTermsModal}
        animationType="slide"
        presentationStyle="fullScreen"
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Terms of Service</Text>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowTermsModal(false)}
            >
              <Ionicons name="close" size={28} color={Colors.darkGray} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalContent}>
            <Text style={styles.modalText}>
              By using SwipeBite you agree to:
              {'\n\n'}
              • No bots or automated swiping
              {'\n\n'}
              • You are responsible for orders placed through partner links
              {'\n\n'}
              • We are not liable for restaurant accuracy or delivery issues
              {'\n\n'}
              Full terms: https://swipebite.app/terms
            </Text>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 30,
  },
  appName: {
    fontSize: 32,
    fontWeight: 'bold',
    color: Colors.primary,
    marginTop: 10,
  },
  trademark: {
    fontSize: 11,
    color: Colors.mediumGray,
    marginTop: 2,
    fontStyle: 'italic',
  },
  tagline: {
    fontSize: 16,
    color: Colors.darkGray,
    marginTop: 8,
  },
  section: {
    marginBottom: 24,
  },
  iconHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: Colors.charcoal,
    marginLeft: 8,
  },
  sectionText: {
    fontSize: 15,
    lineHeight: 24,
    color: Colors.darkGray,
  },
  highlightBox: {
    backgroundColor: '#E8F5E9',
    borderLeftWidth: 4,
    borderLeftColor: '#4CAF50',
    padding: 20,
    borderRadius: 8,
    marginBottom: 24,
    alignItems: 'center',
  },
  highlightIcon: {
    marginBottom: 10,
  },
  highlightTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#2E7D32',
    marginBottom: 8,
    textAlign: 'center',
  },
  highlightText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#2E7D32',
    textAlign: 'center',
  },
  footer: {
    alignItems: 'center',
    marginTop: 30,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  footerText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 5,
  },
  versionText: {
    fontSize: 12,
    color: '#999',
    marginTop: 5,
  },
  poweredBy: {
    fontSize: 11,
    color: '#999',
    marginTop: 10,
    fontStyle: 'italic',
  },
  legalSection: {
    backgroundColor: 'white',
    borderRadius: 12,
    marginBottom: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  legalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  legalText: {
    fontSize: 16,
    color: Colors.darkGray,
    fontWeight: '500',
  },
  legalSeparator: {
    height: 1,
    backgroundColor: Colors.lightGray,
    marginLeft: 52,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: Colors.cream,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.lightGray,
    position: 'relative',
    backgroundColor: 'white',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: Colors.darkGray,
  },
  closeButton: {
    position: 'absolute',
    right: 16,
    top: 16,
    padding: 8,
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  modalText: {
    fontSize: 16,
    lineHeight: 26,
    color: Colors.darkGray,
  },
});
