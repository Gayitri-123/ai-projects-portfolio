import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';

// expo-crypto is a native module; in Node tests use the built-in equivalent.
vi.mock('expo-crypto', () => ({ randomUUID: () => randomUUID() }));
