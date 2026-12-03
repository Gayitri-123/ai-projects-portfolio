import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar, MenuItem } from '@/components/layout/AppShell';
import { Col, Row, Screen } from '@/components/layout/Screen';
import { useLayout } from '@/components/layout/useLayout';
import { Button } from '@/components/ui/Button';
import { Card, Divider } from '@/components/ui/Card';
import { Segmented, ToggleRow } from '@/components/ui/Controls';
import { InlineNotice, Pill } from '@/components/ui/Feedback';
import { SelectField } from '@/components/ui/Pickers';
import { ConfirmDialog, Sheet } from '@/components/ui/Sheet';
import { AmountInput, TextField } from '@/components/ui/TextField';
import { Text } from '@/components/ui/Text';
import { today } from '@/lib/dates';
import { transactionsToCSV } from '@/lib/csv';
import { CURRENCIES, parseAmount, toInputString } from '@/lib/money';
import { exportTextFile } from '@/services/exportFile';
import { WarnThresholdControl } from '@/features/budgets/WarnThresholdControl';
import { useAppStore } from '@/store/AppStore';
import { useAuth } from '@/store/AuthProvider';
import { useToast } from '@/store/ToastProvider';
import { useTheme } from '@/theme/ThemeProvider';
import type { CurrencyCode, Profile, ThemePreference } from '@/models/types';

export function SettingsScreen() {
  const { profile } = useAppStore();
  if (!profile) return <Screen>{null}</Screen>;
  // Keyed so form fields start from the current profile whenever the account changes.
  return <SettingsContent key={profile.id} />;
}

