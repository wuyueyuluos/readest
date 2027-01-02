import type { SystemSettings } from '@/types/settings';

/**
 * Third-party and Readest Cloud sync providers are not enabled in this build.
 * Keep the local capability guard used by legacy cloud-transfer call sites;
 * it always denies remote book transfers.
 */
export const isReadestCloudStorageActive = (
  _settings: SystemSettings | null | undefined,
): boolean => false;
