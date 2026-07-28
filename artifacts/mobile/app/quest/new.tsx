import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  SafeAreaView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useRouter } from 'expo-router';
import {
  useGetQuestSuggestions,
  useSuggestCheckpoints,
  useCreateQuest,
  useStartQuest,
  type SuggestedQuest,
} from '@workspace/api-client-react';

const CATEGORIES: { key: string; label: string }[] = [
  { key: 'creative', label: 'Creative' },
  { key: 'outdoors', label: 'Outdoors' },
  { key: 'random', label: 'Random' },
];

const CATEGORY_LABEL_COLOR: Record<string, string> = {
  creative: '#2A5FB0',
  outdoors: '#177A4E',
  random: '#8A6A17',
};

export default function NewQuestScreen() {
  const colors = useColors();
  const router = useRouter();

  const { data: suggestions, isLoading: suggestionsLoading } = useGetQuestSuggestions();
  const suggestCheckpoints = useSuggestCheckpoints();
  const createQuest = useCreateQuest();
  const startQuest = useStartQuest();

  const [launching, setLaunching] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('creative');
  const [checkpointsText, setCheckpointsText] = useState('');
  const [generating, setGenerating] = useState(false);

  const launchQuest = async (
    questName: string,
    questCategory: string,
    checkpoints: string[],
    totalSeconds?: number,
  ) => {
    if (launching) return;
    setLaunching(true);
    try {
      const created = await createQuest.mutateAsync({
        data: {
          name: questName,
          category: questCategory,
          checkpoints,
          ...(totalSeconds ? { total_seconds: totalSeconds } : {}),
        },
      });
      await startQuest.mutateAsync({ id: created.id });
      router.replace(`/quest/${created.id}`);
    } catch (e) {
      console.error('Failed to launch quest', e);
      Alert.alert("Couldn't start that quest", 'Please try again.');
      setLaunching(false);
    }
  };

  const handleStartSuggestion = (s: SuggestedQuest) => {
    launchQuest(s.name, s.category, s.checkpoints, s.total_seconds);
  };

  const handleGenerateCheckpoints = async () => {
    if (!name.trim()) {
      Alert.alert('Name your sidequest first', 'Give it a name so we know what to generate checkpoints for.');
      return;
    }
    setGenerating(true);
    try {
      const res = await suggestCheckpoints.mutateAsync({
        data: { name: name.trim(), category },
      });
      setCheckpointsText(res.checkpoints.join('\n'));
    } catch (e) {
      console.error('Failed to generate checkpoints', e);
    } finally {
      setGenerating(false);
    }
  };

  const handleStartSelfAuthored = () => {
    const checkpoints = checkpointsText
      .split('\n')
      .map((c) => c.trim())
      .filter(Boolean);
    if (!name.trim()) {
      Alert.alert('Name required', 'Give your sidequest a name.');
      return;
    }
    if (checkpoints.length === 0) {
      Alert.alert('Checkpoints required', 'Add at least one checkpoint, or tap "Generate checkpoints for me".');
      return;
    }
    launchQuest(name.trim(), category, checkpoints);
  };

  const [hero, ...rest] = suggestions ?? [];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.foreground }]}>New quest</Text>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12}>
          <Text style={[styles.close, { color: colors.mutedForeground }]}>✕</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Text style={[styles.eyebrow, { color: colors.mutedForeground }]}>
          TODAY'S SIDEQUESTS — PICKED FOR YOU
        </Text>

        {suggestionsLoading && (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: 20 }} />
        )}

        {hero && (
          <View style={[styles.heroCard, { backgroundColor: colors.foreground }]}>
            <View style={styles.metaRow}>
              <Text style={[styles.catLabelHero, { color: colors.primary }]}>
                {hero.category.toUpperCase()}
              </Text>
              <Text style={styles.catMetaHero}>
                {' '}· {hero.checkpoints.length} checkpoints · ~{Math.round(hero.total_seconds / 60)}m
              </Text>
            </View>
            <Text style={styles.heroTitle}>{hero.name}</Text>
            <TouchableOpacity
              style={[styles.startButton, { backgroundColor: colors.primary }]}
              onPress={() => handleStartSuggestion(hero)}
              disabled={launching}
              activeOpacity={0.85}
            >
              {launching ? (
                <ActivityIndicator color={colors.primaryForeground} />
              ) : (
                <Text style={[styles.startButtonText, { color: colors.primaryForeground }]}>
                  Start this quest
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {rest.map((s, i) => (
          <TouchableOpacity
            key={i}
            style={[styles.suggestCard, { borderColor: colors.border, backgroundColor: colors.card }]}
            onPress={() => handleStartSuggestion(s)}
            disabled={launching}
            activeOpacity={0.7}
          >
            <View style={styles.metaRow}>
              <Text style={[styles.catLabel, { color: CATEGORY_LABEL_COLOR[s.category] ?? colors.mutedForeground }]}>
                {s.category.toUpperCase()}
              </Text>
              <Text style={[styles.catMeta, { color: colors.mutedForeground }]}>
                {' '}· {s.checkpoints.length} checkpoints · ~{Math.round(s.total_seconds / 60)}m
              </Text>
            </View>
            <Text style={[styles.suggestTitle, { color: colors.foreground }]}>{s.name}</Text>
            <Text style={[styles.tapHint, { color: colors.mutedForeground }]}>Tap to start →</Text>
          </TouchableOpacity>
        ))}

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          <Text style={[styles.dividerText, { color: colors.mutedForeground }]}>or write your own</Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
        </View>

        <View style={[styles.writeCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <TextInput
            style={[styles.nameInput, { color: colors.foreground, borderColor: colors.border }]}
            placeholder="Name your sidequest…"
            placeholderTextColor={colors.mutedForeground}
            value={name}
            onChangeText={setName}
          />

          <View style={styles.segRow}>
            <View style={[styles.seg, { backgroundColor: colors.foreground }]}>
              <Text style={styles.segTextOn}>Solo</Text>
            </View>
            <TouchableOpacity
              style={[styles.seg, styles.segOff, { borderColor: colors.border }]}
              onPress={() =>
                Alert.alert('Coming soon', 'Together quests arrive in a later phase — solo works today.')
              }
            >
              <Text style={[styles.segTextOff, { color: colors.mutedForeground }]}>Together</Text>
            </TouchableOpacity>
            <View style={{ flex: 1 }} />
            {CATEGORIES.map((c) => (
              <TouchableOpacity
                key={c.key}
                style={[
                  styles.seg,
                  category === c.key
                    ? { backgroundColor: colors.foreground }
                    : [styles.segOff, { borderColor: colors.border }],
                ]}
                onPress={() => setCategory(c.key)}
              >
                <Text style={category === c.key ? styles.segTextOn : [styles.segTextOff, { color: colors.mutedForeground }]}>
                  {c.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TextInput
            style={[styles.checkpointsInput, { color: colors.foreground, borderColor: colors.border }]}
            placeholder={'One checkpoint per line…'}
            placeholderTextColor={colors.mutedForeground}
            value={checkpointsText}
            onChangeText={setCheckpointsText}
            multiline
            numberOfLines={4}
          />

          <TouchableOpacity onPress={handleGenerateCheckpoints} disabled={generating}>
            <Text style={[styles.genLink, { color: colors.primary }]}>
              {generating ? 'Generating…' : '✦ Generate checkpoints for me'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.startButton, { backgroundColor: colors.foreground, marginTop: 4 }]}
            onPress={handleStartSelfAuthored}
            disabled={launching}
            activeOpacity={0.85}
          >
            {launching ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={[styles.startButtonText, { color: '#FFFFFF' }]}>Start this quest</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  title: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 22, letterSpacing: -0.5 },
  close: { fontSize: 20 },
  scrollContent: { padding: 16, paddingBottom: 48, gap: 12 },
  eyebrow: { fontSize: 11, fontWeight: '600', letterSpacing: 0.8, marginBottom: 4 },
  heroCard: { borderRadius: 18, padding: 16, gap: 9 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  catLabelHero: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.6 },
  catMetaHero: { fontSize: 10.5, fontWeight: '600', color: 'rgba(255,255,255,0.55)' },
  heroTitle: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 17, lineHeight: 22, color: '#FFFFFF' },
  catLabel: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.6 },
  catMeta: { fontSize: 10.5, fontWeight: '600' },
  startButton: { borderRadius: 13, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  startButtonText: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 14 },
  suggestCard: { borderWidth: 1, borderRadius: 18, padding: 15, gap: 5 },
  suggestTitle: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 15, lineHeight: 20 },
  tapHint: { fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 11, fontWeight: '600' },
  writeCard: { borderWidth: 1, borderRadius: 18, padding: 15, gap: 12 },
  nameInput: { fontSize: 14, borderBottomWidth: 1, paddingBottom: 9 },
  segRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap', alignItems: 'center' },
  seg: { borderRadius: 14, paddingVertical: 6, paddingHorizontal: 12 },
  segOff: { borderWidth: 1 },
  segTextOn: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  segTextOff: { fontSize: 12, fontWeight: '600' },
  checkpointsInput: { fontSize: 14, borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 90, textAlignVertical: 'top' },
  genLink: { fontSize: 12.5, fontWeight: '600' },
});
