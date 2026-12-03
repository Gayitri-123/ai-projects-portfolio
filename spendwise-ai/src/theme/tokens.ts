/**
 * SpendWise AI design tokens. Every colour, spacing step, radius and type
 * size used by the UI comes from here so light and dark themes stay in sync.
 */

export const palette = {
  emerald50: '#E6F6F0',
  emerald100: '#C3EADB',
  emerald500: '#0CA678',
  emerald600: '#087F5B',
  emerald700: '#066649',
  navy900: '#0B1A2E',
  navy800: '#142D4E',
  navy700: '#1E3A5F',
  red500: '#C2464B',
  red50: '#FCEDEE',
  amber500: '#B7791F',
  amber50: '#FDF4E3',
  white: '#FFFFFF',
} as const;

export type ColorTokens = {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceRaised: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  textInverse: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  onPrimary: string;
  secondary: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  warning: string;
  warningSoft: string;
  focus: string;
  overlay: string;
  skeleton: string;
  /**
   * Categorical series colours, fixed order. Validated with the dataviz
   * palette checker (lightness, chroma, CVD separation) for each theme's
   * surface. Light-mode slots 3–5 are under 3:1 contrast, so every chart
   * using them also shows labels/legend text.
   */
  chart: readonly string[];
  /** Neutral for the folded "Other" bucket. */
  chartOther: string;
};

export const lightColors: ColorTokens = {
  background: '#F7F9FC',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F4F8',
  surfaceRaised: '#FFFFFF',
  border: '#E3E8EF',
  borderStrong: '#CBD3DE',
  text: '#142D4E',
  textMuted: '#52637A',
  textSubtle: '#7A8A9E',
  textInverse: '#FFFFFF',
  primary: palette.emerald600,
  primaryPressed: palette.emerald700,
  primarySoft: palette.emerald50,
  onPrimary: '#FFFFFF',
  secondary: palette.navy800,
  income: '#0B7A55',
  incomeSoft: '#E4F4EC',
  expense: palette.red500,
  expenseSoft: palette.red50,
  warning: palette.amber500,
  warningSoft: palette.amber50,
  focus: '#2F80ED',
  overlay: 'rgba(11, 26, 46, 0.45)',
  skeleton: '#E8EDF3',
  chart: ['#2A78D6', '#EB6834', '#1BAF7A', '#EDA100', '#E87BA4', '#008300', '#6250D6', '#E34948'],
  chartOther: '#8A97A8',
};

export const darkColors: ColorTokens = {
  background: '#0B1220',
  surface: '#121B2B',
  surfaceMuted: '#182336',
  surfaceRaised: '#172236',
  border: '#24324A',
  borderStrong: '#33445F',
  text: '#E8EEF6',
  textMuted: '#A3B1C4',
  textSubtle: '#7D8CA2',
  textInverse: '#0B1220',
  primary: '#20B486',
  primaryPressed: '#16946D',
  primarySoft: 'rgba(32, 180, 134, 0.14)',
  onPrimary: '#04140E',
  secondary: '#9FB7D8',
  income: '#3FCB97',
  incomeSoft: 'rgba(63, 203, 151, 0.14)',
  expense: '#F07A7F',
  expenseSoft: 'rgba(240, 122, 127, 0.14)',
  warning: '#E9B44C',
  warningSoft: 'rgba(233, 180, 76, 0.14)',
  focus: '#6AA8FF',
  overlay: 'rgba(0, 0, 0, 0.6)',
  skeleton: '#1D2A40',
  chart: ['#3987E5', '#D95926', '#199E70', '#C98500', '#D55181', '#008300', '#9085E9', '#E66767'],
  chartOther: '#7D8CA2',
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 18,
  pill: 999,
} as const;

export const typography = {
  family: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  size: {
    xs: 12,
    sm: 13,
    md: 15,
    lg: 17,
    xl: 20,
    xxl: 24,
    display: 32,
    hero: 40,
  },
  weight: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
} as const;

export const breakpoints = {
  /** Below this width the mobile layout (bottom nav, stacked cards) is used. */
  tablet: 768,
  desktop: 1100,
  wide: 1400,
} as const;

export const shadow = {
  card: {
    shadowColor: '#0B1A2E',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  raised: {
    shadowColor: '#0B1A2E',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
} as const;

/** Minimum touch target in points (WCAG / platform HIG). */
export const HIT_TARGET = 44;
