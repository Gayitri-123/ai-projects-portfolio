import { Platform, Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

export type TextVariant = 'hero' | 'display' | 'title' | 'heading' | 'subheading' | 'body' | 'bodyStrong' | 'caption' | 'label' | 'overline';
export type TextTone = 'default' | 'muted' | 'subtle' | 'primary' | 'income' | 'expense' | 'warning' | 'inverse' | 'onPrimary';

const VARIANTS: Record<TextVariant, TextStyle> = {
  hero: { fontSize: 40, lineHeight: 46, fontWeight: '700', letterSpacing: -1 },
  display: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.6 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3 },
  heading: { fontSize: 17, lineHeight: 24, fontWeight: '600', letterSpacing: -0.1 },
  subheading: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  overline: { fontSize: 11, lineHeight: 16, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
};

interface Props extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Tabular figures so amounts line up in lists. */
  numeric?: boolean;
  align?: TextStyle['textAlign'];
  weight?: TextStyle['fontWeight'];
}

const FONT_FAMILY = Platform.select({ web: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', default: undefined });

export function Text({ variant = 'body', tone = 'default', numeric, align, weight, style, ...rest }: Props) {
  const { colors } = useTheme();
  const color = {
    default: colors.text,
    muted: colors.textMuted,
    subtle: colors.textSubtle,
    primary: colors.primary,
    income: colors.income,
    expense: colors.expense,
    warning: colors.warning,
    inverse: colors.textInverse,
    onPrimary: colors.onPrimary,
  }[tone];
  return (
    <RNText
      {...rest}
      style={[
        VARIANTS[variant],
        { color, fontFamily: FONT_FAMILY },
        numeric && { fontVariant: ['tabular-nums'] },
        align && { textAlign: align },
        weight && { fontWeight: weight },
        style,
      ]}
    />
  );
}
