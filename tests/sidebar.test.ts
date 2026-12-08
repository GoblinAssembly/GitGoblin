import { expect, it } from 'vitest';
import { clampSidebarWidth, restoreSidebarSectionExpansion, restoreSidebarSectionOrder, sidebarKeyboardWidth } from '../app/lib/sidebar';

it('restores saved sidebar sections once and appends missing sections', () => {
  expect(restoreSidebarSectionOrder(['remotes', null, 'worktrees', 'remotes', 'unknown']))
    .toEqual(['remotes', 'worktrees', 'branches', 'tags', 'stashes']);
});

it('restores both expanded and collapsed sections and uses defaults for invalid entries', () => {
  const saved = JSON.parse(JSON.stringify({ remotes: true, branches: false, tags: "true", unknown: true }));
  expect(restoreSidebarSectionExpansion(saved)).toEqual({
    branches: false,
    worktrees: true,
    remotes: true,
    tags: false,
    stashes: false,
  });
  expect(restoreSidebarSectionExpansion(null)).toEqual({
    branches: true,
    worktrees: true,
    remotes: false,
    tags: false,
    stashes: false,
  });
});

it('bounds stored and dragged widths while keeping room for the workspace', () => {
  expect(clampSidebarWidth(120, 1440)).toBe(220);
  expect(clampSidebarWidth(700, 1440)).toBe(480);
  expect(clampSidebarWidth(480, 1000)).toBe(440);
  expect(clampSidebarWidth(NaN, 1440)).toBe(280);
  expect(clampSidebarWidth(320, 1440)).toBe(320);
});

it('supports bounded keyboard resizing and leaves other keys alone', () => {
  expect(sidebarKeyboardWidth('ArrowRight', 280, 1440)).toBe(296);
  expect(sidebarKeyboardWidth('ArrowLeft', 280, 1440, true)).toBe(248);
  expect(sidebarKeyboardWidth('ArrowLeft', 220, 1440)).toBe(220);
  expect(sidebarKeyboardWidth('Home', 400, 1440)).toBe(220);
  expect(sidebarKeyboardWidth('End', 280, 1000)).toBe(440);
  expect(sidebarKeyboardWidth('Tab', 280, 1440)).toBeUndefined();
});
