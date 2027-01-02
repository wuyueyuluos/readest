import { useCallback, type Dispatch, type SetStateAction } from 'react';
import { Book } from '@/types/book';
import { useEnv } from '@/context/EnvContext';
import { useLibraryStore } from '@/store/libraryStore';
import { isFeedBook } from '@/services/rss/feedBookUrl';
import { isAbsEbook } from '@/utils/audiobook';
import { eventDispatcher } from '@/utils/event';
import { useTranslation } from '@/hooks/useTranslation';

interface UseMakeBookAvailableOptions {
  setLoading: Dispatch<SetStateAction<boolean>>;
}

/**
 * Verify that a book's file is already available on this device.
 * Remote book mirrors and account cloud storage are intentionally not used.
 */
export const useMakeBookAvailable = ({ setLoading }: UseMakeBookAvailableOptions) => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const updateBook = useLibraryStore((state) => state.updateBook);

  return useCallback(
    async (book: Book) => {
      if (isAbsEbook(book) || isFeedBook(book)) return true;
      const loadingTimeout = setTimeout(() => setLoading(true), 200);
      try {
        const available = appService ? await appService.isBookAvailable(book) : true;
        if (!available) {
          eventDispatcher.dispatch('toast', {
            type: 'warning',
            message: _('Book file is not available on this device'),
            timeout: 2500,
          });
          return false;
        }
        if (!book.downloadedAt || !book.coverDownloadedAt) {
          const now = Date.now();
          book.downloadedAt = book.downloadedAt || now;
          book.coverDownloadedAt = book.coverDownloadedAt || now;
          await updateBook(envConfig, book);
        }
        return true;
      } finally {
        clearTimeout(loadingTimeout);
        setLoading(false);
      }
    },
    [appService, envConfig, setLoading, updateBook, _],
  );
};
