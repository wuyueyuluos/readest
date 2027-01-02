import { useABSSync } from '@/hooks/useABSSync';
import { useOPDSShelves } from '@/hooks/useOPDSShelves';
import { useOPDSSubscriptions } from '@/hooks/useOPDSSubscriptions';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';

export function useLibraryRefresh(
  scroller: HTMLDivElement | null,
  pullLibrary: (fullRefresh?: boolean, verbose?: boolean) => Promise<void>,
) {
  const { checkOPDSSubscriptions } = useOPDSSubscriptions();
  const refreshOPDSShelves = useOPDSShelves();
  const { checkABSServers } = useABSSync();

  const refresh = async (fullRefresh: boolean) => {
    await pullLibrary(fullRefresh, true);
    await checkOPDSSubscriptions(true);
    await refreshOPDSShelves();
    await checkABSServers();
  };

  usePullToRefresh(
    scroller,
    () => refresh(false),
    () => refresh(true),
  );
}
