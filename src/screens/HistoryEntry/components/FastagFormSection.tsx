import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Control, Controller, FieldErrors } from 'react-hook-form';
import { Pressable, Text, View } from 'react-native';

import { AnimatedSwitch } from '@/components/AnimatedSwitch';
import { AppTextField } from '@/components/AppTextField';
import { FastagBrandIcon } from '@/components/FastagBrandIcon';
import { TollGateIcon } from '@/components/TollGateIcon';
import { styles } from '@/screens/HistoryEntryScreen.styles';
import { ThemeColors } from '@/theme/colors';

const TOLL_ACCENT = '#F97316';
const RECHARGE_ACCENT = '#EA580C';
const PASS_ACCENT = '#6366F1';

type FastagFormData = {
  odometer: string;
  tollAmount?: string;
  tollLocation?: string;
  isSharedTrip: boolean;
  fasttagType?: 'toll_paid' | 'recharge';
  paidWithAnnualPass?: boolean;
  passCrossings?: string;
};

interface FastagFormSectionProps {
  control: Control<FastagFormData>;
  errors: FieldErrors<FastagFormData>;
  lastOdometer: number;
  isDark: boolean;
  colors: ThemeColors;
}

export function FastagFormSection({ control, errors, colors }: FastagFormSectionProps) {
  return (
    <Controller
      control={control}
      name="fasttagType"
      defaultValue="toll_paid"
      render={({ field: { onChange, value } }) => {
        const currentType = value || 'toll_paid';
        const isRecharge = currentType === 'recharge';

        return (
          <Controller
            control={control}
            name="paidWithAnnualPass"
            defaultValue={false}
            render={({ field: { onChange: onAnnualPassChange, value: annualPassValue } }) => {
              const isAnnualPass = !isRecharge && Boolean(annualPassValue);
              const sharedAccent = isAnnualPass ? PASS_ACCENT : TOLL_ACCENT;

              return (
                <>
                  <View style={styles.fieldsGroup}>
                    <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                      FASTag Record Type
                    </Text>
                    <View style={styles.segmentRow}>
                      <Pressable
                        onPress={() => onChange('toll_paid')}
                        style={({ pressed }) => [
                          styles.segmentButton,
                          {
                            backgroundColor: !isRecharge ? `${TOLL_ACCENT}18` : colors.backgroundSecondary,
                            borderColor: !isRecharge ? TOLL_ACCENT : 'transparent',
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.segmentIconWrap,
                            { backgroundColor: !isRecharge ? TOLL_ACCENT : `${TOLL_ACCENT}18` },
                          ]}
                        >
                          <TollGateIcon size={16} color={!isRecharge ? '#FFFFFF' : TOLL_ACCENT} />
                        </View>
                        <Text
                          style={[
                            styles.segmentLabel,
                            { color: !isRecharge ? TOLL_ACCENT : colors.textPrimary },
                          ]}
                        >
                          Toll Paid
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          onChange('recharge');
                          onAnnualPassChange(false);
                        }}
                        style={({ pressed }) => [
                          styles.segmentButton,
                          {
                            backgroundColor: isRecharge ? `${RECHARGE_ACCENT}18` : colors.backgroundSecondary,
                            borderColor: isRecharge ? RECHARGE_ACCENT : 'transparent',
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.segmentIconWrap,
                            {
                              backgroundColor: isRecharge ? '#FFFFFF' : `${RECHARGE_ACCENT}14`,
                            },
                          ]}
                        >
                          <FastagBrandIcon size={18} />
                        </View>
                        <Text
                          style={[
                            styles.segmentLabel,
                            { color: isRecharge ? RECHARGE_ACCENT : colors.textPrimary },
                          ]}
                        >
                          Recharge
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  {!isRecharge && (
                    <View
                      style={[
                        styles.switchRow,
                        {
                          backgroundColor: isAnnualPass ? `${PASS_ACCENT}12` : colors.backgroundSecondary,
                          borderColor: isAnnualPass ? `${PASS_ACCENT}44` : 'transparent',
                        },
                      ]}
                    >
                      <View style={[styles.iconWrap, { backgroundColor: `${PASS_ACCENT}1A` }]}>
                        <MaterialCommunityIcons name="card-account-details" size={18} color={PASS_ACCENT} />
                      </View>
                      <View style={styles.switchCopy}>
                        <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>
                          Paid via Annual Pass
                        </Text>
                        <Text style={[styles.switchHint, { color: colors.textSecondary }]}>
                          Deducts from 200 free tolls · ₹0 charged
                        </Text>
                      </View>
                      <AnimatedSwitch
                        value={isAnnualPass}
                        onChange={onAnnualPassChange}
                        accent={PASS_ACCENT}
                        accessibilityLabel="Paid via Annual Pass"
                      />
                    </View>
                  )}

                  {isAnnualPass ? (
                    <Controller
                      control={control}
                      name="passCrossings"
                      render={({ field: { onChange: onCrossingsChange, value: crossingsValue } }) => (
                        <AppTextField
                          label="Tolls / Crossings Used"
                          value={crossingsValue ?? ''}
                          onChangeText={onCrossingsChange}
                          keyboardType="numeric"
                          placeholder="e.g. 1"
                          error={errors.passCrossings?.message as string | undefined}
                        />
                      )}
                    />
                  ) : (
                    <Controller
                      control={control}
                      name="tollAmount"
                      render={({ field: { onChange: onAmountChange, value: amountValue } }) => (
                        <AppTextField
                          label={isRecharge ? 'Recharge Amount (₹)' : 'Toll Amount (₹)'}
                          value={amountValue ?? ''}
                          onChangeText={onAmountChange}
                          keyboardType="decimal-pad"
                          placeholder={isRecharge ? 'e.g. 1000' : 'e.g. 85'}
                          error={errors.tollAmount?.message as string | undefined}
                        />
                      )}
                    />
                  )}

                  {!isRecharge && (
                    <Controller
                      control={control}
                      name="isSharedTrip"
                      render={({ field: { onChange: onSharedChange, value: sharedValue } }) => (
                        <View
                          style={[
                            styles.switchRow,
                            {
                              backgroundColor: sharedValue ? `${sharedAccent}12` : colors.backgroundSecondary,
                              borderColor: sharedValue ? `${sharedAccent}44` : 'transparent',
                            },
                          ]}
                        >
                          <View style={[styles.iconWrap, { backgroundColor: `${sharedAccent}1A` }]}>
                            <MaterialIcons name="groups" size={18} color={sharedAccent} />
                          </View>
                          <View style={styles.switchCopy}>
                            <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>
                              Shared Trip
                            </Text>
                            <Text style={[styles.switchHint, { color: colors.textSecondary }]}>
                              Toll was on a shared trip
                            </Text>
                          </View>
                          <AnimatedSwitch
                            value={Boolean(sharedValue)}
                            onChange={onSharedChange}
                            accent={sharedAccent}
                            accessibilityLabel="Shared Trip"
                          />
                        </View>
                      )}
                    />
                  )}
                </>
              );
            }}
          />
        );
      }}
    />
  );
}
