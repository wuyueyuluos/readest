import { mergeBookshelfStates } from '@/services/bookshelves/state';
import { emit, listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { isTauriAppPlatform, isWebAppPlatform } from '@/services/environment';
import type { SystemSettings } from '@/types/settings';

/**
 * Cross-window settings adoption. Each window re-reads the shared settings
 * file after another window saves, while retaining state that belongs only
 * to the receiving window.
 */
export const SETTINGS_SYNC_EVENT = 'global-settings-window-sync';

let tabChannel: BroadcastChannel | undefined;
const getTabChannel = () => {
  if (!isWebAppPlatform() || typeof BroadcastChannel === 'undefined') return undefined;
  tabChannel ??= new BroadcastChannel(SETTINGS_SYNC_EVENT);
  return tabChannel;
};

export interface SettingsSyncPayload {
  sourceLabel?: string;
}

const WINDOW_LOCAL_FIELDS = [
  'lastOpenBooks',
  'screenBrightness',
  'alwaysOnTop',
] as const satisfies readonly (keyof SystemSettings)[];

const keepLocal = <T extends object>(fromDisk: T, local: T, fields: readonly (keyof T)[]): T => {
  const kept = { ...fromDisk };
  for (const field of fields) kept[field] = local[field];
  return kept;
};

export const mergeSyncedGlobalSettings = (
  local: SystemSettings,
  fromDisk: SystemSettings,
): SystemSettings => {
  const merged = keepLocal(fromDisk, local, WINDOW_LOCAL_FIELDS);
  merged.bookshelves = mergeBookshelfStates(local.bookshelves, fromDisk.bookshelves);
  const unchanged = (Object.keys(merged) as (keyof SystemSettings)[]).filter(
    (key) => JSON.stringify(merged[key]) === JSON.stringify(local[key]),
  );
  return keepLocal(merged, local, unchanged);
};

/** Tell other windows that this window saved settings. */
export const broadcastGlobalSettings = async (_settings: SystemSettings): Promise<void> => {
  const isTauri = isTauriAppPlatform();
  const tabs = isTauri ? undefined : getTabChannel();
  if (!isTauri && !tabs) return;
  try {
    const payload: SettingsSyncPayload = {
      sourceLabel: isTauri ? getCurrentWindow().label : undefined,
    };
    if (tabs) tabs.postMessage(payload);
    else await emit(SETTINGS_SYNC_EVENT, payload);
  } catch (err) {
    console.warn('Failed to broadcast settings to other windows', err);
  }
};

export const subscribeSettingsSync = async (
  onReceive: (payload: SettingsSyncPayload) => void,
): Promise<UnlistenFn> => {
  if (!isTauriAppPlatform()) {
    const tabs = getTabChannel();
    const onMessage = ({ data }: MessageEvent<SettingsSyncPayload>) => onReceive(data);
    tabs?.addEventListener('message', onMessage);
    return () => tabs?.removeEventListener('message', onMessage);
  }
  const currentLabel = getCurrentWindow().label;
  return listen<SettingsSyncPayload>(SETTINGS_SYNC_EVENT, ({ payload }) => {
    if (!payload || payload.sourceLabel === currentLabel) return;
    onReceive(payload);
  });
};
