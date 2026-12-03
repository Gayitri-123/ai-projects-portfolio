import { Feather } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';

import { ruleBasedProvider, SUGGESTED_QUESTIONS } from '@/assistant/engine';
import { useLayout } from '@/components/layout/useLayout';
import { Button, focusRing, IconButton, type InteractionState } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Controls';
import { InlineNotice, Pill } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { today } from '@/lib/dates';
import { newId } from '@/lib/ids';
import { useAppStore, useBudgetOptions } from '@/store/AppStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { ChatMessage } from '@/models/types';

export function AssistantScreen() {
  const { colors, radius } = useTheme();
  const { isMobile, gutter } = useLayout();
  const { transactions, budgets, goals, contributions, profile, chat, setChat } = useAppStore();
  const budgetOptions = useBudgetOptions();
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [chat.length, pending]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || pending || !profile) return;
    setChat((c) => [...c, { id: newId(), role: 'user', text: q, createdAt: new Date().toISOString() }]);
    setInput('');
    setPending(true);
    try {
      const r = await ruleBasedProvider.answer(q, { transactions, budgets, goals, contributions, profile, budgetOptions, today: today() });
      setChat((c) => [
        ...c,
        {
          id: newId(),
          role: 'assistant',
          text: r.text,
          createdAt: new Date().toISOString(),
          basis: { period: r.period, facts: r.facts.map((f) => `${f.label}: ${f.value}`) },
          suggestions: r.suggestions,
          insufficientData: r.insufficientData,
          source: ruleBasedProvider.id,
        },
      ]);
    } catch {
      setChat((c) => [...c, { id: newId(), role: 'assistant', text: 'Sorry — I couldn’t work that out. Please try rephrasing the question.', createdAt: new Date().toISOString(), insufficientData: true }]);
    } finally {
      setPending(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: 20, gap: 16, maxWidth: 860, width: '100%', alignSelf: 'center', flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={styles.modeRow}>
          <Pill label="Runs on this device" icon="cpu" tone="primary" />
          <Pill label="Uses only your recorded data" icon="database" />
          <View style={{ flex: 1 }} />
          {chat.length > 0 && <Button label="Clear chat" icon="trash-2" size="sm" variant="ghost" onPress={() => setConfirmClear(true)} />}
        </View>
        {chat.length === 0 && (
          <View style={{ gap: 16, paddingVertical: isMobile ? 8 : 24 }}>
            <View style={[styles.hello, { backgroundColor: colors.primarySoft, borderRadius: radius.lg }]}>
              <Feather name="message-circle" size={22} color={colors.primary} />
            </View>
            <Text variant="title">Ask about your money</Text>
            <Text variant="body" tone="muted">
              Answers are calculated from the transactions, budgets and goals you’ve recorded — nothing is sent to an AI service. Each answer shows the period and figures it used, and suggestions are kept separate from facts. If there isn’t enough data, I’ll say so rather than guess.
            </Text>
            <InlineNotice tone="info" title="Budgeting guidance, not financial advice">
              Suggestions are general budgeting ideas based on your own numbers. For investment, tax or legal questions, please consult a qualified professional.
            </InlineNotice>
          </View>
        )}
        {chat.map((m) => (m.role === 'user' ? <UserBubble key={m.id} text={m.text} /> : <AssistantBubble key={m.id} m={m} />))}
        {pending && <Typing />}
        {!pending && (
          <View style={{ gap: 8 }}>
            {chat.length > 0 && (
              <Text variant="caption" tone="subtle">
                Try asking
              </Text>
            )}
            <View style={styles.prompts}>
              {SUGGESTED_QUESTIONS.filter((p) => !chat.some((m) => m.text === p)).map((p) => (
                <Chip key={p} label={p} icon="corner-down-right" onPress={() => ask(p)} />
              ))}
            </View>
          </View>
        )}
      </ScrollView>
      <View style={[styles.composerWrap, { borderTopColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: gutter, paddingBottom: isMobile ? 10 : 16 }]}>
        <View style={[styles.composer, { borderColor: colors.borderStrong, borderRadius: radius.lg, backgroundColor: colors.background, maxWidth: 860 }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask about spending, budgets or goals…"
            placeholderTextColor={colors.textSubtle}
            accessibilityLabel="Message the assistant"
            onSubmitEditing={() => ask(input)}
            returnKeyType="send"
            editable={!pending}
            maxLength={300}
            style={[styles.input, { color: colors.text }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          />
          <IconButton icon="send" label="Send" variant="filled" onPress={() => ask(input)} disabled={!input.trim() || pending} size={18} />
        </View>
        <Text variant="caption" tone="subtle" align="center" style={{ marginTop: 6 }}>
          Budgeting guidance from your recorded data — not professional financial advice.
        </Text>
      </View>
      <ConfirmDialog
        visible={confirmClear}
        title="Clear this conversation?"
        message="The chat history will be removed. Your financial data is not affected."
        confirmLabel="Clear"
        destructive
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setChat([]);
          setConfirmClear(false);
        }}
      />
    </KeyboardAvoidingView>
  );
}

function UserBubble({ text }: { text: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.bubble, styles.user, { backgroundColor: colors.primary, borderRadius: radius.lg, borderBottomRightRadius: 4 }]}>
      <Text variant="body" tone="onPrimary">
        {text}
      </Text>
    </View>
  );
}

