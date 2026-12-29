import { Image, type ImageStyle, type StyleProp } from 'react-native';

import fastagIcon from '../../assets/images/fastag-icon.png';

type Props = {
  size?: number;
  /** Kept for caller compatibility; the brand icon always renders in full color. */
  color?: string;
  style?: StyleProp<ImageStyle>;
};

export function FastagBrandIcon({ size = 24, style }: Props) {
  return (
    <Image
      source={fastagIcon}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityLabel="FASTag"
    />
  );
}
