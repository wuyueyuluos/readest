/**
 * Readest account replica synchronization is disabled in this build.
 * Replica-backed preferences and metadata remain local; this hook intentionally
 * performs no network requests or remote mutations.
 */
export interface UseReplicaPullOpts {
  kinds: readonly string[];
  delayMs?: number;
}

export type ReplicaKind =
  | 'dictionary'
  | 'font'
  | 'texture'
  | 'opds_catalog'
  | 'abs_server'
  | 'custom_translator'
  | 'translation_prompt'
  | 'custom_tts'
  | 'settings'
  | 'bookshelf';

export const useReplicaPull = (_opts: UseReplicaPullOpts): void => {};
