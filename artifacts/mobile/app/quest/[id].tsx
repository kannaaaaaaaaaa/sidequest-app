import React, { useState, useEffect, useCallback } from 'react';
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
  Image,
} from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetQuest,
  useAbandonQuest,
  useCompleteQuest,
  useShareQuest,
  useEnrichQuest,
  getGetQuestQueryKey,
  captureCheckpoint as captureCheckpointFn,
  type QuestDetail,
  type CheckpointOut,
} from '@workspace/api-client-react';
import { enqueueCapture, flushQueue, getPendingForQuest } from '@/lib/offlineQueue';

function useTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec < 10 ? '0' : ''}${sec}`;
}

async function captureViaCamera(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Camera access needed', 'Enable camera access to capture this checkpoint.');
    return null;
  }
  const result = await ImagePicker.launchCameraAsync({
    quality: 0.5,
    base64: true,
    allowsEditing: false,
  });
  if (result.canceled || !result.assets?.[0]?.base64) return null;
  const mime = result.assets[0].mimeType ?? 'image/jpeg';
  return `data:${mime};base64,${result.assets[0].base64}`;
}

export default function QuestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const questId = Number(id);
  const colors = useColors();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: quest, isLoading } = useGetQuest(questId, {
    query: { enabled: Number.isFinite(questId), queryKey: getGetQuestQueryKey(questId) },
  });

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: getGetQuestQueryKey(questId) });
  }, [queryClient, questId]);

  // Sync any checkpoint captures that queued up while offline, whenever this
  // screen (re)gains focus — covers "app was killed/backgrounded mid-quest
  // with no connectivity" as well as simply returning to the tab.
  useFocusEffect(
    useCallback(() => {
      if (!Number.isFinite(questId)) return;
      (async () => {
        const pending = await getPendingForQuest(questId);
        if (pending.length === 0) return;
        const { synced } = await flushQueue((qId, cpId, base64) =>
          captureCheckpointFn(qId, cpId, { photo_base64: base64 }),
        );
        if (synced.length > 0) invalidate();
      })();
    }, [questId, invalidate]),
  );

  if (isLoading || !quest) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }]}
      >
        <ActivityIndicator color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (quest.status === 'completed') {
    return <CompletionView quest={quest} onChanged={invalidate} />;
  }
  if (quest.status === 'active') {
    return <ActiveQuestView quest={quest} onChanged={invalidate} />;
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={{ padding: 24 }}>
        <Text style={[styles.title, { color: colors.foreground }]}>{quest.name}</Text>
        <Text style={{ color: colors.mutedForeground, marginTop: 8 }}>
          This quest is {quest.status}.
        </Text>
        <TouchableOpacity onPress={() => router.replace('/(tabs)/')} style={{ marginTop: 20 }}>
          <Text style={{ color: colors.primary, fontWeight: '600' }}>Back home</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Active quest
// ---------------------------------------------------------------------------

function ActiveQuestView({ quest, onChanged }: { quest: QuestDetail; onChanged: () => void }) {
  const colors = useColors();
  const router = useRouter();
  useTick();

  const abandonQuest = useAbandonQuest();
  const completeQuest = useCompleteQuest();
  const [capturingId, setCapturingId] = useState<number | null>(null);
  const [caption, setCaption] = useState('');
  const [completing, setCompleting] = useState(false);

  const elapsed = quest.started_at
    ? Math.floor((Date.now() - new Date(quest.started_at).getTime()) / 1000)
    : 0;
  const remaining = quest.total_seconds - elapsed;

  const sortedCheckpoints = [...quest.checkpoints].sort((a, b) => a.order - b.order);
  const doneCount = sortedCheckpoints.filter((c) => c.completed_at).length;
  const allDone = doneCount === sortedCheckpoints.length;
  const currentIndex = sortedCheckpoints.findIndex((c) => !c.completed_at);

  const handleCapture = async (checkpoint: CheckpointOut) => {
    setCapturingId(checkpoint.id);
    try {
      const photoBase64 = await captureViaCamera();
      if (!photoBase64) {
        setCapturingId(null);
        return;
      }
      try {
        await captureCheckpointFn(quest.id, checkpoint.id, { photo_base64: photoBase64 });
        onChanged();
      } catch (e) {
        // Network failure (not a server rejection): queue for later sync
        // rather than losing the capture. The checkpoint UI still shows as
        // pending until the queue flushes, but the photo itself is safe.
        await enqueueCapture({
          questId: quest.id,
          checkpointId: checkpoint.id,
          photoBase64,
          queuedAt: Date.now(),
        });
        Alert.alert(
          'Saved — will sync automatically',
          "No connection right now. This checkpoint's photo is saved on your device and will sync as soon as you're back online.",
        );
      }
    } finally {
      setCapturingId(null);
    }
  };

  const handleAbandon = () => {
    Alert.alert('Abandon this quest?', 'It will not be scored.', [
      { text: 'Keep going', style: 'cancel' },
      {
        text: 'Abandon',
        style: 'destructive',
        onPress: async () => {
          await abandonQuest.mutateAsync({ id: quest.id });
          router.replace('/(tabs)/');
        },
      },
    ]);
  };

  const handleComplete = async () => {
    if (!caption.trim()) {
      Alert.alert('Add a caption', 'Say a little about how it went before completing.');
      return;
    }
    setCompleting(true);
    try {
      // Make sure nothing is still stuck in the offline queue before we
      // finalize the quest.
      await flushQueue((qId, cpId, base64) =>
        captureCheckpointFn(qId, cpId, { photo_base64: base64 }),
      );
      await completeQuest.mutateAsync({ id: quest.id, data: { caption: caption.trim() } });
      onChanged();
    } catch (e) {
      console.error(e);
      Alert.alert("Couldn't complete the quest", 'Please try again.');
    } finally {
      setCompleting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.aqTopBar}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)/')}>
          <Text style={[styles.aqLeave, { color: colors.mutedForeground }]}>‹ Leave for now</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleAbandon}>
          <Text style={styles.aqAbandon}>Abandon</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.aqScroll}>
        <Text style={[styles.aqCat, { color: colors.primary === '#2EE08A' ? '#177A4E' : colors.primary }]}>
          {quest.category.toUpperCase()} · SOLO
        </Text>
        <Text style={[styles.aqTitle, { color: colors.foreground }]}>{quest.name}</Text>

        <View style={[styles.timerCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.timerLabel, { color: colors.mutedForeground }]}>TIME REMAINING</Text>
            <Text style={[styles.timerNum, { color: colors.foreground }]}>{formatClock(remaining)}</Text>
            <Text style={[styles.timerSub, { color: colors.mutedForeground }]}>
              {doneCount}/{sortedCheckpoints.length} checkpoints · this is just a guide, not a limit
            </Text>
          </View>
        </View>

        <View style={{ gap: 10 }}>
          {sortedCheckpoints.map((cp, i) => {
            const done = !!cp.completed_at;
            const current = i === currentIndex;
            return (
              <View
                key={cp.id}
                style={[
                  styles.cpRow,
                  { borderColor: colors.border, backgroundColor: colors.card },
                  done && { opacity: 0.6 },
                  current && { borderColor: colors.primary, borderWidth: 2 },
                ]}
              >
                {cp.photo_url ? (
                  <Image source={{ uri: cp.photo_url }} style={styles.cpThumb} />
                ) : (
                  <View style={[styles.cpThumb, { backgroundColor: colors.muted, alignItems: 'center', justifyContent: 'center' }]}>
                    <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{i + 1}</Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cpText, { color: done ? colors.mutedForeground : colors.foreground }]}>
                    {cp.prompt}
                  </Text>
                  <Text style={[styles.cpSub, { color: done ? colors.mutedForeground : colors.mutedForeground }]}>
                    {done ? 'Captured' : current ? "You're here. Capture it →" : 'Locked'}
                  </Text>
                </View>
                {current && (
                  <TouchableOpacity
                    style={[styles.cpButton, { backgroundColor: colors.foreground }]}
                    onPress={() => handleCapture(cp)}
                    disabled={capturingId === cp.id}
                  >
                    {capturingId === cp.id ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.cpButtonText}>Photo</Text>
                    )}
                  </TouchableOpacity>
                )}
                {done && <Text style={styles.cpCheck}>✓</Text>}
              </View>
            );
          })}
        </View>

        {allDone && (
          <View style={[styles.captionCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Text style={[styles.captionLabel, { color: colors.foreground }]}>How'd it go?</Text>
            <TextInput
              style={[styles.captionInput, { color: colors.foreground, borderColor: colors.border }]}
              placeholder="Say a little about it…"
              placeholderTextColor={colors.mutedForeground}
              value={caption}
              onChangeText={setCaption}
              multiline
            />
            <TouchableOpacity
              style={[styles.completeButton, { backgroundColor: colors.foreground }]}
              onPress={handleComplete}
              disabled={completing}
            >
              {completing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.completeButtonText}>Complete quest</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {!allDone && (
          <Text style={[styles.aqFooterNote, { color: colors.mutedForeground }]}>
            You're doing great — one photo per checkpoint is all it takes.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Completion
// ---------------------------------------------------------------------------

function CompletionView({ quest, onChanged }: { quest: QuestDetail; onChanged: () => void }) {
  const colors = useColors();
  const router = useRouter();
  useTick();

  const shareQuest = useShareQuest();
  const enrichQuest = useEnrichQuest();
  const [breakdownText, setBreakdownText] = useState('');
  const [location, setLocation] = useState('');
  const [submittingShare, setSubmittingShare] = useState(false);
  const [submittingEnrich, setSubmittingEnrich] = useState(false);

  const score = quest.score;
  const locked = score?.locked ?? false;
  const secondsLeft = score
    ? Math.max(0, Math.floor((new Date(score.locked_at).getTime() - Date.now()) / 1000))
    : 0;

  const handleShare = async (shared: boolean) => {
    setSubmittingShare(true);
    try {
      await shareQuest.mutateAsync({ id: quest.id, data: { shared } });
      onChanged();
      router.replace(shared ? '/(tabs)/' : '/(tabs)/my-quests');
    } catch (e) {
      console.error(e);
    } finally {
      setSubmittingShare(false);
    }
  };

  const handleEnrich = async () => {
    if (!breakdownText.trim() || !location.trim()) {
      Alert.alert('Both fields needed', 'Add a breakdown and a location to earn the badge.');
      return;
    }
    setSubmittingEnrich(true);
    try {
      await enrichQuest.mutateAsync({
        id: quest.id,
        data: { breakdown_text: breakdownText.trim(), location: location.trim() },
      });
      onChanged();
    } catch (e) {
      console.error(e);
      Alert.alert('Could not submit', 'Please try again.');
    } finally {
      setSubmittingEnrich(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.compScroll}>
        <Text style={[styles.compTag, { color: colors.primary === '#2EE08A' ? '#177A4E' : colors.primary }]}>
          QUEST COMPLETE
        </Text>
        <Text style={[styles.compTitle, { color: colors.foreground }]}>{quest.name}</Text>

        {score && (
          <>
            <View style={styles.oesWrap}>
              <Text style={[styles.oesNum, { color: colors.foreground }]}>{score.value}</Text>
              <Text style={[styles.oesCap, { color: colors.mutedForeground }]}>ORIGINAL EXPERIENCE</Text>
            </View>

            <View style={{ width: '100%', gap: 7, marginBottom: 16 }}>
              {(
                [
                  { label: 'Novelty', value: score.breakdown_novelty },
                  { label: 'Effort', value: score.breakdown_effort },
                  { label: 'Specificity', value: score.breakdown_specificity },
                  { label: 'Locality', value: score.breakdown_locality },
                ] satisfies { label: string; value: number }[]
              ).map((bar) => (
                <View key={bar.label} style={styles.barRow}>
                  <Text style={[styles.barLabel, { color: colors.mutedForeground }]}>{bar.label}</Text>
                  <View style={[styles.barTrack, { backgroundColor: colors.muted }]}>
                    <View
                      style={[
                        styles.barFill,
                        { width: `${bar.value}%` as `${number}%`, backgroundColor: colors.primary },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>

            {!locked && !score.breakdown_submitted && (
              <View style={[styles.enrichCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
                <Text style={[styles.enrichTitle, { color: colors.foreground }]}>
                  Boost your score before it locks
                </Text>
                <Text style={[styles.enrichSub, { color: colors.mutedForeground }]}>
                  Add a breakdown + location to earn the badge · {formatClock(secondsLeft)} left
                </Text>
                <TextInput
                  style={[styles.enrichInput, { color: colors.foreground, borderColor: colors.border }]}
                  placeholder="What made it feel real?"
                  placeholderTextColor={colors.mutedForeground}
                  value={breakdownText}
                  onChangeText={setBreakdownText}
                  multiline
                />
                <TextInput
                  style={[styles.enrichInput, { color: colors.foreground, borderColor: colors.border }]}
                  placeholder="Location (typed, never GPS)"
                  placeholderTextColor={colors.mutedForeground}
                  value={location}
                  onChangeText={setLocation}
                />
                <TouchableOpacity
                  style={[styles.completeButton, { backgroundColor: colors.foreground }]}
                  onPress={handleEnrich}
                  disabled={submittingEnrich}
                >
                  {submittingEnrich ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.completeButtonText}>Submit breakdown</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {score.breakdown_submitted && (
              <View style={[styles.badgeRow]}>
                <Text style={{ color: colors.primary === '#2EE08A' ? '#177A4E' : colors.primary, fontWeight: '600' }}>
                  ✦ Authenticity badge earned
                </Text>
              </View>
            )}

            {locked && (
              <View style={[styles.lockedBadge, { borderColor: colors.border, backgroundColor: colors.muted }]}>
                <Text style={{ color: colors.mutedForeground, fontWeight: '600', fontSize: 12.5 }}>
                  Score locked
                </Text>
              </View>
            )}
          </>
        )}

        <View style={{ width: '100%', gap: 9, marginTop: 8 }}>
          {quest.shared ? (
            <View style={[styles.lockedBadge, { borderColor: colors.border, backgroundColor: colors.muted }]}>
              <Text style={{ color: colors.mutedForeground, fontWeight: '600', fontSize: 12.5 }}>
                ✓ Shared with your circle
              </Text>
            </View>
          ) : (
            <>
              <TouchableOpacity
                style={[styles.completeButton, { backgroundColor: colors.foreground }]}
                onPress={() => handleShare(true)}
                disabled={submittingShare}
              >
                {submittingShare ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.completeButtonText}>Share with your circle</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.keepPrivateButton, { borderColor: colors.border, backgroundColor: colors.card }]}
                onPress={() => handleShare(false)}
                disabled={submittingShare}
              >
                <Text style={{ color: colors.foreground, fontWeight: '600', fontSize: 13 }}>
                  Keep it just for me 🔒
                </Text>
              </TouchableOpacity>
              <Text style={[styles.compNote, { color: colors.mutedForeground }]}>
                Kept private? Friends only ever see your totals — never the photos, title, or caption.
              </Text>
            </>
          )}
        </View>

        <TouchableOpacity onPress={() => router.replace('/(tabs)/my-quests')} style={{ marginTop: 20 }}>
          <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>View in My Quests</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  title: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 20 },

  aqTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  aqLeave: { fontSize: 13, fontWeight: '600' },
  aqAbandon: { fontSize: 12, fontWeight: '600', color: '#C05B4A' },
  aqScroll: { padding: 18, paddingTop: 8, gap: 16, paddingBottom: 48 },
  aqCat: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  aqTitle: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 24, lineHeight: 29, marginTop: -8 },
  timerCard: { borderWidth: 1, borderRadius: 20, padding: 18, flexDirection: 'row', alignItems: 'center' },
  timerLabel: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.5 },
  timerNum: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 34, letterSpacing: -0.5 },
  timerSub: { fontSize: 11.5, marginTop: 2 },
  cpRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 12 },
  cpThumb: { width: 44, height: 44, borderRadius: 10 },
  cpText: { fontSize: 13.5, fontWeight: '600' },
  cpSub: { fontSize: 11, marginTop: 1 },
  cpButton: { borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14 },
  cpButtonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 12 },
  cpCheck: { color: '#177A4E', fontWeight: '700', fontSize: 14 },
  captionCard: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 10 },
  captionLabel: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 15 },
  captionInput: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 70, textAlignVertical: 'top', fontSize: 14 },
  completeButton: { borderRadius: 16, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  completeButtonText: { color: '#FFFFFF', fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 14 },
  keepPrivateButton: { borderWidth: 1, borderRadius: 16, paddingVertical: 13, alignItems: 'center' },
  aqFooterNote: { fontSize: 12, textAlign: 'center', lineHeight: 18 },

  compScroll: { padding: 22, paddingTop: 56, alignItems: 'center' },
  compTag: { fontSize: 12, fontWeight: '600', letterSpacing: 1 },
  compTitle: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 21, marginTop: 6, marginBottom: 20, textAlign: 'center' },
  oesWrap: { alignItems: 'center', marginBottom: 14 },
  oesNum: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 64, letterSpacing: -1 },
  oesCap: { fontSize: 10, fontWeight: '600', letterSpacing: 1 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barLabel: { fontSize: 11, fontWeight: '600', width: 76, textAlign: 'right' },
  barTrack: { flex: 1, height: 6, borderRadius: 3 },
  barFill: { height: '100%', borderRadius: 3 },
  enrichCard: { width: '100%', borderWidth: 1, borderRadius: 16, padding: 15, gap: 9, marginBottom: 14 },
  enrichTitle: { fontSize: 13, fontWeight: '600' },
  enrichSub: { fontSize: 11.5 },
  enrichInput: { borderWidth: 1, borderRadius: 12, padding: 10, fontSize: 13 },
  badgeRow: { marginBottom: 14 },
  lockedBadge: { width: '100%', borderWidth: 1, borderRadius: 16, padding: 13, alignItems: 'center', marginBottom: 14 },
  compNote: { fontSize: 11, lineHeight: 16, textAlign: 'center', paddingHorizontal: 14 },
});
