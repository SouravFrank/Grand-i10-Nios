import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Control, Controller, FieldErrors } from 'react-hook-form';
import { Platform, Pressable, Text, View } from 'react-native';

import { AnimatedSwitch } from '@/components/AnimatedSwitch';
import { AppTextField } from '@/components/AppTextField';
import { styles } from '@/screens/HistoryEntryScreen.styles';
import { ThemeColors } from '@/theme/colors';
import { dayjs, INDIA_DATE_FORMAT } from '@/utils/day';

type AnnualPassFormData = {
  odometer: string;
  annualPassType: 'purchase' | 'deduction';
  passAmount: string;
  passExpiryDate?: Date;
  passMaxTrips?: string;
  passCrossings?: string;
  passTollValue?: string;
  isSharedTrip: boolean;
};

interface AnnualPassFormSectionProps {
  control: Control<AnnualPassFormData>;
  errors: FieldErrors<AnnualPassFormData>;
  isDark: boolean;
  colors: ThemeColors;
}

const PASS_ACCENT = '#6366F1';

export function AnnualPassFormSection({ control, errors, isDark, colors }: AnnualPassFormSectionProps) {
  const [isExpiryPickerVisible, setIsExpiryPickerVisible] = useState(false);

  return (
    <Controller
      control={control}
      name="annualPassType"
      defaultValue="purchase"
      render={({ field: { onChange: onTypeChange, value: typeValue } }) => {
        const currentType = typeValue || 'purchase';
        const isPurchase = currentType === 'purchase';

        return (
          <>
            <View style={styles.fieldsGroup}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                Annual Pass Record Type
              </Text>
              <View style={styles.segmentRow}>
                <Pressable
                  onPress={() => onTypeChange('purchase')}
                  style={({ pressed }) => [
                    styles.segmentButton,
                    {
                      backgroundColor: isPurchase ? `${PASS_ACCENT}18` : colors.backgroundSecondary,
                      borderColor: isPurchase ? PASS_ACCENT : 'transparent',
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.segmentIconWrap,
                      { backgroundColor: isPurchase ? PASS_ACCENT : `${PASS_ACCENT}18` },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="wallet-membership"
                      size={15}
                      color={isPurchase ? '#FFFFFF' : PASS_ACCENT}
                    />
                  </View>
                  <Text
                    style={[
                      styles.segmentLabel,
                      { color: isPurchase ? PASS_ACCENT : colors.textPrimary },
                    ]}
                  >
                    Pass Purchase
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => onTypeChange('deduction')}
                  style={({ pressed }) => [
                    styles.segmentButton,
                    {
                      backgroundColor: !isPurchase ? `${PASS_ACCENT}18` : colors.backgroundSecondary,
                      borderColor: !isPurchase ? PASS_ACCENT : 'transparent',
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.segmentIconWrap,
                      { backgroundColor: !isPurchase ? PASS_ACCENT : `${PASS_ACCENT}18` },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="road-variant"
                      size={15}
                      color={!isPurchase ? '#FFFFFF' : PASS_ACCENT}
                    />
                  </View>
                  <Text
                    style={[
                      styles.segmentLabel,
                      { color: !isPurchase ? PASS_ACCENT : colors.textPrimary },
                    ]}
                  >
                    Toll Deduction
                  </Text>
                </Pressable>
              </View>
              <Text style={[styles.helperNote, { color: colors.textSecondary }]}>
                {isPurchase
                  ? 'NHAI FASTag Annual Pass: ₹3,000 for 200 toll crossings or 1 year validity, whichever ends first.'
                  : 'Log toll crossings consumed from the pass. Deducts from 200 free tolls — ₹0 charged.'}
              </Text>
            </View>

            {isPurchase ? (
              <>
                <View style={styles.metricsRow}>
                  <View style={styles.metricField}>
                    <Controller
                      control={control}
                      name="passAmount"
                      render={({ field: { onChange, value } }) => (
                        <AppTextField
                          label="Pass Amount (₹)"
                          value={value ?? ''}
                          onChangeText={onChange}
                          keyboardType="decimal-pad"
                          placeholder="e.g. 3000"
                          error={errors.passAmount?.message as string | undefined}
                        />
                      )}
                    />
                  </View>
                  <View style={styles.metricField}>
                    <Controller
                      control={control}
                      name="passMaxTrips"
                      render={({ field: { onChange, value } }) => (
                        <AppTextField
                          label="Max Crossings"
                          value={value ?? ''}
                          onChangeText={onChange}
                          keyboardType="numeric"
                          placeholder="e.g. 200"
                          error={errors.passMaxTrips?.message as string | undefined}
                        />
                      )}
                    />
                  </View>
                </View>

                <Controller
                  control={control}
                  name="passExpiryDate"
                  render={({ field: { onChange, value } }) => (
                    <View style={styles.fieldsGroup}>
                      <Pressable
                        onPress={() => setIsExpiryPickerVisible(true)}
                        style={[
                          styles.switchRow,
                          {
                            backgroundColor: colors.backgroundSecondary,
                            borderColor: 'transparent',
                          },
                        ]}
                      >
                        <View style={[styles.iconWrap, { backgroundColor: `${PASS_ACCENT}1A` }]}>
                          <MaterialCommunityIcons name="calendar-clock" size={18} color={PASS_ACCENT} />
                        </View>
                        <View style={styles.dateCopy}>
                          <Text style={[styles.dateLabel, { color: colors.textSecondary }]}>
                            Valid Till
                          </Text>
                          <Text style={[styles.dateValue, { color: colors.textPrimary }]}>
                            {value ? dayjs(value).format(INDIA_DATE_FORMAT) : 'Select expiry date'}
                          </Text>
                        </View>
                        <MaterialIcons name="chevron-right" size={20} color={colors.textSecondary} />
                      </Pressable>
                      {isExpiryPickerVisible && (
                        <DateTimePicker
                          value={value ?? new Date()}
                          mode="date"
                          accentColor={Platform.OS === 'ios' ? colors.textPrimary : (isDark ? '#60A5FA' : '#2563EB')}
                          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                          minimumDate={new Date()}
                          onChange={(_event: DateTimePickerEvent, selectedDate?: Date) => {
                            if (selectedDate) onChange(selectedDate);
                            setIsExpiryPickerVisible(false);
                          }}
                          positiveButton={Platform.OS === 'android' ? { label: 'OK', textColor: isDark ? '#60A5FA' : '#2563EB' } : undefined}
                          negativeButton={Platform.OS === 'android' ? { label: 'Cancel', textColor: isDark ? '#94A3B8' : '#64748B' } : undefined}
                          textColor={Platform.OS === 'ios' ? colors.textPrimary : undefined}
                          themeVariant={isDark ? 'dark' : 'light'}
                        />
                      )}
                      {errors.passExpiryDate && (
                        <Text style={styles.selectionError}>{errors.passExpiryDate.message as string}</Text>
                      )}
                    </View>
                  )}
                />
              </>
            ) : (
              <>
                <View style={styles.metricsRow}>
                  <View style={styles.metricField}>
                    <Controller
                      control={control}
                      name="passCrossings"
                      render={({ field: { onChange, value } }) => (
                        <AppTextField
                          label="Crossings Used"
                          value={value ?? ''}
                          onChangeText={onChange}
                          keyboardType="numeric"
                          placeholder="e.g. 1"
                          error={errors.passCrossings?.message as string | undefined}
                        />
                      )}
                    />
                  </View>
                  <View style={styles.metricField}>
                    <Controller
                      control={control}
                      name="passTollValue"
                      render={({ field: { onChange, value } }) => (
                        <AppTextField
                          label="Value Covered (₹, opt.)"
                          value={value ?? ''}
                          onChangeText={onChange}
                          keyboardType="decimal-pad"
                          placeholder="e.g. 85"
                          error={errors.passTollValue?.message as string | undefined}
                        />
                      )}
                    />
                  </View>
                </View>

                <Controller
                  control={control}
                  name="isSharedTrip"
                  render={({ field: { onChange: onSharedChange, value: sharedValue } }) => (
                    <View
                      style={[
                        styles.switchRow,
                        {
                          backgroundColor: sharedValue ? `${PASS_ACCENT}12` : colors.backgroundSecondary,
                          borderColor: sharedValue ? `${PASS_ACCENT}44` : 'transparent',
                        },
                      ]}
                    >
                      <View style={[styles.iconWrap, { backgroundColor: `${PASS_ACCENT}1A` }]}>
                        <MaterialIcons name="groups" size={18} color={PASS_ACCENT} />
                      </View>
                      <View style={styles.switchCopy}>
                        <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>
                          Shared Trip
                        </Text>
                        <Text style={[styles.switchHint, { color: colors.textSecondary }]}>
                          Crossing was on a shared trip
                        </Text>
                      </View>
                      <AnimatedSwitch
                        value={Boolean(sharedValue)}
                        onChange={onSharedChange}
                        accent={PASS_ACCENT}
                        accessibilityLabel="Shared Trip"
                      />
                    </View>
                  )}
                />
              </>
            )}
          </>
        );
      }}
    />
  );
}
