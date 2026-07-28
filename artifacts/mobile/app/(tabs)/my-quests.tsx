import React, { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, ScrollView, ActivityIndicator, Image } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { Feather } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useListQuests, type QuestDetail } from '@workspace/api-client-react';

type Filter = 'all' | 'shared' | 'private';

export default function MyQuestsScreen() {
  const colors = useColors();
  const router = useRouter();
  const { user } = useAuth();
  const [filter, setFilter] = useState<Filter>('all');

  const initial = user?.display_name?.charAt(0).toUpperCase() || '?';

  const { data: quests, isLoading, refetch } = useListQuests({ status: 'completed' });

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  const filtered = (quests ?? []).filter((q) => {
    if (filter === 'shared') return q.shared;
    if (filter === 'private') return !q.shared;
    return true;
  });

  const avgOes = quests && quests.length > 0
    ? Math.round(quests.reduce((sum, q) => sum + (q.score?.value ?? 0), 0) / quests.length)
    : null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <Text style={[styles.wordmark, { color: colors.foreground }]}>My Quests</Text>
        <TouchableOpacity
          style={[styles.avatarButton, { backgroundColor: colors.foreground }]}
          onPress={() => router.push('/profile')}
          activeOpacity={0.8}
        >
          <Text style={styles.avatarText}>{initial}</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.content}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : !quests || quests.length === 0 ? (
        <View style={styles.content}>
          <Feather name="map" size={48} color={colors.primary} style={{ marginBottom: 24 }} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No quests yet</Text>
          <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
            Your completed sidequests will live here.
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {avgOes !== null && (
            <View style={[styles.statsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.statCol}>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>QUESTS</Text>
                <Text style={[styles.statValue, { color: colors.foreground }]}>{quests.length}</Text>
              </View>
              <View style={styles.statCol}>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>AVG OES</Text>
                <Text style={[styles.statValue, { color: '#177A4E' }]}>{avgOes}</Text>
              </View>
              <View style={styles.statCol}>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>BADGES</Text>
                <Text style={[styles.statValue, { color: colors.foreground }]}>
                  {quests.filter((q) => q.score?.badge).length}
                </Text>
              </View>
            </View>
          )}

          <View style={styles.chipRow}>
            {(['all', 'shared', 'private'] as Filter[]).map((f) => (
              <TouchableOpacity
                key={f}
                onPress={() => setFilter(f)}
                style={[
                  styles.chip,
                  filter === f
                    ? { backgroundColor: colors.foreground }
                    : { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
                ]}
              >
                <Text style={{ color: filter === f ? '#FFFFFF' : colors.mutedForeground, fontWeight: '600', fontSize: 12 }}>
                  {f === 'all' ? 'All' : f === 'shared' ? 'Shared' : 'Private'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {filtered.map((q: QuestDetail) => (
            <TouchableOpacity
              key={q.id}
              style={[styles.questRow, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => router.push(`/quest/${q.id}`)}
              activeOpacity={0.7}
            >
              {q.checkpoints[0]?.photo_url ? (
                <Image source={{ uri: q.checkpoints[0].photo_url }} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, { backgroundColor: colors.muted }]} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.foreground }]} numberOfLines={1}>
                  {q.name}
                </Text>
                <Text style={[styles.rowMeta, { color: colors.mutedForeground }]}>
                  {q.category}
                  {q.shared ? ' · shared to circle' : ' · only you'}
                  {q.score?.badge ? ' · ✦ badge' : ''}
                </Text>
              </View>
              {q.score && (
                <View style={styles.oesInline}>
                  <Text style={[styles.oesNum, { color: q.shared ? '#177A4E' : colors.foreground }]}>
                    {q.score.value}
                  </Text>
                  <Text style={[styles.oesLabel, { color: colors.mutedForeground }]}>OES</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 16,
  },
  wordmark: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 22 },
  avatarButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 14, color: '#FFFFFF' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, marginTop: -40 },
  emptyTitle: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 22, textAlign: 'center', marginBottom: 12 },
  emptySub: { fontSize: 15, textAlign: 'center', lineHeight: 22, maxWidth: 280 },
  scrollContent: { padding: 16, paddingBottom: 120, gap: 12 },
  statsCard: { flexDirection: 'row', borderWidth: 1, borderRadius: 18, padding: 14 },
  statCol: { flex: 1, alignItems: 'center', gap: 2 },
  statLabel: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.3 },
  statValue: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 17 },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: { borderRadius: 16, paddingVertical: 7, paddingHorizontal: 14 },
  questRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 12 },
  thumb: { width: 52, height: 52, borderRadius: 12 },
  rowTitle: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 15 },
  rowMeta: { fontSize: 11.5, marginTop: 2, textTransform: 'capitalize' },
  oesInline: { alignItems: 'center' },
  oesNum: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 20 },
  oesLabel: { fontSize: 9, fontWeight: '600' },
});
