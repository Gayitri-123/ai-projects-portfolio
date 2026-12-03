import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/finance/CategoryIcon';
import { focusRing, IconButton, type FeatherName, type InteractionState } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { categoriesFor, getCategory } from '@/data/categories';
import { addMonths, calendarGrid, currentMonth, formatDate, formatRelativeDay, monthKeyOf, monthLabel, today, weekdayShort } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { HIT_TARGET } from '@/theme/tokens';
import type { CategoryId, ISODate, MonthKey, TransactionType } from '@/models/types';

/** Field-looking button that opens a picker. */
function TriggerField({ label, value, placeholder, icon, leading, error, onPress, optional }: { label: string; value?: string; placeholder: string; icon: FeatherName; leading?: React.ReactNode; error?: string; onPress: () => void; optional?: boolean }) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="label" tone="muted">
          {label}
        </Text>
        {optional && (
          <Text variant="caption" tone="subtle">
            Optional
          </Text>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? placeholder}`}
        accessibilityHint="Opens a picker"
        onPress={onPress}
        style={(s) => {
          const st = s as InteractionState;
          return [
            styles.trigger,
            { borderColor: error ? colors.expense : colors.borderStrong, borderRadius: radius.md, backgroundColor: st.hovered || st.pressed ? colors.surfaceMuted : colors.surface },
            focusRing(st.focused, colors.focus),
          ];
        }}
      >
        {leading}
        <Text variant="body" tone={value ? 'default' : 'subtle'} style={{ flex: 1 }} numberOfLines={1}>
          {value ?? placeholder}
        </Text>
        <Feather name={icon} size={18} color={colors.textSubtle} />
      </Pressable>
      {error && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Feather name="alert-circle" size={13} color={colors.expense} />
          <Text variant="caption" tone="expense">
            {error}
          </Text>
        </View>
      )}
    </View>
  );
}

export function CategoryField({ type, value, onChange, error }: { type: TransactionType; value: CategoryId | ''; onChange: (id: CategoryId) => void; error?: string }) {
  const [open, setOpen] = useState(false);
  const { colors, radius } = useTheme();
  const cat = value ? getCategory(value) : null;
  return (
    <>
      <TriggerField label="Category" value={cat?.label} placeholder="Choose a category" icon="chevron-down" leading={cat ? <CategoryIcon categoryId={cat.id} size={28} /> : undefined} error={error} onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={type === 'income' ? 'Income category' : 'Expense category'}>
        <View style={styles.catGrid} accessibilityRole="radiogroup">
          {categoriesFor(type).map((c) => {
            const selected = c.id === value;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={c.label}
                onPress={() => {
                  onChange(c.id);
                  setOpen(false);
                }}
                style={(s) => {
                  const st = s as InteractionState;
                  return [
                    styles.catItem,
                    { borderRadius: radius.md, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : st.hovered ? colors.surfaceMuted : colors.surface },
                    focusRing(st.focused, colors.focus),
                  ];
                }}
              >
                <CategoryIcon categoryId={c.id} size={40} />
                <Text variant="caption" align="center" numberOfLines={2} style={{ fontWeight: selected ? '600' : '500' }}>
                  {c.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}

export function SelectField<T extends string>({ label, value, options, onChange, optional }: { label: string; value: T | null; options: readonly { id: T; label: string; icon?: string }[]; onChange: (v: T) => void; optional?: boolean }) {
  const [open, setOpen] = useState(false);
  const { colors, radius } = useTheme();
  const current = options.find((o) => o.id === value);
  return (
    <>
      <TriggerField
        label={label}
        optional={optional}
        value={current?.label}
        placeholder="Select"
        icon="chevron-down"
        leading={current?.icon ? <Feather name={current.icon as FeatherName} size={18} color={colors.textMuted} /> : undefined}
        onPress={() => setOpen(true)}
      />
      <Sheet visible={open} onClose={() => setOpen(false)} title={label} width={420}>
        <View accessibilityRole="radiogroup" style={{ gap: 4 }}>
          {options.map((o) => {
            const selected = o.id === value;
            return (
              <Pressable
                key={o.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  onChange(o.id);
                  setOpen(false);
                }}
                style={(s) => {
                  const st = s as InteractionState;
                  return [styles.option, { borderRadius: radius.md, backgroundColor: selected ? colors.primarySoft : st.hovered ? colors.surfaceMuted : 'transparent' }, focusRing(st.focused, colors.focus)];
                }}
              >
                {o.icon && <Feather name={o.icon as FeatherName} size={18} color={selected ? colors.primary : colors.textMuted} />}
                <Text variant="body" style={{ flex: 1, color: selected ? colors.primary : colors.text, fontWeight: selected ? '600' : '400' }}>
                  {o.label}
                </Text>
                {selected && <Feather name="check" size={18} color={colors.primary} />}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}

function dateLabel(d: ISODate): string {
  const rel = formatRelativeDay(d);
  return rel === 'Today' || rel === 'Yesterday' ? `${rel} · ${formatDate(d)}` : formatDate(d);
}

export function DateField({ label = 'Date', value, onChange, error, min, max }: { label?: string; value: ISODate; onChange: (d: ISODate) => void; error?: string; min?: ISODate; max?: ISODate }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <TriggerField label={label} value={value ? dateLabel(value) : undefined} placeholder="Pick a date" icon="calendar" error={error} onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={label} width={400}>
        <Calendar
          value={value}
          min={min}
          max={max}
          onSelect={(d) => {
            onChange(d);
            setOpen(false);
          }}
        />
      </Sheet>
    </>
  );
}

export function Calendar({ value, onSelect, min, max }: { value?: ISODate; onSelect: (d: ISODate) => void; min?: ISODate; max?: ISODate }) {
  const { colors, radius } = useTheme();
  const [month, setMonth] = useState<MonthKey>(value ? monthKeyOf(value) : currentMonth());
  const todayISO = today();
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.calHeader}>
        <IconButton icon="chevron-left" label="Previous month" onPress={() => setMonth(addMonths(month, -1))} />
        <Text variant="subheading" accessibilityLiveRegion="polite">
          {monthLabel(month)}
        </Text>
        <IconButton icon="chevron-right" label="Next month" onPress={() => setMonth(addMonths(month, 1))} />
      </View>
      <View style={styles.week}>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <Text key={d} variant="caption" tone="subtle" align="center" style={styles.cell}>
            {weekdayShort(d).slice(0, 2)}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {calendarGrid(month).map((d, i) => {
          if (!d) return <View key={`e${i}`} style={styles.cell} />;
          const disabled = (min && d < min) || (max && d > max);
          const selected = d === value;
          const isToday = d === todayISO;
          return (
            <Pressable
              key={d}
              disabled={!!disabled}
              accessibilityRole="button"
              accessibilityLabel={formatDate(d)}
              accessibilityState={{ selected, disabled: !!disabled }}
              onPress={() => onSelect(d)}
              style={(s) => {
                const st = s as InteractionState;
                return [
                  styles.cell,
                  styles.day,
                  { borderRadius: radius.pill },
                  selected && { backgroundColor: colors.primary },
                  !selected && st.hovered && { backgroundColor: colors.surfaceMuted },
                  !selected && isToday && { borderWidth: 1, borderColor: colors.primary },
                  focusRing(st.focused, colors.focus),
                ];
              }}
            >
              <Text variant="body" numeric style={{ color: selected ? colors.onPrimary : disabled ? colors.textSubtle : colors.text, fontWeight: selected || isToday ? '600' : '400', opacity: disabled ? 0.4 : 1 }}>
                {Number(d.slice(8))}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Compact "‹ October 2026 ›" control used in the top bar and on mobile. */
export function MonthSelector({ value, onChange, compact }: { value: MonthKey; onChange: (m: MonthKey) => void; compact?: boolean }) {
  const { colors, radius } = useTheme();
  const isCurrent = value === currentMonth();
  return (
    <View style={[styles.monthSel, { borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface }]}>
      <IconButton icon="chevron-left" label="Previous month" onPress={() => onChange(addMonths(value, -1))} size={18} style={{ width: 36, height: 36 }} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Selected month ${monthLabel(value)}. Jump to current month`} onPress={() => onChange(currentMonth())} style={{ paddingHorizontal: 4, minWidth: compact ? 84 : 120, alignItems: 'center' }}>
        <Text variant="label" style={{ fontWeight: '600' }} accessibilityLiveRegion="polite">
          {compact ? monthLabel(value, { short: true }) : monthLabel(value)}
        </Text>
      </Pressable>
      <IconButton icon="chevron-right" label="Next month" onPress={() => onChange(addMonths(value, 1))} disabled={isCurrent} size={18} style={{ width: 36, height: 36 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, paddingHorizontal: 12, minHeight: HIT_TARGET + 2 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  catItem: { width: 96, flexGrow: 1, alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 6, borderWidth: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, minHeight: HIT_TARGET + 4 },
  calHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  week: { flexDirection: 'row' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'center' },
  day: { height: HIT_TARGET, aspectRatio: undefined },
  monthSel: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 2, height: 40 },
});
