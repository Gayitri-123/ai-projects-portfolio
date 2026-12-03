import { useWindowDimensions } from 'react-native';

import { breakpoints } from '@/theme/tokens';

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const isMobile = width < breakpoints.tablet;
  return {
    width,
    height,
    isMobile,
    isTablet: !isMobile && width < breakpoints.desktop,
    isDesktop: width >= breakpoints.desktop,
    isWide: width >= breakpoints.wide,
    /** Horizontal page padding. */
    gutter: isMobile ? 16 : width < breakpoints.desktop ? 24 : 32,
  };
}
