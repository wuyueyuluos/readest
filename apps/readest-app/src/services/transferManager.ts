import { Book } from '@/types/book';
import { AppService } from '@/types/system';
import {
  useTransferStore,
  TransferItem,
} from '@/store/transferStore';
import { recordFlow } from '@/services/sync/dataFlow/log';
import { TranslationFunc } from '@/hooks/useTranslation';
import { createProgressThrottle, ProgressPayload } from '@/utils/transfer';
import { eventDispatcher } from '@/utils/event';
import { isAbsOfflineCapable, isAudiobook } from '@/utils/audiobook';
import { isMetered } from '@/utils/network';
import { discardDeletedDownload, getPurgeCount } from '@/services/deletedDownload';
import { ImportError } from '@/services/errors';
import { isShelfEntryHash } from '@/services/opds/types';
import { getTransferMessages } from './transferMessages';

const TRANSFER_QUEUE_KEY = 'readest_transfer_queue';
const RETRY_DELAY_BASE_MS = 2000;
// Coalesce per-chunk progress emissions to at most ~10/sec per transfer so the
// transfer-store fan-out cannot sustain a synchronous React update storm (a
// buffered download emits progress once per chunk in a microtask burst, and
// transferSpeed changes every call so the store's no-op guard cannot help)
// (Sentry READEST-2).
const PROGRESS_THROTTLE_MS = 100;

interface PersistedQueueData {
  schemaVersion?: number;
  transfers: Record<string, TransferItem>;
  isQueuePaused: boolean;
}

const QUEUE_SCHEMA_VERSION = 1;

class TransferManager {
  private static instance: TransferManager;
  private appService: AppService | null = null;
  private isProcessing = false;
  private abortControllers: Map<string, AbortController> = new Map();
  private waitingRetries = new Map<string, ReturnType<typeof setTimeout>>();
  private isInitialized = false;
  private isInitializing = false;
  private getLibrary: (() => Book[]) | null = null;
  private updateBook: ((book: Book) => Promise<void>) | null = null;
  private _: TranslationFunc | null = null;
  private readyResolve: () => void = () => {};
  private readyPromise: Promise<void> = new Promise<void>((resolve) => {
    this.readyResolve = resolve;
  });

  private constructor() {}

  private isDeferred(transfer: TransferItem): boolean {
    return (!!transfer.isAutomatic && isMetered()) || this.waitingRetries.has(transfer.id);
  }

  static getInstance(): TransferManager {
    if (!TransferManager.instance) {
      TransferManager.instance = new TransferManager();
    }
    return TransferManager.instance;
  }

  async initialize(
    appService: AppService,
    getLibrary: () => Book[],
    updateBook: (book: Book) => Promise<void>,
    translationFn: TranslationFunc,
  ): Promise<void> {
    if (this.isInitialized) return;
    if (this.isInitializing) return this.readyPromise;
    this.isInitializing = true;

    this.appService = appService;
    this.getLibrary = getLibrary;
    this.updateBook = updateBook;
    this._ = translationFn;
    await this.loadPersistedQueue();
    this.isInitialized = true;
    this.isInitializing = false;
    this.persistQueue();
    this.readyResolve();
    // Start processing queue
    this.processQueue();
  }

  isReady(): boolean {
    return this.isInitialized && this.appService !== null;
  }

  /**
   * Resolves once `initialize()` has completed. Lets callers that need
   * to enqueue transfers (e.g., the boot-time replica pull) defer until
   * the manager is wired up — the manager only inits after the library
   * is loaded, which can lag well behind app boot.
   */
  waitUntilReady(): Promise<void> {
    return this.readyPromise;
  }

  queueDownload(
    book: Book,
    priority: number = 10,
    isBackground: boolean = false,
    isAutomatic?: boolean,
  ): string | null {
    if (!this.isReady()) {
      console.warn('TransferManager not initialized');
      return null;
    }

    // Only OPDS entries can be fetched by this queue; ordinary books must
    // already have a local file. Audiobooks use queueAbsOfflineDownload().
    if (!isShelfEntryHash(book.hash) || isAudiobook(book)) return null;

    const store = useTransferStore.getState();

    const existing = store.getTransferByBookHash(book.hash, 'download');
    if (existing?.isAutomatic && existing.status === 'pending' && !isAutomatic) {
      store.removeTransfer(existing.id);
    } else if (existing) {
      if (existing.isAutomatic && !isAutomatic) {
        store.clearAutomatic(existing.id);
        this.persistQueue();
      }
      // One held back on mobile data may start now.
      if (existing.status === 'pending') this.processQueue();
      return existing.id;
    }

    const transferId = store.addTransfer(
      book.hash,
      book.title,
      'download',
      priority,
      isBackground,
      isAutomatic,
    );
    this.persistQueue();
    this.processQueue();
    return transferId;
  }

