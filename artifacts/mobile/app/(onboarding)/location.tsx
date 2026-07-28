import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from 'expo-router';

const SUGGESTIONS = ["New York, NY", "London, UK", "Los Angeles, CA", "Chicago, IL", "Sydney, AU", "Toronto, CA"];

export default function LocationScreen() {
  const colors = useColors();
  const router = useRouter();
  const { updateUser } = useAuth();
  
  const [location, setLocation] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleContinue = async () => {
    if (location.length < 2) return;
    setIsSaving(true);
    try {
      await updateUser({ home_location: location });
      router.push('/(onboarding)/invite');
    } catch (e) {
      console.error(e);
      setIsSaving(false);
    }
  };

  const isContinueEnabled = location.length >= 2;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={styles.content}>
          <View style={styles.header}>
            <Text style={[styles.progress, { color: colors.mutedForeground }]}>Step 2 of 3</Text>
            <Text style={[styles.title, { color: colors.foreground }]}>Where are you based?</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              We'll use this to suggest nearby sidequests. You can change this later.
            </Text>
          </View>

          <View style={styles.inputContainer}>
            <TextInput
              style={[styles.input, { borderColor: colors.border, backgroundColor: '#FFFFFF', color: colors.foreground }]}
              placeholder="e.g. Brooklyn, NY"
              placeholderTextColor={colors.mutedForeground}
              value={location}
              onChangeText={setLocation}
              autoFocus
              autoCapitalize="words"
            />
          </View>

          <View style={styles.suggestionsContainer}>
            {SUGGESTIONS.map(city => (
              <TouchableOpacity
                key={city}
                style={[styles.suggestionPill, { borderColor: colors.border, backgroundColor: '#FFFFFF' }]}
                onPress={() => setLocation(city)}
                activeOpacity={0.7}
              >
                <Text style={[styles.suggestionText, { color: colors.foreground }]}>{city}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.continueButton, 
              { backgroundColor: isContinueEnabled ? colors.foreground : colors.muted }
            ]}
            onPress={handleContinue}
            disabled={!isContinueEnabled || isSaving}
          >
            {isSaving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={[styles.continueButtonText, { color: isContinueEnabled ? '#FFFFFF' : colors.mutedForeground }]}>
                Continue
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: 24,
  },
  header: {
    marginBottom: 32,
    paddingTop: 10,
  },
  progress: {
    fontSize: 14,
    marginBottom: 16,
    textAlign: 'right',
  },
  title: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 28,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
  },
  inputContainer: {
    marginBottom: 24,
  },
  input: {
    height: 60,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 20,
    fontSize: 16,
  },
  suggestionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  suggestionPill: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
  },
  suggestionText: {
    fontSize: 14,
  },
  footer: {
    padding: 24,
    paddingBottom: 40,
  },
  continueButton: {
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueButtonText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 16,
  },
});
