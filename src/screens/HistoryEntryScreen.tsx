import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { zodResolver } from '@hookform/resolvers/zod';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import { AppAlert } from '@/components/AppAlert';
import { FastagBrandIcon } from '@/components/FastagBrandIcon';
import { GradientActionButton } from '@/components/GradientActionButton';
import { LiquidOrbsBackground } from '@/components/LiquidOrbsBackground';
import { ALLOWED_USERS } from '@/constants/users';
import type { AppStackParamList } from '@/navigation/types';
import { AnnualPassFormSection } from '@/screens/HistoryEntry/components/AnnualPassFormSection';
import { FastagFormSection } from '@/screens/HistoryEntry/components/FastagFormSection';
import { FuelFormSection } from '@/screens/HistoryEntry/components/FuelFormSection';
import { ParkingFormSection } from '@/screens/HistoryEntry/components/ParkingFormSection';
import { TripFormSection } from '@/screens/HistoryEntry/components/TripFormSection';
import { styles } from '@/screens/HistoryEntryScreen.styles';
import { runSyncCycle } from '@/services/sync/syncEngine';
import { useAppStore } from '@/store/useAppStore';
import { useAppTheme } from '@/theme/useAppTheme';
import type { ExpenseCategory } from '@/types/models';
import { dayjs, INDIA_DATE_FORMAT } from '@/utils/day';

type Props = NativeStackScreenProps<AppStackParamList, 'HistoryEntryModal'>;
type EntryCategory = 'trip' | 'fuel' | 'parking' | 'fasttag' | 'annual_pass';

const GRAND_I10_NIOS_TANK_CAPACITY_LITERS = 37;
const USER_COLORS: Record<string, string> = {
  ayan: '#3B82F6',
  sourav: '#8B5CF6',
};

