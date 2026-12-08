<script setup lang="ts">
import FileTypeIcon from "./FileTypeIcon.vue";
import { computed, inject, ref, watch, onMounted, onUnmounted, nextTick, type Ref } from "vue";
import { ChevronRight, ChevronDown, Folder } from "lucide-vue-next";
import { fileChange, fileTree, type FileNode } from "~/lib/files";
import type { FileStatus } from "~/lib/types";
import { selectFiles } from "~/lib/file-selection";
import type { ContextMenuHandle, ContextMenuItem } from "~/lib/context-menu";

const props = defineProps<{
  files: FileStatus[];
  tree: boolean;
  selected: string;
  mode: string;
  editable?: boolean;
  nativeActions?: boolean;
}>();
const emit = defineEmits<{
  select: [path: string];
  toggleStage: [path: string];
  toggleFolder: [path: string];
  toggleSelection: [paths: string[]];
  discard: [paths: string[]];
  openEditor: [path: string];
  reveal: [path: string];
  copyFullPath: [path: string];
  error: [message: string];
}>();
const picked = ref(new Set<string>(props.selected ? [props.selected] : []));
let anchor = "";
const selectedPaths = computed(() =>
  props.files
    .filter((file) => picked.value.has(file.path))
    .map((file) => file.path),
);
const canStageSelection = computed(
  () =>
    props.editable &&
    !props.files.some((file) => picked.value.has(file.path) && file.conflict),
);
function selectFile(event: MouseEvent, path: string) {
  const next = selectFiles(
    rows.value.filter((row) => row.file).map((row) => row.path),
    picked.value,
    anchor,
    path,
    event,
  );
  picked.value = next.paths;
  anchor = next.anchor;
  emit("select", path);
}
watch(
  () => props.files,
  (files) => {
    const valid = new Set(files.map((file) => file.path));
    picked.value = new Set([...picked.value].filter((path) => valid.has(path)));
  },
);
watch(
  () => props.selected,
  (path) => {
    if (!path) {
      picked.value = new Set();
      anchor = "";
    }
  },
);
const menu = ref<ContextMenuHandle>();
function openMenu(
  event: MouseEvent | KeyboardEvent,
  row: { path: string; file?: FileStatus },
) {
  if (row.file && !picked.value.has(row.path)) {
    picked.value = new Set([row.path]);
    anchor = row.path;
  }
  const canStage =
    props.editable &&
    !props.files.some(
      (file) =>
        file.conflict &&
        (row.file
          ? picked.value.has(file.path)
          : file.path.startsWith(`${row.path}/`)),
    );
  const items: ContextMenuItem[] = [];
  if (props.mode !== "branch")
    items.push({
      label: `${props.mode === "staged" ? "Unstage" : "Stage"} ${row.file ? (picked.value.size > 1 ? `${picked.value.size} selected files` : "file") : "folder"}`,
      disabled: !canStage,
      run: () =>
        row.file
          ? emit("toggleSelection", selectedPaths.value)
          : emit("toggleFolder", row.path),
    });
  items.push(
    row.file
      ? { label: "View changes", run: () => emit("select", row.path) }
      : {
          label: `${collapsed.value.has(row.path) ? "Expand" : "Collapse"} folder`,
          run: () => toggle(row.path),
        },
  );
  if (props.mode === "working")
    items.push({
      label:
        row.file && picked.value.size > 1
          ? "Discard selected changes…"
          : row.file
            ? "Discard changes…"
            : "Discard folder changes…",
      separatorBefore: true,
      danger: true,
      disabled: !canStage,
      run: () =>
        emit(
          "discard",
          row.file
            ? selectedPaths.value
            : props.files
                .filter((file) => file.path.startsWith(`${row.path}/`))
                .map((file) => file.path),
        ),
    });
  items.push(
    {
      label: row.file ? "Open in editor" : "Open folder in editor",
      separatorBefore: true,
      disabled:
        !props.nativeActions ||
        (!!row.file && fileChange(row.file, props.mode).kind === "removed"),
      run: () => emit("openEditor", row.path),
    },
    {
      label: "Reveal in Explorer",
      disabled: !props.nativeActions,
      run: () => emit("reveal", row.path),
    },
    {
      label: "Copy relative path",
      separatorBefore: true,
      run: () => navigator.clipboard.writeText(row.path),
    },
    {
      label: "Copy full path",
      disabled: !props.nativeActions,
      run: () => emit("copyFullPath", row.path),
    },
  );
  void menu.value?.open(event, items);
}
watch(
  () => [props.files, props.tree, props.mode],
  () => menu.value?.close(),
);
const collapsed = ref(new Set<string>());
const treeNodes = computed(() => fileTree(props.files));
const rows = computed(() => {
  if (!props.tree)
    return props.files.map((file) => ({
      name: file.path.split("/").at(-1)!,
      path: file.path,
      file,
      depth: 0,
    }));
  const result: {
    name: string;
    path: string;
    file?: FileStatus;
    depth: number;
  }[] = [];
  const visit = (nodes: FileNode[], depth: number) => {
    for (const node of nodes) {
      result.push({ ...node, depth });
      if (!collapsed.value.has(node.path)) visit(node.children, depth + 1);
    }
  };
  visit(treeNodes.value, 0);
  return result;
});
const list = ref<HTMLElement>();
const compactMode = inject<Ref<boolean> | null>("compactMode", null);
const rowHeight = computed(() => compactMode?.value ? 20 : 25);
const scrollTop = ref(0), viewportHeight = ref(400);
let scrollParent: HTMLElement | undefined;
let resize: ResizeObserver | undefined;
function listTop() {
  return list.value!.getBoundingClientRect().top - scrollParent!.getBoundingClientRect().top + scrollParent!.scrollTop;
}
function measureViewport() {
  if (!scrollParent || !list.value) return;
  scrollTop.value = Math.max(0, scrollParent.scrollTop - listTop());
  viewportHeight.value = scrollParent.clientHeight;
}
const windowStart = computed(() => rows.value.length > 200
  ? Math.min(Math.max(0, rows.value.length - 1), Math.max(0, Math.floor(scrollTop.value / rowHeight.value) - 10)) : 0);
