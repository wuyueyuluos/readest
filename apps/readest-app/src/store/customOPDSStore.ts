import { create } from 'zustand';
import type { EnvConfigType } from '@/services/environment';
import type { OPDSCatalog } from '@/types/opds';
import { isSameOrigin } from '@/app/opds/utils/opdsAuth';
import { useSettingsStore } from './settingsStore';

/**
 * Display order for the catalog list. Entries the user has dragged carry an
 * explicit sortOrder; everything else falls back to newest-first addedAt.
 */
const compareForDisplay = (a: OPDSCatalog, b: OPDSCatalog): number => {
  const ao = a.sortOrder;
  const bo = b.sortOrder;
  if (ao === undefined && bo === undefined) return (b.addedAt || 0) - (a.addedAt || 0);
  if (ao === undefined) return -1;
  if (bo === undefined) return 1;
  return ao - bo;
};

interface OPDSStoreState {
  catalogs: OPDSCatalog[];
  loading: boolean;
  getAvailableCatalogs(): OPDSCatalog[];
  getCatalog(id: string): OPDSCatalog | undefined;
  findByUrl(url: string): OPDSCatalog | undefined;
  addCatalog(catalog: Omit<OPDSCatalog, 'id' | 'contentId'> & { id?: string }): OPDSCatalog;
  updateCatalog(id: string, patch: Partial<OPDSCatalog>): OPDSCatalog | undefined;
  removeCatalog(id: string): boolean;
  reorderCatalogs(orderedIds: string[]): void;
  loadCustomOPDSCatalogs(envConfig: EnvConfigType): Promise<void>;
  saveCustomOPDSCatalogs(envConfig: EnvConfigType): Promise<void>;
}

export const useCustomOPDSStore = create<OPDSStoreState>((set, get) => ({
  catalogs: [],
  loading: false,
  getAvailableCatalogs: () => get().catalogs.filter((c) => !c.deletedAt).sort(compareForDisplay),
  getCatalog: (id) => get().catalogs.find((c) => c.id === id),
  findByUrl: (url) => {
    const normalized = url.trim().toLowerCase();
    return get().catalogs.find((c) => c.url.trim().toLowerCase() === normalized);
  },
  addCatalog: (input) => {
    const existing = get().catalogs.find((c) => c.id === input.id) ?? get().findByUrl(input.url);
    const catalog: OPDSCatalog = {
      ...input,
      id: input.id ?? crypto.randomUUID(),
      accessToken: input.accessToken ?? existing?.accessToken,
      allowSelfSignedCert: input.allowSelfSignedCert ?? true,
      autoDownload: input.autoDownload ?? false,
      showNew: input.showNew ?? false,
      redownloadUpdated: input.redownloadUpdated ?? false,
      addedAt: input.addedAt ?? existing?.addedAt ?? Date.now(),
      deletedAt: undefined,
    };
    set((state) => {
      const idx = state.catalogs.findIndex((c) => c.id === catalog.id);
      return {
        catalogs:
          idx >= 0
            ? state.catalogs.map((c, i) => (i === idx ? catalog : c))
            : [...state.catalogs, catalog],
      };
    });
    return catalog;
  },
  updateCatalog: (id, patch) => {
    let updated: OPDSCatalog | undefined;
    set((state) => {
      const idx = state.catalogs.findIndex((c) => c.id === id);
      if (idx < 0) return state;
      const old = state.catalogs[idx]!;
      updated = { ...old, ...patch };
      if (patch.url && patch.url !== old.url && !isSameOrigin(patch.url, old.url)) {
        updated.accessToken = undefined;
      }
      return { catalogs: state.catalogs.map((c, i) => (i === idx ? updated! : c)) };
    });
    return updated;
  },
  removeCatalog: (id) => {
    if (!get().catalogs.some((c) => c.id === id)) return false;
    set((state) => ({ catalogs: state.catalogs.filter((c) => c.id !== id) }));
    return true;
  },
  reorderCatalogs: (orderedIds) => {
    const visible = get().catalogs;
    const byId = new Map(visible.map((c) => [c.id, c]));
    const leading = orderedIds.map((id) => byId.get(id)).filter((c): c is OPDSCatalog => !!c);
    const leadingIds = new Set(leading.map((c) => c.id));
    const trailing = visible.filter((c) => !leadingIds.has(c.id)).sort(compareForDisplay);
    const nextOrder = new Map([...leading, ...trailing].map((c, i) => [c.id, i]));
    set((state) => ({
      catalogs: state.catalogs.map((c) => {
        const order = nextOrder.get(c.id);
        return order === undefined ? c : { ...c, sortOrder: order };
      }),
    }));
  },
  loadCustomOPDSCatalogs: async () => {
    try {
      const persisted = (useSettingsStore.getState().settings?.opdsCatalogs ?? []).filter((c) => !c.deletedAt);
      const baseTime = Date.now();
      set({
        catalogs: persisted.map((catalog, index) => ({
          ...catalog,
          addedAt: catalog.addedAt ?? baseTime - index,
        })),
      });
    } catch (error) {
      console.error('Failed to load OPDS catalogs:', error);
    }
  },
  saveCustomOPDSCatalogs: async (envConfig) => {
    try {
      const { settings, setSettings, saveSettings } = useSettingsStore.getState();
      settings.opdsCatalogs = get().catalogs;
      setSettings(settings);
      await saveSettings(envConfig, settings);
    } catch (error) {
      console.error('Failed to save OPDS catalogs:', error);
      throw error;
    }
  },
}));