const baseSchema = z.object({
  entryDate: z.date(),
  ownerId: z.string().trim().min(1, 'Select owner.').refine((value) => ALLOWED_USERS.some((user) => user.id === value), 'Select a valid user.'),
});
const tripSchema = baseSchema.extend({
  category: z.literal('trip'),
  startOdometer: z.string().trim().min(1, 'Required.').refine((value) => /^\d{1,6}$/.test(value), 'Use up to 6 digits.'),
  endOdometer: z.string().trim().min(1, 'Required.').refine((value) => /^\d{1,6}$/.test(value), 'Use up to 6 digits.'),
  tripMileage: z.string().trim().optional().refine((value) => !value || (Number.isFinite(Number(value)) && Number(value) > 0), 'Enter a valid positive mileage.'),
  isSharedTrip: z.boolean(),
}).superRefine((data, context) => {
  if (Number(data.startOdometer) >= Number(data.endOdometer)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'End odometer must be greater than start.', path: ['endOdometer'] });
  }
});
const fuelSchema = baseSchema.extend({
  category: z.literal('fuel'),
  odometer: z.string().trim().min(1, 'Required.').refine((value) => /^\d{1,6}$/.test(value), 'Use up to 6 digits.'),
  fuelAmount: z.string().trim().min(1, 'Required.').refine((value) => Number(value) > 0, 'Amount must be positive.'),
  fuelLiters: z.string().trim().min(1, 'Required.').refine((value) => Number(value) > 0, 'Liters must be positive.'),
}).superRefine((data, context) => {
  const liters = Number(data.fuelLiters);
  if (Number.isFinite(liters) && liters > GRAND_I10_NIOS_TANK_CAPACITY_LITERS) context.addIssue({ code: z.ZodIssueCode.custom, message: `Cannot exceed ${GRAND_I10_NIOS_TANK_CAPACITY_LITERS} L.`, path: ['fuelLiters'] });
});
const parkingSchema = baseSchema.extend({
  category: z.literal('parking'),
  odometer: z.string().trim().min(1, 'Required.').refine((value) => /^\d{1,6}$/.test(value), 'Use up to 6 digits.'),
  parkingAmount: z.string().trim().min(1, 'Required.').refine((value) => Number(value) > 0, 'Amount must be positive.'),
  parkingLocation: z.string().trim().min(1, 'Required.'),
  isSharedTrip: z.boolean(),
});
const fasttagSchema = baseSchema.extend({
  category: z.literal('fasttag'),
  odometer: z.string().trim().min(1, 'Required.').refine((value) => /^\d{1,6}$/.test(value), 'Use up to 6 digits.'),
  tollAmount: z.string().trim().optional(),
  tollLocation: z.string().trim().optional(),
  isSharedTrip: z.boolean(),
  fasttagType: z.enum(['toll_paid', 'recharge']).optional(),
  paidWithAnnualPass: z.boolean().optional(),
  passCrossings: z.string().trim().optional(),
}).superRefine((data, context) => {
  const isAnnualPassDeduction = data.fasttagType !== 'recharge' && Boolean(data.paidWithAnnualPass);
  if (isAnnualPassDeduction) {
    if (!data.passCrossings || !/^\d{1,3}$/.test(data.passCrossings) || Number(data.passCrossings) < 1) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter number of tolls used.', path: ['passCrossings'] });
    }
  } else {
    if (!data.tollAmount || Number.isNaN(Number(data.tollAmount)) || Number(data.tollAmount) <= 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Amount must be positive.', path: ['tollAmount'] });
    }
  }
});
const annualPassSchema = baseSchema.extend({
  category: z.literal('annual_pass'),
  odometer: z.string().trim().min(1, 'Required.').refine((value) => /^\d{1,6}$/.test(value), 'Use up to 6 digits.'),
  annualPassType: z.enum(['purchase', 'deduction']),
  passAmount: z.string().trim().optional(),
  passExpiryDate: z.date().optional(),
  passMaxTrips: z.string().trim().optional(),
  passCrossings: z.string().trim().optional(),
  passTollValue: z.string().trim().optional(),
  isSharedTrip: z.boolean(),
}).superRefine((data, context) => {
  if (data.annualPassType === 'purchase') {
    if (!data.passAmount || Number.isNaN(Number(data.passAmount)) || Number(data.passAmount) <= 0) context.addIssue({ code: z.ZodIssueCode.custom, message: 'Amount must be positive.', path: ['passAmount'] });
    if (!data.passExpiryDate) context.addIssue({ code: z.ZodIssueCode.custom, message: 'Expiry date is required.', path: ['passExpiryDate'] });
    if (!data.passMaxTrips || !/^\d{1,4}$/.test(data.passMaxTrips) || Number(data.passMaxTrips) < 1) context.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter the crossing limit (e.g. 200).', path: ['passMaxTrips'] });
  } else {
    if (!data.passCrossings || !/^\d{1,3}$/.test(data.passCrossings) || Number(data.passCrossings) < 1) context.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter crossings used.', path: ['passCrossings'] });
    if (data.passTollValue && !(Number(data.passTollValue) >= 0)) context.addIssue({ code: z.ZodIssueCode.custom, message: 'Must be a positive amount.', path: ['passTollValue'] });
  }
});
const historyFormSchema = z.discriminatedUnion('category', [tripSchema, fuelSchema, parkingSchema, fasttagSchema, annualPassSchema]);
type HistoryForm = z.infer<typeof historyFormSchema>;

