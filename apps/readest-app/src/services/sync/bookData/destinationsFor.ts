import { useLibraryStore } from '@/store/libraryStore';
import { useSettingsStore } from '@/store/settingsStore';
import { isReadestCloudEnabled } from '@/services/sync/cloudSyncProvider';
import { isSyncCategoryEnabled } from '@/services/sync/syncCategories';
import { getUserID } from '@/utils/access';
import type { AppService } from '@/types/system';
import { createReadestCloudDestination } from './cloudDestination';
import type { BookDataDestination } from './types';

/**
 * Return the Readest Cloud destination only when the account cloud channel is
 * enabled. Third-party file-sync destinations are not supported in this build.
 */
export const getBookDataDestinations = async (
  appService: AppService,
  bookHash: string,
  forFeed = false,
): Promise<BookDataDestination[]> => {
  if (
    !isSyncCategoryEnabled('book_data') ||
    !isReadestCloudEnabled(useSettingsStore.getState().settings)
  ) {
    return [];
  }
  const book = useLibraryStore.getState().getBookByHash(bookHash);
  if (!isSyncCategoryEnabled('book') || (!book?.uploadedAt && !forFeed) || !(await getUserID())) {
    return [];
  }
  return [createReadestCloudDestination(appService, forFeed)];
};

/** Whether a Readest Cloud destination exists for this book on this device. */
export const hasBookDataDestination = (bookHash: string): boolean => {
  if (
    !isSyncCategoryEnabled('book_data') ||
    !isReadestCloudEnabled(useSettingsStore.getState().settings)
  ) {
    return false;
  }
  const book = useLibraryStore.getState().getBookByHash(bookHash);
  const user = JSON.parse(localStorage.getItem('user') || '{}') as { id?: string };
  return isSyncCategoryEnabled('book') && !!book?.uploadedAt && !!user.id;
};
