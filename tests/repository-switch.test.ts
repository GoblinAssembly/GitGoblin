import { expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { useWorkbench } from '../app/composables/useWorkbench';
import { demoSnapshot } from '../app/lib/demo';
import { desktop, git, invoke } from '../app/lib/native';

vi.mock('vue', async (original) => ({ ...await original<typeof import('vue')>(), onMounted: vi.fn(), onUnmounted: vi.fn() }));
vi.mock('../app/lib/native', () => ({ desktop: vi.fn(() => true), git: vi.fn(), invoke: vi.fn(async () => []) }));

it('restores each worktree’s local review against its fresh file list', async () => {
  const main = { ...demoSnapshot, root: 'D:/project', files: [
    { path: 'first.txt', index: ' ', worktree: 'M', conflict: false },
    { path: 'shared.txt', index: 'M', worktree: ' ', conflict: false },
  ] };
  const linked = { ...main, root: 'D:/linked', files: [
    { path: 'shared.txt', index: ' ', worktree: 'M', conflict: false },
  ] };
  vi.mocked(git).mockImplementation(async request => {
    if (request.action === 'snapshot') return structuredClone(request.repo === main.root ? main : linked);
    if (request.action === 'diff') return { text: request.path, fingerprint: request.repo };
    return [];
  });
  const scope = effectScope();
  const w = scope.run(() => useWorkbench())!;
  try {
    await w.openRepo(main.root);
    w.mode.value = 'staged';
    w.selected.value = 'shared.txt';
    await nextTick();
    w.compareBranch('main');
    await nextTick();
    await w.openRepo(linked.root);
    expect([w.mode.value, w.selected.value]).toEqual(['working', 'shared.txt']);
    await w.openRepo(main.root);
    expect([w.mode.value, w.selected.value]).toEqual(['staged', 'shared.txt']);
    await w.openRepo(linked.root);
    main.files.pop();
    await w.openRepo(main.root);
    expect([w.mode.value, w.selected.value]).toEqual(['working', 'first.txt']);
  } finally { scope.stop(); }
});

it('opens all commits and selects a branch tip beyond the first history page', async () => {
  const commits = Array.from({ length: 520 }, (_, i) => ({
    id: String(i).padStart(40, 'a'), parents: '', refs: '', author: 'Test', date: '', subject: `Commit ${i}`,
  }));
  const tip = commits[518]!;
  vi.mocked(git).mockClear().mockImplementation(async request => {
    if (request.action === 'history') {
      const start = request.offset ?? 0;
      return commits.slice(start, start + (request.limit ?? 500));
    }
    if (request.action === 'commit-diff') return 'tip diff';
    throw new Error(`Unexpected Git action: ${request.action}`);
  });
  const scope = effectScope();
  const workbench = scope.run(() => useWorkbench())!;
  try {
    workbench.repo.value = 'D:/project';
    workbench.historyBranch.value = { name: 'refs/heads/other', mode: 'only' };
    workbench.search.value = 'other';
    await workbench.showBranchTip(tip.id);

    expect(workbench.view.value).toBe('history');
    expect(workbench.historyBranch.value).toBeUndefined();
    expect(workbench.search.value).toBe('');
    expect(workbench.commits.value).toEqual(commits);
    expect(workbench.selectedCommit.value?.id).toBe(tip.id);
    expect(vi.mocked(git).mock.calls.map(([request]) => [request.action, request.offset, request.target, request.text])).toEqual([
      ['history', 0, undefined, ''],
      ['history', 500, undefined, ''],
      ['commit-diff', undefined, tip.id, undefined],
    ]);
    await vi.waitFor(() => expect(workbench.historyDiff.value).toBe('tip diff'));
  } finally { scope.stop(); }
});

it('unblocks a loaded repository while recent-history persistence is still pending', async () => {
  let finish!: () => void;
  vi.mocked(invoke).mockImplementation(async command => command === 'repositories_save'
    ? new Promise<void>(resolve => { finish = resolve; }) : []);
  vi.mocked(git).mockImplementation(async request => request.action === 'snapshot'
    ? { ...demoSnapshot, root: 'D:/ready', files: [] } : []);
  const scope = effectScope();
  const w = scope.run(() => useWorkbench())!;
  const opening = w.openRepo('D:/ready');
  for (let i = 0; i < 20; i++) await Promise.resolve();
  const busyBeforeSave = w.busy.value;
  finish();
  await opening;
  expect(w.repo.value).toBe('D:/ready');
  expect(busyBeforeSave).toBe(false);
  vi.mocked(invoke).mockResolvedValue([]);
  scope.stop();
});

it('removes only the saved recent and favorite links while keeping the current workspace open', async () => {
  vi.mocked(invoke).mockClear();
  vi.mocked(git).mockClear();
  const scope = effectScope();
  const workbench = scope.run(() => useWorkbench())!;
  workbench.repo.value = demoSnapshot.root;
  workbench.snapshot.value = structuredClone(demoSnapshot);
  workbench.recent.value = [demoSnapshot.root, 'D:/keep'];
  workbench.favorites.value = [demoSnapshot.root, 'D:/favorite'];

  await workbench.removeRepository(demoSnapshot.root.toUpperCase().replaceAll('/', '\\') + '\\');

  expect(workbench.recent.value).toEqual(['D:/keep']);
  expect(workbench.favorites.value).toEqual(['D:/favorite']);
  expect(workbench.repo.value).toBe(demoSnapshot.root);
  expect(workbench.snapshot.value?.root).toBe(demoSnapshot.root);
  expect(vi.mocked(invoke).mock.calls).toEqual([
    ['favorites_save', { repositories: ['D:/favorite'] }],
    ['repositories_save', { repositories: ['D:/keep'] }],
  ]);
  expect(git).not.toHaveBeenCalled();
  expect(workbench.busy.value).toBe(false);
  scope.stop();
});

it('keeps the entry and reports the error when saving repository history fails', async () => {
  vi.mocked(invoke).mockImplementation(async command => {
    if (command === 'repositories_save') throw new Error('Disk full');
    return [];
  });
  const scope = effectScope();
  const workbench = scope.run(() => useWorkbench())!;
  workbench.recent.value = ['D:/keep'];
  await workbench.removeRepository('D:/keep');
  expect(workbench.recent.value).toEqual(['D:/keep']);
  expect(workbench.error.value).toContain('Disk full');
  expect(workbench.busy.value).toBe(false);
  expect(workbench.favoriteSaving.value).toBe(false);
  vi.mocked(invoke).mockResolvedValue([]);
  scope.stop();
});

it('persists removal in browser preferences too', async () => {
  vi.mocked(desktop).mockReturnValue(false);
  const setItem = vi.fn();
  vi.stubGlobal('localStorage', { setItem });
  const scope = effectScope();
  const workbench = scope.run(() => useWorkbench())!;
  workbench.recent.value = ['D:/remove', 'D:/keep'];
  workbench.favorites.value = ['D:/remove'];
  await workbench.removeRepository('D:/remove');
  expect(setItem.mock.calls).toEqual([
    ['gitgoblin.favorites', '[]'],
    ['gitgoblin.repositories', '["D:/keep"]'],
  ]);
  vi.mocked(desktop).mockReturnValue(true);
  vi.unstubAllGlobals();
  scope.stop();
});

it('keeps the current workspace visible and blocks mutations until the next snapshot is ready', async () => {
  let resolve!: (value: typeof demoSnapshot) => void;
  const next = { ...demoSnapshot, root: 'D:/next', files: [] };
  vi.mocked(git).mockImplementation(async request => request.action === 'snapshot' ? new Promise(done => { resolve = done; }) : []);
  const scope = effectScope();
  const workbench = scope.run(() => useWorkbench())!;
  workbench.repo.value = demoSnapshot.root;
  workbench.snapshot.value = structuredClone(demoSnapshot);
  const switching = workbench.openRepo(next.root);
  expect(workbench.snapshot.value?.root).toBe(demoSnapshot.root);
  expect(workbench.repo.value).toBe(demoSnapshot.root);
  expect(workbench.busy.value).toBe(true);
  await expect(workbench.mutate('stage')).rejects.toThrow('Wait');
  resolve(next);
  await switching;
  expect(workbench.snapshot.value?.root).toBe(next.root);
  expect(workbench.repo.value).toBe(next.root);
  expect(workbench.busy.value).toBe(false);
  scope.stop();
});

it('keeps the previous repository open if the new repository cannot load', async () => {
  vi.mocked(git).mockRejectedValue(new Error('Repository unavailable'));
  const scope = effectScope();
  const workbench = scope.run(() => useWorkbench())!;
  workbench.repo.value = demoSnapshot.root;
  workbench.snapshot.value = structuredClone(demoSnapshot);
  await workbench.openRepo('D:/missing');
  expect(workbench.repo.value).toBe(demoSnapshot.root);
  expect(workbench.snapshot.value?.root).toBe(demoSnapshot.root);
  expect(workbench.error.value).toContain('Repository unavailable');
  expect(workbench.busy.value).toBe(false);
  scope.stop();
});

it('opens changes without waiting for slow commit history', async () => {
  let finishHistory!: (value: never[]) => void;
  vi.mocked(git).mockImplementation(async request => request.action === 'snapshot'
    ? { ...demoSnapshot, root: 'D:/fast', files: [] }
    : new Promise(done => { finishHistory = done; }));
  const scope = effectScope();
  const workbench = scope.run(() => useWorkbench())!;
  let opened = false;
  const opening = workbench.openRepo('D:/fast').then(() => { opened = true; });
  for (let i = 0; i < 20; i++) await Promise.resolve();
  expect(workbench.repo.value).toBe('D:/fast');
  const completedBeforeHistory = opened;
  finishHistory([]);
  await opening;
  expect(completedBeforeHistory).toBe(true);
  scope.stop();
});

it('lets the latest repository switch win when snapshots finish out of order', async () => {
  const pending = new Map<string, (value: typeof demoSnapshot) => void>();
  vi.mocked(git).mockImplementation(async request => request.action === 'snapshot'
    ? new Promise(done => { pending.set(request.repo, done); }) : []);
  const scope = effectScope();
  const workbench = scope.run(() => useWorkbench())!;
  const first = workbench.openRepo('D:/first');
  expect(workbench.repositoryLoading.value).toBe(true);
  const second = workbench.openRepo('D:/second');
  expect(pending.size).toBe(2);
  pending.get('D:/second')!({ ...demoSnapshot, root: 'D:/second', files: [] });
  await second;
  pending.get('D:/first')!({ ...demoSnapshot, root: 'D:/first', files: [] });
  await first;
  expect(workbench.repo.value).toBe('D:/second');
  expect(workbench.repositoryLoading.value).toBe(false);
  expect(workbench.busy.value).toBe(false);
  scope.stop();
});