/** Renders **bold** spans and line breaks from the assistant's plain-text answers. */
function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <Text variant="body">
      {parts.map((p, i) =>
        p.startsWith('**') ? (
          <Text key={i} variant="bodyStrong">
            {p.slice(2, -2)}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
}

function AssistantBubble({ m }: { m: ChatMessage }) {
  const { colors, radius } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.bubble, styles.assistant, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg, borderBottomLeftRadius: 4 }]}>
      {m.insufficientData && <Pill label="Not enough data" icon="alert-circle" tone="warning" />}
      <RichText text={m.text} />
      {m.basis && m.basis.facts.length > 0 && (
        <View style={[styles.section, { borderTopColor: colors.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`Calculated facts for ${m.basis.period}. ${open ? 'Hide' : 'Show'}`}
            onPress={() => setOpen((o) => !o)}
            style={(s) => [styles.sectionHead, focusRing((s as InteractionState).focused, colors.focus)]}
          >
            <Feather name="hash" size={12} color={colors.textSubtle} />
            <Text variant="caption" tone="muted" style={{ flex: 1 }}>{`Calculated from your data · ${m.basis.period}`}</Text>
            <Feather name={open ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textSubtle} />
          </Pressable>
          {open && (
            <View style={{ gap: 3, marginTop: 6 }}>
              {m.basis.facts.map((f) => (
                <Text key={f} variant="caption" tone="muted" numeric>{`• ${f}`}</Text>
              ))}
            </View>
          )}
        </View>
      )}
      {!!m.suggestions?.length && (
        <View style={[styles.section, { borderTopColor: colors.border, gap: 6 }]}>
          <View style={styles.sectionHead}>
            <Feather name="zap" size={12} color={colors.warning} />
            <Text variant="caption" style={{ color: colors.warning, fontWeight: '600' }}>
              Suggestions (guidance, not facts)
            </Text>
          </View>
          {m.suggestions.map((s) => (
            <Text key={s} variant="caption" tone="muted">{`• ${s}`}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

function Typing() {
  const { colors, radius } = useTheme();
  const [dots] = useState(() => [new Animated.Value(0.3), new Animated.Value(0.3), new Animated.Value(0.3)]);
  useEffect(() => {
    const anims = dots.map((d, i) =>
      Animated.loop(Animated.sequence([Animated.delay(i * 150), Animated.timing(d, { toValue: 1, duration: 300, useNativeDriver: true }), Animated.timing(d, { toValue: 0.3, duration: 300, useNativeDriver: true }), Animated.delay((2 - i) * 150)])),
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [dots]);
  return (
    <View accessibilityLabel="Assistant is calculating" accessibilityLiveRegion="polite" style={[styles.bubble, styles.assistant, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {dots.map((d, i) => (
          <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary, opacity: d }} />
        ))}
      </View>
      <Text variant="caption" tone="muted">
        Calculating from your records…
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  hello: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  prompts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bubble: { paddingHorizontal: 14, paddingVertical: 12, maxWidth: '88%', gap: 8 },
  user: { alignSelf: 'flex-end' },
  assistant: { alignSelf: 'flex-start', borderWidth: StyleSheet.hairlineWidth },
  section: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 },
  composerWrap: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, paddingLeft: 14, paddingRight: 4, width: '100%', alignSelf: 'center' },
  input: { flex: 1, minWidth: 0, fontSize: 15, minHeight: 48 },
});
