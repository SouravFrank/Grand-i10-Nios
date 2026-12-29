import Svg, { Circle, G, Path } from 'react-native-svg';

type Props = {
  size?: number;
  color?: string;
  style?: object;
};

const BRAND_ORANGE = '#F97316';
const BRAND_GREEN = '#16A34A';

/**
 * Monochrome-ready FASTag emblem modeled after the official mark:
 * a bold right-pointing highway arrow, slanted T-pillar, and concentric
 * RFID signal waves centered inside a balanced 100x100 viewBox.
 *
 * Uses the signature orange + green duo-tone when no `color` is provided.
 */
export function FastagBrandIcon({ size = 24, color, style }: Props) {
  const arrowColor = color ?? BRAND_ORANGE;
  const stemColor = color ?? BRAND_GREEN;
  const innerWaveColor = color ?? BRAND_GREEN;
  const outerWaveColor = color ?? BRAND_ORANGE;

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none" style={style}>
      {/* Concentric RFID signal waves radiating upward from the road bar */}
      <G fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Path
          d="M 29.3 19.2 A 28 28 0 0 1 66.7 19.2"
          stroke={outerWaveColor}
          strokeWidth={6.5}
        />
        <Path
          d="M 37.3 28.1 A 16 16 0 0 1 58.7 28.1"
          stroke={innerWaveColor}
          strokeWidth={6.5}
        />
      </G>

      {/* Signal origin dot */}
      <Circle cx={48} cy={35.8} r={4.2} fill={innerWaveColor} />

      {/* Iconic forward-slanted T-pillar (overlaps behind bar to avoid sub-pixel seam) */}
      <Path
        d="M 40.5 54 L 57.5 54 L 44.5 89 Q 43.8 90.5 42 90.5 L 29 90.5 Q 27 90.5 27.6 88.6 Z"
        fill={stemColor}
      />

      {/* Right-pointing highway arrow bar with sleek forward-slanted tail */}
      <Path
        d="M 12.5 44 L 72 44 L 72 36.5 L 93 51 L 72 65.5 L 72 58 L 8.5 58 Q 6 58 6.9 55.6 L 10.1 46.4 Q 10.9 44 12.5 44 Z"
        fill={arrowColor}
      />

      {/* Subtle road lane dash markings when in duo-tone mode */}
      {!color && (
        <G stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round" opacity={0.9}>
          <Path d="M 19 51 L 27 51" />
          <Path d="M 35.5 51 L 43.5 51" />
          <Path d="M 59 51 L 67 51" />
        </G>
      )}
    </Svg>
  );
}