const windowEnd = computed(() => rows.value.length > 200
  ? Math.min(rows.value.length, windowStart.value + Math.ceil(viewportHeight.value / rowHeight.value) + 20) : rows.value.length);
const visibleRows = computed(() => rows.value.slice(windowStart.value, windowEnd.value));
onMounted(() => {
  scrollParent = list.value?.closest('.file-list') as HTMLElement | undefined;
  if (!scrollParent) return;
  scrollParent.addEventListener('scroll', measureViewport, { passive: true });
  resize = new ResizeObserver(measureViewport);
  resize.observe(scrollParent);
  measureViewport();
});
onUnmounted(() => {
  scrollParent?.removeEventListener('scroll', measureViewport);
  resize?.disconnect();
});
watch([rows, rowHeight], measureViewport, { flush: "post" });
async function navigate(event: KeyboardEvent) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-path]');
  if (!target || !rows.value.length) return;
  event.preventDefault();
  const current = rows.value.findIndex(row => row.path === target.dataset.path);
  const index = event.key === 'Home' ? 0 : event.key === 'End' ? rows.value.length - 1
    : Math.max(0, Math.min(rows.value.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1)));
  if (scrollParent && list.value) {
    const top = listTop() + index * rowHeight.value;
    if (top < scrollParent.scrollTop) scrollParent.scrollTop = top;
    else if (top + rowHeight.value > scrollParent.scrollTop + scrollParent.clientHeight)
      scrollParent.scrollTop = top + rowHeight.value - scrollParent.clientHeight;
    measureViewport();
  }
  await nextTick();
  const row = Array.from(list.value?.querySelectorAll<HTMLElement>('[data-path]') || []).find(el => el.dataset.path === rows.value[index]!.path);
  row?.querySelector<HTMLButtonElement>('button')?.focus();
}
function toggle(path: string) {
  if (collapsed.value.has(path)) collapsed.value.delete(path);
  else collapsed.value.add(path);
}
</script>

