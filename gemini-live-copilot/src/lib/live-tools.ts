export interface LiveWidget {
  id: string;
  type: 'note' | 'checklist' | 'code_card' | 'timer';
  title: string;
  content?: string;
  language?: string;
  items?: { id: string; text: string; done: boolean }[];
  durationSeconds?: number;
  createdAt: string;
}

export const COPILOT_TOOL_DECLARATIONS = [
  {
    name: 'create_sticky_note',
    description:
      'Creates a live sticky note card on the user dashboard to summarize key points, answers, or observations from their screen or voice conversation.',
    behavior: 'NON_BLOCKING',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: {
          type: 'STRING',
          description: 'Short, punchy title for the note card',
        },
        content: {
          type: 'STRING',
          description: 'Detailed markdown or bulleted content for the note',
        },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'create_action_checklist',
    description:
      'Creates an interactive action checklist widget on the user dashboard with checkable tasks.',
    behavior: 'NON_BLOCKING',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: {
          type: 'STRING',
          description: 'Title of the checklist',
        },
        items: {
          type: 'ARRAY',
          description: 'List of action item strings',
          items: { type: 'STRING' },
        },
      },
      required: ['title', 'items'],
    },
  },
  {
    name: 'display_code_snippet',
    description:
      'Displays a syntax-highlighted code snippet card on the dashboard when helping the user debug, write code, or run terminal commands.',
    behavior: 'NON_BLOCKING',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: {
          type: 'STRING',
          description: 'Brief description of what the code does',
        },
        language: {
          type: 'STRING',
          description: 'Programming language (e.g., typescript, python, bash)',
        },
        code: {
          type: 'STRING',
          description: 'The complete code snippet to display',
        },
      },
      required: ['title', 'language', 'code'],
    },
  },
  {
    name: 'start_focus_timer',
    description:
      'Starts a live countdown timer widget on the dashboard when the user asks to set a timer or Pomodoro.',
    behavior: 'NON_BLOCKING',
    parameters: {
      type: 'OBJECT',
      properties: {
        label: {
          type: 'STRING',
          description: 'Label for the timer',
        },
        durationSeconds: {
          type: 'NUMBER',
          description: 'Duration of the timer in seconds',
        },
      },
      required: ['label', 'durationSeconds'],
    },
  },
];
