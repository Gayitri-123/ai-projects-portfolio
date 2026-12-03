/**
 * Lightweight SVG charts built on react-native-svg, so the same code renders
 * on iOS, Android and web without a heavyweight charting dependency.
 *
 * Mark specs (from the dataviz guidance): thin bars with 4px rounded data
 * ends anchored to the baseline, 2px lines, 2px surface gaps between fills,
 * recessive grid, a single y-axis, and a hover / press tooltip on every chart.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { formatMoney } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import type { CurrencyCode, Minor } from '@/models/types';

const SVG_FONT = Platform.select({ web: 'Inter, system-ui, sans-serif', default: undefined });

function useWidth(initial = 300) {
  const [width, setWidth] = useState(initial);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== width) setWidth(w);
  };
  return { width, onLayout };
}

/** Rounded "nice" ceiling for axis maxima: 1, 2, 2.5, 5 × 10^n. */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.floor(Math.log10(v));
  const base = 10 ** exp;
  for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * base) return m * base;
  return 10 * base;
}

function topRoundedBar(x: number, y: number, w: number, h: number, r: number): string {
  if (h <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}

/** Hover on web, press-and-drag on touch: maps a pointer x to an index. */
function pointerHandlers(onX: (x: number | null) => void) {
  const fromEvent = (e: GestureResponderEvent) => onX(e.nativeEvent.locationX);
  const web =
    Platform.OS === 'web'
      ? {
          onMouseMove: (e: { nativeEvent: { offsetX: number } }) => onX(e.nativeEvent.offsetX),
          onMouseLeave: () => onX(null),
        }
      : {};
  return {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderGrant: fromEvent,
    onResponderMove: fromEvent,
    onResponderTerminationRequest: () => true,
    ...web,
  };
}

function Tooltip({ x, chartWidth, children }: { x: number; chartWidth: number; children: ReactNode }) {
  const { colors, radius, shadow } = useTheme();
  const w = 168;
  const left = Math.max(0, Math.min(chartWidth - w, x - w / 2));
  return (
    <View pointerEvents="none" style={[styles.tooltip, shadow.raised, { left, width: w, backgroundColor: colors.surfaceRaised, borderColor: colors.border, borderRadius: radius.sm + 2 }]}>
      {children}
    </View>
  );
}

function TooltipRow({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <View style={styles.ttRow}>
      {color && <View style={[styles.swatch, { backgroundColor: color }]} />}
      <Text variant="caption" tone="muted" style={{ flex: 1 }} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="caption" numeric style={{ fontWeight: '600' }}>
        {value}
      </Text>
    </View>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.legend} accessibilityRole="text">
      {items.map((i) => (
        <View key={i.label} style={styles.legendItem}>
          {i.dashed ? <View style={{ width: 14, height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: i.color }} /> : <View style={[styles.swatch, { backgroundColor: i.color }]} />}
          <Text variant="caption" style={{ color: colors.textMuted }}>
            {i.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ——— Grouped bar chart ———

export interface BarGroup {
  key: string;
  label: string;
  /** Long label for tooltips / screen readers. */
  fullLabel: string;
  values: Minor[];
}

export function GroupedBarChart({ data, series, currency, height = 200, selectedKey }: { data: BarGroup[]; series: { label: string; color: string }[]; currency: CurrencyCode; height?: number; selectedKey?: string }) {
  const { colors } = useTheme();
  const { width, onLayout } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const axisW = 44;
  const padTop = 8;
  const padBottom = 22;
  const plotW = Math.max(10, width - axisW);
  const plotH = height - padTop - padBottom;
  const max = niceMax(Math.max(1, ...data.flatMap((d) => d.values)));
  const groupW = plotW / Math.max(1, data.length);
  const gap = 2;
  const barW = Math.max(4, Math.min(16, (groupW * 0.6 - gap * (series.length - 1)) / series.length));
  const clusterW = barW * series.length + gap * (series.length - 1);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const y = (v: number) => padTop + plotH - (v / max) * plotH;
  const sel = hover ?? (selectedKey ? data.findIndex((d) => d.key === selectedKey) : -1);

  const handlers = pointerHandlers((x) => {
    if (x == null) return setHover(null);
    const i = Math.floor((x - axisW) / groupW);
    setHover(i >= 0 && i < data.length ? i : null);
  });

  const summary = data.map((d) => `${d.fullLabel}: ${series.map((s, i) => `${s.label} ${formatMoney(d.values[i], currency)}`).join(', ')}`).join('. ');

  return (
    <View onLayout={onLayout} accessible accessibilityLabel={`Bar chart. ${summary}`}>
      <View {...handlers} style={{ height }}>
        <Svg width={width} height={height}>
          {ticks.map((t) => (
            <G key={t}>
              <Line x1={axisW} x2={width} y1={y(t)} y2={y(t)} stroke={colors.border} strokeWidth={1} strokeDasharray={t === 0 ? undefined : '3 4'} />
              <SvgText fontFamily={SVG_FONT} x={axisW - 8} y={y(t) + 4} fontSize={10} fill={colors.textSubtle} textAnchor="end">
                {formatMoney(t, currency, { compact: true })}
              </SvgText>
            </G>
          ))}
          {data.map((d, gi) => {
            const gx = axisW + gi * groupW + (groupW - clusterW) / 2;
            const active = sel === gi;
            return (
              <G key={d.key} opacity={sel >= 0 && !active ? 0.45 : 1}>
                {active && <Rect x={axisW + gi * groupW + 2} y={padTop} width={groupW - 4} height={plotH} fill={colors.surfaceMuted} rx={6} />}
                {d.values.map((v, si) => (
                  <Path key={si} d={topRoundedBar(gx + si * (barW + gap), y(v), barW, plotH + padTop - y(v), 4)} fill={series[si].color} />
                ))}
                <SvgText fontFamily={SVG_FONT} x={axisW + gi * groupW + groupW / 2} y={height - 6} fontSize={11} fill={active ? colors.text : colors.textSubtle} fontWeight={active ? '600' : '400'} textAnchor="middle">
                  {d.label}
                </SvgText>
              </G>
            );
          })}
        </Svg>
        {sel >= 0 && data[sel] && (
          <Tooltip x={axisW + sel * groupW + groupW / 2} chartWidth={width}>
            <Text variant="caption" style={{ fontWeight: '600', marginBottom: 2 }}>
              {data[sel].fullLabel}
            </Text>
            {series.map((s, i) => (
              <TooltipRow key={s.label} color={s.color} label={s.label} value={formatMoney(data[sel].values[i], currency)} />
            ))}
          </Tooltip>
        )}
      </View>
    </View>
  );
}

// ——— Cumulative line / area chart ———

export function SpendingLineChart({
  points,
  currency,
  budget,
  comparison,
  height = 180,
  totalDays,
  labelFor,
}: {
  /** Cumulative values, one per day so far. */
  points: Minor[];
  currency: CurrencyCode;
  budget?: Minor | null;
  /** Optional cumulative series for the previous period, drawn as a muted line. */
  comparison?: Minor[];
  height?: number;
  /** Total days in the period, so a month in progress doesn't stretch. */
  totalDays: number;
  labelFor: (index: number) => string;
}) {
  const { colors } = useTheme();
  const { width, onLayout } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const axisW = 44;
  const padTop = 10;
  const padBottom = 20;
  const plotW = Math.max(10, width - axisW - 6);
  const plotH = height - padTop - padBottom;
  const max = niceMax(Math.max(1, budget ?? 0, ...points, ...(comparison ?? [])));
  const n = Math.max(2, totalDays);
  const x = (i: number) => axisW + (i / (n - 1)) * plotW;
  const y = (v: number) => padTop + plotH - (v / max) * plotH;

  const path = useMemo(() => points.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '), [points, width, max]); // eslint-disable-line react-hooks/exhaustive-deps
  const area = points.length ? `${path} L${x(points.length - 1).toFixed(1)},${y(0)} L${x(0)},${y(0)} Z` : '';
  const cmpPath = comparison?.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const ticks = [0, 0.5, 1].map((t) => t * max);
  const last = points.length - 1;
  const active = hover ?? last;

  const handlers = pointerHandlers((px) => {
    if (px == null) return setHover(null);
    const i = Math.round(((px - axisW) / plotW) * (n - 1));
    setHover(Math.max(0, Math.min(last, i)));
  });

  if (points.length === 0) {
    return (
      <View style={[styles.emptyChart, { height, borderColor: colors.border }]}>
        <Text variant="caption" tone="subtle">
          No spending recorded in this period yet
        </Text>
      </View>
    );
  }

  return (
    <View onLayout={onLayout} accessible accessibilityLabel={`Cumulative spending line chart. ${formatMoney(points[last], currency)} spent by ${labelFor(last)}${budget ? ` against a budget of ${formatMoney(budget, currency)}` : ''}.`}>
      <View {...handlers} style={{ height }}>
        <Svg width={width} height={height}>
          {ticks.map((t) => (
            <G key={t}>
              <Line x1={axisW} x2={width} y1={y(t)} y2={y(t)} stroke={colors.border} strokeWidth={1} strokeDasharray={t === 0 ? undefined : '3 4'} />
              <SvgText fontFamily={SVG_FONT} x={axisW - 8} y={y(t) + 4} fontSize={10} fill={colors.textSubtle} textAnchor="end">
                {formatMoney(t, currency, { compact: true })}
              </SvgText>
            </G>
          ))}
          {budget ? (
            <G>
              <Line x1={axisW} x2={width} y1={y(budget)} y2={y(budget)} stroke={colors.warning} strokeWidth={1.5} strokeDasharray="6 4" />
            </G>
          ) : null}
          {cmpPath ? <Path d={cmpPath} stroke={colors.textSubtle} strokeWidth={1.5} fill="none" strokeDasharray="2 3" /> : null}
          <Path d={area} fill={colors.primary} opacity={0.1} />
          <Path d={path} stroke={colors.primary} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Line x1={x(active)} x2={x(active)} y1={padTop} y2={padTop + plotH} stroke={colors.borderStrong} strokeWidth={1} />
          <Circle cx={x(active)} cy={y(points[active])} r={5} fill={colors.primary} stroke={colors.surface} strokeWidth={2} />
          {[0, Math.floor((n - 1) / 2), n - 1].map((i) => (
            <SvgText fontFamily={SVG_FONT} key={i} x={x(i)} y={height - 4} fontSize={10} fill={colors.textSubtle} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>
              {labelFor(i)}
            </SvgText>
          ))}
        </Svg>
        {hover != null && (
          <Tooltip x={x(active)} chartWidth={width}>
            <Text variant="caption" style={{ fontWeight: '600', marginBottom: 2 }}>
              {labelFor(active)}
            </Text>
            <TooltipRow color={colors.primary} label="Spent so far" value={formatMoney(points[active], currency)} />
            {comparison?.[active] != null && <TooltipRow color={colors.textSubtle} label="Last month" value={formatMoney(comparison[active], currency)} />}
            {budget ? <TooltipRow color={colors.warning} label="Budget" value={formatMoney(budget, currency)} /> : null}
          </Tooltip>
        )}
      </View>
    </View>
  );
}

// ——— Donut ———

export interface DonutSlice {
  key: string;
  label: string;
  value: Minor;
  color: string;
}

export function DonutChart({ slices, currency, size = 168, centerLabel, centerValue }: { slices: DonutSlice[]; currency: CurrencyCode; size?: number; centerLabel: string; centerValue: string }) {
  const { colors } = useTheme();
  const [active, setActive] = useState<string | null>(null);
  const total = slices.reduce((a, s) => a + s.value, 0);
  const stroke = 18;
  const r = (size - stroke) / 2;
  const c = size / 2;
  const arcs = slices.reduce<{ s: DonutSlice; start: number; end: number; sweep: number }[]>((acc, s) => {
    const start = acc.length ? acc[acc.length - 1].end : -Math.PI / 2;
    const sweep = total > 0 ? (s.value / total) * Math.PI * 2 : 0;
    acc.push({ s, start, end: start + sweep, sweep });
    return acc;
  }, []);
  const point = (a: number) => `${(c + r * Math.cos(a)).toFixed(2)},${(c + r * Math.sin(a)).toFixed(2)}`;
  const current = slices.find((s) => s.key === active);

  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={`Donut chart of ${centerLabel}. ${slices.map((s) => `${s.label} ${formatMoney(s.value, currency)}`).join(', ')}`}>
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={r} stroke={colors.surfaceMuted} strokeWidth={stroke} fill="none" />
        {arcs.map(({ s, start, end, sweep }) =>
          sweep <= 0 ? null : sweep >= Math.PI * 2 - 0.0001 ? (
            <Circle key={s.key} cx={c} cy={c} r={r} stroke={s.color} strokeWidth={stroke} fill="none" />
          ) : (
            <Path
              key={s.key}
              d={`M${point(start)} A${r},${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${point(end)}`}
              stroke={s.color}
              strokeWidth={active === s.key ? stroke + 4 : stroke}
              fill="none"
              opacity={active && active !== s.key ? 0.4 : 1}
              {...(Platform.OS === 'web'
                ? ({ onMouseEnter: () => setActive(s.key), onMouseLeave: () => setActive(null) } as object)
                : { onPressIn: () => setActive(s.key), onPressOut: () => setActive(null) })}
            />
          ),
        )}
        {/* 2px surface gaps between segments */}
        {arcs.length > 1 &&
          arcs.map(({ s, start }) => <Line key={`g-${s.key}`} x1={c + (r - stroke / 2 - 3) * Math.cos(start)} y1={c + (r - stroke / 2 - 3) * Math.sin(start)} x2={c + (r + stroke / 2 + 3) * Math.cos(start)} y2={c + (r + stroke / 2 + 3) * Math.sin(start)} stroke={colors.surface} strokeWidth={2} />)}
      </Svg>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
        <Text variant="caption" tone="muted" align="center" numberOfLines={1} style={{ maxWidth: size - 50 }}>
          {current ? current.label : centerLabel}
        </Text>
        <Text variant="heading" numeric align="center">
          {current ? formatMoney(current.value, currency) : centerValue}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tooltip: { position: 'absolute', top: 0, paddingVertical: 8, paddingHorizontal: 10, borderWidth: StyleSheet.hairlineWidth, gap: 3 },
  ttRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  center: { alignItems: 'center', justifyContent: 'center' },
  emptyChart: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderRadius: 12 },
});
