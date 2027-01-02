// @vitest-environment node
import { beforeEach, describe, expect, test } from 'vitest';
import { selectActiveBookDownloadProgress, useTransferStore } from '@/store/transferStore';
import { INDETERMINATE_PROGRESS } from '@/utils/transfer';

beforeEach(() => {
  useTransferStore.setState({
    transfers: {},
    isQueuePaused: false,
    isTransferQueueOpen: false,
    maxConcurrent: 2,
    activeCount: 0,
  });
});

describe('download transfer store', () => {
  test('creates a pending download with stable defaults', () => {
    const id = useTransferStore.getState().addTransfer('hash', 'Book', 'download');
    expect(useTransferStore.getState().transfers[id]).toMatchObject({
      bookHash: 'hash',
      bookTitle: 'Book',
      type: 'download',
      status: 'pending',
      progress: 0,
      retryCount: 0,
      maxRetries: 3,
    });
  });

  test('tracks active and pending book progress', () => {
    const store = useTransferStore.getState();
    const pending = store.addTransfer('pending', 'Pending book', 'download');
    const active = store.addTransfer('active', 'Active book', 'download');
    store.setTransferStatus(active, 'in_progress');
    store.updateTransferProgress(active, 45, 450, 1000, 100);
    expect(selectActiveBookDownloadProgress(useTransferStore.getState().transfers)).toEqual({
      pending: INDETERMINATE_PROGRESS,
      active: 45,
    });
    expect(selectActiveBookDownloadProgress({})).toEqual({});
    expect(useTransferStore.getState().transfers[pending]?.status).toBe('pending');
  });

  test('restores interrupted downloads as pending work', () => {
    const store = useTransferStore.getState();
    const id = store.addTransfer('hash', 'Book', 'download');
    store.setTransferStatus(id, 'in_progress');
    store.restoreTransfers(useTransferStore.getState().transfers, false);
    expect(useTransferStore.getState().transfers[id]).toMatchObject({
      status: 'pending',
      progress: 0,
      transferredBytes: 0,
      transferSpeed: 0,
    });
  });

  test('failed and cancelled downloads can be retried', () => {
    const store = useTransferStore.getState();
    const id = store.addTransfer('hash', 'Book', 'download');
    store.setTransferStatus(id, 'failed', 'Offline');
    store.retryTransfer(id);
    expect(useTransferStore.getState().transfers[id]).toMatchObject({
      status: 'pending',
      error: undefined,
      retryCount: 0,
    });
  });
});
