// @vitest-environment happy-dom
import { describe, expect, test, vi } from 'vitest';
import type { SystemSettings } from '@/types/settings';
import { DEFAULT_SYSTEM_SETTINGS } from '@/services/constants';

vi.mock('@tauri-apps/api/event', () => ({
  emit: vi.fn().mockResolvedValue(undefined),
  listen: vi.fn(),
}));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: vi.fn(() => ({ label: 'main' })),
}));
vi.mock('@/services/environment', () => ({
  isTauriAppPlatform: vi.fn(() => true),
  isWebAppPlatform: vi.fn(() => false),
}));

import { emit } from '@tauri-apps/api/event';
import { broadcastGlobalSettings, mergeSyncedGlobalSettings, SETTINGS_SYNC_EVENT } from '@/utils/settingsSync';

describe('local cross-window settings sync', () => {
  test('adopts saved global settings while retaining window-local values', () => {
    const local = {
      ...DEFAULT_SYSTEM_SETTINGS,
      lastOpenBooks: ['local-book'],
      screenBrightness: 0.7,
      alwaysOnTop: true,
    } as unknown as SystemSettings;
    const fromDisk = {
      ...DEFAULT_SYSTEM_SETTINGS,
      lastOpenBooks: ['other-book'],
      screenBrightness: 0.2,
      alwaysOnTop: false,
      globalViewSettings: { ...DEFAULT_SYSTEM_SETTINGS.globalViewSettings, fontSize: 21 },
    } as unknown as SystemSettings;

    const merged = mergeSyncedGlobalSettings(local, fromDisk);
    expect(merged.lastOpenBooks).toEqual(['local-book']);
    expect(merged.screenBrightness).toBe(0.7);
    expect(merged.alwaysOnTop).toBe(true);
    expect(merged.globalViewSettings.fontSize).toBe(21);
  });

  test('broadcasts only a window notification, not settings or credentials', async () => {
    await broadcastGlobalSettings(DEFAULT_SYSTEM_SETTINGS);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith(SETTINGS_SYNC_EVENT, { sourceLabel: 'main' });
  });
});
