import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { zodResolver } from '@hookform/resolvers/zod';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';

import { AppAlert } from '@/components/AppAlert';
import { GradientActionButton } from '@/components/GradientActionButton';
import { LiquidOrbsBackground } from '@/components/LiquidOrbsBackground';
import { OdometerDigitInput } from '@/components/OdometerDigitInput';
import { ALLOWED_USERS } from '@/constants/users';
import type { AppStackParamList } from '@/navigation/types';
import { runSyncCycle } from '@/services/sync/syncEngine';
import { useAppStore } from '@/store/useAppStore';
import { useAppTheme } from '@/theme/useAppTheme';
import { dayjs, INDIA_DATE_FORMAT, mergeDateWithExistingTime, toLocalDayjs } from '@/utils/day';
import { getEntryOwnerId } from '@/utils/entryOwnership';

type Props = NativeStackScreenProps<AppStackParamList, 'FuelEntryModal'>;

const GRAND_I10_NIOS_TANK_CAPACITY_LITERS = 37;
const FUEL_ACCENT = '#F59E0B';
const FUEL_ACCENT_DEEP = '#D97706';
const OVER_CAPACITY_COLOR = '#EF4444';
const USER_COLORS: Record<string, string> = {
  ayan: '#3B82F6',
  sourav: '#8B5CF6',
};

