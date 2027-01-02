import { useABSSync } from '@/hooks/useABSSync';
import { useOPDSShelves } from '@/hooks/useOPDSShelves';
import { useOPDSSubscriptions } from '@/hooks/useOPDSSubscriptions';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';

/**
 * Refresh local catalog sources. Account and third-party sync are not part of
 * this build; OPDS and Audiobookshelf remain available as user-configured
 * content sources.
 */
export function useLibraryRefresh(scroller: HTMLDivElement | null) {
  const { checkOPDSSubscriptions } = useOPDSSubscriptions();
  const refreshOPDSShelves = useOPDSShelves();
  const { checkABSServers } = useABSSync();

  const refresh = async () => {
    await checkOPDSSubscriptions(true);
    await refreshOPDSShelves();
    await checkABSServers();
  };

  usePullToRefresh(scroller, refresh, refresh);
}