function getHistoryFormDefaults(category: EntryCategory, entryDate: Date, ownerId: string, lastOdometer: number): HistoryForm {
  const commonDefaults = { entryDate, ownerId };
  const odometer = String(lastOdometer);

  switch (category) {
    case 'trip':
      return {
        ...commonDefaults,
        category: 'trip',
        startOdometer: odometer,
        endOdometer: odometer,
        tripMileage: '',
        isSharedTrip: false,
      };
    case 'fuel':
      return {
        ...commonDefaults,
        category: 'fuel',
        odometer,
        fuelAmount: '',
        fuelLiters: '',
      };
    case 'parking':
      return {
        ...commonDefaults,
        category: 'parking',
        odometer,
        parkingAmount: '',
        parkingLocation: '',
        isSharedTrip: false,
      };
    case 'fasttag':
      return {
        ...commonDefaults,
        category: 'fasttag',
        odometer,
        tollAmount: '',
        tollLocation: '',
        isSharedTrip: false,
        fasttagType: 'toll_paid',
        paidWithAnnualPass: false,
        passCrossings: '1',
      };
    case 'annual_pass':
      return {
        ...commonDefaults,
        category: 'annual_pass',
        odometer,
        annualPassType: 'purchase',
        passAmount: '3000',
        passExpiryDate: dayjs().add(1, 'year').toDate(),
        passMaxTrips: '200',
        passCrossings: '1',
        passTollValue: '',
        isSharedTrip: false,
      };
  }
}

const CATEGORY_CONFIG: Record<
  EntryCategory,
  { label: string; icon: keyof typeof MaterialIcons.glyphMap; color: string; deep: string }
> = {
  trip: { label: 'Trip', icon: 'route', color: '#0EA5E9', deep: '#0284C7' },
  fuel: { label: 'Fuel', icon: 'local-gas-station', color: '#F59E0B', deep: '#D97706' },
  parking: { label: 'Parking', icon: 'local-parking', color: '#10B981', deep: '#059669' },
  fasttag: { label: 'FASTag', icon: 'toll', color: '#F97316', deep: '#EA580C' },
  annual_pass: { label: 'Annual Pass', icon: 'card-membership', color: '#6366F1', deep: '#4F46E5' },
};