  /** Take the automatic downloads that still wait off the queue, except for these books. */
  dropAutomaticDownloads(wanted: string[]): void {
    const { getPendingTransfers, removeTransfer } = useTransferStore.getState();
    for (const { id, isAutomatic, bookHash } of getPendingTransfers()) {
      if (isAutomatic && !wanted.includes(bookHash)) removeTransfer(id);
    }
    this.persistQueue();
  }

  /**
   * Queue an offline download of an Audiobookshelf book's media (#6256). A
   * 'book' download row, so the shelf's cover overlay and the Transfer Queue
   * track it like any book download; executeBookTransfer routes it to the
   * ABS downloader instead of cloud storage.
   */
  queueAbsOfflineDownload(book: Book, priority: number = 10): string | null {
    if (!this.isReady()) {
      console.warn('TransferManager not initialized');
      return null;
    }
    if (!isAbsOfflineCapable(book)) return null;

    const store = useTransferStore.getState();
    const existing = store.getTransferByBookHash(book.hash, 'download');
    if (existing) {
      return existing.id;
    }

    const transferId = store.addTransfer(book.hash, book.title, 'download', priority);
    this.persistQueue();
    this.processQueue();
    return transferId;
  }

  cancelTransfer(transferId: string): void {
    const controller = this.abortControllers.get(transferId);
    if (controller) {
      controller.abort();
      this.abortControllers.delete(transferId);
    }
    clearTimeout(this.waitingRetries.get(transferId));
    this.waitingRetries.delete(transferId);

    useTransferStore.getState().setTransferStatus(transferId, 'cancelled', undefined, 'user');
    this.persistQueue();
  }

  retryTransfer(transferId: string): void {
    const store = useTransferStore.getState();
    store.retryTransfer(transferId);
    this.persistQueue();
    this.processQueue();
  }

  retryAllFailed(): void {
    const store = useTransferStore.getState();
    const failed = store.getFailedTransfers();
    failed.forEach((transfer) => {
      store.retryTransfer(transfer.id);
    });
    this.persistQueue();
    this.processQueue();
  }

  pauseQueue(): void {
    useTransferStore.getState().pauseQueue();
    this.persistQueue();
  }

  resumeQueue(): void {
    useTransferStore.getState().resumeQueue();
    this.processQueue();
    this.persistQueue();
  }

  clearPending(): void {
    useTransferStore.getState().clearPending();
    this.persistQueue();
  }

  clearCompleted(): void {
    useTransferStore.getState().clearCompleted();
    this.persistQueue();
  }

  clearFailed(): void {
    useTransferStore.getState().clearFailed();
    this.persistQueue();
  }

  clearAll(): void {
    useTransferStore.getState().clearAll();
    this.persistQueue();
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing) return;

    this.isProcessing = true;

