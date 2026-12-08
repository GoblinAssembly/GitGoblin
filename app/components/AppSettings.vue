<script setup lang="ts">
import { Archive, ArrowUpFromLine, Check, CloudDownload, FolderGit2, GripVertical, Keyboard, Link2, LoaderCircle, Palette, X } from 'lucide-vue-next';
import { TabsRoot, TabsList, TabsTrigger, TabsContent } from 'reka-ui';
import { themes, type Theme } from '~/composables/useTheme';
import { nextTick, ref, watch } from 'vue';
import { useReorderAnimation } from '~/composables/useReorderAnimation';
import { restoreSidebarSectionOrder, sidebarSectionLabels, type SidebarSection } from '~/lib/sidebar';
import type { GitToolbarPosition } from '~/lib/types';
const compactMode = defineModel<boolean>("compactMode");
const showRepositoryTabs = defineModel<boolean>("showRepositoryTabs");
const sidebarSectionOrder = defineModel<SidebarSection[]>("sidebarSectionOrder", { default: () => restoreSidebarSectionOrder() });
const doubleClickBranchCheckout = defineModel<boolean>("doubleClickBranchCheckout");
const gitToolbarPosition = defineModel<GitToolbarPosition>("gitToolbarPosition", { default: "right" });
const hideSnoozed = defineModel<boolean>("hideSnoozed");
const autoCloseSettled = defineModel<boolean>("autoCloseSettled");
const props = defineProps<{ syncEnabled?: boolean; syncError?: string; theme: Theme; error: string; t3Connected?: boolean; t3Origin?: string; t3Error?: string; pairT3?: (pairing: string, server: string) => Promise<void>; category?: string }>();
defineEmits<{ sync: [enabled: boolean]; close: []; theme: [value: Theme] }>();
const server = ref(props.t3Origin || 'http://127.0.0.1:3773');
const pairing = ref('');
const pairingError = ref('');
const pairingBusy = ref(false);
const toolbarPositions: { value: GitToolbarPosition; label: string }[] = [
  { value: "left", label: "Left in the title bar" },
  { value: "right", label: "Right in the title bar" },
  { value: "above", label: "Above the repository tabs" },
];
const sidebarList = ref<HTMLOListElement>();
const sidebarPreview = ref<SidebarSection[]>();
const draggedSection = ref<SidebarSection>();
let sidebarDrag: { section: SidebarSection; pointerId: number; y: number } | undefined;
watch([sidebarPreview, sidebarSectionOrder], useReorderAnimation(sidebarList, "y"));

function reorderedSidebar(section: SidebarSection, index: number) {
  const order = sidebarSectionOrder.value.filter(id => id !== section);
  order.splice(index, 0, section);
  return order;
}

async function moveSidebarSection(event: KeyboardEvent, section: SidebarSection, offset: number) {
  const target = sidebarSectionOrder.value.indexOf(section) + offset;
  if (target < 0 || target >= sidebarSectionOrder.value.length) return;
  const handle = event.currentTarget as HTMLButtonElement;
  sidebarSectionOrder.value = reorderedSidebar(section, target);
  await nextTick();
  handle.focus({ preventScroll: true });
}

function startSidebarDrag(event: PointerEvent, section: SidebarSection) {
  if (event.button !== 0 || !event.isPrimary) return;
  sidebarDrag = { section, pointerId: event.pointerId, y: event.clientY };
  (event.currentTarget as HTMLButtonElement).setPointerCapture(event.pointerId);
}

function previewSidebarDrag(event: PointerEvent) {
  if (event.pointerId !== sidebarDrag?.pointerId) return;
  if (!sidebarPreview.value && Math.abs(event.clientY - sidebarDrag.y) < 5) return;
  const list = event.currentTarget as HTMLOListElement;
  const y = event.clientY - list.getBoundingClientRect().top;
  const section = sidebarDrag.section;
  let index = 0;
  for (const row of list.querySelectorAll<HTMLElement>('[data-sidebar-section]')) {
    if (row.dataset.sidebarSection !== section && y >= row.offsetTop + row.offsetHeight / 2) index++;
  }
  if (sidebarPreview.value?.[index] === section) return;
  draggedSection.value = section;
  sidebarPreview.value = reorderedSidebar(section, index);
}

