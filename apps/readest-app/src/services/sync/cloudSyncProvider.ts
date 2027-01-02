import type { SystemSettings } from '@/types/settings';

/**
 * Readest Cloud sync is not included in this Android-focused build.
 * Keep the two capability checks used by transfer and book-data services,
 * but never enable a remote destination.
 */
export const isReadestCloudEnabled = (
  _settings: SystemSettings | null | undefined,
): boolean => false;

export const isReadestCloudStorageActive = (
  _settings: SystemSettings | null | undefined,
): boolean => false;
