import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, SafeAreaView, ActivityIndicator } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from 'expo-router';

const Q1_OPTIONS = ["Exploring somewhere new", "Making something with my hands", "Hanging out with people", "A lazy day at home"];
const Q2_OPTIONS = ["Discover a hidden gem", "Try something I've never eaten", "Get some exercise", "Take photos of interesting things"];
const Q3_CHIPS = ["Outdoors", "Food & Drink", "Creative", "Social", "Fitness", "Photography", "Local History", "Random / Spontaneous"];

export default function QuestionnaireScreen() {
  const colors = useColors();
  const router = useRouter();
  const { updateUser } = useAuth();
  
  const [q1, setQ1] = useState<string | null>(null);
  const [q2, setQ2] = useState<string | null>(null);
  const [q3, setQ3] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const toggleChip = (chip: string) => {
    setQ3(prev => prev.includes(chip) ? prev.filter(c => c !== chip) : [...prev, chip]);
  };

  const handleContinue = async () => {
    if (!q1 || !q2) return;
    setIsSaving(true);
    try {
      await updateUser({ questionnaire_profile: { q1, q2, q3 } });
      router.push('/(onboarding)/location');
    } catch (e) {
      console.error(e);
      setIsSaving(false);
    }
  };

  const isContinueEnabled = q1 && q2;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[styles.progress, { color: colors.mutedForeground }]}>Step 1 of 3</Text>
          <Text style={[styles.title, { color: colors.foreground }]}>Quick questions</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>Helps us find the right sidequests for you.</Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.questionLabel, { color: colors.foreground }]}>Which sounds more like a good Saturday?</Text>
          {Q1_OPTIONS.map(opt => {
            const selected = q1 === opt;
            return (
              <TouchableOpacity key={opt} style={[styles.radioRow, { borderColor: colors.border }]} onPress={() => setQ1(opt)} activeOpacity={0.7}>
                <Text style={[styles.radioText, { color: colors.foreground }]}>{opt}</Text>
                <View style={[styles.radioCircle, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : 'transparent' }]} />
              </TouchableOpacity>
            )
          })}
        </View>

        <View style={styles.section}>
          <Text style={[styles.questionLabel, { color: colors.foreground }]}>When you're out, you'd rather...</Text>
          {Q2_OPTIONS.map(opt => {
            const selected = q2 === opt;
            return (
              <TouchableOpacity key={opt} style={[styles.radioRow, { borderColor: colors.border }]} onPress={() => setQ2(opt)} activeOpacity={0.7}>
                <Text style={[styles.radioText, { color: colors.foreground }]}>{opt}</Text>
                <View style={[styles.radioCircle, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : 'transparent' }]} />
              </TouchableOpacity>
            )
          })}
        </View>

        <View style={styles.section}>
          <Text style={[styles.questionLabel, { color: colors.foreground }]}>What are you into?</Text>
          <View style={styles.chipContainer}>
            {Q3_CHIPS.map(chip => {
              const selected = q3.includes(chip);
              return (
                <TouchableOpacity 
                  key={chip} 
                  onPress={() => toggleChip(chip)}
                  style={[styles.chip, { backgroundColor: selected ? colors.foreground : colors.muted }]}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : colors.foreground }]}>{chip}</Text>
                </TouchableOpacity>
              )
            })}
          </View>
        </View>
      </ScrollView>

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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 40,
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
  section: {
    marginBottom: 32,
  },
  questionLabel: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 16,
  },
  radioRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  radioText: {
    fontSize: 15,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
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
