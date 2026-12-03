import { Feather } from '@expo/vector-icons';
import { View } from 'react-native';

import type { FeatherName } from '@/components/ui/Button';
import { getCategory } from '@/data/categories';
import { useTheme } from '@/theme/ThemeProvider';
import type { CategoryId } from '@/models/types';

export function categoryColor(id: CategoryId, colors: { chart: readonly string[]; chartOther: string }): string {
  const idx = getCategory(id).colorIndex;
  return idx == null ? colors.chartOther : colors.chart[idx];
}

/** Hex colour with alpha for tinted icon backgrounds. */
export function tint(hex: string, alpha: number): string {
  const a = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`;
}

export function CategoryIcon({ categoryId, size = 40 }: { categoryId: CategoryId; size?: number }) {
  const { colors, radius, scheme } = useTheme();
  const c = categoryColor(categoryId, colors);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width: size, height: size, borderRadius: size >= 36 ? radius.md : radius.sm, backgroundColor: tint(c, scheme === 'dark' ? 0.2 : 0.12), alignItems: 'center', justifyContent: 'center' }}
    >
      <Feather name={getCategory(categoryId).icon as FeatherName} size={Math.round(size * 0.45)} color={c} />
    </View>
  );
}
