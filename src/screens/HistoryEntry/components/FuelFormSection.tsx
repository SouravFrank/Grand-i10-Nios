import { AppTextField } from '@/components/AppTextField';
import { OdometerDigitInput } from '@/components/OdometerDigitInput';
import { styles } from '@/screens/HistoryEntryScreen.styles';
import { ThemeColors } from '@/theme/colors';
import { Control, Controller, FieldErrors } from 'react-hook-form';
import { Text, View } from 'react-native';

type FuelFormData = { odometer: string; fuelAmount: string; fuelLiters: string };
interface FuelFormSectionProps {
  control: Control<FuelFormData>;
  errors: FieldErrors<FuelFormData>;
  lastOdometer: number;
  isDark: boolean;
  colors: ThemeColors;
}

export function FuelFormSection({ control, errors, lastOdometer, colors }: FuelFormSectionProps) {
  return (
    <>
      <View style={styles.metricsRow}>
        <View style={styles.metricField}>
          <Controller
            control={control}
            name="fuelAmount"
            render={({ field: { onChange, value } }) => (
              <AppTextField
                label="Amount (₹)"
                value={value ?? ''}
                onChangeText={onChange}
                keyboardType="decimal-pad"
                placeholder="e.g. 2000"
                error={errors.fuelAmount?.message as string | undefined}
              />
            )}
          />
        </View>
        <View style={styles.metricField}>
          <Controller
            control={control}
            name="fuelLiters"
            render={({ field: { onChange, value } }) => (
              <AppTextField
                label="Liters (L)"
                value={value ?? ''}
                onChangeText={onChange}
                keyboardType="decimal-pad"
                placeholder="e.g. 24.6"
                error={errors.fuelLiters?.message as string | undefined}
              />
            )}
          />
        </View>
      </View>

      <View style={[styles.odoPanel, { backgroundColor: colors.backgroundSecondary }]}>
        <View style={styles.odoHead}>
          <Text style={[styles.odoPanelLabel, { color: colors.textSecondary }]}>Odometer Snapshot</Text>
          <Text style={[styles.odoPanelHint, { color: colors.textSecondary }]}>Last {lastOdometer} km</Text>
        </View>
        <Controller
          control={control}
          name="odometer"
          render={({ field: { onChange, value } }) => (
            <OdometerDigitInput
              label="Current Odometer"
              value={value}
              onChangeText={onChange}
              error={errors.odometer?.message as string | undefined}
            />
          )}
        />
      </View>
    </>
  );
}