    try {
      await this._processQueueInternal();
    } finally {
      this.isProcessing = false;
    }
  }

  private async _processQueueInternal(): Promise<void> {
    const store = useTransferStore.getState();

    if (store.isQueuePaused) return;

    const pending = store.getPendingTransfers().filter((t) => !this.isDeferred(t));
    const activeCount = store.getActiveTransfers().length;
    const maxConcurrent = store.maxConcurrent;

    const availableSlots = maxConcurrent - activeCount;
    if (availableSlots <= 0 || pending.length === 0) return;

    // Sort by priority (lower = higher priority) then by createdAt
    const sortedPending = [...pending].sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.createdAt - b.createdAt;
    });

    const toProcess = sortedPending.slice(0, availableSlots);

    await Promise.all(toProcess.map((transfer) => this.executeTransfer(transfer)));

    // Check if more items to process. Deferred book uploads (settings
    // not yet hydrated) don't count — re-looping on them every 100ms
    // would busy-wait; the settings subscription wakes them instead.
    const newStore = useTransferStore.getState();
    const processable = newStore.getPendingTransfers().filter((t) => !this.isDeferred(t));
    if (processable.length > 0 && !newStore.isQueuePaused) {
      setTimeout(() => this.processQueue(), 100);
    }
  }

  private async executeTransfer(transfer: TransferItem): Promise<void> {
    if (!this.appService || !this.getLibrary || !this.updateBook) {
      console.error('TransferManager not properly initialized');
      return;
    }

    const _ = this._!;
    const store = useTransferStore.getState();
    const abortController = new AbortController();
    this.abortControllers.set(transfer.id, abortController);

    store.setTransferStatus(transfer.id, 'in_progress');
    store.setActiveCount(store.getActiveTransfers().length + 1);

    const progressThrottle = createProgressThrottle((progress) => {
      const percentage = progress.total > 0 ? (progress.progress / progress.total) * 100 : 0;
      useTransferStore
        .getState()
        .updateTransferProgress(
          transfer.id,
          percentage,
          progress.progress,
          progress.total,
          progress.transferSpeed,
        );
    }, PROGRESS_THROTTLE_MS);

    const progressHandler = (progress: ProgressPayload) => {
      if (abortController.signal.aborted) return;
      progressThrottle.push(progress);
    };

    try {
      await this.executeBookTransfer(transfer, progressHandler, abortController);
      // A transfer that cannot stop mid-flight must not report success once cancelled.
      if (abortController.signal.aborted) return;

      // Land the final progress value that the throttle may still be holding.
      progressThrottle.flush();
      useTransferStore.getState().setTransferStatus(transfer.id, 'completed');
      this.recordBookFile(transfer);

      const messages = getTransferMessages(transfer, _);

      if (!transfer.isBackground) {
        eventDispatcher.dispatch('toast', {
          type: 'info',
          timeout: 2000,
          message: messages.success[transfer.type],
        });
      }
    } catch (error) {
      if (abortController.signal.aborted) {
        // Already cancelled, don't update status
        return;
      }

      const errorMessage = error instanceof Error ? error.message : _('Unknown error');
      const currentStore = useTransferStore.getState();
      const currentTransfer = currentStore.transfers[transfer.id];

      // Quota exhaustion is permanent for this account state; retrying
      // burns three backoff rounds per book for the same 403.
      // A file that can't be imported is the same after another download.
      if (
        !(error instanceof ImportError) &&
        currentTransfer &&
        currentTransfer.retryCount < currentTransfer.maxRetries
      ) {
        // Schedule retry with exponential backoff
        const delay = RETRY_DELAY_BASE_MS * Math.pow(2, currentTransfer.retryCount);
        currentStore.incrementRetryCount(transfer.id);
        currentStore.setTransferStatus(
          transfer.id,
          'pending',
          `Retry ${currentTransfer.retryCount + 1}/${currentTransfer.maxRetries}`,
        );

        // The queue passes over it until then: it runs again after every transfer.
        this.waitingRetries.set(
          transfer.id,
          setTimeout(() => {
            this.waitingRetries.delete(transfer.id);
            this.processQueue();
          }, delay),
        );
      } else {
        // Background work fails quietly. The success path has always honoured
        // `isBackground`; the failure path did not, so a broken replica sync
        // fired one toast per file (issue #5675 — sixteen "Failed to download
        // file" toasts for sixteen fonts). The failure is still recorded on
        // the transfer, which is what the Transfer Queue panel reads.
        if (!transfer.isBackground) {
          if (errorMessage.includes('Not authenticated')) {
            eventDispatcher.dispatch('toast', {
              type: 'error',
              message: _('Please log in to continue'),
            });
          } else {
            const errorMessages = getTransferMessages(transfer, _).failure;

            eventDispatcher.dispatch('toast', {
              type: 'error',
              message: errorMessages[transfer.type],
            });
          }
        }

        useTransferStore.getState().setTransferStatus(transfer.id, 'failed', errorMessage);
        this.recordBookFile(transfer, errorMessage);
      }
    } finally {
      // Drop any pending throttled progress + its trailing timer (a
      // failed/aborted transfer's stale progress must not fire after teardown).
      progressThrottle.cancel();
      this.abortControllers.delete(transfer.id);

      const currentStore = useTransferStore.getState();
      currentStore.setActiveCount(Math.max(0, currentStore.getActiveTransfers().length));
      this.persistQueue();

      // Continue processing
      setTimeout(() => this.processQueue(), 100);
    }
  }

  /** A book entry in the data flow log is a file that moved, never its metadata. */
  private recordBookFile(transfer: TransferItem, error?: string): void {
    if (transfer.kind !== 'book' || transfer.type === 'delete') return;
    const { bookHash, bookTitle } = transfer;
    if (isShelfEntryHash(bookHash)) {
      recordFlow({ connector: 'opds', direction: 'pull', kind: 'books', bookTitle, error });
      return;
    }
    const book = this.getLibrary!().find((b) => b.hash === transfer.bookHash);
    if (book?.format === 'ABS') {
      recordFlow({ connector: 'audiobookshelf', direction: 'pull', kind: 'books', bookTitle, error });
    }
  }

  private async executeBookTransfer(
    transfer: TransferItem,
    progressHandler: (p: ProgressPayload) => void,
    abortController: AbortController,
  ): Promise<void> {
    const _ = this._!;
    if (isShelfEntryHash(transfer.bookHash)) {
      const { downloadShelfEntry } = await import('@/services/opds/shelfDownload');
      const { signal } = abortController;
      const { bookHash } = transfer;
      if (!(await downloadShelfEntry(this.appService!, bookHash, progressHandler, signal))) {
        throw new Error(_('Book not found in library'));
      }
      return;
    }
    const library = this.getLibrary!();
    const book = library.find((b) => b.hash === transfer.bookHash);

    if (!book) {
      throw new Error(_('Book not found in library'));
    }
    const before = { ...book };

    if (transfer.type === 'download') {
      if (book.deletedAt) {
        this.cancelTransfer(transfer.id);
        return;
      }
      // As for an upload below, a copy keeps the download's stamps off a delete
      // made on the library entry meanwhile.
      const downloaded = { ...book };
      const purgesBefore = getPurgeCount(book.hash);
      let failure: unknown;
      try {
        await this.downloadBookFile(transfer, downloaded, progressHandler, abortController.signal);
      } catch (error) {
        failure = error;
      }
      const current = this.getLibrary!().find((b) => b.hash === book.hash);
      if (await discardDeletedDownload(this.appService!, before, current, purgesBefore)) {
        this.cancelTransfer(transfer.id);
        return;
      }
      if (failure) throw failure;
      await this.saveTransferFields(before, downloaded, [
        'downloadedAt',
        'coverDownloadedAt',
        'absDownloadedAt',
      ]);
      return;
    }

    throw new Error(_('Unsupported transfer type'));
  }

  private async downloadBookFile(
    transfer: TransferItem,
    book: Book,
    progressHandler: (p: ProgressPayload) => void,
    signal: AbortSignal,
  ): Promise<void> {
    if (book.format === 'ABS') {
      const { downloadAbsForOffline } = await import('@/services/audiobookshelf/offline');
      await downloadAbsForOffline(this.appService!, book, progressHandler, signal);
      if (signal.aborted) throw new Error('Download cancelled');
      book.absDownloadedAt = Date.now();
      return;
    }

    throw new Error(this._!('This book is not available for remote download'));
  }

  // The library entry may have changed while the transfer ran, e.g. by a page
  // turn or a delete: save only what the transfer set, on top of the current
  // entry, and leave a field alone if something else changed it (#9146, #9229).
  private async saveTransferFields(
    before: Book,
    after: Book,
    fields: (keyof Book)[],
  ): Promise<void> {
    const current = this.getLibrary!().find((b) => b.hash === after.hash) ?? after;
    const changes = Object.fromEntries(
      fields.filter((f) => current[f] === before[f]).map((f) => [f, after[f]]),
    );
    const updatedAt = Math.max(current.updatedAt, after.updatedAt);
    await this.updateBook!({ ...current, ...changes, updatedAt });
  }

  private async loadPersistedQueue(): Promise<void> {
    try {
      if (typeof localStorage === 'undefined') return;

      const stored = localStorage.getItem(TRANSFER_QUEUE_KEY);
      if (!stored) return;

      const data: PersistedQueueData = JSON.parse(stored);
      const store = useTransferStore.getState();
      // Drop legacy cloud uploads/downloads, deletes, replica jobs and provider
      // file transfers. Only OPDS downloads and Audiobookshelf offline media
      // downloads are still executable by the Android app.
      const validTransfers = Object.fromEntries(
        Object.entries(data.transfers).filter(([, transfer]) => {
          if (transfer.kind !== 'book' || transfer.type !== 'download') return false;
          if (isShelfEntryHash(transfer.bookHash)) return true;
          const book = this.getLibrary?.().find((entry) => entry.hash === transfer.bookHash);
          return !!book && isAbsOfflineCapable(book);
        }),
      );

      const current = store.transfers;
      store.restoreTransfers(validTransfers, data.isQueuePaused);
      useTransferStore.setState((state) => ({ transfers: { ...state.transfers, ...current } }));
    } catch (error) {
      console.error('Failed to load transfer queue:', error);
    }
  }

  private persistQueue(): void {
    try {
      if (typeof localStorage === 'undefined') return;

      const store = useTransferStore.getState();

      // Persist all transfers including completed (for history)
      const data: PersistedQueueData = {
        schemaVersion: QUEUE_SCHEMA_VERSION,
        transfers: store.transfers,
        isQueuePaused: store.isQueuePaused,
      };

      localStorage.setItem(TRANSFER_QUEUE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error('Failed to persist transfer queue:', error);
    }
  }
}

export const transferManager = TransferManager.getInstance();
