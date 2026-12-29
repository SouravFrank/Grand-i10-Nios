import { MaterialCommunityIcons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentProps, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import { GradientActionButton } from '@/components/GradientActionButton';
import { LiquidOrbsBackground } from '@/components/LiquidOrbsBackground';
import { ALLOWED_USERS } from '@/constants/users';
import { authenticateWithPassword, canUseBiometricAuth } from '@/services/auth/authService';
import { runSyncCycle } from '@/services/sync/syncEngine';
import { useAppStore } from '@/store/useAppStore';
import { useAppTheme } from '@/theme/useAppTheme';
import appIcon from '../../assets/images/g-i10-App-icon.webp';

const PEARL_ACCENT = '#0D9488';
const PEARL_DEEP = '#0F766E';
const ERROR_ACCENT = '#EF4444';
const USER_COLORS: Record<string, string> = {
  ayan: '#3B82F6',
  sourav: '#8B5CF6',
};

const loginSchema = z.object({
  userId: z.string().trim().min(1, 'User ID is required.'),
  password: z.string().min(1, 'Password is required.'),
});

type LoginForm = z.infer<typeof loginSchema>;
type AuthInputIcon = ComponentProps<typeof MaterialCommunityIcons>['name'];

type AuthInputProps = {
  label: string;
  icon: AuthInputIcon;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  showPasswordToggle?: boolean;
  error?: string;
  returnKeyType?: 'next' | 'done';
  onSubmitEditing?: () => void;
};

function AuthInput({
  label,
  icon,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  showPasswordToggle = false,
  error,
  returnKeyType,
  onSubmitEditing,
}: AuthInputProps) {
  const { colors, isDark } = useAppTheme();
  const [hidden, setHidden] = useState(secureTextEntry);
  const [focused, setFocused] = useState(false);

  const borderColor = error
    ? `${ERROR_ACCENT}88`
    : focused
      ? PEARL_ACCENT
      : colors.border;

  return (
    <View style={styles.fieldBlock}>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
      <View
        style={[
          styles.fieldShell,
          {
            borderColor,
            backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : colors.backgroundSecondary,
          },
        ]}
      >
        <View
          style={[
            styles.fieldIcon,
            {
              backgroundColor: error
                ? 'rgba(239,68,68,0.14)'
                : focused
                  ? `${PEARL_ACCENT}1E`
                  : isDark
                    ? 'rgba(255,255,255,0.08)'
                    : 'rgba(15,23,42,0.06)',
            },
          ]}
        >
          <MaterialCommunityIcons
            name={icon}
            size={18}
            color={error ? ERROR_ACCENT : focused ? PEARL_ACCENT : colors.textPrimary}
          />
        </View>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
          secureTextEntry={showPasswordToggle ? hidden : secureTextEntry}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          style={[styles.fieldInput, { color: colors.textPrimary }]}
        />
        {showPasswordToggle && (
          <Pressable
            onPress={() => setHidden((prev) => !prev)}
            hitSlop={10}
            style={styles.eyeBtn}
          >
            <MaterialCommunityIcons
              name={hidden ? 'eye-outline' : 'eye-off-outline'}
              size={19}
              color={colors.textSecondary}
            />
          </Pressable>
        )}
      </View>
      {error && (
        <View style={styles.errorRow}>
          <MaterialCommunityIcons name="alert-circle-outline" size={13} color={ERROR_ACCENT} />
          <Text style={styles.fieldError}>{error}</Text>
        </View>
      )}
    </View>
  );
}

export function LoginScreen() {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const login = useAppStore((state) => state.login);
  const userPlaceholder = ALLOWED_USERS.map((user) => user.id).join(' / ');

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      userId: '',
      password: '',
    },
  });

  const currentUserIdDraft = watch('userId').trim().toLowerCase();

  const onSubmit = handleSubmit(async (values) => {
    const user = await authenticateWithPassword(values.userId, values.password);

    if (!user) {
      setError('password', { message: 'Invalid credentials.' });
      return;
    }

    const biometricEnabled = await canUseBiometricAuth();

    await login({
      user: {
        id: user.id,
        name: user.name,
      },
      credentialHash: user.credentialHash,
      biometricEnabled,
    });

    void runSyncCycle();
  });

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['left', 'right', 'top']}
    >
      <LiquidOrbsBackground primaryColor={PEARL_ACCENT} secondaryColor="#3B82F6" />
      <LinearGradient
        pointerEvents="none"
        colors={[`rgba(13, 148, 136, ${isDark ? 0.24 : 0.16})`, 'transparent']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.topWash}
      />

      <KeyboardAwareScrollView
        style={styles.keyboardContainer}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 12 },
        ]}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        enableOnAndroid
        enableAutomaticScroll
        extraScrollHeight={80}
        bounces={false}
        overScrollMode="never"
      >
        {/* ── Top Brand Bar ── */}
        <Animated.View entering={FadeInDown.duration(300)} style={styles.topBar}>
          <View
            style={[
              styles.brandBadge,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <MaterialCommunityIcons name="car-sports" size={16} color={PEARL_ACCENT} />
            <Text style={[styles.brandText, { color: colors.textPrimary }]}>
              Grand i10 Nios
            </Text>
          </View>

          <View
            style={[
              styles.securePill,
              {
                backgroundColor: `${PEARL_ACCENT}16`,
                borderColor: `${PEARL_ACCENT}38`,
              },
            ]}
          >
            <MaterialCommunityIcons name="shield-check-outline" size={14} color={PEARL_ACCENT} />
            <Text style={[styles.securePillText, { color: PEARL_ACCENT }]}>
              PRIVATE
            </Text>
          </View>
        </Animated.View>

        {/* ── Hero Identity Block ── */}
        <Animated.View
          entering={FadeInDown.delay(60).springify().damping(18)}
          style={styles.heroBlock}
        >
          <View
            style={[
              styles.iconGlow,
              {
                backgroundColor: `${PEARL_ACCENT}${isDark ? '22' : '16'}`,
                borderColor: `${PEARL_ACCENT}${isDark ? '44' : '30'}`,
              },
            ]}
          >
            <Image source={appIcon} style={styles.appIcon} resizeMode="cover" />
          </View>

          <Text style={[styles.eyebrow, { color: PEARL_ACCENT }]}>
            SIGN IN TO CONTINUE
          </Text>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Viraaj</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Log trips, fuel fills, tolls, and shared expenses with your account.
          </Text>
        </Animated.View>

        {/* ── Login Form Card ── */}
        <Animated.View
          entering={FadeInUp.delay(130).springify().damping(18)}
          style={[
            styles.formCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {/* Quick Account Chips */}
          <View style={styles.accountBlock}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              QUICK SELECT
            </Text>
            <View style={styles.accountRow}>
              {ALLOWED_USERS.map((user) => {
                const active = currentUserIdDraft === user.id.toLowerCase();
                const userColor = USER_COLORS[user.name.toLowerCase()] ?? PEARL_ACCENT;
                const initial = user.name.trim().charAt(0).toUpperCase();

                return (
                  <Pressable
                    key={user.id}
                    onPress={() => setValue('userId', user.id, { shouldValidate: true, shouldDirty: true })}
                    style={({ pressed }) => [
                      styles.accountChip,
                      {
                        backgroundColor: active
                          ? `${userColor}18`
                          : isDark
                            ? 'rgba(255,255,255,0.04)'
                            : colors.backgroundSecondary,
                        borderColor: active ? userColor : colors.border,
                        transform: [{ scale: pressed ? 0.97 : 1 }],
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.accountAvatar,
                        { backgroundColor: active ? userColor : `${userColor}22` },
                      ]}
                    >
                      <Text
                        style={[
                          styles.accountAvatarText,
                          { color: active ? '#FFFFFF' : userColor },
                        ]}
                      >
                        {initial}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.accountName,
                        { color: active ? userColor : colors.textPrimary },
                      ]}
                    >
                      {user.name}
                    </Text>
                    {active && (
                      <MaterialCommunityIcons name="check-circle" size={16} color={userColor} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Controller
            control={control}
            name="userId"
            render={({ field: { onChange, value } }) => (
              <AuthInput
                label="USER ID"
                icon="account-outline"
                value={value}
                onChangeText={onChange}
                placeholder={userPlaceholder}
                returnKeyType="next"
                error={errors.userId?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, value } }) => (
              <AuthInput
                label="PASSWORD"
                icon="lock-outline"
                value={value}
                onChangeText={onChange}
                placeholder="Enter password"
                secureTextEntry
                showPasswordToggle
                returnKeyType="done"
                onSubmitEditing={onSubmit}
                error={errors.password?.message}
              />
            )}
          />

          <View style={styles.ctaRow}>
            <GradientActionButton
              label="SIGN IN"
              onPress={onSubmit}
              loading={isSubmitting}
              accent={PEARL_ACCENT}
              accentDeep={PEARL_DEEP}
            />
          </View>
        </Animated.View>

        {/* Subtle footer */}
        <Animated.View entering={FadeInUp.delay(200).duration(300)} style={styles.footerRow}>
          <MaterialCommunityIcons name="fingerprint" size={15} color={colors.textSecondary} />
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Biometric unlock activates automatically when available
          </Text>
        </Animated.View>
      </KeyboardAwareScrollView>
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
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 22,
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
    gap: 7,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  brandText: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  securePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  securePillText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },

  // Hero
  heroBlock: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  iconGlow: {
    width: 96,
    height: 96,
    borderRadius: 28,
    borderWidth: 1,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    shadowColor: PEARL_ACCENT,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 8,
  },
  appIcon: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  title: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 290,
  },

  // Form Card
  formCard: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: 28,
    padding: 18,
    gap: 15,
  },
  accountBlock: {
    gap: 8,
  },
  accountRow: {
    flexDirection: 'row',
    gap: 10,
  },
  accountChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  accountAvatar: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountAvatarText: {
    fontSize: 14,
    fontWeight: '900',
  },
  accountName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
  },

  fieldBlock: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.2,
    paddingHorizontal: 2,
  },
  fieldShell: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fieldIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 0,
  },
  eyeBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 2,
  },
  fieldError: {
    color: ERROR_ACCENT,
    fontSize: 12,
    fontWeight: '600',
  },
  ctaRow: {
    flexDirection: 'row',
    marginTop: 4,
  },

  // Footer
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  footerText: {
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
  },
});
