import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Control, Controller, FieldErrors } from 'react-hook-form';
import { Text, View } from 'react-native';

import { AnimatedSwitch } from '@/components/AnimatedSwitch';
import { AppTextField } from '@/components/AppTextField';
import { styles } from '@/screens/HistoryEntryScreen.styles';
import { ThemeColors } from '@/theme/colors';

const PARKING_ACCENT = '#10B981';

type ParkingFormData = { odometer: string; parkingAmount: string; parkingLocation: string; isSharedTrip: boolean };
interface ParkingFormSectionProps {
  control: Control<ParkingFormData>;
  errors: FieldErrors<ParkingFormData>;
  lastOdometer: number;
  isDark: boolean;
  colors: ThemeColors;
}

export function ParkingFormSection({ control, errors, colors }: ParkingFormSectionProps) {
  return (
    <>
      <Controller
        control={control}
        name="parkingLocation"
        render={({ field: { onChange, value } }) => (
          <AppTextField
            label="Parking Location"
            value={value ?? ''}
            onChangeText={onChange}
            placeholder="e.g. Mall Parking"
            error={errors.parkingLocation?.message as string | undefined}
          />
        )}
      />
      <Controller
        control={control}
        name="parkingAmount"
        render={({ field: { onChange, value } }) => (
          <AppTextField
            label="Amount (₹)"
            value={value ?? ''}
            onChangeText={onChange}
            keyboardType="decimal-pad"
            placeholder="e.g. 50"
            error={errors.parkingAmount?.message as string | undefined}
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
                backgroundColor: value ? `${PARKING_ACCENT}12` : colors.backgroundSecondary,
                borderColor: value ? `${PARKING_ACCENT}44` : 'transparent',
              },
            ]}
          >
            <View style={[styles.iconWrap, { backgroundColor: `${PARKING_ACCENT}1A` }]}>
              <MaterialIcons name="groups" size={18} color={PARKING_ACCENT} />
            </View>
            <View style={styles.switchCopy}>
              <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>Shared Trip</Text>
              <Text style={[styles.switchHint, { color: colors.textSecondary }]}>Split parking equally</Text>
            </View>
            <AnimatedSwitch
              value={Boolean(value)}
              onChange={onChange}
              accent={PARKING_ACCENT}
              accessibilityLabel="Shared Trip"
            />
          </View>
        )}
      />
    </>
  );
}
