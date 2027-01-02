import { useCallback } from 'react';

/**
 * Cloud and third-party library synchronization are not part of this build.
 * Keep the hook's public shape so existing library surfaces can continue to
 * call it without starting network transfers or mutating the local bookshelf.
 * Local book persistence is handled by the library store and AppService.
 */
export const useBooksSync = () => {
  const pullLibrary = useCallback(
    async (_fullRefresh = false, _verbose = false): Promise<void> => {},
    [],
  );
  const pushLibrary = useCallback(async (): Promise<void> => {}, []);

  return { pullLibrary, pushLibrary };
};