function SettingsContent() {
  const router = useRouter();
  const toast = useToast();
  const { isMobile } = useLayout();
  const { setPreference } = useTheme();
  const { signOut } = useAuth();
  const store = useAppStore();
  const { profile, transactions, budgets, goals, mode, updateProfile, deleteAccount } = store;
  const [name, setName] = useState(profile?.displayName ?? '');
  const [budget, setBudget] = useState(profile?.defaultMonthlyBudget != null ? toInputString(profile.defaultMonthlyBudget, profile.currency) : '');
  const [budgetError, setBudgetError] = useState<string>();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);

  if (!profile) return <Screen>{null}</Screen>;
  const currency = profile.currency;
  const hasData = transactions.length + budgets.length + goals.length > 0;

  const changeCurrency = async (c: CurrencyCode) => {
    if (c === currency) return;
    if (CURRENCIES[c].minorDigits !== CURRENCIES[currency].minorDigits && hasData) {
      toast.show(`${CURRENCIES[c].name} uses different decimal places, so it can’t be applied to existing data. Export and start fresh to switch.`, 'error');
      return;
    }
    if (await updateProfile({ currency: c })) toast.show(`Currency set to ${CURRENCIES[c].name}. Existing amounts are relabelled, not converted.`, 'info');
  };

  const saveBudget = async () => {
    if (!budget.trim()) {
      if (await updateProfile({ defaultMonthlyBudget: null })) toast.show('Default budget removed', 'success');
      return;
    }
    const r = parseAmount(budget, currency);
    if (!r.ok) return setBudgetError(r.error);
    setBudgetError(undefined);
    if (await updateProfile({ defaultMonthlyBudget: r.value })) toast.show('Default monthly budget saved', 'success');
  };

  const setTheme = (t: ThemePreference) => {
    setPreference(t);
    void updateProfile({ theme: t });
  };

  const setNotif = (k: keyof Profile['notifications'], v: boolean) => updateProfile({ notifications: { ...profile.notifications, [k]: v } });

  const exportAll = async (kind: 'csv' | 'json') => {
    try {
      if (kind === 'csv') await exportTextFile(`spendwise-all-transactions-${today()}.csv`, transactionsToCSV(transactions, currency));
      else
        await exportTextFile(
          `spendwise-export-${today()}.json`,
          JSON.stringify({ exportedAt: new Date().toISOString(), currency, note: 'Amounts are integers in minor units (e.g. paise).', profile: { displayName: profile.displayName, currency }, transactions, budgets, goals }, null, 2),
          'application/json',
        );
      toast.show('Export ready', 'success');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Export failed', 'error');
    }
  };

  const profileCard = (
    <Card title="Profile">
      <View style={styles.profileTop}>
        <Avatar name={name || profile.displayName} size={56} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="heading">{profile.displayName}</Text>
          <Text variant="caption" tone="muted">
            {profile.email}
          </Text>
          <Pill label={mode === 'demo' ? 'Demo account · this device only' : 'Synced account'} icon={mode === 'demo' ? 'smartphone' : 'cloud'} tone={mode === 'demo' ? 'warning' : 'primary'} />
        </View>
      </View>
      <View style={{ gap: 12, marginTop: 16 }}>
        <TextField label="Display name" value={name} onChangeText={setName} maxLength={40} />
        <Button label="Save name" variant="secondary" size="sm" disabled={!name.trim() || name.trim() === profile.displayName} onPress={async () => (await updateProfile({ displayName: name.trim() })) && toast.show('Name updated', 'success')} style={{ alignSelf: 'flex-start' }} />
      </View>
    </Card>
  );

  const prefsCard = (
    <Card title="Preferences">
      <View style={{ gap: 18 }}>
        <SelectField label="Currency" value={currency} options={Object.values(CURRENCIES).map((c) => ({ id: c.code, label: `${c.name} (${c.symbol.trim()})` }))} onChange={changeCurrency} />
        <View style={{ gap: 8 }}>
          <AmountInput label="Default monthly budget" value={budget} onChangeText={(t) => { setBudget(t); setBudgetError(undefined); }} currency={currency} error={budgetError} size="md" />
          <Text variant="caption" tone="subtle">
            Used for any month without its own overall budget. Leave empty for none.
          </Text>
          <Button label="Save budget preference" variant="secondary" size="sm" onPress={saveBudget} style={{ alignSelf: 'flex-start' }} />
        </View>
        <WarnThresholdControl />
        <View style={{ gap: 8 }}>
          <Text variant="label" tone="muted">
            Theme
          </Text>
          <Segmented
            accessibilityLabel="Theme"
            value={profile.theme}
            onChange={setTheme}
            options={[
              { value: 'system', label: 'System', icon: 'smartphone' },
              { value: 'light', label: 'Light', icon: 'sun' },
              { value: 'dark', label: 'Dark', icon: 'moon' },
            ]}
          />
        </View>
      </View>
    </Card>
  );

  const notifCard = (
    <Card title="Notifications" subtitle="In-app alerts shown under the bell icon">
      <ToggleRow icon="alert-triangle" label="Budget alerts" description="When a category passes 80% or goes over its limit" value={profile.notifications.budgetAlerts} onChange={(v) => setNotif('budgetAlerts', v)} />
      <Divider />
      <ToggleRow icon="award" label="Goal milestones" description="When you reach a savings goal" value={profile.notifications.goalMilestones} onChange={(v) => setNotif('goalMilestones', v)} />
      <Divider />
      <ToggleRow icon="calendar" label="Weekly summary" description="Saved as a preference; delivery needs push notifications (not set up in this prototype)" value={profile.notifications.weeklySummary} onChange={(v) => setNotif('weeklySummary', v)} />
    </Card>
  );

  const privacyCard = (
    <Card title="Privacy & security">
      <View style={{ gap: 12 }}>
        {mode === 'demo' ? (
          <InlineNotice tone="warning" title="Demo mode">
            Your data is stored only in this browser/device and isn’t backed up. Signing out of the demo deletes it.
          </InlineNotice>
        ) : (
          <InlineNotice tone="success" icon="shield" title="Your data is isolated to your account">
            Database rules (Row Level Security) ensure only you can read or change your records. Sessions are stored in the device keychain on mobile.
          </InlineNotice>
        )}
        <InlineNotice tone="info" icon="message-circle" title="What the AI assistant sees">
          Only aggregated totals — monthly income and expenses, category totals, budget usage and goal progress. Never descriptions, notes, your name or your email.
        </InlineNotice>
        <Text variant="caption" tone="subtle">
          SpendWise AI doesn’t connect to bank accounts or process payments.
        </Text>
        {mode === 'supabase' && <MenuItem icon="key" label="Change password" onPress={() => router.push('/reset-password')} />}
      </View>
    </Card>
  );

  const dataCard = (
    <Card title="Your data">
      <MenuItem icon="file-text" label="Export transactions (CSV)" onPress={() => exportAll('csv')} />
      <MenuItem icon="code" label="Export everything (JSON)" onPress={() => exportAll('json')} />
      {isMobile && (
        <>
          <Divider style={{ marginVertical: 6 }} />
          <MenuItem icon="target" label="Savings goals" onPress={() => router.navigate('/goals')} />
          <MenuItem icon="bar-chart-2" label="Reports & analytics" onPress={() => router.navigate('/reports')} />
        </>
      )}
    </Card>
  );

  const accountCard = (
    <Card title="Account">
      <MenuItem icon="log-out" label="Sign out" onPress={() => setSignOutOpen(true)} />
      <MenuItem icon="trash-2" label={mode === 'demo' ? 'Delete demo data' : 'Delete account'} danger onPress={() => { setConfirmText(''); setDeleteOpen(true); }} />
    </Card>
  );

  return (
    <Screen maxWidth={1100}>
      <Row stackBelow="desktop">
        <Col>
          {profileCard}
          {prefsCard}
          {notifCard}
        </Col>
        <Col>
          {privacyCard}
          {dataCard}
          {accountCard}
        </Col>
      </Row>

      <ConfirmDialog
        visible={signOutOpen}
        title="Sign out?"
        message={mode === 'demo' ? 'Signing out of the demo deletes the demo data stored on this device.' : 'You can sign back in any time; your data stays in your account.'}
        confirmLabel="Sign out"
        destructive={mode === 'demo'}
        onCancel={() => setSignOutOpen(false)}
        onConfirm={async () => {
          setSignOutOpen(false);
          await signOut();
        }}
      />

      <Sheet
        visible={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={mode === 'demo' ? 'Delete demo data?' : 'Delete your account?'}
        width={460}
        footer={
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button label="Cancel" variant="secondary" onPress={() => setDeleteOpen(false)} style={{ flex: 1 }} />
            <Button
              label="Delete permanently"
              variant="danger"
              icon="trash-2"
              disabled={confirmText.trim().toUpperCase() !== 'DELETE'}
              loading={deleting}
              style={{ flex: 1 }}
              onPress={async () => {
                setDeleting(true);
                const ok = await deleteAccount();
                setDeleting(false);
                if (ok) setDeleteOpen(false);
              }}
            />
          </View>
        }
      >
        <Text tone="muted">{`This permanently removes ${transactions.length} transactions, ${budgets.length} budgets and ${goals.length} goals${mode === 'supabase' ? ', and your login' : ''}. Consider exporting first. This can’t be undone.`}</Text>
        <TextField label='Type "DELETE" to confirm' value={confirmText} onChangeText={setConfirmText} autoCapitalize="characters" />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileTop: { flexDirection: 'row', gap: 16, alignItems: 'center' },
});
