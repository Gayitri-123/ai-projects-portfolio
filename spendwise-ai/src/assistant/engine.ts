import { HANDLERS } from '@/assistant/handlers';
import { parseQuestion } from '@/assistant/intents';
import type { AssistantContext, AssistantReply } from '@/assistant/types';

/**
 * Assistant providers. The app always has the rule-based provider, which
 * runs entirely on the device and needs no model or network.
 *
 * Extension point: a local open-source language model (for example one
 * served by Ollama on the user's own machine, or WebLLM in the browser) can
 * be added as another provider. It must follow the same contract:
 *   - call the rule-based engine first to get `facts`;
 *   - only rephrase those facts and suggestions — never calculate amounts,
 *     never add figures that aren't in `facts`;
 *   - fall back to the rule-based reply if the model is missing or fails.
 * No such provider ships with the app today.
 */
export interface AssistantProvider {
  readonly id: string;
  readonly label: string;
  /** False when the provider's runtime (e.g. a local model) isn't available. */
  isAvailable(): Promise<boolean>;
  answer(question: string, ctx: AssistantContext): Promise<AssistantReply>;
}

/** Synchronous core used by the provider and by tests. */
export function answerQuestion(question: string, ctx: AssistantContext): AssistantReply {
  const parsed = parseQuestion(question, ctx.today);
  return HANDLERS[parsed.intent](parsed, ctx);
}

export const ruleBasedProvider: AssistantProvider = {
  id: 'rules',
  label: 'On-device rules',
  isAvailable: async () => true,
  answer: async (question, ctx) => answerQuestion(question, ctx),
};

export const SUGGESTED_QUESTIONS = [
  'How much did I spend this month?',
  'Which category cost me the most?',
  'How much did I save this month?',
  'Am I close to exceeding my budget?',
  'How does my spending compare with last month?',
  'What expenses could I reduce?',
  'How much should I save each month to reach my goal?',
  'How much did I spend on food last month?',
] as const;
