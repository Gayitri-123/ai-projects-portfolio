import { Feather } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/layout/Brand';
import { useLayout } from '@/components/layout/useLayout';
import { Button, focusRing, IconButton, type FeatherName, type InteractionState } from '@/components/ui/Button';
import { MonthSelector } from '@/components/ui/Pickers';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { currentMonth } from '@/lib/dates';
import { budgetSummary, goalSaved } from '@/lib/finance';
import { useAppStore, useBudgetOptions } from '@/store/AppStore';
import { useAuth } from '@/store/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';

interface NavItem {
  href: string;
  label: string;
  icon: FeatherName;
}

export const NAV: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: 'grid' },
  { href: '/transactions', label: 'Transactions', icon: 'list' },
  { href: '/budgets', label: 'Budgets', icon: 'pie-chart' },
  { href: '/goals', label: 'Savings Goals', icon: 'target' },
  { href: '/assistant', label: 'AI Assistant', icon: 'message-circle' },
  { href: '/reports', label: 'Reports', icon: 'bar-chart-2' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
];

const MOBILE_NAV: NavItem[] = [
  { href: '/dashboard', label: 'Home', icon: 'grid' },
  { href: '/transactions', label: 'Activity', icon: 'list' },
  { href: '/budgets', label: 'Budgets', icon: 'pie-chart' },
  { href: '/assistant', label: 'Assistant', icon: 'message-circle' },
  { href: '/settings', label: 'Profile', icon: 'user' },
];

const TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/transactions': 'Transactions',
  '/budgets': 'Budgets',
  '/goals': 'Savings Goals',
  '/assistant': 'AI Assistant',
  '/reports': 'Reports',
  '/settings': 'Settings',
  '/receipt': 'Scan receipt',
};

