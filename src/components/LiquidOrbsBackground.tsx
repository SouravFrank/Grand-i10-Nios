import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useAppTheme } from '@/theme/useAppTheme';

type LiquidOrbsBackgroundProps = {
  /** Primary orb tint hex color (e.g. '#F59E0B'). */
  primaryColor: string;
  /** Optional secondary orb tint hex color; defaults to theme primary. */
  secondaryColor?: string;
};

function withOpacity(hex: string, opacity: number): string {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) {
    return hex;
  }
  const r = Number.parseInt(cleaned.slice(0, 2), 16);
  const g = Number.parseInt(cleaned.slice(2, 4), 16);
  const b = Number.parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) {
    return hex;
  }
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export function LiquidOrbsBackground({
  primaryColor,
  secondaryColor,
}: LiquidOrbsBackgroundProps) {
  const { colors, isDark } = useAppTheme();
  const resolvedSecondary = secondaryColor ?? colors.primary;

  const orb1Scale = useSharedValue(1);
  const orb1TranslateY = useSharedValue(0);
  const orb2Scale = useSharedValue(1);
  const orb2TranslateX = useSharedValue(0);

  useEffect(() => {
    orb1Scale.value = withRepeat(
      withSequence(
        withTiming(1.22, { duration: 4000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 4000, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    orb1TranslateY.value = withRepeat(
      withSequence(
        withTiming(32, { duration: 4000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 4000, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );

    orb2Scale.value = withRepeat(
      withSequence(
        withTiming(1.32, { duration: 5000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 5000, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    orb2TranslateX.value = withRepeat(
      withSequence(
        withTiming(-38, { duration: 5000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 5000, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [orb1Scale, orb1TranslateY, orb2Scale, orb2TranslateX]);

  const orb1Style = useAnimatedStyle(() => ({
    transform: [
      { scale: orb1Scale.value },
      { translateY: orb1TranslateY.value },
    ],
  }));

  const orb2Style = useAnimatedStyle(() => ({
    transform: [
      { scale: orb2Scale.value },
      { translateX: orb2TranslateX.value },
    ],
  }));

  const orb1Bg = withOpacity(primaryColor, isDark ? 0.16 : 0.24);
  const orb2Bg = withOpacity(resolvedSecondary, isDark ? 0.14 : 0.2);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.orb1, { backgroundColor: orb1Bg }, orb1Style]} />
      <Animated.View style={[styles.orb2, { backgroundColor: orb2Bg }, orb2Style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  orb1: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    top: -40,
    right: -60,
  },
  orb2: {
    position: 'absolute',
    width: 230,
    height: 230,
    borderRadius: 115,
    top: 150,
    left: -50,
  },
});
