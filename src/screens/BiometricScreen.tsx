import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { GradientActionButton } from '@/components/GradientActionButton';
import { LiquidOrbsBackground } from '@/components/LiquidOrbsBackground';
import { authenticateWithBiometric } from '@/services/auth/authService';
import { runSyncCycle } from '@/services/sync/syncEngine';
import { useAppStore } from '@/store/useAppStore';
import { useAppTheme } from '@/theme/useAppTheme';
import appIcon from '../../assets/images/g-i10-App-icon.webp';

const PEARL_ACCENT = '#0D9488';
const PEARL_DEEP = '#0F766E';
const PEARL_DARK = '#062F2D';
const ERROR_ACCENT = '#EF4444';

export function BiometricScreen() {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const currentUser = useAppStore((state) => state.currentUser);
  const unlockWithBiometric = useAppStore((state) => state.unlockWithBiometric);
  const fallbackToPassword = useAppStore((state) => state.fallbackToPassword);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const pulse1 = useSharedValue(0);
  const pulse2 = useSharedValue(0);
  const coreScale = useSharedValue(1);

  const tryBiometric = useCallback(async () => {
    setLoading(true);
    setError(null);

    const success = await authenticateWithBiometric();
    setLoading(false);

    if (!success) {
      setError('Verification failed. Tap the sensor or use your password.');
      return;
    }

    unlockWithBiometric();
    void runSyncCycle();
  }, [unlockWithBiometric]);

  useEffect(() => {
    void tryBiometric();
  }, [tryBiometric]);

  // Soft radar/sonar pulse rings around the biometric sensor
  useEffect(() => {
    pulse1.value = withRepeat(
      withTiming(1, { duration: 2400, easing: Easing.out(Easing.cubic) }),
      -1,
      false,
    );
    pulse2.value = withDelay(
      1200,
      withRepeat(
        withTiming(1, { duration: 2400, easing: Easing.out(Easing.cubic) }),
        -1,
        false,
      ),
    );
  }, [pulse1, pulse2]);

  const pulseRing1Style = useAnimatedStyle(() => ({
    opacity: interpolate(pulse1.value, [0, 0.25, 1], [0, 0.45, 0]),
    transform: [{ scale: interpolate(pulse1.value, [0, 1], [0.78, 1.48]) }],
  }));

  const pulseRing2Style = useAnimatedStyle(() => ({
    opacity: interpolate(pulse2.value, [0, 0.25, 1], [0, 0.38, 0]),
    transform: [{ scale: interpolate(pulse2.value, [0, 1], [0.78, 1.48]) }],
  }));

  const coreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: coreScale.value }],
  }));

  const activeAccent = error ? ERROR_ACCENT : PEARL_ACCENT;
  const userName = currentUser?.name?.trim();
  const statusText = loading
    ? 'Verifying identity…'
    : error
      ? 'Authentication failed'
      : 'Tap sensor to unlock';

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['left', 'right', 'top']}
    >
      <LiquidOrbsBackground primaryColor={activeAccent} secondaryColor="#3B82F6" />
      <LinearGradient
        pointerEvents="none"
        colors={[
          error
            ? `rgba(239, 68, 68, ${isDark ? 0.22 : 0.14})`
            : `rgba(13, 148, 136, ${isDark ? 0.24 : 0.16})`,
          'transparent',
        ]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.topWash}
      />

      <View
        style={[
          styles.container,
          { paddingBottom: Math.max(insets.bottom, 20) + 8 },
        ]}
      >
        {/* ── Top Brand Bar ── */}
        <Animated.View entering={FadeInDown.duration(320)} style={styles.topBar}>
          <View
            style={[
              styles.brandBadge,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Image source={appIcon} style={styles.brandIcon} />
            <Text style={[styles.brandText, { color: colors.textPrimary }]}>
              Grand i10 Nios
            </Text>
          </View>

          <View
            style={[
              styles.lockPill,
              {
                backgroundColor: `${activeAccent}16`,
                borderColor: `${activeAccent}38`,
              },
            ]}
          >
            <MaterialCommunityIcons
              name={error ? 'shield-alert-outline' : 'shield-check-outline'}
              size={14}
              color={activeAccent}
            />
            <Text style={[styles.lockPillText, { color: activeAccent }]}>
              {error ? 'RETRY' : 'SECURED'}
            </Text>
          </View>
        </Animated.View>

        {/* ── Centerpiece Greeting + Biometric Sensor ── */}
        <View style={styles.centerStage}>
          <Animated.View
            entering={FadeInDown.delay(80).springify().damping(18)}
            style={styles.headerBlock}
          >
            <Text style={[styles.eyebrow, { color: activeAccent }]}>
              BIOMETRIC UNLOCK
            </Text>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {userName ? `Welcome back,\n${userName}` : 'Welcome back'}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Confirm your fingerprint or Face ID to access your car dashboard.
            </Text>
          </Animated.View>

          {/* Interactive pulsing fingerprint medallion */}
          <Animated.View
            entering={FadeIn.delay(140).duration(380)}
            style={styles.sensorStage}
          >
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulseRing,
                { borderColor: activeAccent },
                pulseRing1Style,
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulseRing,
                { borderColor: activeAccent },
                pulseRing2Style,
              ]}
            />

            <View
              style={[
                styles.sensorHalo,
                {
                  backgroundColor: `${activeAccent}${isDark ? '18' : '12'}`,
                  borderColor: `${activeAccent}${isDark ? '38' : '2A'}`,
                },
              ]}
            >
              <Animated.View style={coreAnimStyle}>
                <Pressable
                  disabled={loading}
                  onPress={() => void tryBiometric()}
                  onPressIn={() => {
                    coreScale.value = withSpring(0.92, { damping: 16, stiffness: 360 });
                  }}
                  onPressOut={() => {
                    coreScale.value = withSpring(1, { damping: 14, stiffness: 260 });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Authenticate with biometrics"
                  style={styles.sensorPress}
                >
                  <LinearGradient
                    colors={
                      error
                        ? ['#EF4444', '#B91C1C']
                        : [PEARL_ACCENT, PEARL_DEEP, PEARL_DARK]
                    }
                    start={{ x: 0.2, y: 0 }}
                    end={{ x: 0.85, y: 1 }}
                    style={styles.sensorCore}
                  >
                    <MaterialCommunityIcons
                      name={error ? 'fingerprint-off' : 'fingerprint'}
                      size={56}
                      color="#FFFFFF"
                    />
                  </LinearGradient>
                </Pressable>
              </Animated.View>
            </View>
          </Animated.View>

          {/* Status indicator pill / error alert */}
          <Animated.View
            entering={FadeInUp.delay(200).springify().damping(18)}
            style={styles.statusArea}
          >
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: error ? 'rgba(239,68,68,0.12)' : colors.card,
                  borderColor: error ? 'rgba(239,68,68,0.38)' : colors.border,
                },
              ]}
            >
              <View style={[styles.statusDot, { backgroundColor: activeAccent }]} />
              <Text
                style={[
                  styles.statusText,
                  { color: error ? (isDark ? '#FCA5A5' : '#DC2626') : colors.textPrimary },
                ]}
              >
                {statusText}
              </Text>
            </View>

            {error && (
              <Text style={[styles.errorDetail, { color: colors.textSecondary }]}>
                {error}
              </Text>
            )}
          </Animated.View>

          {/* Compact trust strip */}
          <Animated.View
            entering={FadeInUp.delay(250).duration(320)}
            style={styles.trustRow}
          >
            <View style={[styles.trustChip, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <MaterialCommunityIcons name="cellphone-lock" size={14} color={PEARL_ACCENT} />
              <Text style={[styles.trustText, { color: colors.textSecondary }]}>On-device</Text>
            </View>
            <View style={[styles.trustChip, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <MaterialCommunityIcons name="lightning-bolt" size={14} color={PEARL_ACCENT} />
              <Text style={[styles.trustText, { color: colors.textSecondary }]}>Instant</Text>
            </View>
            <View style={[styles.trustChip, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <MaterialCommunityIcons name="cloud-sync-outline" size={14} color={PEARL_ACCENT} />
              <Text style={[styles.trustText, { color: colors.textSecondary }]}>Auto sync</Text>
            </View>
          </Animated.View>
        </View>

        {/* ── Bottom Action Dock ── */}
        <Animated.View
          entering={FadeInUp.delay(280).springify().damping(18)}
          style={styles.actionsDock}
        >
          <View style={styles.primaryBtnRow}>
            <GradientActionButton
              label={error ? 'TRY AGAIN' : 'UNLOCK NOW'}
              onPress={() => void tryBiometric()}
              loading={loading}
              accent={error ? ERROR_ACCENT : PEARL_ACCENT}
              accentDeep={error ? '#B91C1C' : PEARL_DEEP}
            />
          </View>

          <Pressable
            onPress={fallbackToPassword}
            hitSlop={10}
            style={({ pressed }) => [
              styles.passwordBtn,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="form-textbox-password"
              size={18}
              color={colors.textPrimary}
            />
            <Text style={[styles.passwordBtnText, { color: colors.textPrimary }]}>
              Use Password Instead
            </Text>
          </Pressable>
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  topWash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 280,
  },
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    justifyContent: 'space-between',
  },

  // Top bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 999,
    paddingLeft: 6,
    paddingRight: 14,
    paddingVertical: 5,
  },
  brandIcon: {
    width: 26,
    height: 26,
    borderRadius: 9,
  },
  brandText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  lockPillText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },

  // Center stage
  centerStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 26,
    paddingVertical: 12,
  },
  headerBlock: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  title: {
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.7,
    lineHeight: 38,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 290,
  },

  // Fingerprint sensor stage
  sensorStage: {
    width: 196,
    height: 196,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 152,
    height: 152,
    borderRadius: 76,
    borderWidth: 1.5,
  },
  sensorHalo: {
    width: 146,
    height: 146,
    borderRadius: 73,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sensorPress: {
    borderRadius: 56,
    shadowColor: PEARL_ACCENT,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.36,
    shadowRadius: 18,
    elevation: 10,
  },
  sensorCore: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Status
  statusArea: {
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  errorDetail: {
    fontSize: 12.5,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 18,
  },

  // Trust chips
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  trustChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  trustText: {
    fontSize: 11.5,
    fontWeight: '700',
  },

  // Bottom actions
  actionsDock: {
    gap: 10,
  },
  primaryBtnRow: {
    flexDirection: 'row',
  },
  passwordBtn: {
    height: 52,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  passwordBtnText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
