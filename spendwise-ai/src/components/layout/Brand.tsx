import Svg, { Path, Rect } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';

/** SpendWise mark: a rounded emerald tile with an upward "W" trend stroke. */
export function BrandMark({ size = 32 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessibilityLabel="SpendWise AI">
      <Rect width={32} height={32} rx={9} fill={colors.primary} />
      <Path d="M7 12 L11.5 22 L16 15 L20.5 22 L25 9" stroke={colors.onPrimary} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M21.5 9 H25 V12.5" stroke={colors.onPrimary} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