/** Screens that use the shared month selector in the top bar. */
const MONTH_SCOPED = new Set(['/dashboard', '/budgets']);

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isMobile } = useLayout();
  const { colors } = useTheme();
  const isForm = pathname.startsWith('/transaction/');

  if (pathname === '/onboarding') return <View style={[styles.flex, { backgroundColor: colors.background }]}>{children}</View>;

  if (isMobile) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background }]}>
        {!isForm && <MobileTopBar pathname={pathname} />}
        <View style={styles.flex}>{children}</View>
        {!isForm && <BottomNav pathname={pathname} />}
      </View>
    );
  }
  return (
    <View style={[styles.flex, styles.row, { backgroundColor: colors.background }]}>
      <Sidebar pathname={pathname} />
      <View style={styles.flex}>
        <DesktopTopBar pathname={pathname} />
        <View style={styles.flex}>{children}</View>
      </View>
    </View>
  );
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Sidebar({ pathname }: { pathname: string }) {
  const { colors, radius } = useTheme();
  const router = useRouter();
  const { isTablet } = useLayout();
  const { mode } = useAppStore();
  const collapsed = isTablet;
  return (
    <View accessibilityRole="navigation" aria-label="Main" style={[styles.sidebar, { width: collapsed ? 76 : 248, backgroundColor: colors.surface, borderRightColor: colors.border }]}>
      <View style={[styles.brandRow, collapsed && { justifyContent: 'center', paddingHorizontal: 0 }]}>
        <BrandMark size={34} />
        {!collapsed && (
          <Text variant="heading" style={{ fontWeight: '700' }}>
            SpendWise <Text variant="heading" tone="primary" style={{ fontWeight: '700' }}>AI</Text>
          </Text>
        )}
      </View>
      {!collapsed && (
        <Button label="Add transaction" icon="plus" onPress={() => router.push('/transaction/new')} style={{ marginHorizontal: 16, marginBottom: 16 }} />
      )}
      {collapsed && <IconButton icon="plus" label="Add transaction" variant="filled" onPress={() => router.push('/transaction/new')} style={{ alignSelf: 'center', marginBottom: 16 }} />}
      <View style={{ gap: 2, paddingHorizontal: collapsed ? 12 : 12 }}>
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Pressable
              key={item.href}
              accessibilityRole="link"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: active }}
              aria-current={active ? 'page' : undefined}
              onPress={() => router.navigate(item.href as never)}
              style={(s) => {
                const st = s as InteractionState;
                return [
                  styles.navItem,
                  { borderRadius: radius.md, justifyContent: collapsed ? 'center' : 'flex-start' },
                  { backgroundColor: active ? colors.primarySoft : st.hovered ? colors.surfaceMuted : 'transparent' },
                  focusRing(st.focused, colors.focus),
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as ViewStyle),
                ];
              }}
            >
              <Feather name={item.icon} size={19} color={active ? colors.primary : colors.textMuted} />
              {!collapsed && (
                <Text variant="body" style={{ color: active ? colors.primary : colors.text, fontWeight: active ? '600' : '500' }}>
                  {item.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
      <View style={{ flex: 1 }} />
      {!collapsed && mode === 'demo' && (
        <View style={[styles.demoBadge, { backgroundColor: colors.warningSoft, borderRadius: radius.md }]}>
          <Feather name="info" size={14} color={colors.warning} />
          <Text variant="caption" tone="muted" style={{ flex: 1 }}>
            Demo mode — data is stored only on this device.
          </Text>
        </View>
      )}
    </View>
  );
}

function DesktopTopBar({ pathname }: { pathname: string }) {
  const { colors } = useTheme();
  const { selectedMonth, setSelectedMonth } = useAppStore();
  const title = TITLES[pathname] ?? (pathname.startsWith('/transaction/') ? (pathname.endsWith('/new') ? 'Add transaction' : 'Edit transaction') : '');
  return (
    <View style={[styles.topbar, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
      <Text variant="title" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </Text>
      {MONTH_SCOPED.has(pathname) && <MonthSelector value={selectedMonth} onChange={setSelectedMonth} />}
      <Notifications />
      <ProfileMenu />
    </View>
  );
}

function MobileTopBar({ pathname }: { pathname: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { selectedMonth, setSelectedMonth } = useAppStore();
  const isHome = pathname === '/dashboard';
  return (
    <View style={[styles.mobileTop, { paddingTop: insets.top + 6, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
      {isHome ? <BrandMark size={30} /> : null}
      <Text variant="heading" accessibilityRole="header" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
        {isHome ? 'SpendWise AI' : (TITLES[pathname] ?? '')}
      </Text>
      {MONTH_SCOPED.has(pathname) && <MonthSelector value={selectedMonth} onChange={setSelectedMonth} compact />}
      <Notifications />
    </View>
  );
}

function BottomNav({ pathname }: { pathname: string }) {
  const { colors, shadow } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: 'relative' }}>
      {pathname !== '/assistant' && pathname !== '/settings' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add transaction"
          onPress={() => router.push('/transaction/new')}
          style={({ pressed }) => [styles.fab, shadow.raised, { backgroundColor: pressed ? colors.primaryPressed : colors.primary }]}
        >
          <Feather name="plus" size={26} color={colors.onPrimary} />
        </Pressable>
      )}
      <View accessibilityRole="tablist" style={[styles.bottomNav, { paddingBottom: Math.max(insets.bottom, 8), backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        {MOBILE_NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Pressable key={item.href} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: active }} onPress={() => router.navigate(item.href as never)} style={styles.tab}>
              <View style={[styles.tabIcon, active && { backgroundColor: colors.primarySoft }]}>
                <Feather name={item.icon} size={20} color={active ? colors.primary : colors.textMuted} />
              </View>
              <Text variant="caption" style={{ fontSize: 11, color: active ? colors.primary : colors.textMuted, fontWeight: active ? '600' : '500' }}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const { transactions, budgets, profile, goals, contributions } = useAppStore();
  const budgetOpts = useBudgetOptions();
  const router = useRouter();
  const { colors } = useTheme();
  const summary = budgetSummary(budgets, transactions, currentMonth(), budgetOpts);
  const alerts = profile?.notifications.budgetAlerts ? summary.categories.filter((c) => c.status !== 'ok') : [];
  const done = profile?.notifications.goalMilestones ? goals.filter((g) => goalSaved(g.id, contributions) >= g.target) : [];
  const count = alerts.length + done.length;
  return (
    <>
      <IconButton icon="bell" label={count ? `Notifications, ${count} new` : 'Notifications'} badge={count > 0} onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title="Notifications" subtitle="Generated from your budgets and goals" width={420}>
        {count === 0 ? (
          <Text tone="muted">You’re all caught up.</Text>
        ) : (
          <View style={{ gap: 10 }}>
            {alerts.map((a) => (
              <Pressable
                key={a.categoryId}
                accessibilityRole="button"
                onPress={() => {
                  setOpen(false);
                  router.navigate('/budgets');
                }}
                style={styles.notif}
              >
                <Feather name={a.status === 'over' ? 'alert-octagon' : 'alert-triangle'} size={18} color={a.status === 'over' ? colors.expense : colors.warning} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{a.status === 'over' ? `${a.label} is over budget` : `${a.label} is near its limit`}</Text>
                  <Text variant="caption" tone="muted">{`${Math.round(a.used)}% of this month’s budget used`}</Text>
                </View>
              </Pressable>
            ))}
            {done.map((g) => (
              <View key={g.id} style={styles.notif}>
                <Feather name="award" size={18} color={colors.income} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{`Goal reached: ${g.title}`}</Text>
                  <Text variant="caption" tone="muted">
                    You hit your savings target.
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </Sheet>
    </>
  );
}

function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const { profile } = useAppStore();
  const { signOut, state } = useAuth();
  const router = useRouter();
  const { colors, radius } = useTheme();
  const name = profile?.displayName ?? (state.status === 'signedIn' ? state.user.displayName : '');
  const go = (href: string) => {
    setOpen(false);
    router.navigate(href as never);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Profile menu for ${name}`}
        onPress={() => setOpen(true)}
        style={(s) => [styles.avatarBtn, { borderRadius: radius.pill, backgroundColor: (s as InteractionState).hovered ? colors.surfaceMuted : 'transparent' }, focusRing((s as InteractionState).focused, colors.focus)]}
      >
        <Avatar name={name} />
        <Feather name="chevron-down" size={16} color={colors.textMuted} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={name || 'Profile'} subtitle={profile?.email} width={360}>
        <View style={{ gap: 4 }}>
          <MenuItem icon="user" label="Profile & settings" onPress={() => go('/settings')} />
          <MenuItem icon="bar-chart-2" label="Reports" onPress={() => go('/reports')} />
          <MenuItem icon="download" label="Export data" onPress={() => go('/reports')} />
          <MenuItem
            icon="log-out"
            label="Sign out"
            danger
            onPress={async () => {
              setOpen(false);
              await signOut();
            }}
          />
        </View>
      </Sheet>
    </>
  );
}

export function MenuItem({ icon, label, onPress, danger, trailing }: { icon: FeatherName; label: string; onPress: () => void; danger?: boolean; trailing?: ReactNode }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={(s) => {
        const st = s as InteractionState;
        return [styles.menuItem, { borderRadius: radius.md, backgroundColor: st.hovered || st.pressed ? colors.surfaceMuted : 'transparent' }, focusRing(st.focused, colors.focus)];
      }}
    >
      <Feather name={icon} size={18} color={danger ? colors.expense : colors.textMuted} />
      <Text variant="body" style={{ flex: 1, color: danger ? colors.expense : colors.text }}>
        {label}
      </Text>
      {trailing ?? <Feather name="chevron-right" size={16} color={colors.textSubtle} />}
    </Pressable>
  );
}

export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const { colors } = useTheme();
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?';
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.secondary, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.textInverse, fontWeight: '700', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  sidebar: { borderRightWidth: StyleSheet.hairlineWidth, paddingTop: 20, paddingBottom: 16 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, marginBottom: 22 },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, paddingHorizontal: 12 },
  demoBadge: { flexDirection: 'row', gap: 8, margin: 16, padding: 10, alignItems: 'flex-start' },
  topbar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 32, height: 72, borderBottomWidth: StyleSheet.hairlineWidth },
  mobileTop: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  bottomNav: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 52, justifyContent: 'center' },
  tabIcon: { width: 52, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: 16, top: -72, width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  avatarBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 4, paddingRight: 8 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 12 },
  notif: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 6 },
});