function dropSidebarSection(event: PointerEvent) {
  if (event.pointerId !== sidebarDrag?.pointerId) return;
  const { top, bottom, left, right } = (event.currentTarget as HTMLOListElement).getBoundingClientRect();
  if (sidebarPreview.value && event.clientY >= top && event.clientY <= bottom &&
      event.clientX >= left && event.clientX <= right)
    sidebarSectionOrder.value = sidebarPreview.value;
  cancelSidebarDrag(event);
}

function cancelSidebarDrag(event: PointerEvent) {
  if (event.pointerId !== sidebarDrag?.pointerId) return;
  sidebarDrag = undefined;
  draggedSection.value = undefined;
  sidebarPreview.value = undefined;
}

async function pair() {
  if (pairingBusy.value || !pairing.value.trim() || !props.pairT3) return;
  pairingBusy.value = true;
  pairingError.value = '';
  try {
    await props.pairT3(pairing.value, server.value);
    pairing.value = '';
  } catch (error) {
    pairingError.value = String(error);
  } finally {
    pairingBusy.value = false;
  }
}
</script>

<template>
  <AppDialog title="Settings" :dismissible="!pairingBusy" @close="$emit('close')">
    <AppDialogPanel class="settings-modal flex h-[min(560px,calc(100dvh-32px))] w-[min(780px,calc(100vw-32px))] flex-col overflow-hidden">
      <header class="settings-heading">
        <h2>Settings</h2>
        <AppButton size="icon" class="settings-close" aria-label="Close settings" :disabled="pairingBusy" @click="$emit('close')"><X :size="18" /></AppButton>
      </header>
      <TabsRoot :default-value="category || 'appearance'" orientation="vertical" class="settings-layout flex flex-1 min-h-0">
        <TabsList class="settings-nav" aria-label="Settings categories">
          <TabsTrigger value="appearance" as-child><AppButton><Palette :size="16" /><span class="[@media(max-width:650px)]:sr-only">Appearance</span></AppButton></TabsTrigger>
          <TabsTrigger value="shortcuts" as-child><AppButton><Keyboard :size="16" /><span class="[@media(max-width:650px)]:sr-only">Shortcuts</span></AppButton></TabsTrigger>
          <TabsTrigger value="t3" as-child><AppButton><Link2 :size="16" /><span class="[@media(max-width:650px)]:sr-only">T3 Code</span></AppButton></TabsTrigger>
        </TabsList>
        <div class="settings-content">
          <TabsContent value="appearance" class="settings-pane">
            <h3 class="settings-page-title">Appearance</h3>
            <TabsRoot default-value="theme">
              <TabsList aria-label="Appearance settings"
                class="appearance-tabs">
                <TabsTrigger value="theme" as-child><AppButton>Theme</AppButton></TabsTrigger>
                <TabsTrigger value="compact" as-child><AppButton>Compact mode</AppButton></TabsTrigger>
                <TabsTrigger value="sidebar" as-child><AppButton>Sidebar</AppButton></TabsTrigger>
                <TabsTrigger value="toolbar" as-child><AppButton>Toolbar</AppButton></TabsTrigger>
              </TabsList>
              <TabsContent value="theme">
                <div class="settings-list grid divide-y divide-[var(--line)]" role="group" aria-label="Theme">
                  <AppButton v-for="option in themes" :key="option.id"
                    class="min-h-[42px] min-w-0 justify-start gap-2.5 rounded-none px-3 py-2 text-left text-[13px] focus-visible:outline-offset-[-2px]"
                    :aria-label="option.name" :aria-pressed="theme === option.id" @click="$emit('theme', option.id)">
                    <span class="theme-swatch h-4 w-6 shrink-0 rounded-sm border border-[var(--line)]"
                      :data-palette="option.id" aria-hidden="true" />
                    <span class="min-w-0 flex-1 truncate">{{ option.name }}</span>
                    <small v-if="option.id === 'system'" class="hidden truncate text-[10px] text-[var(--muted)] min-[480px]:inline">{{ option.description }}</small>
                    <span class="grid size-4 shrink-0 place-items-center text-[var(--accent)]">
                      <Check v-if="theme === option.id" :size="14" aria-hidden="true" />
                    </span>
                  </AppButton>
                </div>
                <p v-if="error" class="pt-2" role="alert">{{ error }}</p>
              </TabsContent>
              <TabsContent value="compact">
                <div class="settings-list preference-list">
                  <label>
                    <span class="grid gap-0.5">
                      <span id="compact-mode-label">Compact mode</span>
                      <small id="compact-mode-description" class="settings-description">Fit more of the workspace on screen.</small>
                    </span>
                    <input v-model="compactMode" role="switch" type="checkbox" aria-labelledby="compact-mode-label" aria-describedby="compact-mode-description" />
                  </label>
                </div>
              </TabsContent>
              <TabsContent value="sidebar">
                <div class="settings-list preference-list mb-5">
                  <label>Double-click to check out a branch
                    <input v-model="doubleClickBranchCheckout" role="switch" type="checkbox" />
                  </label>
                </div>
                <fieldset>
                  <legend class="settings-section-title">Sidebar section order</legend>
                  <ol ref="sidebarList" class="settings-list relative m-0 flex list-none flex-col gap-px bg-[var(--line)] p-0"
                    @pointermove="previewSidebarDrag" @pointerup="dropSidebarSection" @pointercancel="cancelSidebarDrag"
                    @lostpointercapture="cancelSidebarDrag">
                    <li v-for="section in sidebarSectionOrder" :key="section"
                      class="flex min-h-[42px] select-none items-center gap-1 bg-[var(--panel)] px-3 text-[13px] data-[dragged]:bg-[var(--selection)] data-[dragged]:z-[1]"
                      :data-sidebar-section="section" :data-dragged="draggedSection === section ? '' : undefined"
                      :style="sidebarPreview ? { order: sidebarPreview.indexOf(section) } : undefined">
                      <span class="flex-1">{{ sidebarSectionLabels[section] }}</span>
                      <AppButton size="icon" class="size-8 touch-none cursor-grab active:cursor-grabbing"
                        :aria-label="`Reorder ${sidebarSectionLabels[section]}`" aria-keyshortcuts="ArrowUp ArrowDown"
                        title="Drag to reorder, or use the arrow keys"
                        @pointerdown="startSidebarDrag($event, section)"
                        @keydown.up.prevent.stop="moveSidebarSection($event, section, -1)"
                        @keydown.down.prevent.stop="moveSidebarSection($event, section, 1)">
                        <GripVertical :size="15" aria-hidden="true" />
                      </AppButton>
                    </li>
                  </ol>
                </fieldset>
              </TabsContent>
              <TabsContent value="toolbar">
                <div class="settings-list preference-list mb-5">
                  <label>Repository tabs
                    <input v-model="showRepositoryTabs" role="switch" type="checkbox" />
                  </label>
                </div>
                <fieldset>
                  <legend class="settings-section-title">Git toolbar position</legend>
                  <div class="grid gap-2 min-[640px]:grid-cols-3">
                    <label v-for="position in toolbarPositions" :key="position.value"
                      class="toolbar-position cursor-pointer rounded-md border border-[var(--line)] p-2 hover:bg-[var(--hover)]">
                      <input v-model="gitToolbarPosition" type="radio" name="git-toolbar-position"
                        :value="position.value" class="sr-only" />
                      <span class="toolbar-layout" :data-position="position.value" aria-hidden="true">
                        <span class="toolbar-layout-titlebar" />
                        <FolderGit2 class="toolbar-layout-repository" :size="10" />
                        <span class="toolbar-layout-window"><i /><i /><i /></span>
                        <span class="toolbar-layout-actions">
                          <CloudDownload :size="9" /><ArrowUpFromLine :size="9" /><Archive :size="9" />
                        </span>
                        <span class="toolbar-layout-tabs"><i /><i /></span>
                        <span class="toolbar-layout-sidebar" />
                      </span>
                      <span class="flex items-start gap-1">
                        <span class="flex-1">{{ position.label }}</span>
                        <span class="grid size-4 shrink-0 place-items-center text-[var(--accent)]">
                          <Check v-if="gitToolbarPosition === position.value" :size="12" aria-hidden="true" />
                        </span>
                      </span>
                    </label>
                  </div>
                </fieldset>
              </TabsContent>
            </TabsRoot>
          </TabsContent>
          <TabsContent value="t3" class="settings-pane t3-settings grid gap-5">
            <header class="flex flex-wrap items-center justify-between gap-3">
              <h3 class="settings-page-title">T3 Code</h3>
              <span role="status" class="inline-flex items-center gap-1.5 text-xs font-medium"
                :class="t3Connected ? 'text-[var(--success)]' : 'text-[var(--muted)]'">
                <Check v-if="t3Connected" :size="14" aria-hidden="true" />{{ t3Connected ? 'Connected to T3 Code.' : 'Not connected.' }}
              </span>
            </header>
            <fieldset class="min-w-0">
              <legend class="settings-section-title">Chat preferences</legend>
              <div class="settings-list preference-list">
                <label>Sync active thread with T3 Code
                  <input role="switch" type="checkbox" :checked="syncEnabled" :disabled="!t3Connected && !syncEnabled"
                    @change="$emit('sync', ($event.target as HTMLInputElement).checked)" />
                </label>
                <label>Hide snoozed chats until they wake
                  <input v-model="hideSnoozed" role="switch" type="checkbox" />
                </label>
                <label>Automatically close settled chat tabs
                  <input v-model="autoCloseSettled" role="switch" type="checkbox" />
                </label>
              </div>
              <p v-if="syncError" role="alert">{{ syncError }}</p>
            </fieldset>
            <form class="grid gap-4 border-t border-[var(--line)] pt-5" @submit.prevent="pair">
              <div>
                <h4 class="mb-1 text-[13px] font-semibold">{{ t3Connected ? 'Update connection' : 'Connect your workspace' }}</h4>
                <p id="t3-pairing-help" class="settings-description">Paste the pairing link or code from T3 Code’s connection settings.</p>
              </div>
              <div class="grid gap-3 min-[760px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <label>Local server<AppInput v-model="server" :disabled="pairingBusy" placeholder="http://127.0.0.1:3773" spellcheck="false" /></label>
                <label>Pairing link or code<AppInput v-model="pairing" :disabled="pairingBusy" type="password" autocomplete="off" placeholder="Paste pairing link or code" aria-describedby="t3-pairing-help" /></label>
              </div>
              <p v-if="pairingError || t3Error" role="alert" class="rounded-[6px] border border-[var(--danger)] bg-[var(--danger-bg)] px-[10px] py-[8px] break-words">{{ pairingError || t3Error }}</p>
              <div class="flex justify-end pt-[2px]">
                <AppButton type="submit" variant="primary" class="text-[12px] px-[14px] min-h-[34px]" :disabled="pairingBusy || !pairing.trim() || !pairT3"><LoaderCircle v-if="pairingBusy" :size="14" class="animate-spin" aria-hidden="true" /><Link2 v-else :size="14" aria-hidden="true" />{{ pairingBusy ? 'Connecting…' : 'Pair with T3 Code' }}</AppButton>
              </div>
            </form>
          </TabsContent>
          <TabsContent value="shortcuts" class="settings-pane">
            <h3 class="settings-page-title mb-4">Keyboard shortcuts</h3>
            <dl class="settings-list settings-shortcuts">
              <div><dt>Open repository</dt><dd><kbd>Ctrl + O</kbd></dd></div>
              <div><dt>Quick Launch</dt><dd><kbd>Ctrl / ⌘ + P</kbd></dd></div>
              <div><dt>Refresh repository</dt><dd><kbd>Ctrl + R</kbd></dd></div>
              <div><dt>Settings</dt><dd><kbd>Ctrl / ⌘ + ,</kbd></dd></div>
              <div><dt>Commit from the message field</dt><dd><kbd>Ctrl / ⌘ + Enter</kbd></dd></div>
              <div><dt>Close dialog</dt><dd><kbd>Esc</kbd></dd></div>
            </dl>
          </TabsContent>
        </div>
      </TabsRoot>
    </AppDialogPanel>
  </AppDialog>
