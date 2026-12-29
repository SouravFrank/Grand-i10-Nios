import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Control, Controller, FieldErrors } from 'react-hook-form';
import { Text, View } from 'react-native';

import { AnimatedSwitch } from '@/components/AnimatedSwitch';
import { AppTextField } from '@/components/AppTextField';
import { OdometerDigitInput } from '@/components/OdometerDigitInput';
import { styles } from '@/screens/HistoryEntryScreen.styles';
import { ThemeColors } from '@/theme/colors';

const TRIP_ACCENT = '#0EA5E9';

type TripFormData = { startOdometer: string; endOdometer: string; tripMileage?: string; isSharedTrip: boolean };
interface TripFormSectionProps {
  control: Control<TripFormData>;
  errors: FieldErrors<TripFormData>;
  lastOdometer: number;
  isDark: boolean;
  colors: ThemeColors;
}

export function TripFormSection({ control, errors, lastOdometer, colors }: TripFormSectionProps) {
  return (
    <>
      <View style={styles.fieldsGroup}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Odometer Readings</Text>
        <View style={[styles.odoPanel, { backgroundColor: colors.backgroundSecondary }]}>
          <View style={styles.odoHead}>
            <Text style={[styles.odoPanelLabel, { color: colors.textSecondary }]}>Start Odometer</Text>
            <Text style={[styles.odoPanelHint, { color: colors.textSecondary }]}>Last {lastOdometer} km</Text>
          </View>
          <Controller
            control={control}
            name="startOdometer"
            render={({ field: { onChange, value } }) => (
              <OdometerDigitInput
                label="Start Odometer"
                value={value}
                onChangeText={onChange}
                error={errors.startOdometer?.message as string | undefined}
              />
            )}
          />
        </View>
        <View style={[styles.odoPanel, { backgroundColor: colors.backgroundSecondary }]}>
          <View style={styles.odoHead}>
            <Text style={[styles.odoPanelLabel, { color: colors.textSecondary }]}>End Odometer</Text>
            <Text style={[styles.odoPanelHint, { color: colors.textSecondary }]}>Trip completion</Text>
          </View>
          <Controller
            control={control}
            name="endOdometer"
            render={({ field: { onChange, value } }) => (
              <OdometerDigitInput
                label="End Odometer"
                value={value}
                onChangeText={onChange}
                error={errors.endOdometer?.message as string | undefined}
              />
            )}
          />
        </View>
      </View>

      <Controller
        control={control}
        name="tripMileage"
        render={({ field: { onChange, value } }) => (
          <AppTextField
            label="Trip Fuel Mileage (km/L, optional)"
            value={value ?? ''}
            onChangeText={onChange}
            keyboardType="decimal-pad"
            placeholder="Uses monthly mileage if blank"
            error={errors.tripMileage?.message as string | undefined}
          />
        )}
      />

      <Controller
        control={control}
        name="isSharedTrip"
        render={({ field: { onChange, value } }) => (
          <View
            style={[
              styles.switchRow,
              {
                backgroundColor: value ? `${TRIP_ACCENT}12` : colors.backgroundSecondary,
                borderColor: value ? `${TRIP_ACCENT}44` : 'transparent',
              },
            ]}
          >
            <View style={[styles.iconWrap, { backgroundColor: `${TRIP_ACCENT}1A` }]}>
              <MaterialIcons name="groups" size={18} color={TRIP_ACCENT} />
            </View>
            <View style={styles.switchCopy}>
              <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>Shared Trip</Text>
              <Text style={[styles.switchHint, { color: colors.textSecondary }]}>Split fuel & tolls equally</Text>
            </View>
            <AnimatedSwitch
              value={Boolean(value)}
              onChange={onChange}
              accent={TRIP_ACCENT}
              accessibilityLabel="Shared Trip"
            />
          </View>
        )}
      />
    </>
  );
}
