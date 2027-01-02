// @vitest-environment node
import { describe, expect, test } from 'vitest';
import { getTransferMessages } from '@/services/transferMessages';
import type { TransferItem } from '@/store/transferStore';
import type { TranslationFunc } from '@/hooks/useTranslation';

const passthroughT: TranslationFunc = (key, params) => {
  if (!params) return key;
  return Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), key);
};

const transfer: TransferItem = {
  id: 't1',
  bookHash: 'h1',
  bookTitle: 'Moby Dick',
  type: 'download',
  status: 'pending',
  progress: 0,
  totalBytes: 0,
  transferredBytes: 0,
  transferSpeed: 0,
  retryCount: 0,
  maxRetries: 3,
  createdAt: 0,
  priority: 10,
  isBackground: false,
};

describe('getTransferMessages', () => {
  test('uses concise download-only copy', () => {
    const messages = getTransferMessages(transfer, passthroughT);
    expect(messages.success).toBe('Downloaded: Moby Dick');
    expect(messages.failure).toBe('Failed to download: Moby Dick');
  });
});
