import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, ActivityIndicator } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { Feather } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useGetActiveQuest } from '@workspace/api-client-react';

export default function HomeScreen() {
  const colors = useColors();
  const router = useRouter();
  const { user } = useAuth();

  const initial = user?.display_name?.charAt(0).toUpperCase() || '?';

  // Resume-after-kill: if the user has a quest in progress, jump straight
  // back into it instead of showing the empty Home state.
  const { data: activeQuest, refetch } = useGetActiveQuest();

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  if (activeQuest) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.content}>
          <ActivityIndicator color={colors.primary} style={{ marginBottom: 16 }} />
          <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>Resuming your sidequest…</Text>
          <TouchableOpacity onPress={() => router.replace(`/quest/${activeQuest.id}`)} style={{ marginTop: 16 }}>
            <Text style={{ color: colors.primary, fontWeight: '600' }}>Continue quest →</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <Text style={[styles.wordmark, { color: colors.foreground }]}>SideQuest</Text>
        <TouchableOpacity 
          style={[styles.avatarButton, { backgroundColor: colors.foreground }]}
          onPress={() => router.push('/profile')}
          activeOpacity={0.8}
        >
          <Text style={styles.avatarText}>{initial}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <Feather name="compass" size={48} color={colors.primary} style={{ marginBottom: 24 }} />
        <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
          Your sidequests will appear here
        </Text>
        <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
          Tap the + button below to get today's sidequest suggestions.
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.foreground }]}
        onPress={() => router.push('/quest/new')}
        activeOpacity={0.8}
      >
        <Feather name="plus" size={24} color={colors.primary} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 16,
  },
  wordmark: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 22,
  },
  avatarButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 14,
    color: '#FFFFFF',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    marginTop: -40,
  },
  emptyTitle: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 22,
    textAlign: 'center',
    marginBottom: 12,
  },
  emptySub: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 280,
  },
  fab: {
    position: 'absolute',
    bottom: 100,
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
});
