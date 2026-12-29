import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

type Props = {
  size?: number;
  color?: string;
  style?: object;
};

/**
 * Clean monochrome toll-gate SVG icon: a vertical barrier post with a raised
 * boom arm on the left and a front-facing car passing beneath it.
 */
export function TollGateIcon({ size = 24, color, style }: Props) {
  const activeColor = color || '#F97316';

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none" style={style}>
      <G stroke={activeColor} strokeLinecap="round" strokeLinejoin="round">
        {/* Vertical toll barrier post */}
        <Line x1={17} y1={28} x2={17} y2={82} strokeWidth={7} />
        {/* Raised boom arm */}
        <Line x1={17} y1={43} x2={56} y2={15} strokeWidth={7} />

        {/* Car cabin roof & windshield */}
        <Path
          d="M 41 53 L 44.5 41.5 Q 46.2 36 52 36 L 71 36 Q 76.8 36 78.5 41.5 L 82 53"
          strokeWidth={6.5}
          fill="none"
        />

        {/* Car front body / bumper */}
        <Rect
          x={33}
          y={53}
          width={57}
          height={20}
          rx={10}
          strokeWidth={6.5}
          fill="none"
        />

        {/* Front wheels */}
        <Line x1={47} y1={74} x2={47} y2={82} strokeWidth={6.5} />
        <Line x1={76} y1={74} x2={76} y2={82} strokeWidth={6.5} />
      </G>

      {/* Headlights */}
      <Circle cx={45} cy={63} r={4} fill={activeColor} />
      <Circle cx={78} cy={63} r={4} fill={activeColor} />
    </Svg>
  );
}
