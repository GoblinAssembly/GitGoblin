export const sidebarSectionLabels = {
  branches: "Branches",
  worktrees: "Worktrees",
  remotes: "Remotes",
  tags: "Tags",
  stashes: "Stashes",
} as const;
export type SidebarSection = keyof typeof sidebarSectionLabels;
const defaultSidebarSectionOrder = Object.keys(sidebarSectionLabels) as SidebarSection[];

export function restoreSidebarSectionOrder(saved?: unknown): SidebarSection[] {
  const valid = Array.isArray(saved)
    ? saved.filter((id): id is SidebarSection => defaultSidebarSectionOrder.includes(id))
    : [];
  return [...new Set([...valid, ...defaultSidebarSectionOrder])];
}

export function restoreSidebarSectionExpansion(saved?: unknown): Record<SidebarSection, boolean> {
  const sections = {
    branches: true,
    worktrees: true,
    remotes: false,
    tags: false,
    stashes: false,
  };
  if (!saved || typeof saved !== "object") return sections;
  const stored = saved as Record<string, unknown>;
  for (const section of defaultSidebarSectionOrder) {
    const expanded = stored[section];
    if (typeof expanded === "boolean") sections[section] = expanded;
  }
  return sections;
}

export const defaultSidebarWidth = 280;
export const minSidebarWidth = 220;
export const maxSidebarWidth = (viewport: number) => Math.max(minSidebarWidth, Math.min(480, viewport - 560));
export function clampSidebarWidth(width: number, viewport: number) {
  return Math.round(Math.max(minSidebarWidth, Math.min(maxSidebarWidth(viewport), Number.isFinite(width) ? width : defaultSidebarWidth)));
}
export function sidebarKeyboardWidth(key: string, width: number, viewport: number, shift = false) {
  const step = shift ? 32 : 16;
  if (key === 'Home') return minSidebarWidth;
  if (key === 'End') return maxSidebarWidth(viewport);
  if (key === 'ArrowLeft' || key === 'ArrowRight')
    return clampSidebarWidth(width + (key === 'ArrowRight' ? step : -step), viewport);
}
