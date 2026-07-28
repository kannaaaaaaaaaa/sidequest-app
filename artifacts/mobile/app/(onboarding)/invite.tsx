import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, TextInput, ScrollView, Share, ActivityIndicator } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { 
  useGetInviteLink, 
  useSearchUsers, 
  useCreateFriendship, 
  useListFriendships, 
  useUpdateFriendship,
  useDeleteFriendship,
  getSearchUsersQueryKey,
  getListFriendshipsQueryKey,
  User
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';

export default function InviteScreen() {
  const colors = useColors();
  const router = useRouter();
  const { setOnboardingDone } = useAuth();
  const queryClient = useQueryClient();
  
  const [searchQuery, setSearchQuery] = useState('');
  const [isFinishing, setIsFinishing] = useState(false);

  const { data: inviteLink, isLoading: isInviteLoading } = useGetInviteLink();
  const { data: searchResults, isLoading: isSearchLoading } = useSearchUsers({ q: searchQuery }, { query: { enabled: searchQuery.length >= 2, queryKey: getSearchUsersQueryKey({ q: searchQuery }) } });
  const { data: friendships } = useListFriendships({ query: { queryKey: getListFriendshipsQueryKey() } });

  const createFriendship = useCreateFriendship();
  const updateFriendship = useUpdateFriendship();
  const deleteFriendship = useDeleteFriendship();

  const handleShare = async () => {
    if (!inviteLink?.url) return;
    try {
      if (Clipboard) {
        await Clipboard.setStringAsync(inviteLink.url);
      }
      await Share.share({
        message: `Join me on SideQuest! ${inviteLink.url}`,
        url: inviteLink.url,
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleFinish = async () => {
    setIsFinishing(true);
    try {
      await setOnboardingDone();
      router.replace('/(tabs)/');
    } catch (e) {
      console.error(e);
      setIsFinishing(false);
    }
  };

  const handleAddFriend = async (userId: number) => {
    try {
      await createFriendship.mutateAsync({ data: { target_user_id: userId } });
      queryClient.invalidateQueries({ queryKey: getListFriendshipsQueryKey() });
    } catch (e) {
      console.error(e);
    }
  };

  const requestsToShow = friendships?.filter(f => f.status === 'pending') || [];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={[styles.progress, { color: colors.mutedForeground }]}>Step 3 of 3</Text>
          <Text style={[styles.title, { color: colors.foreground }]}>Bring your crew</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Solo sidequests are cool — quests with friends are better.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Share your invite link</Text>
          <View style={[styles.inviteCard, { borderColor: colors.border, backgroundColor: '#FFFFFF' }]}>
            <Text style={[styles.inviteUrl, { color: colors.mutedForeground }]} numberOfLines={1} ellipsizeMode="middle">
              {isInviteLoading ? 'Loading...' : inviteLink?.url || 'No link available'}
            </Text>
            <TouchableOpacity style={[styles.shareButton, { backgroundColor: colors.foreground }]} onPress={handleShare} activeOpacity={0.7}>
              <Feather name="copy" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.shareButtonText}>Share invite link</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Find a friend</Text>
          <TextInput
            style={[styles.searchInput, { borderColor: colors.border, backgroundColor: '#FFFFFF', color: colors.foreground }]}
            placeholder="Search by username"
            placeholderTextColor={colors.mutedForeground}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
          />

          {isSearchLoading && <ActivityIndicator style={{ marginTop: 20 }} color={colors.primary} />}
          
          {searchResults && searchResults.length > 0 && (
            <View style={styles.resultsContainer}>
              {searchResults.map((resultUser: User) => (
                <View key={resultUser.id} style={styles.userRow}>
                  <View style={styles.userRowLeft}>
                    <View style={[styles.avatar, { backgroundColor: colors.foreground }]}>
                      <Text style={styles.avatarText}>{resultUser.display_name.charAt(0).toUpperCase()}</Text>
                    </View>
                    <Text style={[styles.userName, { color: colors.foreground }]}>{resultUser.display_name}</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.addButton, { backgroundColor: colors.primary }]}
                    onPress={() => handleAddFriend(resultUser.id)}
                  >
                    <Text style={[styles.addButtonText, { color: colors.primaryForeground }]}>Add</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {requestsToShow.length > 0 && (
            <View style={styles.requestsContainer}>
              <Text style={[styles.sectionTitle, { color: colors.foreground, marginTop: 20 }]}>Pending Requests</Text>
              {requestsToShow.map(req => (
                <View key={req.id} style={styles.userRow}>
                  <View style={styles.userRowLeft}>
                    <View style={[styles.avatar, { backgroundColor: colors.foreground }]}>
                      <Text style={styles.avatarText}>{req.friend.display_name.charAt(0).toUpperCase()}</Text>
                    </View>
                    <Text style={[styles.userName, { color: colors.foreground }]}>{req.friend.display_name}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: colors.primary }]}
                      onPress={async () => {
                        await updateFriendship.mutateAsync({ id: req.id, data: { status: 'accepted' } });
                        queryClient.invalidateQueries({ queryKey: getListFriendshipsQueryKey() });
                      }}
                    >
                      <Feather name="check" size={16} color={colors.primaryForeground} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: colors.muted }]}
                      onPress={async () => {
                        await deleteFriendship.mutateAsync({ id: req.id });
                        queryClient.invalidateQueries({ queryKey: getListFriendshipsQueryKey() });
                      }}
                    >
                      <Feather name="x" size={16} color={colors.foreground} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.skipButton} onPress={handleFinish} disabled={isFinishing}>
          <Text style={[styles.skipButtonText, { color: colors.mutedForeground }]}>Skip for now</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.doneButton, { backgroundColor: colors.foreground }]}
          onPress={handleFinish}
          disabled={isFinishing}
        >
          {isFinishing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={[styles.doneButtonText, { color: '#FFFFFF' }]}>Done</Text>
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
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 18,
    marginBottom: 16,
  },
  inviteCard: {
    padding: 16,
    borderWidth: 1,
    borderRadius: 18,
    gap: 16,
  },
  inviteUrl: {
    fontSize: 14,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  shareButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  searchInput: {
    height: 50,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
    fontSize: 15,
  },
  resultsContainer: {
    marginTop: 16,
    gap: 16,
  },
  requestsContainer: {
    marginTop: 8,
    gap: 16,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 16,
  },
  userName: {
    fontSize: 16,
    fontWeight: '500',
  },
  addButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  addButtonText: {
    fontWeight: '600',
    fontSize: 14,
  },
  actionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    padding: 24,
    paddingBottom: 40,
    gap: 16,
  },
  skipButton: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  skipButtonText: {
    fontSize: 15,
  },
  doneButton: {
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButtonText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 16,
  },
});
