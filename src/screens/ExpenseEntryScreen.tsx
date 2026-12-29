import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { zodResolver } from '@hookform/resolvers/zod';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import Animated, { FadeInDown, FadeOutUp, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';

import { AnimatedSwitch } from '@/components/AnimatedSwitch';
import { AppAlert } from '@/components/AppAlert';
import { AppTextField } from '@/components/AppTextField';
import { FastagBrandIcon } from '@/components/FastagBrandIcon';
import { GradientActionButton } from '@/components/GradientActionButton';
import { LiquidOrbsBackground } from '@/components/LiquidOrbsBackground';
import { OdometerDigitInput } from '@/components/OdometerDigitInput';
import { TollGateIcon } from '@/components/TollGateIcon';
import { ALLOWED_USERS } from '@/constants/users';
import type { AppStackParamList } from '@/navigation/types';
import { runSyncCycle } from '@/services/sync/syncEngine';
import { useAppStore } from '@/store/useAppStore';
import { useAppTheme } from '@/theme/useAppTheme';
import type { ExpenseCategory } from '@/types/models';
import { dayjs, INDIA_DATE_FORMAT, mergeDateWithExistingTime, toLocalDayjs } from '@/utils/day';
import { getEntryOwnerId, getEntryOwnerName } from '@/utils/entryOwnership';

type Props = NativeStackScreenProps<AppStackParamList, 'ExpenseEntryModal'>;

const quickExpenseCategories = [
  { title: 'FASTag Toll Paid', shortLabel: 'FASTag Toll Paid', icon: 'toll', accent: '#F97316' },
  { title: 'FASTag Recharge', shortLabel: 'FASTag Recharge', icon: 'account-balance-wallet', accent: '#EA580C' },
  { title: 'Parking Fees', shortLabel: 'Parking', icon: 'local-parking', accent: '#0EA5E9' },
  { title: 'Traffic Violation', shortLabel: 'Traffic Fine', icon: 'gavel', accent: '#EF4444' },
  { title: 'Car Maintenance', shortLabel: 'Maintenance', icon: 'build', accent: '#8B5CF6' },
] as const;

const maintenanceExpenseTitles = [
  { title: 'Engine Oil Change', icon: 'opacity' },
  { title: 'Coolant Refill', icon: 'water-drop' },
  { title: 'PUCC Renewal', icon: 'verified-user' },
  { title: 'Insurance Renewal', icon: 'policy' },
] as const;

const categoryMeta: Record<
  ExpenseCategory,
  { label: string; icon: keyof typeof MaterialIcons.glyphMap; accent: string; accentDeep: string }
> = {
  shield_safety: { label: 'Shield & Safety', icon: 'verified-user', accent: '#10B981', accentDeep: '#059669' },
  care_comfort: { label: 'Care & Comfort', icon: 'weekend', accent: '#14B8A6', accentDeep: '#0D9488' },
  maintenance_lab: { label: 'Maintenance', icon: 'build-circle', accent: '#8B5CF6', accentDeep: '#7C3AED' },
  utility_addon: { label: 'Utility Add-on', icon: 'bolt', accent: '#F59E0B', accentDeep: '#D97706' },
  purchase: { label: 'Purchase', icon: 'shopping-cart', accent: '#10B981', accentDeep: '#059669' },
  traffic_violation_fine: { label: 'Traffic Fine', icon: 'gavel', accent: '#EF4444', accentDeep: '#DC2626' },
  fasttag_toll_paid: { label: 'FASTag Toll', icon: 'toll', accent: '#F97316', accentDeep: '#EA580C' },
  annual_pass_purchase: { label: 'Annual Pass', icon: 'card-membership', accent: '#6366F1', accentDeep: '#4F46E5' },
  annual_pass_deduction: { label: 'Annual Pass Toll', icon: 'toll', accent: '#6366F1', accentDeep: '#4F46E5' },
  parking: { label: 'Parking', icon: 'local-parking', accent: '#0EA5E9', accentDeep: '#0284C7' },
  other: { label: 'Other', icon: 'apps', accent: '#10B981', accentDeep: '#059669' },
};

const keywordCategoryRules: Array<{ keywords: string[]; category: ExpenseCategory }> = [
  { keywords: ['traffic', 'violation', 'fine', 'challan'], category: 'traffic_violation_fine' },
  { keywords: ['fastag toll', 'fast tag toll', 'fasttag toll', 'toll paid'], category: 'fasttag_toll_paid' },
  { keywords: ['parking', 'park', 'car park', 'carpark'], category: 'parking' },
  { keywords: ['purchase', 'downpayment', 'down payment', 'booking', 'cars24', 'inspection', 'delivery', 'wages'], category: 'purchase' },
  { keywords: ['car maintenance', 'maintenance', 'service', 'engine oil', 'oil', 'coolant', 'coolent', 'pucc renewal', 'insurance renewal', 'insurence renewal', 'filter', 'alignment', 'balancing', 'repair'], category: 'maintenance_lab' },
  { keywords: ['insurance', 'pucc', 'cover', 'rat', 'protector', 'safety', 'helmet'], category: 'shield_safety' },
  { keywords: ['fastag', 'fast tag', 'fasttag', 'tax', 'fitness', 'recharge', 'tag'], category: 'utility_addon' },
  { keywords: ['wash', 'cleaning', 'clean', 'detailing', 'polish', 'wax', 'vacuum', 'shampoo'], category: 'care_comfort' },
  { keywords: ['other'], category: 'other' },
];

function inferExpenseCategory(title: string): ExpenseCategory {
  const normalized = title.trim().toLowerCase();
  if (!normalized) return 'other';
  const matchedRule = keywordCategoryRules.find((rule) => rule.keywords.some((keyword) => normalized.includes(keyword)));
  return matchedRule?.category ?? 'other';
}

const NO_ODOMETER_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'traffic_violation_fine',
  'fasttag_toll_paid',
  'parking',
  'annual_pass_purchase',
  'annual_pass_deduction',
];