<template>
  <div
    v-if="picked.size > 1"
    class="selection-actions sticky top-0 z-[1] flex items-center justify-between py-[3px] px-[5px] text-[10px] bg-[var(--raised)] text-[var(--fg-secondary)] [&_button]:text-[10px] [&_button]:py-[3px] [&_button]:px-[6px]"
  >
    <span>{{ picked.size }} selected</span
    ><AppButton
      v-if="mode !== 'branch'"
      :disabled="!canStageSelection"
      @click="$emit('toggleSelection', selectedPaths)"
    >
      {{ mode === "staged" ? "Unstage selected" : "Stage selected" }}
    </AppButton>
  </div>
  <ul ref="list" class="compact-files select-none list-none m-0 p-0" :style="{ '--file-row-height': `${rowHeight}px` }" @keydown="navigate">
    <li v-if="windowStart" aria-hidden="true" :style="{ height: `${windowStart * rowHeight}px` }" />
    <li
      v-for="(row, rowIndex) in visibleRows"
      :key="row.path"
      :data-path="row.path"
      :aria-posinset="windowStart + rowIndex + 1"
      :aria-setsize="rows.length"
      class="file-entry flex items-center"
      @contextmenu="openMenu($event, row)"
    >
      <AppButton
        class="compact-file-row transition-none [.segmented_button&.active]:bg-[var(--hover)] [.segmented_button&.active]:text-[var(--fg)] [.segmented_button&.active]:shadow-[0_1px_3px_#0004] flex-1 min-w-0 flex w-full min-h-[var(--file-row-height)] h-[var(--file-row-height)] py-[3px] px-[8px] gap-[6px] text-left justify-start rounded-[4px] [&.folder]:text-[var(--fg-secondary)] text-[var(--fg-secondary)] text-[12px] [&.active]:bg-[var(--selection)] [&.active]:text-[var(--fg)] [&>svg]:text-[var(--muted)] [&.folder>svg:last-of-type]:text-[var(--accent)]"
        :class="[
          { active: row.file && picked.has(row.path), folder: !row.file },
        ]"
        :style="{ paddingLeft: `${8 + row.depth * 14}px` }"
        :title="row.path"
        :aria-expanded="row.file ? undefined : !collapsed.has(row.path)"
        :aria-current="row.file && selected === row.path ? 'true' : undefined"
        :aria-pressed="row.file ? picked.has(row.path) : undefined"
        aria-haspopup="menu"
        @keydown.shift.f10.prevent="openMenu($event, row)"
        @keydown.context-menu.prevent="openMenu($event, row)"
        @click="row.file ? selectFile($event, row.path) : toggle(row.path)"
        @dblclick="
          editable &&
          (row.file
            ? $emit('toggleStage', row.path)
            : $emit('toggleFolder', row.path))
        "
      >
        <template v-if="!row.file">
          <ChevronRight v-if="collapsed.has(row.path)" :size="11" /><ChevronDown
            v-else
            :size="11"
          /><Folder :size="13" />
        </template>
        <template v-else
          ><span
            v-if="tree"
            class="tree-chevron-space w-[11px] shrink-0"
            aria-hidden="true" /><FileTypeIcon :path="row.path" :size="16"
        /></template>
        <span
          class="compact-file-name overflow-hidden text-ellipsis whitespace-nowrap"
          >{{ row.name }}</span
        >
        <small
          class="flex-1 min-w-0 overflow-hidden text-ellipsis text-[9px] text-[var(--muted)] [:where(&)]:text-[11px]"
          v-if="!tree && row.path.includes('/')"
          >{{ row.path.slice(0, row.path.lastIndexOf("/")) }}</small
        >
        <span
          v-if="row.file"
          class="file-status font-[inherit] text-[9px] text-[var(--warning)] [&.added]:text-[var(--success)] [&.conflicted]:text-[var(--danger)] ml-auto shrink-0 py-[2px] px-[5px] rounded-[4px] font-semibold leading-[14px] [&.added]:bg-[var(--success-bg)] [&.removed]:text-[var(--danger)] [&.removed]:bg-[var(--danger-bg)] [&.modified]:text-[var(--warning)] [&.modified]:bg-[var(--warning-bg)] [&.renamed]:text-[var(--fg)] [&.renamed]:bg-[var(--selection)] [&.conflicted]:bg-[var(--danger-bg)]"
          :class="fileChange(row.file, mode).kind"
          >{{ fileChange(row.file, mode).label }}</span
        >
      </AppButton>
      <AppButton
        v-if="!row.file && mode !== 'branch'"
        class="folder-stage shrink-0 py-[2px] px-[5px] text-[9px] mr-[3px] opacity-0 text-[var(--accent)] [.file-entry:hover>&]:opacity-100 [.file-entry:focus-within>&]:opacity-100 [@media(hover:none)]:opacity-100"
        :disabled="!editable"
        :aria-label="`${mode === 'staged' ? 'Unstage' : 'Stage'} folder ${row.path}`"
        @click="$emit('toggleFolder', row.path)"
      >
        {{ mode === "staged" ? "Unstage" : "Stage" }}
      </AppButton>
    </li>
    <li v-if="windowEnd < rows.length" aria-hidden="true" :style="{ height: `${(rows.length - windowEnd) * rowHeight}px` }" />
  </ul>
  <ContextMenu ref="menu" @error="emit('error', $event)" />
</template>
