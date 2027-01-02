import { create } from 'zustand';
import type { EnvConfigType } from '@/services/environment';
import type { ABSServer } from '@/types/audiobookshelf';
import type { Book } from '@/types/book';
import { parseAbsFilePath } from '@/utils/audiobook';
import { useSettingsStore } from './settingsStore';

interface ABSServerStoreState {
  servers: ABSServer[];
  loading: boolean;
  getAvailableServers(): ABSServer[];
  getServer(id: string): ABSServer | undefined;
  addServer(server: Omit<ABSServer, 'id' | 'contentId'> & { id?: string; contentId?: string }): ABSServer;
  updateServer(id: string, patch: Partial<ABSServer>): ABSServer | undefined;
  removeServer(id: string): boolean;
  loadABSServers(envConfig: EnvConfigType): Promise<void>;
  saveABSServers(envConfig: EnvConfigType): Promise<void>;
}

export const useABSServerStore = create<ABSServerStoreState>((set, get) => ({
  servers: [],
  loading: false,
  getAvailableServers: () => get().servers.filter((s) => !s.deletedAt),
  getServer: (id) => get().servers.find((s) => s.id === id),
  addServer: (input) => {
    const server: ABSServer = {
      ...input,
      id: input.id ?? crypto.randomUUID(),
      allowSelfSignedCert: input.allowSelfSignedCert ?? true,
    };
    set((state) => {
      const idx = state.servers.findIndex((s) => s.id === server.id);
      return {
        servers:
          idx >= 0
            ? state.servers.map((s, i) => (i === idx ? server : s))
            : [...state.servers, server],
      };
    });
    return server;
  },
  updateServer: (id, patch) => {
    let updated: ABSServer | undefined;
    set((state) => {
      const idx = state.servers.findIndex((s) => s.id === id);
      if (idx < 0) return state;
      updated = { ...state.servers[idx]!, ...patch, id };
      return { servers: state.servers.map((s, i) => (i === idx ? updated! : s)) };
    });
    return updated;
  },
  removeServer: (id) => {
    const exists = get().servers.some((s) => s.id === id);
    if (!exists) return false;
    set((state) => ({ servers: state.servers.filter((s) => s.id !== id) }));
    return true;
  },
  loadABSServers: async () => {
    const { settings } = useSettingsStore.getState();
    set({ servers: settings?.absServers ?? [] });
  },
  saveABSServers: async (envConfig) => {
    const { settings, setSettings, saveSettings } = useSettingsStore.getState();
    settings.absServers = get().servers;
    setSettings(settings);
    await saveSettings(envConfig, settings);
  },
}));

export const findABSServerById = (id: string): ABSServer | undefined => {
  if (!id) return undefined;
  return (
    useABSServerStore.getState().getServer(id) ??
    useSettingsStore.getState().settings?.absServers?.find((s) => s.id === id && !s.deletedAt)
  );
};

export const isAbsBookOrphaned = (book: Book): boolean => {
  const parsed = parseAbsFilePath(book.filePath);
  if (!parsed) return false;
  return !findABSServerById(parsed.serverId);
};