</template>

<style scoped>
.settings-heading {
  display: flex;
  min-height: 56px;
  flex: none;
  align-items: center;
  justify-content: space-between;
  padding-inline: 20px;
  border-bottom: 1px solid var(--line);
}
.settings-heading h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.settings-heading :deep(.settings-close) { width: 36px; height: 36px; }
.settings-nav {
  display: flex;
  flex: 0 0 144px;
  flex-direction: column;
  gap: 4px;
  padding: 12px 8px;
  border-right: 1px solid var(--line);
  background: var(--raised);
}
.settings-nav :deep(button) {
  min-height: 40px;
  justify-content: flex-start;
  padding: 8px 10px;
  color: var(--fg-secondary);
  font-size: 13px;
}
.settings-nav :deep(button[data-state="active"]) {
  background: var(--selection);
  color: var(--fg);
}
.settings-content {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  padding: 22px 24px;
}
.settings-pane { max-width: 560px; }
.settings-page-title {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  text-wrap: balance;
}
.settings-section-title { margin-bottom: 10px; font-size: 13px; font-weight: 600; }
.settings-description { color: var(--muted); font-size: 12px; line-height: 1.5; text-wrap: pretty; }
.settings-content [role="alert"] { color: var(--danger); font-size: 12px; }
.settings-list {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.appearance-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-block: 8px 16px;
  border-bottom: 1px solid var(--line);
}
.appearance-tabs :deep(button) {
  min-height: 36px;
  margin-bottom: -1px;
  padding: 5px 8px 7px;
  border-radius: 0;
  border-bottom: 2px solid transparent;
  color: var(--fg-secondary);
  font-size: 13px;
}
.appearance-tabs :deep(button[data-state="active"]) {
  border-bottom-color: var(--accent);
  color: var(--fg);
  font-weight: 600;
}
.appearance-tabs :deep(button:focus-visible) { outline-offset: -2px; }
.settings-shortcuts > div {
  display: flex;
  min-height: 42px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  padding: 6px 12px;
  font-size: 13px;
}
.settings-shortcuts > div + div { border-top: 1px solid var(--line); }
.settings-shortcuts kbd {
  padding: 3px 6px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--raised);
  color: var(--fg-secondary);
  font-size: 11px;
}
@media (max-width: 650px) {
  .settings-heading { padding-inline: 12px; }
  .settings-nav { flex-basis: 54px; }
  .settings-nav :deep(button) { justify-content: center; padding-inline: 0; }
  .settings-content { padding: 16px; }
}
.toolbar-position { margin: 0; color: var(--fg); }
.toolbar-position:has(:checked) { border-color: var(--accent); background: var(--raised); }
.toolbar-position:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.toolbar-layout {
  display: grid;
  height: 72px;
  min-width: 0;
  grid-template: 18px 12px minmax(0, 1fr) / 22px minmax(0, 1fr) 21px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--bg);
}
.toolbar-layout-titlebar {
  grid-area: 1 / 1 / 2 / -1;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
}
.toolbar-layout-repository { grid-area: 1 / 1; place-self: center; color: var(--muted); }
.toolbar-layout-window { grid-area: 1 / 3; display: flex; gap: 2px; place-self: center; }
.toolbar-layout-window i { width: 3px; height: 3px; border-radius: 50%; background: var(--muted); }
.toolbar-layout-actions {
  grid-area: 1 / 2;
  display: flex;
  align-items: center;
  align-self: center;
  justify-self: start;
  gap: 2px;
  padding: 1px 3px;
  border-radius: 3px;
  color: var(--accent);
  background: var(--selection);
}
.toolbar-layout-tabs {
  grid-area: 2 / 1 / 3 / -1;
  display: flex;
  gap: 2px;
  padding: 2px;
  border-bottom: 1px solid var(--line);
}
.toolbar-layout-tabs i { flex: 1; border-radius: 2px; background: var(--panel); }
.toolbar-layout-tabs i:first-child { background: var(--raised); }
.toolbar-layout-sidebar { grid-area: -2 / 1 / -1 / 2; border-right: 1px solid var(--line); background: var(--panel); }
.toolbar-layout[data-position="right"] .toolbar-layout-actions { justify-self: end; }
.toolbar-layout[data-position="above"] { grid-template-rows: 18px 18px 12px minmax(0, 1fr); }
.toolbar-layout[data-position="above"] .toolbar-layout-actions {
  grid-area: 2 / 1 / 3 / -1;
  align-self: stretch;
  justify-self: stretch;
  gap: 4px;
  padding-inline: 5px;
  border-radius: 0;
}
.toolbar-layout[data-position="above"] .toolbar-layout-tabs { grid-row: 3; }
.theme-swatch[data-palette="daylight"] { background: linear-gradient(90deg, #fff 50%, #e9eaee 50%); }
.theme-swatch[data-palette="midnight"] { background: linear-gradient(90deg, #282e38 50%, #191c22 50%); }
.theme-swatch[data-palette="graphite"] { background: linear-gradient(90deg, #303033 50%, #232325 50% 85%, #8bd1f5 85%); }
.theme-swatch[data-palette="system"] { background: linear-gradient(90deg, #e9eaee 50%, #191c22 50%); }
.t3-settings h3,
.t3-settings p,
.t3-settings label {
  margin: 0;
}
.t3-settings label {
  gap: 6px;
  font-size: 12px;
}
.preference-list label {
  display: flex;
  margin: 0;
  flex-direction: row;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  min-height: 42px;
  font-size: 13px;
  color: var(--fg);
  cursor: pointer;
}
.preference-list label + label { border-top: 1px solid var(--line); }
.preference-list label:hover { background: var(--hover); }
.preference-list label:has(:disabled) { color: var(--muted); cursor: default; }
.preference-list input[role="switch"] {
  appearance: none;
  flex: none;
  width: 34px;
  height: 20px;
  margin-inline-start: auto;
  padding: 2px;
  border: 1px solid var(--muted);
  border-radius: 20px;
  background: var(--bg);
  color: var(--fg-secondary);
  cursor: inherit;
}
.preference-list input::before {
  content: "";
  display: block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: currentColor;
}
.preference-list input[role="switch"]:checked {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--on-accent);
}
.preference-list input:checked::before { transform: translateX(14px); }
.preference-list input:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.preference-list input:disabled { opacity: .5; }
@media (prefers-reduced-motion: no-preference) {
  .preference-list input::before { transition: transform 120ms ease-out; }
}
@media (forced-colors: active) {
  .preference-list input[role="switch"] { appearance: auto; }
  .preference-list input::before { content: none; }
}
</style>