function isFastagRechargeExpense(title: string) {
  const normalized = title.trim().toLowerCase();
  return /fast\s*tag|fastag/.test(normalized) && normalized.includes('recharge');
}

function expenseRequiresOdometer(title: string) {
  const category = inferExpenseCategory(title);
  return !NO_ODOMETER_EXPENSE_CATEGORIES.includes(category) && !isFastagRechargeExpense(title);
}

const expenseSchema = z.object({
  odometer: z.string().trim(),
  expenseTitle: z.string().trim().min(2, 'Expense title is required.').max(48, 'Keep title under 48 characters.'),
  cost: z.string().trim().optional(),
  paidByUserId: z.string().trim().optional(),
  paidWithAnnualPass: z.boolean().optional(),
  passCrossings: z.string().trim().optional(),
}).superRefine((data, context) => {
  const category = inferExpenseCategory(data.expenseTitle);
  const isAnnualPassDeduction =
    Boolean(data.paidWithAnnualPass) &&
    (category === 'fasttag_toll_paid' ||
      data.expenseTitle.trim().toLowerCase().includes('annual pass'));

  if (expenseRequiresOdometer(data.expenseTitle) && !isAnnualPassDeduction) {
    if (!data.odometer) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Odometer is required.', path: ['odometer'] });
    } else if (!/^\d{1,6}$/.test(data.odometer)) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Use up to 6 digits.', path: ['odometer'] });
    }
  }

  if (isAnnualPassDeduction) {
    if (!data.passCrossings || !/^\d{1,3}$/.test(data.passCrossings) || Number(data.passCrossings) < 1) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter number of tolls used.', path: ['passCrossings'] });
    }
  } else {
    if (!data.cost || Number.isNaN(Number(data.cost)) || Number(data.cost) <= 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid amount.', path: ['cost'] });
    }
  }

  if (!data.paidByUserId || data.paidByUserId.trim() === '') {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Select who paid.', path: ['paidByUserId'] });
  } else if (!ALLOWED_USERS.some((user) => user.id === data.paidByUserId)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Select a valid user.', path: ['paidByUserId'] });
  }
});

type ExpenseForm = z.infer<typeof expenseSchema>;
const SHAREABLE_CATEGORIES: ExpenseCategory[] = ['traffic_violation_fine', 'fasttag_toll_paid', 'parking'];
const PASS_ACCENT = '#6366F1';
const USER_COLORS: Record<string, string> = {
  ayan: '#3B82F6',
  sourav: '#8B5CF6',
};