const fuelSchema = z.object({
  odometer: z
    .string()
    .trim()
    .min(1, 'Odometer is required.')
    .refine((value) => /^\d{1,6}$/.test(value), 'Use up to 6 digits.'),
  fuelAmount: z
    .string()
    .trim()
    .min(1, 'Fuel amount is required.')
    .refine((value) => Number(value) > 0, 'Enter a valid amount.'),
  fuelLiters: z
    .string()
    .trim()
    .min(1, 'Fuel liters is required.')
    .refine((value) => Number(value) > 0, 'Enter valid liters.'),
  paidByUserId: z
    .string()
    .trim()
    .min(1, 'Select who paid.')
    .refine((value) => ALLOWED_USERS.some((user) => user.id === value), 'Select a valid user.'),
}).superRefine((data, context) => {
  const liters = Number(data.fuelLiters);
  if (Number.isFinite(liters) && liters > GRAND_I10_NIOS_TANK_CAPACITY_LITERS) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Cannot exceed ${GRAND_I10_NIOS_TANK_CAPACITY_LITERS} L tank capacity.`,
      path: ['fuelLiters'],
    });
  }
});

type FuelForm = z.infer<typeof fuelSchema>;

export function FuelEntryScreen({ navigation, route }: Props) {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const lastOdometer = useAppStore((state) => state.lastOdometerValue);
  const currentUser = useAppStore((state) => state.currentUser);
  const addEntryOfflineFirst = useAppStore((state) => state.addEntryOfflineFirst);
  const updateEntryOfflineFirst = useAppStore((state) => state.updateEntryOfflineFirst);
  const deleteEntry = useAppStore((state) => state.deleteEntry);
  const entries = useAppStore((state) => state.entries);

  const editingEntry = route.params?.entryId
    ? entries.find((entry) => entry.id === route.params?.entryId && entry.type === 'fuel')
    : undefined;
  const isEditing = Boolean(editingEntry);

  const [entryDate, setEntryDate] = useState(() =>
    editingEntry ? toLocalDayjs(editingEntry.createdAt).toDate() : new Date(),
  );
  const [isDatePickerVisible, setIsDatePickerVisible] = useState(false);

  const { control, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm<FuelForm>({
    resolver: zodResolver(fuelSchema),
    defaultValues: {
      odometer: String(editingEntry?.odometer ?? lastOdometer),
      fuelAmount: editingEntry?.fuelAmount ? String(editingEntry.fuelAmount) : '',
      fuelLiters: editingEntry?.fuelLiters ? String(editingEntry.fuelLiters) : '',
      paidByUserId: editingEntry?.userId ?? currentUser?.id ?? '',
    },
  });

  const selectedPaidByUserId = watch('paidByUserId');
  const fuelAmountDraft = watch('fuelAmount');
  const fuelLitersDraft = watch('fuelLiters');

  const parsedAmount = Number(fuelAmountDraft);
  const parsedLiters = Number(fuelLitersDraft);
  const hasValidRate =
    Number.isFinite(parsedAmount) &&
    Number.isFinite(parsedLiters) &&
    parsedAmount > 0 &&
    parsedLiters > 0;
  const ratePerLiter = hasValidRate ? parsedAmount / parsedLiters : null;
  const isOverTank =
    Number.isFinite(parsedLiters) && parsedLiters > GRAND_I10_NIOS_TANK_CAPACITY_LITERS;
  const fillPercent =
    Number.isFinite(parsedLiters) && parsedLiters > 0
      ? Math.min(100, (parsedLiters / GRAND_I10_NIOS_TANK_CAPACITY_LITERS) * 100)
      : 0;

  useEffect(() => {
    if (!isEditing && currentUser && !selectedPaidByUserId) {
      setValue('paidByUserId', currentUser.id, { shouldDirty: false, shouldValidate: true });
    }
  }, [currentUser, isEditing, selectedPaidByUserId, setValue]);

  useEffect(() => {
    if (editingEntry) setEntryDate(toLocalDayjs(editingEntry.createdAt).toDate());
  }, [editingEntry]);

  const handleDatePickerChange = (_event: DateTimePickerEvent, selectedDate?: Date) => {
    if (selectedDate) setEntryDate(selectedDate);
    setIsDatePickerVisible(false);
  };

  const onSubmit = handleSubmit(async ({ odometer, fuelAmount, fuelLiters, paidByUserId }) => {
    if (!currentUser) return AppAlert.alert('Session expired', 'Please login again.');
    if (isEditing && !editingEntry) return AppAlert.alert('Entry not found', 'This fuel entry is no longer available.');
    if (editingEntry && getEntryOwnerId(editingEntry) !== currentUser.id) return AppAlert.alert('Edit not allowed', 'You can only edit your own fuel entries.');

    const selectedPayer = ALLOWED_USERS.find((user) => user.id === paidByUserId);
    if (!selectedPayer) return AppAlert.alert('Invalid payer', 'Select who paid for this fuel.');

    try {
      if (editingEntry) {
        await updateEntryOfflineFirst(editingEntry.id, {
          userId: selectedPayer.id,
          userName: selectedPayer.name,
          odometer: Number(odometer),
          createdAt: mergeDateWithExistingTime(entryDate, editingEntry.createdAt),
          fuelAmount: Number(fuelAmount),
          fuelLiters: Number(fuelLiters),
          fullTank: editingEntry.fullTank ?? false,
        });
      } else {
        await addEntryOfflineFirst({
          type: 'fuel',
          userId: selectedPayer.id,
          userName: selectedPayer.name,
          odometer: Number(odometer),
          fuelAmount: Number(fuelAmount),
          fuelLiters: Number(fuelLiters),
          fullTank: false,
        });
      }
      navigation.goBack();
      void runSyncCycle();
    } catch (error) {
      AppAlert.alert(
        isEditing ? 'Could not update fuel entry' : 'Could not save fuel entry',
        error instanceof Error ? error.message : 'Unknown error',
      );
    }
  });

  const handleDelete = () => {
    if (!editingEntry) return;
    if (!currentUser || getEntryOwnerId(editingEntry) !== currentUser.id) {
      return AppAlert.alert('Delete not allowed', 'You can only delete your own fuel entries.');
    }
    AppAlert.alert('Delete Entry', 'Are you sure you want to delete this fuel entry?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteEntry(editingEntry.id).then(() => {
            navigation.goBack();
            void runSyncCycle();
          });
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['left', 'right', 'top']}>
      <View style={styles.screenRoot}>
        {/* Animated liquid orbs + subtle warm wash */}
        <LiquidOrbsBackground primaryColor={FUEL_ACCENT} />
        <LinearGradient
          pointerEvents="none"
          colors={[`rgba(245, 158, 11, ${isDark ? 0.14 : 0.12})`, 'transparent']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.topWash}
        />

        {/* Fixed Top Header Bar */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={10}
            style={({ pressed }) => [
              styles.backButton,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <MaterialIcons name="arrow-back" size={20} color={colors.textPrimary} />
          </Pressable>

          <View style={styles.topBarCenter}>
            <Text style={[styles.eyebrow, { color: FUEL_ACCENT }]}>
              {isEditing ? 'EDIT FUEL LOG' : 'NEW FUEL LOG'}
            </Text>
            <Text style={[styles.screenTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              {isEditing ? 'Update Refill' : 'Refill Fuel'}
            </Text>
          </View>

          <View
            style={[
              styles.headerBadge,
              { backgroundColor: `${FUEL_ACCENT}1A`, borderColor: `${FUEL_ACCENT}33` },
            ]}
          >
            <MaterialCommunityIcons name="gas-station" size={20} color={FUEL_ACCENT} />
          </View>
        </View>

        <KeyboardAwareScrollView
          style={styles.keyboardContainer}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 92 },
          ]}
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          enableOnAndroid
          enableAutomaticScroll
          extraScrollHeight={96}
        >
          {/* ── Hero Fuel Amount & Liters Spotlight ── */}
          <Animated.View
            entering={FadeInDown.duration(260).springify().damping(18)}
            layout={LinearTransition.springify().damping(22)}
            style={[
              styles.heroCard,
              {
                backgroundColor: colors.card,
                borderColor: isOverTank
                  ? `${OVER_CAPACITY_COLOR}66`
                  : `${FUEL_ACCENT}${isDark ? '40' : '2E'}`,
              },
            ]}
          >
            {/* Amount row */}
            <View style={styles.heroAmountBlock}>
              <View style={styles.heroHeaderRow}>
                <Text style={[styles.heroLabel, { color: colors.textSecondary }]}>
                  TOTAL AMOUNT
                </Text>
                {ratePerLiter !== null && (
                  <View style={[styles.ratePill, { backgroundColor: `${FUEL_ACCENT}1A` }]}>
                    <MaterialCommunityIcons name="fuel" size={12} color={FUEL_ACCENT} />
                    <Text style={[styles.ratePillText, { color: FUEL_ACCENT }]}>
                      ₹{ratePerLiter.toFixed(2)}/L
                    </Text>
                  </View>
                )}
              </View>

              <Controller
                control={control}
                name="fuelAmount"
                render={({ field: { onChange, value } }) => (
                  <View style={styles.amountInputRow}>
                    <Text
                      style={[
                        styles.currencySymbol,
                        { color: value ? FUEL_ACCENT : colors.textSecondary },
                      ]}
                    >
                      ₹
                    </Text>
                    <TextInput
                      value={value ?? ''}
                      onChangeText={onChange}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor={
                        isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.2)'
                      }
                      style={[styles.amountInput, { color: colors.textPrimary }]}
                      returnKeyType="next"
                    />
                  </View>
                )}
              />
              {errors.fuelAmount && (
                <Text style={styles.errorText}>{errors.fuelAmount.message}</Text>
              )}
            </View>

            <View style={[styles.heroDivider, { backgroundColor: colors.border }]} />

            {/* Liters row + tank gauge */}
            <View style={styles.litersBlock}>
              <View style={styles.litersTopRow}>
                <View style={styles.litersMeta}>
                  <Text style={[styles.heroLabel, { color: colors.textSecondary }]}>
                    FUEL VOLUME
                  </Text>
                  <Text
                    style={[
                      styles.tankHint,
                      { color: isOverTank ? OVER_CAPACITY_COLOR : colors.textSecondary },
                    ]}
                  >
                    Tank max {GRAND_I10_NIOS_TANK_CAPACITY_LITERS} L
                  </Text>
                </View>

                <Controller
                  control={control}
                  name="fuelLiters"
                  render={({ field: { onChange, value } }) => (
                    <View
                      style={[
                        styles.litersInputShell,
                        {
                          backgroundColor: colors.backgroundSecondary,
                          borderColor: isOverTank ? OVER_CAPACITY_COLOR : colors.border,
                        },
                      ]}
                    >
                      <TextInput
                        value={value ?? ''}
                        onChangeText={onChange}
                        keyboardType="decimal-pad"
                        placeholder="0.0"
                        placeholderTextColor={
                          isDark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.26)'
                        }
                        style={[styles.litersInput, { color: colors.textPrimary }]}
                        returnKeyType="done"
                      />
                      <Text
                        style={[
                          styles.litersUnit,
                          { color: isOverTank ? OVER_CAPACITY_COLOR : FUEL_ACCENT },
                        ]}
                      >
                        L
                      </Text>
                    </View>
                  )}
                />
              </View>

              <View style={[styles.tankBarTrack, { backgroundColor: colors.backgroundSecondary }]}>
                <View
                  style={[
                    styles.tankBarFill,
                    {
                      width: `${fillPercent}%`,
                      backgroundColor: isOverTank ? OVER_CAPACITY_COLOR : FUEL_ACCENT,
                    },
                  ]}
                />
              </View>

              {errors.fuelLiters && (
                <Text style={styles.errorText}>{errors.fuelLiters.message}</Text>
              )}
            </View>
          </Animated.View>

          {/* ── Paid By Selector ── */}
          <Animated.View
            entering={FadeInDown.delay(45).duration(260).springify().damping(18)}
            style={styles.sectionBlock}
          >
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Paid By</Text>
            <View style={styles.payerGrid}>
              {ALLOWED_USERS.map((user) => {
                const active = selectedPaidByUserId === user.id;
                const isCurrentUser = currentUser?.id === user.id;
                const userColor = USER_COLORS[user.name.toLowerCase()] ?? FUEL_ACCENT;
                const initial = user.name.trim().charAt(0).toUpperCase();

                return (
                  <Pressable
                    key={user.id}
                    onPress={() =>
                      setValue('paidByUserId', user.id, { shouldValidate: true, shouldDirty: true })
                    }
                    style={({ pressed }) => [
                      styles.payerOption,
                      {
                        backgroundColor: active ? `${userColor}14` : colors.card,
                        borderColor: active ? userColor : colors.border,
                        transform: [{ scale: pressed ? 0.97 : 1 }],
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.payerAvatar,
                        { backgroundColor: active ? userColor : colors.backgroundSecondary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.payerAvatarText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {initial}
                      </Text>
                    </View>
                    <View style={styles.payerCopy}>
                      <Text
                        style={[
                          styles.payerName,
                          { color: active ? userColor : colors.textPrimary },
                        ]}
                      >
                        {user.name}
                      </Text>
                      <Text style={[styles.payerMeta, { color: colors.textSecondary }]}>
                        {isCurrentUser ? 'You' : 'Co-owner'}
                      </Text>
                    </View>
                    {active && <MaterialIcons name="check-circle" size={18} color={userColor} />}
                  </Pressable>
                );
              })}
            </View>
            {errors.paidByUserId && (
              <Text style={styles.errorText}>{errors.paidByUserId.message}</Text>
            )}
          </Animated.View>

          {/* ── Entry Date (Edit Mode) ── */}
          {isEditing && (
            <Animated.View
              entering={FadeInDown.delay(75).duration(260).springify().damping(18)}
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Pressable onPress={() => setIsDatePickerVisible(true)} style={styles.dateButton}>
                <View style={[styles.dateIconWrap, { backgroundColor: `${FUEL_ACCENT}1A` }]}>
                  <MaterialIcons name="calendar-today" size={16} color={FUEL_ACCENT} />
                </View>
                <View style={styles.dateCopy}>
                  <Text style={[styles.dateLabel, { color: colors.textSecondary }]}>ENTRY DATE</Text>
                  <Text style={[styles.dateValue, { color: colors.textPrimary }]}>
                    {dayjs(entryDate).format(INDIA_DATE_FORMAT)}
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color={colors.textSecondary} />
              </Pressable>
              {isDatePickerVisible && (
                <DateTimePicker
                  value={entryDate}
                  mode="date"
                  accentColor={Platform.OS === 'ios' ? colors.textPrimary : (isDark ? '#60A5FA' : '#2563EB')}
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  maximumDate={new Date()}
                  onChange={handleDatePickerChange}
                  positiveButton={Platform.OS === 'android' ? { label: 'OK', textColor: isDark ? '#60A5FA' : '#2563EB' } : undefined}
                  negativeButton={Platform.OS === 'android' ? { label: 'Cancel', textColor: isDark ? '#94A3B8' : '#64748B' } : undefined}
                  textColor={Platform.OS === 'ios' ? colors.textPrimary : undefined}
                  themeVariant={isDark ? 'dark' : 'light'}
                />
              )}
            </Animated.View>
          )}

          {/* ── Odometer Snapshot ── */}
          <Animated.View
            entering={FadeInDown.delay(105).duration(260).springify().damping(18)}
            style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.odoHead}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                Odometer Snapshot
              </Text>
              <Text style={[styles.odoHint, { color: colors.textSecondary }]}>
                {isEditing ? `Latest ${lastOdometer}` : `Last ${lastOdometer}`} km
              </Text>
            </View>
            <Controller
              control={control}
              name="odometer"
              render={({ field: { onChange, value } }) => (
                <OdometerDigitInput
                  label="Current Odometer"
                  value={value}
                  onChangeText={onChange}
                  error={errors.odometer?.message}
                />
              )}
            />
          </Animated.View>
        </KeyboardAwareScrollView>

        {/* ── Pinned Footer Action Bar ── */}
        <View
          style={[
            styles.footerBar,
            {
              backgroundColor: colors.background,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          {isEditing && (
            <Pressable
              onPress={handleDelete}
              style={({ pressed }) => [
                styles.deleteBtn,
                {
                  backgroundColor: isDark ? 'rgba(239, 68, 68, 0.16)' : '#FEE2E2',
                  borderColor: isDark ? 'rgba(239, 68, 68, 0.35)' : '#FECACA',
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <MaterialIcons
                name="delete-outline"
                size={24}
                color={isDark ? '#FCA5A5' : '#EF4444'}
              />
            </Pressable>
          )}
          <GradientActionButton
            label={isEditing ? 'UPDATE FUEL' : 'SAVE FUEL'}
            onPress={onSubmit}
            loading={isSubmitting}
            accent={FUEL_ACCENT}
            accentDeep={FUEL_ACCENT_DEEP}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  screenRoot: { flex: 1, position: 'relative' },
  topWash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 220,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarCenter: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  headerBadge: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyboardContainer: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 14,
  },

  // Hero card
  heroCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 18,
    gap: 16,
  },
  heroAmountBlock: {
    alignItems: 'center',
    gap: 6,
  },
  heroHeaderRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 24,
  },
  heroLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  ratePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  ratePillText: {
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 140,
  },
  currencySymbol: {
    fontSize: 30,
    fontWeight: '800',
  },
  amountInput: {
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    minWidth: 64,
    paddingVertical: 0,
    textAlign: 'center',
  },
  heroDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },

  // Liters + tank capacity gauge
  litersBlock: {
    gap: 10,
  },
  litersTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  litersMeta: {
    gap: 2,
  },
  tankHint: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  litersInputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 110,
    justifyContent: 'flex-end',
  },
  litersInput: {
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    minWidth: 52,
    paddingVertical: 0,
  },
  litersUnit: {
    fontSize: 15,
    fontWeight: '900',
  },
  tankBarTrack: {
    width: '100%',
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  tankBarFill: {
    height: '100%',
    borderRadius: 999,
  },

  // Sections & cards
  sectionBlock: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    paddingHorizontal: 2,
  },
  payerGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  payerOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  payerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payerAvatarText: {
    fontSize: 15,
    fontWeight: '900',
  },
  payerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  payerName: {
    fontSize: 15,
    fontWeight: '800',
  },
  payerMeta: {
    fontSize: 11,
    fontWeight: '600',
  },

  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dateIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  dateLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  dateValue: {
    fontSize: 15,
    fontWeight: '800',
  },

  odoHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  odoHint: {
    fontSize: 11.5,
    fontWeight: '600',
  },

  errorText: {
    color: OVER_CAPACITY_COLOR,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },

  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  deleteBtn: {
    width: 56,
    height: 56,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
