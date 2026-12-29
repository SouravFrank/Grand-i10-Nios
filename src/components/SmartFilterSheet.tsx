import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppAlertProvider } from '@/components/AppAlert';
import { FastagBrandIcon } from '@/components/FastagBrandIcon';
import { GradientActionButton } from '@/components/GradientActionButton';
import { LiquidOrbsBackground } from '@/components/LiquidOrbsBackground';
import { useAppTheme } from '@/theme/useAppTheme';
import { dayjs, INDIA_DATE_FORMAT, INDIA_MONTH_FORMAT } from '@/utils/day';

export type CategoryFilter =
  | 'all'
  | 'odometer'
  | 'fuel'
  | 'expense_fasttag'
  | 'expense_car_maintenance'
  | 'expense_parking'
  | 'expense_traffic_violation'
  | 'expense_others'
  | 'spec_update';
export type DatePreset = 'all' | 'last7' | 'last30' | 'thisMonth' | 'custom';
export type DateTarget = 'from' | 'to';
type ViewContextOption = { id: string; name: string };
type MonthOption = string;

interface SmartFilterSheetProps {
  isOpen: boolean;
  isRendered: boolean;
  onClose: () => void;
  category: CategoryFilter;
  onCategoryChange: (category: CategoryFilter) => void;
  selectedUser: string;
  onUserChange: (userId: string) => void;
  selectedMonth: string;
  onMonthChange: (month: string) => void;
  datePreset: DatePreset;
  onDatePresetChange: (preset: DatePreset) => void;
  fromDate: Date | null;
  toDate: Date | null;
  onDateChange: (target: DateTarget, date: Date | null) => void;
  viewContextOptions: ViewContextOption[];
  monthOptions: MonthOption[];
  matchedCount: number;
  activeFilterPills: string[];
  isDatePickerVisible: boolean;
  onDatePickerVisibilityChange: (visible: boolean) => void;
  activeDateTarget: DateTarget | null;
  onActiveDateTargetChange: (target: DateTarget | null) => void;
  onReset: () => void;
  minDate?: Date;
  maxDate?: Date;
}

const SHEET_ACCENT = '#2E86F0';
const SHEET_ACCENT_DEEP = '#1D4ED8';

const CATEGORY_CONFIG: Array<{
  id: CategoryFilter;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  accent: string;
}> = [
  { id: 'all', label: 'All', icon: 'apps', accent: '#2E86F0' },
  { id: 'odometer', label: 'Trips', icon: 'route', accent: '#0EA5E9' },
  { id: 'fuel', label: 'Fuel', icon: 'local-gas-station', accent: '#F59E0B' },
  { id: 'expense_fasttag', label: 'FASTag', icon: 'toll', accent: '#F97316' },
  { id: 'expense_parking', label: 'Parking', icon: 'local-parking', accent: '#10B981' },
  { id: 'expense_traffic_violation', label: 'Fine', icon: 'gavel', accent: '#EF4444' },
  { id: 'expense_car_maintenance', label: 'Maintenance', icon: 'build', accent: '#8B5CF6' },
  { id: 'expense_others', label: 'Others', icon: 'receipt-long', accent: '#64748B' },
  { id: 'spec_update', label: 'Specs', icon: 'tune', accent: '#0D9488' },
];

const DATE_PRESET_OPTIONS: { id: DatePreset; label: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { id: 'all', label: 'All time', icon: 'all-inclusive' },
  { id: 'last7', label: '7 days', icon: 'today' },
  { id: 'last30', label: '30 days', icon: 'date-range' },
  { id: 'thisMonth', label: 'This month', icon: 'calendar-view-month' },
];