export function ExpenseEntryScreen({ navigation, route }: Props) {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const lastOdometer = useAppStore((state) => state.lastOdometerValue);
  const currentUser = useAppStore((state) => state.currentUser);
  const addEntryOfflineFirst = useAppStore((state) => state.addEntryOfflineFirst);
  const updateEntryOfflineFirst = useAppStore((state) => state.updateEntryOfflineFirst);
  const deleteEntry = useAppStore((state) => state.deleteEntry);
  const entries = useAppStore((state) => state.entries);

  const editingEntry = route.params?.entryId
    ? entries.find((entry) => entry.id === route.params?.entryId && entry.type === 'expense')
    : undefined;
  const isEditing = Boolean(editingEntry);
  const editingAnnualPassCategory =
    editingEntry &&
    (editingEntry.expenseCategory === 'annual_pass_purchase' ||
      editingEntry.expenseCategory === 'annual_pass_deduction')
      ? editingEntry.expenseCategory
      : undefined;
  const isPassDeductionEdit = editingAnnualPassCategory === 'annual_pass_deduction';

  const [sharedExpense, setSharedExpense] = useState(editingEntry?.sharedTrip ?? false);
  const [entryDate, setEntryDate] = useState(() =>
    editingEntry ? toLocalDayjs(editingEntry.createdAt).toDate() : new Date(),
  );
  const [isDatePickerVisible, setIsDatePickerVisible] = useState(false);
  const [previousCategory, setPreviousCategory] = useState<string | undefined>(editingEntry?.expenseCategory);
  const [showMaintenanceOptions, setShowMaintenanceOptions] = useState(() => {
    const title = editingEntry?.expenseTitle?.trim().toLowerCase() ?? '';
    return title === 'car maintenance' || maintenanceExpenseTitles.some((item) => item.title.toLowerCase() === title);
  });

  const { control, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<ExpenseForm>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      odometer: String(editingEntry?.odometer ?? lastOdometer),
      expenseTitle: editingEntry?.expenseTitle ?? '',
      cost: editingEntry?.cost ? String(editingEntry.cost) : '',
      paidByUserId: editingEntry?.userId ?? currentUser?.id ?? '',
      paidWithAnnualPass: isPassDeductionEdit,
      passCrossings: editingEntry?.annualPassCrossings ? String(editingEntry.annualPassCrossings) : '1',
    },
  });

  const selectedExpenseTitle = watch('expenseTitle');
  const selectedPaidByUserId = watch('paidByUserId');
  const paidWithAnnualPass = Boolean(watch('paidWithAnnualPass'));
  const passCrossingsDraft = watch('passCrossings') ?? '1';
  const inferredCategory = inferExpenseCategory(selectedExpenseTitle);
  const canToggleAnnualPass =
    isPassDeductionEdit ||
    (!editingAnnualPassCategory && inferredCategory === 'fasttag_toll_paid');
  const isAnnualPassDeductionActive = canToggleAnnualPass && paidWithAnnualPass;
  const detectedCategory: ExpenseCategory = isAnnualPassDeductionActive
    ? 'annual_pass_deduction'
    : editingAnnualPassCategory === 'annual_pass_purchase'
      ? 'annual_pass_purchase'
      : inferredCategory;
  const detectedCategoryMeta = categoryMeta[detectedCategory];
  const accent = detectedCategoryMeta.accent;
  const accentDeep = detectedCategoryMeta.accentDeep;
  const showSharedToggle = isAnnualPassDeductionActive || SHAREABLE_CATEGORIES.includes(inferredCategory);
  const showOdometerSection = !isAnnualPassDeductionActive && expenseRequiresOdometer(selectedExpenseTitle);
  const normalizedSelectedExpenseTitle = selectedExpenseTitle.trim().toLowerCase();
  const selectedMaintenanceSubcategory = maintenanceExpenseTitles.some(
    (item) => item.title.toLowerCase() === normalizedSelectedExpenseTitle,
  );
  const showMaintenanceSubcategories =
    showMaintenanceOptions ||
    normalizedSelectedExpenseTitle === 'car maintenance' ||
    selectedMaintenanceSubcategory;

  // Live annual pass usage summary (mirrors CarInfoBottomSheet)
  const annualPassSummary = useMemo(() => {
    const purchases = entries.filter(
      (entry) => entry.type === 'expense' && entry.expenseCategory === 'annual_pass_purchase',
    );
    if (purchases.length === 0) return null;
    const currentPass = [...purchases].sort((a, b) => a.createdAt - b.createdAt)[purchases.length - 1];
    let used = 0;
    for (const entry of entries) {
      if (entry.type !== 'expense' || entry.expenseCategory !== 'annual_pass_deduction') continue;
      if (editingEntry && entry.id === editingEntry.id) continue;
      const crossings =
        typeof entry.annualPassCrossings === 'number' && entry.annualPassCrossings > 0
          ? entry.annualPassCrossings
          : 1;
      if (entry.annualPassId) {
        if (entry.annualPassId === currentPass.id) used += crossings;
      } else if (entry.createdAt >= currentPass.createdAt) {
        used += crossings;
      }
    }
    const max =
      typeof currentPass.annualPassMaxTrips === 'number' && currentPass.annualPassMaxTrips > 0
        ? currentPass.annualPassMaxTrips
        : 200;
    return { used, max, remaining: Math.max(0, max - used) };
  }, [entries, editingEntry]);

  const parsedCrossingsDraft = Math.max(0, Number.parseInt(passCrossingsDraft, 10) || 0);

  useEffect(() => {
    if (isEditing && editingEntry && previousCategory !== inferredCategory) {
      const isCurrentCategoryShareable = SHAREABLE_CATEGORIES.includes(inferredCategory);
      const originalCategory = editingEntry.expenseCategory;
      const wasOriginallyShareable = originalCategory ? SHAREABLE_CATEGORIES.includes(originalCategory) : false;

      if (!isCurrentCategoryShareable) setSharedExpense(false);
      else if (wasOriginallyShareable) setSharedExpense(editingEntry.sharedTrip ?? false);

      setPreviousCategory(inferredCategory);
    }
  }, [inferredCategory, isEditing, editingEntry, previousCategory]);

  const handleQuickCategoryPress = (title: (typeof quickExpenseCategories)[number]['title']) => {
    setShowMaintenanceOptions(title === 'Car Maintenance');
    if (title !== 'FASTag Toll Paid' && paidWithAnnualPass && !isPassDeductionEdit) {
      setValue('paidWithAnnualPass', false, { shouldValidate: false, shouldDirty: true });
    }
    setValue('expenseTitle', title, { shouldValidate: true, shouldDirty: true });
  };

  const handleMaintenanceSubcategoryPress = (title: (typeof maintenanceExpenseTitles)[number]['title']) => {
    setShowMaintenanceOptions(true);
    setValue('expenseTitle', title, { shouldValidate: true, shouldDirty: true });
  };

  const adjustPassCrossings = (delta: number) => {
    const next = Math.min(999, Math.max(1, (parsedCrossingsDraft || 1) + delta));
    setValue('passCrossings', String(next), { shouldValidate: true, shouldDirty: true });
  };

  useEffect(() => {
    if (!isEditing && currentUser && !selectedPaidByUserId) {
      setValue('paidByUserId', currentUser.id, { shouldDirty: false, shouldValidate: true });
    }
  }, [currentUser, isEditing, selectedPaidByUserId, setValue]);

  const handleDatePickerChange = (_event: DateTimePickerEvent, selectedDate?: Date) => {
    if (selectedDate) setEntryDate(selectedDate);
    setIsDatePickerVisible(false);
  };

  const onSubmit = handleSubmit(async ({ odometer, expenseTitle, cost, paidByUserId, passCrossings, paidWithAnnualPass: formAnnualPass }) => {
    if (!currentUser) return AppAlert.alert('Session expired', 'Please login again.');
    if (isEditing && !editingEntry) return AppAlert.alert('Entry not found', 'This expense entry is no longer available.');
    if (editingEntry && getEntryOwnerId(editingEntry) !== currentUser.id) return AppAlert.alert('Edit not allowed', 'You can only edit your own expense entries.');

    const inferred = inferExpenseCategory(expenseTitle);
    const asAnnualPassDeduction =
      Boolean(formAnnualPass) &&
      (isPassDeductionEdit || (!editingAnnualPassCategory && inferred === 'fasttag_toll_paid'));
    const category: ExpenseCategory = asAnnualPassDeduction
      ? 'annual_pass_deduction'
      : editingAnnualPassCategory === 'annual_pass_purchase'
        ? 'annual_pass_purchase'
        : inferred;
    const shouldShare = asAnnualPassDeduction
      ? sharedExpense
      : editingAnnualPassCategory === 'annual_pass_purchase'
        ? (editingEntry?.sharedTrip ?? false)
        : (SHAREABLE_CATEGORIES.includes(category) && sharedExpense);
    const entryOdometer =
      !asAnnualPassDeduction && expenseRequiresOdometer(expenseTitle)
        ? Number(odometer)
        : (editingEntry?.odometer ?? lastOdometer);
    const selectedPayer = ALLOWED_USERS.find((user) => user.id === paidByUserId);
    if (!selectedPayer) return AppAlert.alert('Invalid payer', 'Select who paid/incurred this expense.');
    const entryUser = selectedPayer;
    const entryCost = asAnnualPassDeduction ? 0 : Number(cost);
    const entryTime = editingEntry
      ? mergeDateWithExistingTime(entryDate, editingEntry.createdAt)
      : Date.now();
    const trimmedTitle = expenseTitle.trim();
    const finalTitle =
      asAnnualPassDeduction && trimmedTitle.toLowerCase() === 'fastag toll paid'
        ? 'Annual Pass Toll'
        : trimmedTitle;
    const activePass = asAnnualPassDeduction
      ? entries
          .filter((entry) => entry.type === 'expense' && entry.expenseCategory === 'annual_pass_purchase' && entry.createdAt <= entryTime)
          .sort((a, b) => b.createdAt - a.createdAt)[0]
      : undefined;
    const passCrossingsCount = asAnnualPassDeduction ? Number(passCrossings) || 1 : undefined;
    const passId = asAnnualPassDeduction ? (editingEntry?.annualPassId ?? activePass?.id) : undefined;

    try {
      if (editingEntry) {
        await updateEntryOfflineFirst(editingEntry.id, {
          userId: entryUser.id,
          userName: entryUser.name,
          odometer: entryOdometer,
          createdAt: entryTime,
          expenseCategory: category,
          expenseTitle: finalTitle,
          cost: entryCost,
          annualPassId: passId,
          annualPassCrossings: passCrossingsCount,
          annualPassTollValue: asAnnualPassDeduction ? editingEntry.annualPassTollValue : undefined,
          sharedTrip: shouldShare,
          sharedTripMarkedById: getEntryOwnerId(editingEntry),
          sharedTripMarkedByName: getEntryOwnerName(editingEntry),
        });
      } else {
        await addEntryOfflineFirst({
          type: 'expense',
          userId: entryUser.id,
          userName: entryUser.name,
          odometer: entryOdometer,
          expenseCategory: category,
          expenseTitle: finalTitle,
          cost: entryCost,
          annualPassId: passId,
          annualPassCrossings: passCrossingsCount,
          sharedTrip: shouldShare,
          sharedTripMarkedById: currentUser.id,
          sharedTripMarkedByName: currentUser.name,
        });
      }
      navigation.goBack();
      void runSyncCycle();
    } catch (error) {
      AppAlert.alert(isEditing ? 'Could not update expense' : 'Could not save expense', error instanceof Error ? error.message : 'Unknown error');
    }
  });

  const handleDelete = () => {
    if (!editingEntry) return;
    if (!currentUser || getEntryOwnerId(editingEntry) !== currentUser.id) return AppAlert.alert('Delete not allowed', 'You can only delete your own expense entries.');
    AppAlert.alert('Delete Entry', 'Are you sure you want to delete this expense entry?', [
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

  const ctaLabel = isEditing
    ? 'UPDATE EXPENSE'
    : isAnnualPassDeductionActive
      ? 'LOG PASS TOLL'
      : 'SAVE EXPENSE';

  const isFastagCategoryIcon =
    !editingAnnualPassCategory &&
    (inferredCategory === 'fasttag_toll_paid' || isFastagRechargeExpense(selectedExpenseTitle));

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['left', 'right', 'top']}>
      <View style={styles.screenRoot}>
        {/* Animated liquid orbs + subtle category wash */}
        <LiquidOrbsBackground primaryColor={accent} />
        <LinearGradient
          pointerEvents="none"
          colors={[`${accent}${isDark ? '22' : '18'}`, 'transparent']}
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
            <Text style={[styles.eyebrow, { color: accent }]}>
              {isEditing ? 'EDIT EXPENSE' : 'NEW EXPENSE'}
            </Text>
            <Text style={[styles.screenTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              {isEditing ? (editingEntry?.expenseTitle || 'Expense') : 'Track Spend'}
            </Text>
          </View>

          <View style={[styles.headerBadge, { backgroundColor: `${accent}1A`, borderColor: `${accent}33` }]}>
            {detectedCategory === 'fasttag_toll_paid' || detectedCategory === 'annual_pass_deduction' ? (
              <TollGateIcon size={21} color={accent} />
            ) : isFastagCategoryIcon ? (
              <FastagBrandIcon size={20} color={accent} />
            ) : (
              <MaterialIcons name={detectedCategoryMeta.icon} size={20} color={accent} />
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
          {/* ── Hero Amount / Annual Pass Crossings Spotlight ── */}
          <Animated.View
            entering={FadeInDown.duration(260).springify().damping(18)}
            layout={LinearTransition.springify().damping(22)}
            style={[
              styles.heroCard,
              {
                backgroundColor: colors.card,
                borderColor: `${accent}${isDark ? '40' : '2E'}`,
              },
            ]}
          >
            {isAnnualPassDeductionActive ? (
              <View style={styles.passHeroContent}>
                <View style={styles.passHeroHeader}>
                  <View style={[styles.freePill, { backgroundColor: `${PASS_ACCENT}1A` }]}>
                    <MaterialCommunityIcons name="shield-check" size={14} color={PASS_ACCENT} />
                    <Text style={[styles.freePillText, { color: PASS_ACCENT }]}>
                      ₹0 CHARGED · ANNUAL PASS
                    </Text>
                  </View>
                  {annualPassSummary && (
                    <Text style={[styles.passRemainingText, { color: colors.textSecondary }]}>
                      {Math.max(0, annualPassSummary.remaining - parsedCrossingsDraft)}/{annualPassSummary.max} left after
                    </Text>
                  )}
                </View>

                <Text style={[styles.heroLabel, { color: colors.textSecondary }]}>
                  TOLLS / CROSSINGS USED
                </Text>

                <View style={styles.stepperRow}>
                  <Pressable
                    onPress={() => adjustPassCrossings(-1)}
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.stepperBtn,
                      {
                        backgroundColor: colors.backgroundSecondary,
                        borderColor: colors.border,
                        opacity: pressed ? 0.65 : parsedCrossingsDraft <= 1 ? 0.45 : 1,
                      },
                    ]}
                  >
                    <MaterialIcons name="remove" size={24} color={colors.textPrimary} />
                  </Pressable>

                  <Controller
                    control={control}
                    name="passCrossings"
                    render={({ field: { onChange, value } }) => (
                      <TextInput
                        value={value ?? '1'}
                        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 3))}
                        keyboardType="number-pad"
                        style={[styles.stepperInput, { color: colors.textPrimary }]}
                        selectTextOnFocus
                        textAlign="center"
                      />
                    )}
                  />

                  <Pressable
                    onPress={() => adjustPassCrossings(1)}
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.stepperBtn,
                      {
                        backgroundColor: `${PASS_ACCENT}1A`,
                        borderColor: `${PASS_ACCENT}44`,
                        opacity: pressed ? 0.65 : 1,
                      },
                    ]}
                  >
                    <MaterialIcons name="add" size={24} color={PASS_ACCENT} />
                  </Pressable>
                </View>

                {errors.passCrossings && (
                  <Text style={styles.errorText}>{errors.passCrossings.message}</Text>
                )}

                {annualPassSummary && (
                  <View style={[styles.passBarTrack, { backgroundColor: colors.backgroundSecondary }]}>
                    <View
                      style={[
                        styles.passBarFill,
                        {
                          backgroundColor: PASS_ACCENT,
                          width: `${Math.min(
                            100,
                            ((annualPassSummary.used + parsedCrossingsDraft) / annualPassSummary.max) * 100,
                          )}%`,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.amountHeroContent}>
                <Text style={[styles.heroLabel, { color: colors.textSecondary }]}>
                  AMOUNT SPENT
                </Text>
                <Controller
                  control={control}
                  name="cost"
                  render={({ field: { onChange, value } }) => (
                    <View style={styles.amountInputRow}>
                      <Text style={[styles.currencySymbol, { color: value ? accent : colors.textSecondary }]}>
                        ₹
                      </Text>
                      <TextInput
                        value={value ?? ''}
                        onChangeText={onChange}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.2)'}
                        style={[styles.amountInput, { color: colors.textPrimary }]}
                        returnKeyType="done"
                      />
                    </View>
                  )}
                />
                {errors.cost && <Text style={styles.errorText}>{errors.cost.message}</Text>}
              </View>
            )}
          </Animated.View>

          {/* ── Quick Categories ── */}
          <Animated.View
            entering={FadeInDown.delay(40).duration(260).springify().damping(18)}
            layout={LinearTransition.springify().damping(22)}
            style={styles.sectionBlock}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Category</Text>
              <View style={[styles.detectedBadge, { backgroundColor: `${accent}14` }]}>
                {detectedCategory === 'fasttag_toll_paid' || detectedCategory === 'annual_pass_deduction' ? (
                  <TollGateIcon size={13} color={accent} />
                ) : (
                  <MaterialIcons name={detectedCategoryMeta.icon} size={12} color={accent} />
                )}
                <Text style={[styles.detectedBadgeText, { color: accent }]}>
                  {detectedCategoryMeta.label}
                </Text>
              </View>
            </View>

            <View style={styles.quickGrid}>
              {quickExpenseCategories.map((item) => {
                const active =
                  item.title === 'Car Maintenance'
                    ? showMaintenanceSubcategories || inferredCategory === 'maintenance_lab'
                    : normalizedSelectedExpenseTitle === item.title.toLowerCase() ||
                      (item.title === 'FASTag Toll Paid' && isAnnualPassDeductionActive);
                const chipAccent =
                  item.title === 'FASTag Toll Paid' && isAnnualPassDeductionActive
                    ? PASS_ACCENT
                    : item.accent;
                const isTollPaidChip = item.title === 'FASTag Toll Paid';
                const isFastagRechargeChip = item.title === 'FASTag Recharge';

                return (
                  <Pressable
                    key={item.title}
                    onPress={() => handleQuickCategoryPress(item.title)}
                    style={({ pressed }) => [
                      styles.quickChip,
                      {
                        backgroundColor: active ? `${chipAccent}1A` : colors.card,
                        borderColor: active ? chipAccent : colors.border,
                        transform: [{ scale: pressed ? 0.96 : 1 }],
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.quickChipIcon,
                        {
                          backgroundColor: isFastagRechargeChip
                            ? active
                              ? '#FFFFFF'
                              : `${chipAccent}14`
                            : active
                              ? chipAccent
                              : `${chipAccent}18`,
                        },
                      ]}
                    >
                      {isTollPaidChip ? (
                        <TollGateIcon size={16} color={active ? '#FFFFFF' : chipAccent} />
                      ) : isFastagRechargeChip ? (
                        <FastagBrandIcon size={18} />
                      ) : (
                        <MaterialIcons
                          name={item.icon}
                          size={14}
                          color={active ? '#FFFFFF' : chipAccent}
                        />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.quickChipText,
                        { color: active ? chipAccent : colors.textPrimary },
                      ]}
                    >
                      {item.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {showMaintenanceSubcategories && (
              <Animated.View
                entering={FadeInDown.duration(200)}
                exiting={FadeOutUp.duration(160)}
                style={[
                  styles.maintenancePanel,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.subPanelTitle, { color: colors.textSecondary }]}>
                  Maintenance Item
                </Text>
                <View style={styles.quickGrid}>
                  {maintenanceExpenseTitles.map((item) => {
                    const active = normalizedSelectedExpenseTitle === item.title.toLowerCase();
                    return (
                      <Pressable
                        key={item.title}
                        onPress={() => handleMaintenanceSubcategoryPress(item.title)}
                        style={({ pressed }) => [
                          styles.subChip,
                          {
                            backgroundColor: active ? `${accent}1A` : colors.backgroundSecondary,
                            borderColor: active ? accent : 'transparent',
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <MaterialIcons
                          name={active ? 'check' : item.icon}
                          size={13}
                          color={active ? accent : colors.textSecondary}
                        />
                        <Text
                          style={[
                            styles.subChipText,
                            { color: active ? accent : colors.textPrimary },
                          ]}
                        >
                          {item.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Animated.View>
            )}
          </Animated.View>

          {/* ── Details & Toggles Card ── */}
          <Animated.View
            entering={FadeInDown.delay(80).duration(260).springify().damping(18)}
            layout={LinearTransition.springify().damping(22)}
            style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Controller
              control={control}
              name="expenseTitle"
              render={({ field: { onChange, value } }) => (
                <AppTextField
                  label="Title"
                  value={value}
                  onChangeText={onChange}
                  placeholder="e.g. Highway toll, Mall parking"
                  autoCapitalize="sentences"
                  error={errors.expenseTitle?.message}
                />
              )}
            />

            {canToggleAnnualPass && (
              <View
                style={[
                  styles.toggleRow,
                  {
                    backgroundColor: isAnnualPassDeductionActive
                      ? `${PASS_ACCENT}12`
                      : colors.backgroundSecondary,
                    borderColor: isAnnualPassDeductionActive ? `${PASS_ACCENT}44` : 'transparent',
                  },
                ]}
              >
                <View
                  style={[
                    styles.toggleIconWrap,
                    { backgroundColor: `${PASS_ACCENT}1A` },
                  ]}
                >
                  <MaterialCommunityIcons name="card-account-details" size={18} color={PASS_ACCENT} />
                </View>
                <View style={styles.toggleCopy}>
                  <Text style={[styles.toggleTitle, { color: colors.textPrimary }]}>
                    Paid via Annual Pass
                  </Text>
                  <Text style={[styles.toggleHint, { color: colors.textSecondary }]}>
                    Deducts from 200 free tolls · ₹0 charged
                  </Text>
                </View>
                <Controller
                  control={control}
                  name="paidWithAnnualPass"
                  render={({ field: { onChange, value } }) => (
                    <AnimatedSwitch
                      value={Boolean(value)}
                      onChange={onChange}
                      accent={PASS_ACCENT}
                      accessibilityLabel="Paid via Annual Pass"
                    />
                  )}
                />
              </View>
            )}

            {showSharedToggle && (
              <View
                style={[
                  styles.toggleRow,
                  {
                    backgroundColor: sharedExpense ? `${accent}12` : colors.backgroundSecondary,
                    borderColor: sharedExpense ? `${accent}44` : 'transparent',
                  },
                ]}
              >
                <View style={[styles.toggleIconWrap, { backgroundColor: `${accent}1A` }]}>
                  <MaterialIcons name="groups" size={18} color={accent} />
                </View>
                <View style={styles.toggleCopy}>
                  <Text style={[styles.toggleTitle, { color: colors.textPrimary }]}>
                    Shared Expense
                  </Text>
                  <Text style={[styles.toggleHint, { color: colors.textSecondary }]}>
                    {isAnnualPassDeductionActive || inferredCategory === 'fasttag_toll_paid'
                      ? 'Toll was on a shared trip'
                      : inferredCategory === 'parking'
                        ? 'Split parking equally'
                        : 'Split fine equally'}
                  </Text>
                </View>
                <AnimatedSwitch
                  value={sharedExpense}
                  onChange={setSharedExpense}
                  accent={accent}
                  accessibilityLabel="Shared Expense"
                />
              </View>
            )}
          </Animated.View>

          {/* ── Paid By Selector ── */}
          <Animated.View
            entering={FadeInDown.delay(120).duration(260).springify().damping(18)}
            style={styles.sectionBlock}
          >
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Paid By</Text>
            <View style={styles.payerGrid}>
              {ALLOWED_USERS.map((user) => {
                const active = selectedPaidByUserId === user.id;
                const isCurrentUser = currentUser?.id === user.id;
                const userColor = USER_COLORS[user.name.toLowerCase()] ?? accent;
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
              entering={FadeInDown.delay(140).duration(260).springify().damping(18)}
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Pressable
                onPress={() => setIsDatePickerVisible(true)}
                style={styles.dateButton}
              >
                <View style={[styles.toggleIconWrap, { backgroundColor: `${accent}1A` }]}>
                  <MaterialIcons name="calendar-today" size={16} color={accent} />
                </View>
                <View style={styles.toggleCopy}>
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
          {showOdometerSection && (
            <Animated.View
              entering={FadeInDown.duration(220)}
              exiting={FadeOutUp.duration(160)}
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
          )}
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
            label={ctaLabel}
            onPress={onSubmit}
            loading={isSubmitting}
            accent={accent}
            accentDeep={accentDeep}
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
  },
  amountHeroContent: {
    alignItems: 'center',
    gap: 6,
  },
  heroLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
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

  // Annual Pass hero stepper
  passHeroContent: {
    alignItems: 'center',
    gap: 10,
  },
  passHeroHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  freePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  freePillText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  passRemainingText: {
    fontSize: 11,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  stepperBtn: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperInput: {
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    minWidth: 72,
    paddingVertical: 0,
  },
  passBarTrack: {
    width: '100%',
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 2,
  },
  passBarFill: {
    height: '100%',
    borderRadius: 999,
  },

  // Sections & cards
  sectionBlock: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    paddingHorizontal: 2,
  },
  detectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  detectedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingLeft: 8,
    paddingRight: 13,
    paddingVertical: 8,
  },
  quickChipIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  maintenancePanel: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  subPanelTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  subChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  subChipText: {
    fontSize: 12,
    fontWeight: '700',
  },

  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  toggleIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  toggleTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  toggleHint: {
    fontSize: 11.5,
    fontWeight: '500',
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

  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
    color: '#EF4444',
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
