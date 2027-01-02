// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  opds: vi.fn(async (_verbose?: boolean) => {}),
  abs: vi.fn(async () => {}),
  pull: vi.fn(async (_full?: boolean, _verbose?: boolean) => {}),
  shelves: vi.fn(async () => {}),
  stages: [] as (() => Promise<void>)[],
}));

vi.mock('@/hooks/useOPDSSubscriptions', () => ({
  useOPDSSubscriptions: () => ({ checkOPDSSubscriptions: h.opds }),
}));
vi.mock('@/hooks/useOPDSShelves', () => ({ useOPDSShelves: () => h.shelves }));
vi.mock('@/hooks/useABSSync', () => ({ useABSSync: () => ({ checkABSServers: h.abs }) }));
vi.mock('@/hooks/usePullToRefresh', () => ({
  usePullToRefresh: (_scroller: unknown, ...stages: (() => Promise<void>)[]) => {
    h.stages = stages;
  },
}));

import { useLibraryRefresh } from '@/app/library/hooks/useLibraryRefresh';

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => cleanup());

describe('local library refresh', () => {
  it.each([false, true])('refreshes local library and retained content sources (full=%s)', async (full) => {
    renderHook(() => useLibraryRefresh(null, h.pull));
    await act(() => h.stages[full ? 1 : 0]!());

    expect(h.pull).toHaveBeenCalledWith(full, true);
    expect(h.opds).toHaveBeenCalledWith(true);
    expect(h.shelves).toHaveBeenCalledOnce();
    expect(h.abs).toHaveBeenCalledOnce();
  });
});