export function SmartFilterSheet({
  isOpen,
  onClose,
  category,
  onCategoryChange,
  selectedUser,
  onUserChange,
  selectedMonth,
  onMonthChange,
  datePreset,
  onDatePresetChange,
  fromDate,
  toDate,
  onDateChange,
  viewContextOptions,
  monthOptions,
  matchedCount,
  activeFilterPills,
  isDatePickerVisible,
  onDatePickerVisibilityChange,
  activeDateTarget,
  onActiveDateTargetChange,
  onReset,
  minDate,
  maxDate,
}: SmartFilterSheetProps) {
  const { isDark, colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const offscreenY = Math.max(windowHeight, 800);
  const offscreenYRef = useRef(offscreenY);
  offscreenYRef.current = offscreenY;
  const secondarySurfaceColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.045)';

  const [rendered, setRendered] = useState(isOpen);
  const renderedRef = useRef(rendered);
  renderedRef.current = rendered;
  const translateY = useRef(new Animated.Value(offscreenY)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const isClosingRef = useRef(false);
  const hasStartedOpenRef = useRef(false);

  const startOpenAnimation = useCallback(() => {
    if (hasStartedOpenRef.current || isClosingRef.current) return;
    hasStartedOpenRef.current = true;
    translateY.stopAnimation();
    overlayOpacity.stopAnimation();
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        tension: 65,
        friction: 11,
        useNativeDriver: true,
      }),
      Animated.timing(overlayOpacity, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }),
    ]).start();
  }, [overlayOpacity, translateY]);

  const runCloseAnimation = useCallback(
    (notifyParent: boolean) => {
      if (isClosingRef.current) return;
      isClosingRef.current = true;
      translateY.stopAnimation();
      overlayOpacity.stopAnimation();
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: offscreenYRef.current,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (!finished) {
          isClosingRef.current = false;
          return;
        }
        isClosingRef.current = false;
        hasStartedOpenRef.current = false;
        setRendered(false);
        if (notifyParent) {
          onClose();
        }
      });
    },
    [onClose, overlayOpacity, translateY],
  );

  const handleClose = useCallback(() => {
    runCloseAnimation(true);
  }, [runCloseAnimation]);

  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 5,
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dy > 0) translateY.setValue(gestureState.dy);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy > 120 || gestureState.vy > 1.5) handleCloseRef.current();
        else Animated.spring(translateY, { toValue: 0, useNativeDriver: true, tension: 110, friction: 14 }).start();
      },
    }),
  ).current;

  useEffect(() => {
    if (isOpen) {
      isClosingRef.current = false;
      hasStartedOpenRef.current = false;
      translateY.stopAnimation();
      overlayOpacity.stopAnimation();
      translateY.setValue(offscreenYRef.current);
      overlayOpacity.setValue(0);
      setRendered(true);
      const rafId = requestAnimationFrame(() => {
        startOpenAnimation();
      });
      return () => cancelAnimationFrame(rafId);
    }

    if (renderedRef.current && !isClosingRef.current) {
      runCloseAnimation(false);
    }
  }, [isOpen, overlayOpacity, runCloseAnimation, startOpenAnimation, translateY]);

  const openDatePicker = (target: DateTarget) => {
    onActiveDateTargetChange(target);
    onDatePickerVisibilityChange(true);
    onDatePresetChange('custom');
  };

  const handleDatePickerChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (event.type === 'dismissed') {
      if (Platform.OS === 'android') onDatePickerVisibilityChange(false);
      return;
    }
    if (!selectedDate || !activeDateTarget) return;
    onDateChange(activeDateTarget, selectedDate);
    onDatePresetChange('custom');
    if (Platform.OS === 'android') onDatePickerVisibilityChange(false);
  };

  const pickerDate = (() => {
    if (activeDateTarget === 'from') return fromDate ?? minDate ?? new Date();
    if (activeDateTarget === 'to') return toDate ?? fromDate ?? new Date();
    return new Date();
  })();

  const hasActiveFilters = activeFilterPills.length > 0;

  if (!rendered) {
    return null;
  }

  return (
    <Modal
      transparent
      statusBarTranslucent
      animationType="none"
      visible={rendered}
      onShow={startOpenAnimation}
      onRequestClose={handleClose}
    >
      <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
      </Animated.View>

      <View style={styles.sheetAnchor}>
        <Animated.View
          style={[
            styles.sheet,
            { backgroundColor: colors.background, transform: [{ translateY }] },
          ]}
        >
          {/* Clipped animated liquid orb backdrop */}
          <View pointerEvents="none" style={styles.sheetBgClip}>
            <LiquidOrbsBackground primaryColor={SHEET_ACCENT} secondaryColor="#6366F1" />
            <LinearGradient
              colors={[`rgba(46, 134, 240, ${isDark ? 0.22 : 0.14})`, 'transparent']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.sheetTopWash}
            />
          </View>

          {/* Drag handle + header */}
          <View {...panResponder.panHandlers}>
            <View style={styles.handleWrap}>
              <View
                style={[
                  styles.handle,
                  { backgroundColor: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.16)' },
                ]}
              />
            </View>
            <View style={styles.headerRow}>
              <View style={styles.headerLeft}>
                <View style={styles.eyebrowRow}>
                  <Text style={[styles.eyebrow, { color: SHEET_ACCENT }]}>TIMELINE FILTERS</Text>
                  <View style={[styles.countPill, { backgroundColor: `${SHEET_ACCENT}1A` }]}>
                    <Text style={[styles.countPillText, { color: SHEET_ACCENT }]}>
                      {matchedCount} match{matchedCount === 1 ? '' : 'es'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.title, { color: colors.textPrimary }]}>Smart Filters</Text>
              </View>

              <Pressable
                onPress={handleClose}
                hitSlop={10}
                style={({ pressed }) => [
                  styles.iconBtn,
                  { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
                ]}
              >
                <MaterialIcons name="close" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          {/* Active filter summary pills */}
          {hasActiveFilters && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.activePillsRow}
              style={styles.activePillsScroll}
            >
              {activeFilterPills.map((pill) => (
                <View
                  key={pill}
                  style={[
                    styles.activePill,
                    { backgroundColor: `${SHEET_ACCENT}16`, borderColor: `${SHEET_ACCENT}38` },
                  ]}
                >
                  <View style={[styles.activePillDot, { backgroundColor: SHEET_ACCENT }]} />
                  <Text style={[styles.activePillText, { color: SHEET_ACCENT }]}>{pill}</Text>
                </View>
              ))}
            </ScrollView>
          )}

          {/* Filter Sections */}
          <ScrollView contentContainerStyle={styles.filterInner} showsVerticalScrollIndicator={false}>
            {/* Entry Type (Wrapped grid with category accents) */}
            <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>ENTRY TYPE</Text>
              <View style={styles.chipWrapGrid}>
                {CATEGORY_CONFIG.map((item) => {
                  const active = item.id === category;
                  const isFastag = item.id === 'expense_fasttag';

                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => onCategoryChange(item.id)}
                      style={({ pressed }) => [
                        styles.catChip,
                        {
                          backgroundColor: active ? `${item.accent}1A` : secondarySurfaceColor,
                          borderColor: active ? item.accent : 'transparent',
                          transform: [{ scale: pressed ? 0.96 : 1 }],
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.catChipIcon,
                          {
                            backgroundColor: isFastag
                              ? active
                                ? '#FFFFFF'
                                : `${item.accent}14`
                              : active
                                ? item.accent
                                : `${item.accent}1E`,
                          },
                        ]}
                      >
                        {isFastag ? (
                          <FastagBrandIcon size={16} />
                        ) : (
                          <MaterialIcons
                            name={item.icon}
                            size={13}
                            color={active ? '#FFFFFF' : item.accent}
                          />
                        )}
                      </View>
                      <Text
                        style={[
                          styles.catChipText,
                          { color: active ? item.accent : colors.textPrimary },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Visibility Context */}
            <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                VISIBILITY CONTEXT
              </Text>
              <View style={styles.chipWrapGrid}>
                {viewContextOptions.map((ctx) => {
                  const active = selectedUser === ctx.id;
                  const lower = ctx.name.toLowerCase();
                  const ctxAccent = lower.includes('ayan')
                    ? '#3B82F6'
                    : lower.includes('sourav')
                      ? '#8B5CF6'
                      : lower.includes('shared')
                        ? '#10B981'
                        : SHEET_ACCENT;

                  return (
                    <Pressable
                      key={ctx.id}
                      onPress={() => onUserChange(ctx.id)}
                      style={({ pressed }) => [
                        styles.pillChip,
                        {
                          backgroundColor: active ? `${ctxAccent}1A` : secondarySurfaceColor,
                          borderColor: active ? ctxAccent : 'transparent',
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      {active && <MaterialIcons name="check" size={14} color={ctxAccent} />}
                      <Text
                        style={[
                          styles.pillChipText,
                          { color: active ? ctxAccent : colors.textPrimary },
                        ]}
                      >
                        {ctx.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Month Selector */}
            <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>MONTH</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {monthOptions.map((month) => {
                  const active = month === selectedMonth;
                  const label =
                    month === 'all' ? 'All months' : dayjs(`${month}-01`).format(INDIA_MONTH_FORMAT);
                  return (
                    <Pressable
                      key={month}
                      onPress={() => onMonthChange(month)}
                      style={[
                        styles.pillChip,
                        {
                          backgroundColor: active ? `${SHEET_ACCENT}1A` : secondarySurfaceColor,
                          borderColor: active ? SHEET_ACCENT : 'transparent',
                        },
                      ]}
                    >
                      {active && <MaterialIcons name="check" size={14} color={SHEET_ACCENT} />}
                      <Text
                        style={[
                          styles.pillChipText,
                          { color: active ? SHEET_ACCENT : colors.textPrimary },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Date Range Presets & Custom Range */}
            <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>DATE RANGE</Text>
              <View style={styles.chipWrapGrid}>
                {DATE_PRESET_OPTIONS.map((option) => {
                  const active = datePreset === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      onPress={() => onDatePresetChange(option.id)}
                      style={[
                        styles.pillChip,
                        {
                          backgroundColor: active ? `${SHEET_ACCENT}1A` : secondarySurfaceColor,
                          borderColor: active ? SHEET_ACCENT : 'transparent',
                        },
                      ]}
                    >
                      <MaterialIcons
                        name={option.icon}
                        size={14}
                        color={active ? SHEET_ACCENT : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.pillChipText,
                          { color: active ? SHEET_ACCENT : colors.textPrimary },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.datePickerRow}>
                {(['from', 'to'] as DateTarget[]).map((target) => {
                  const selected = target === 'from' ? fromDate : toDate;
                  const isActiveTarget = isDatePickerVisible && activeDateTarget === target;
                  return (
                    <Pressable
                      key={target}
                      onPress={() => openDatePicker(target)}
                      style={[
                        styles.datePickCard,
                        {
                          backgroundColor: secondarySurfaceColor,
                          borderColor: isActiveTarget
                            ? SHEET_ACCENT
                            : selected
                              ? `${SHEET_ACCENT}44`
                              : 'transparent',
                        },
                      ]}
                    >
                      <Text style={[styles.datePickLabel, { color: colors.textSecondary }]}>
                        {target === 'from' ? 'FROM' : 'TO'}
                      </Text>
                      <View style={styles.datePickValueRow}>
                        <MaterialIcons name="event" size={15} color={selected ? SHEET_ACCENT : colors.textSecondary} />
                        <Text
                          style={[
                            styles.datePickValue,
                            { color: selected ? colors.textPrimary : colors.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          {selected ? dayjs(selected).format(INDIA_DATE_FORMAT) : 'Select date'}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              {isDatePickerVisible && activeDateTarget && (
                <View style={[styles.nativePickerWrap, { backgroundColor: secondarySurfaceColor }]}>
                  <View style={styles.nativePickerTop}>
                    <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                      PICK {activeDateTarget === 'from' ? 'FROM DATE' : 'TO DATE'}
                    </Text>
                    {Platform.OS === 'ios' && (
                      <Pressable onPress={() => onDatePickerVisibilityChange(false)}>
                        <Text style={[styles.doneText, { color: SHEET_ACCENT }]}>Done</Text>
                      </Pressable>
                    )}
                  </View>
                  <DateTimePicker
                    mode="date"
                    value={pickerDate}
                    accentColor={Platform.OS === 'ios' ? colors.textPrimary : (isDark ? '#60A5FA' : '#2563EB')}
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    minimumDate={activeDateTarget === 'from' ? minDate : fromDate ?? minDate}
                    maximumDate={
                      activeDateTarget === 'from'
                        ? toDate && dayjs(toDate).isBefore(dayjs(), 'day')
                          ? toDate
                          : new Date()
                        : maxDate
                    }
                    onChange={handleDatePickerChange}
                    positiveButton={Platform.OS === 'android' ? { label: 'Apply', textColor: isDark ? '#60A5FA' : '#2563EB' } : undefined}
                    negativeButton={Platform.OS === 'android' ? { label: 'Cancel', textColor: isDark ? '#94A3B8' : '#64748B' } : undefined}
                    textColor={Platform.OS === 'ios' ? colors.textPrimary : undefined}
                    themeVariant={isDark ? 'dark' : 'light'}
                  />
                </View>
              )}
            </View>
          </ScrollView>

          {/* Pinned Footer Bar */}
          <View
            style={[
              styles.footerBar,
              {
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 12),
              },
            ]}
          >
            <Pressable
              onPress={onReset}
              disabled={!hasActiveFilters}
              style={({ pressed }) => [
                styles.resetBtn,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: !hasActiveFilters ? 0.45 : pressed ? 0.72 : 1,
                },
              ]}
            >
              <MaterialIcons name="refresh" size={18} color={colors.textPrimary} />
              <Text style={[styles.resetBtnText, { color: colors.textPrimary }]}>Reset</Text>
            </Pressable>

            <GradientActionButton
              label={`SHOW ${matchedCount}`}
              onPress={handleClose}
              accent={SHEET_ACCENT}
              accentDeep={SHEET_ACCENT_DEEP}
            />
          </View>
        </Animated.View>
      </View>

      <AppAlertProvider priority={100} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.58)' },
  sheetAnchor: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    maxHeight: '90%',
    paddingTop: 6,
    overflow: 'hidden',
  },
  sheetBgClip: {
    ...StyleSheet.absoluteFillObject,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
  },
  sheetTopWash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 180,
  },
  handleWrap: { alignItems: 'center', paddingVertical: 8 },
  handle: { width: 42, height: 4.5, borderRadius: 3 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
    gap: 12,
  },
  headerLeft: { flex: 1, minWidth: 0, gap: 2 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  countPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  countPillText: { fontSize: 10, fontWeight: '800' },
  title: { fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  activePillsScroll: { maxHeight: 36, marginBottom: 8 },
  activePillsRow: { paddingHorizontal: 16, gap: 7, alignItems: 'center' },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  activePillDot: { width: 5, height: 5, borderRadius: 3 },
  activePillText: { fontSize: 11, fontWeight: '800' },

  filterInner: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 16,
    gap: 12,
  },
  sectionCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 11,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  chipWrapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  horizontalRow: { gap: 8, paddingRight: 4 },

  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 13,
    borderWidth: 1,
    paddingLeft: 6,
    paddingRight: 11,
    paddingVertical: 6,
  },
  catChipIcon: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },

  pillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pillChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },

  datePickerRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  datePickCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  datePickLabel: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1 },
  datePickValueRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  datePickValue: { fontSize: 13.5, fontWeight: '800', flexShrink: 1 },
  nativePickerWrap: { borderRadius: 16, padding: 12, gap: 6 },
  nativePickerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  doneText: { fontSize: 13.5, fontWeight: '800' },

  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  resetBtn: {
    height: 56,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 18,
  },
  resetBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
