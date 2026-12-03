import type { Category, CategoryId, PaymentMethod, TransactionType } from '@/models/types';

export const CATEGORIES: readonly Category[] = [
  { id: 'salary', label: 'Salary', type: 'income', icon: 'briefcase', colorIndex: 0 },
  { id: 'freelance', label: 'Freelance', type: 'income', icon: 'pen-tool', colorIndex: 1 },
  { id: 'investments', label: 'Investments', type: 'income', icon: 'trending-up', colorIndex: 2 },
  { id: 'gifts', label: 'Gifts', type: 'income', icon: 'gift', colorIndex: 3 },
  { id: 'other_income', label: 'Other income', type: 'income', icon: 'plus-circle', colorIndex: null },
  { id: 'rent', label: 'Rent & housing', type: 'expense', icon: 'home', colorIndex: 0 },
  { id: 'food', label: 'Food & dining', type: 'expense', icon: 'coffee', colorIndex: 1 },
  { id: 'groceries', label: 'Groceries', type: 'expense', icon: 'shopping-cart', colorIndex: 2 },
  { id: 'transport', label: 'Transport', type: 'expense', icon: 'navigation', colorIndex: 5 },
  { id: 'utilities', label: 'Bills & utilities', type: 'expense', icon: 'zap', colorIndex: 3 },
  { id: 'shopping', label: 'Shopping', type: 'expense', icon: 'shopping-bag', colorIndex: 4 },
  { id: 'entertainment', label: 'Entertainment', type: 'expense', icon: 'film', colorIndex: 6 },
  { id: 'subscriptions', label: 'Subscriptions', type: 'expense', icon: 'repeat', colorIndex: 7 },
  { id: 'health', label: 'Healthcare', type: 'expense', icon: 'heart', colorIndex: null },
  { id: 'education', label: 'Education', type: 'expense', icon: 'book-open', colorIndex: null },
  { id: 'travel', label: 'Travel', type: 'expense', icon: 'map', colorIndex: null },
  { id: 'other_expense', label: 'Other', type: 'expense', icon: 'more-horizontal', colorIndex: null },
];

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function getCategory(id: CategoryId): Category {
  return BY_ID.get(id) ?? CATEGORIES[CATEGORIES.length - 1];
}

export function categoriesFor(type: TransactionType): Category[] {
  return CATEGORIES.filter((c) => c.type === type);
}

export const PAYMENT_METHODS: readonly { id: PaymentMethod; label: string; icon: string }[] = [
  { id: 'upi', label: 'UPI', icon: 'smartphone' },
  { id: 'card', label: 'Card', icon: 'credit-card' },
  { id: 'cash', label: 'Cash', icon: 'dollar-sign' },
  { id: 'bank_transfer', label: 'Bank transfer', icon: 'repeat' },
  { id: 'wallet', label: 'Wallet', icon: 'archive' },
  { id: 'other', label: 'Other', icon: 'more-horizontal' },
];

export function paymentMethodLabel(id: PaymentMethod): string {
  return PAYMENT_METHODS.find((p) => p.id === id)?.label ?? 'Other';
}

export const GOAL_ICONS = ['target', 'shield', 'map', 'monitor', 'home', 'book-open', 'gift', 'truck', 'heart', 'star'] as const;