export function HistoryEntryScreen({ navigation }: Props) {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const lastOdometer = useAppStore((state) => state.lastOdometerValue);
  const currentUser = useAppStore((state) => state.currentUser);
  const addEntryOfflineFirst = useAppStore((state) => state.addEntryOfflineFirst);
  const entries = useAppStore((state) => state.entries);
  const [entryDate, setEntryDate] = useState(() => new Date());
  const [isDatePickerVisible, setIsDatePickerVisible] = useState(false);

  const defaultValues = useMemo(
    () => getHistoryFormDefaults('trip', entryDate, currentUser?.id ?? '', lastOdometer),
    [currentUser?.id, entryDate, lastOdometer],
  );

  const { control, handleSubmit, setValue, watch, reset, formState: { errors, isSubmitting } } = useForm<HistoryForm>({
    resolver: zodResolver(historyFormSchema),
    defaultValues,
  });

  const category = watch('category');
  const selectedOwnerId = watch('ownerId');
  const activeConfig = CATEGORY_CONFIG[category];

  useEffect(() => {
    if (currentUser && !selectedOwnerId) setValue('ownerId', currentUser.id, { shouldDirty: false, shouldValidate: true });
  }, [currentUser, selectedOwnerId, setValue]);

  const handleCategoryChange = (newCategory: EntryCategory) => {
    reset(getHistoryFormDefaults(newCategory, entryDate, selectedOwnerId || currentUser?.id || '', lastOdometer));
  };

  const handleDatePickerChange = (_event: DateTimePickerEvent, selectedDate?: Date) => {
    if (selectedDate) {
      setEntryDate(selectedDate);
      setValue('entryDate', selectedDate, { shouldDirty: true, shouldValidate: true });
    }
    setIsDatePickerVisible(false);
  };

  const onSubmit = handleSubmit(async (values) => {
    console.log('[HistoryEntry] submitting entry:', JSON.stringify(values));
    if (!currentUser) return AppAlert.alert('Session expired', 'Please login again.');
    const selectedOwner = ALLOWED_USERS.find((user) => user.id === values.ownerId);
    if (!selectedOwner) return AppAlert.alert('Invalid owner', 'Select who owns this entry.');

    const entryTime = values.entryDate.getTime();
    try {
      if (values.category === 'trip') {
        const startOdo = Number(values.startOdometer);
        const endOdo = Number(values.endOdometer);
        const distance = endOdo - startOdo;
        const parsedMileage = values.tripMileage?.trim() ? Number(values.tripMileage.trim()) : undefined;
        const tripId = `history-${Date.now()}`;
        const tripEndTime = entryTime + (60 * 60 * 1000);
        await addEntryOfflineFirst({ type: 'odometer', userId: selectedOwner.id, userName: selectedOwner.name, odometer: startOdo, tripId, tripStage: 'start', cost: 0, createdAt: entryTime, sharedTrip: values.isSharedTrip, sharedTripMarkedById: values.isSharedTrip ? currentUser.id : undefined, sharedTripMarkedByName: values.isSharedTrip ? currentUser.name : undefined });
        await addEntryOfflineFirst({ type: 'odometer', userId: selectedOwner.id, userName: selectedOwner.name, odometer: endOdo, tripId, tripStage: 'end', tripDistanceKm: distance, tripMileage: parsedMileage, cost: 0, createdAt: tripEndTime, sharedTrip: values.isSharedTrip, sharedTripMarkedById: values.isSharedTrip ? currentUser.id : undefined, sharedTripMarkedByName: values.isSharedTrip ? currentUser.name : undefined });
      } else if (values.category === 'fuel') {
        await addEntryOfflineFirst({ type: 'fuel', userId: selectedOwner.id, userName: selectedOwner.name, odometer: Number(values.odometer), fuelAmount: Number(values.fuelAmount), fuelLiters: Number(values.fuelLiters), cost: Number(values.fuelAmount), fullTank: false, createdAt: entryTime });
      } else if (values.category === 'parking') {
        await addEntryOfflineFirst({ type: 'expense', userId: selectedOwner.id, userName: selectedOwner.name, odometer: Number(values.odometer), expenseCategory: 'parking' as ExpenseCategory, expenseTitle: values.parkingLocation, cost: Number(values.parkingAmount), createdAt: entryTime, sharedTrip: values.isSharedTrip, sharedTripMarkedById: values.isSharedTrip ? currentUser.id : undefined, sharedTripMarkedByName: values.isSharedTrip ? currentUser.name : undefined });
      } else if (values.category === 'fasttag') {
        const isRecharge = values.fasttagType === 'recharge';
        const isAnnualPassDeduction = !isRecharge && Boolean(values.paidWithAnnualPass);
        if (isRecharge) {
          await addEntryOfflineFirst({ type: 'expense', userId: selectedOwner.id, userName: selectedOwner.name, odometer: Number(values.odometer), expenseCategory: 'utility_addon' as ExpenseCategory, expenseTitle: 'FASTag Recharge', cost: Number(values.tollAmount), createdAt: entryTime });
        } else if (isAnnualPassDeduction) {
          const activePass = entries
            .filter((entry) => entry.type === 'expense' && entry.expenseCategory === 'annual_pass_purchase' && entry.createdAt <= entryTime)
            .sort((a, b) => b.createdAt - a.createdAt)[0];
          await addEntryOfflineFirst({
            type: 'expense', userId: selectedOwner.id, userName: selectedOwner.name, odometer: Number(values.odometer),
            expenseCategory: 'annual_pass_deduction' as ExpenseCategory,
            expenseTitle: 'Annual Pass Toll',
            cost: 0,
            annualPassId: activePass?.id,
            annualPassCrossings: Number(values.passCrossings) || 1,
            createdAt: entryTime,
            sharedTrip: values.isSharedTrip, sharedTripMarkedById: values.isSharedTrip ? currentUser.id : undefined, sharedTripMarkedByName: values.isSharedTrip ? currentUser.name : undefined,
          });
        } else {
          await addEntryOfflineFirst({ type: 'expense', userId: selectedOwner.id, userName: selectedOwner.name, odometer: Number(values.odometer), expenseCategory: 'fasttag_toll_paid' as ExpenseCategory, expenseTitle: 'FASTag Toll Paid', cost: Number(values.tollAmount), createdAt: entryTime, sharedTrip: values.isSharedTrip, sharedTripMarkedById: values.isSharedTrip ? currentUser.id : undefined, sharedTripMarkedByName: values.isSharedTrip ? currentUser.name : undefined });
        }
      } else if (values.category === 'annual_pass') {
        if (values.annualPassType === 'purchase') {
          await addEntryOfflineFirst({
            type: 'expense', userId: selectedOwner.id, userName: selectedOwner.name, odometer: Number(values.odometer),
            expenseCategory: 'annual_pass_purchase' as ExpenseCategory,
            expenseTitle: 'NHAI FASTag Annual Pass',
            cost: Number(values.passAmount),
            annualPassExpiryDate: values.passExpiryDate ? dayjs(values.passExpiryDate).format('YYYY-MM-DD') : undefined,
            annualPassMaxTrips: values.passMaxTrips ? Number(values.passMaxTrips) : 200,
            createdAt: entryTime,
          });
        } else {
          const activePass = entries
            .filter((entry) => entry.type === 'expense' && entry.expenseCategory === 'annual_pass_purchase' && entry.createdAt <= entryTime)
            .sort((a, b) => b.createdAt - a.createdAt)[0];
          console.log('[HistoryEntry] annual pass deduction:', JSON.stringify({ entryTime, activePassId: activePass?.id ?? null, activePassCreatedAt: activePass?.createdAt ?? null }));
          await addEntryOfflineFirst({
            type: 'expense', userId: selectedOwner.id, userName: selectedOwner.name, odometer: Number(values.odometer),
            expenseCategory: 'annual_pass_deduction' as ExpenseCategory,
            expenseTitle: 'Annual Pass Toll',
            cost: 0,
            annualPassId: activePass?.id,
            annualPassCrossings: Number(values.passCrossings) || 1,
            annualPassTollValue: values.passTollValue?.trim() ? Number(values.passTollValue) : undefined,
            createdAt: entryTime,
            sharedTrip: values.isSharedTrip, sharedTripMarkedById: values.isSharedTrip ? currentUser.id : undefined, sharedTripMarkedByName: values.isSharedTrip ? currentUser.name : undefined,
          });
        }
      }
      navigation.goBack();
      void runSyncCycle();
    } catch (error) {
      console.error('[HistoryEntry] failed to save entry:', error);
      AppAlert.alert('Could not save entry', error instanceof Error ? error.message : 'Unknown error');
    }
  }, (validationErrors) => {
    console.warn('[HistoryEntry] entry validation failed:', JSON.stringify(validationErrors, null, 2));
  });

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['left', 'right', 'top']}>
      <View style={styles.screenRoot}>
        {/* Animated liquid orbs + subtle category wash */}
        <LiquidOrbsBackground primaryColor={activeConfig.color} />
        <LinearGradient
          pointerEvents="none"
          colors={[`${activeConfig.color}${isDark ? '22' : '18'}`, 'transparent']}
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
            <Text style={[styles.eyebrow, { color: activeConfig.color }]}>HISTORY ENTRY</Text>
            <Text style={[styles.screenTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              Add Record
            </Text>
          </View>

          <View
            style={[
              styles.headerBadge,
              { backgroundColor: `${activeConfig.color}1A`, borderColor: `${activeConfig.color}33` },
            ]}
          >
            {category === 'fasttag' ? (
              <FastagBrandIcon size={22} />
            ) : (
              <MaterialIcons name={activeConfig.icon} size={20} color={activeConfig.color} />
            )}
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
          {/* ── Category Picker ── */}
          <Animated.View
            entering={FadeInDown.duration(240).springify().damping(18)}
            style={styles.sectionBlock}
          >
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Category</Text>
            <View style={styles.categoryGrid}>
              {(Object.keys(CATEGORY_CONFIG) as EntryCategory[]).map((cat) => {
                const config = CATEGORY_CONFIG[cat];
                const active = category === cat;
                const isFasttagCat = cat === 'fasttag';

                return (
                  <Pressable
                    key={cat}
                    onPress={() => handleCategoryChange(cat)}
                    style={({ pressed }) => [
                      styles.categoryChip,
                      {
                        backgroundColor: active ? `${config.color}1A` : colors.card,
                        borderColor: active ? config.color : colors.border,
                        transform: [{ scale: pressed ? 0.96 : 1 }],
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.categoryChipIcon,
                        {
                          backgroundColor: isFasttagCat
                            ? active
                              ? '#FFFFFF'
                              : `${config.color}14`
                            : active
                              ? config.color
                              : `${config.color}18`,
                        },
                      ]}
                    >
                      {isFasttagCat ? (
                        <FastagBrandIcon size={18} />
                      ) : (
                        <MaterialIcons
                          name={config.icon}
                          size={15}
                          color={active ? '#FFFFFF' : config.color}
                        />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.categoryChipText,
                        { color: active ? config.color : colors.textPrimary },
                      ]}
                    >
                      {config.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>

          {/* ── Entry Date ── */}
          <Animated.View
            entering={FadeInDown.delay(40).duration(240).springify().damping(18)}
            style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Pressable
              onPress={() => setIsDatePickerVisible(true)}
              style={styles.dateButton}
            >
              <View style={[styles.iconWrap, { backgroundColor: `${activeConfig.color}1A` }]}>
                <MaterialIcons name="calendar-today" size={16} color={activeConfig.color} />
              </View>
              <View style={styles.dateCopy}>
                <Text style={[styles.dateLabel, { color: colors.textSecondary }]}>Entry Date</Text>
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

          {/* ── Owner / Payer ── */}
          <Animated.View
            entering={FadeInDown.delay(75).duration(240).springify().damping(18)}
            style={styles.sectionBlock}
          >
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Owner / Payer</Text>
            <View style={styles.payerGrid}>
              {ALLOWED_USERS.map((user) => {
                const active = selectedOwnerId === user.id;
                const isCurrentUser = currentUser?.id === user.id;
                const userColor = USER_COLORS[user.name.toLowerCase()] ?? activeConfig.color;
                const initial = user.name.trim().charAt(0).toUpperCase();

                return (
                  <Pressable
                    key={user.id}
                    onPress={() => setValue('ownerId', user.id, { shouldValidate: true, shouldDirty: true })}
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
            {errors.ownerId && <Text style={styles.selectionError}>{errors.ownerId.message}</Text>}
          </Animated.View>

          {/* ── Category-Specific Details Card ── */}
          <Animated.View
            key={category}
            entering={FadeInDown.duration(220).springify().damping(18)}
            layout={LinearTransition.springify().damping(22)}
            style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            {category === 'trip' && <TripFormSection control={control as never} errors={errors} lastOdometer={lastOdometer} isDark={isDark} colors={colors} />}
            {category === 'fuel' && <FuelFormSection control={control as never} errors={errors} lastOdometer={lastOdometer} isDark={isDark} colors={colors} />}
            {category === 'parking' && <ParkingFormSection control={control as never} errors={errors} lastOdometer={lastOdometer} isDark={isDark} colors={colors} />}
            {category === 'fasttag' && <FastagFormSection control={control as never} errors={errors} lastOdometer={lastOdometer} isDark={isDark} colors={colors} />}
            {category === 'annual_pass' && <AnnualPassFormSection control={control as never} errors={errors} isDark={isDark} colors={colors} />}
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
          <GradientActionButton
            label={`SAVE ${activeConfig.label.toUpperCase()}`}
            onPress={onSubmit}
            loading={isSubmitting}
            accent={activeConfig.color}
            accentDeep={activeConfig.deep}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
