import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { AntDesign, Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useColors } from '@/hooks/useColors';

export default function SignInScreen() {
  const { signIn } = useAuth();
  const colors = useColors();
  const [isSigningIn, setIsSigningIn] = useState(false);

  const handleSignIn = async (provider: 'apple' | 'google') => {
    setIsSigningIn(true);
    try {
      const suffix = Date.now().toString(36).slice(-4);
      // TODO: Replace with real Sign in with Apple (client ID: TBD) / Google Sign-In (client ID: TBD) once credentials are available
      await signIn(provider, 'Explorer ' + suffix);
    } catch (e) {
      console.error(e);
      setIsSigningIn(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topSection}>
        <Text style={[styles.title, { color: colors.foreground }]}>SideQuest</Text>
        <Text style={[styles.tagline, { color: colors.mutedForeground }]}>
          Small adventures. Big stories.
        </Text>
      </View>
      
      <View style={styles.bottomSection}>
        {isSigningIn ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginBottom: 32 }} />
        ) : (
          <>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: colors.foreground }]}
              onPress={() => handleSignIn('apple')}
              activeOpacity={0.8}
            >
              <Ionicons name="logo-apple" size={20} color="#FFFFFF" style={styles.buttonIcon} />
              <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>Continue with Apple</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.buttonOutline, { borderColor: colors.border }]}
              onPress={() => handleSignIn('google')}
              activeOpacity={0.8}
            >
              <AntDesign name="google" size={20} color={colors.foreground} style={styles.buttonIcon} />
              <Text style={[styles.buttonOutlineText, { color: colors.foreground }]}>Continue with Google</Text>
            </TouchableOpacity>
          </>
        )}

        <Text style={[styles.legalText, { color: colors.mutedForeground }]}>
          By continuing, you agree to our Terms and Privacy Policy
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 32,
    justifyContent: 'center',
  },
  topSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 36,
    marginBottom: 8,
  },
  tagline: {
    fontSize: 16,
    textAlign: 'center',
  },
  bottomSection: {
    paddingBottom: 40,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 18,
    marginBottom: 12,
  },
  buttonIcon: {
    marginRight: 10,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  buttonOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 24,
  },
  buttonOutlineText: {
    fontSize: 16,
    fontWeight: '600',
  },
  legalText: {
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});
