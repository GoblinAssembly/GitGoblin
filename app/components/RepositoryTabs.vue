<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from "vue";
import { FolderGit2, Plus, Star } from "lucide-vue-next";
import { useReorderAnimation } from "~/composables/useReorderAnimation";
import { desktop, git } from "~/lib/native";
import type { FileStatus } from "~/lib/types";

const props = defineProps<{
  tabs: { id: string; path: string; name: string; favorite: boolean }[];
  active: string;
  worktree?: { id: string; dirty: boolean };
  busy: boolean;
}>();
const order = defineModel<string[]>("order", { required: true });
const emit = defineEmits<{
  select: [path: string];
  open: [];
  context: [event: MouseEvent | KeyboardEvent, path: string];
}>();

const strip = ref<HTMLElement>();
const orderedTabs = computed(() => {
  const ranks = new Map(order.value.map((id, index) => [id, index]));
  return [...props.tabs].sort((a, b) =>
    (ranks.get(a.id) ?? ranks.size) - (ranks.get(b.id) ?? ranks.size));
});

const dirtyRepositories = shallowRef(new Set<string>());
watch(
  [() => props.worktree?.id, () => JSON.stringify(props.tabs.map(({ id, path }) => [id, path]))],
  (_, __, onCleanup) => {
    if (!desktop()) return;
    const backgroundTabs = props.tabs.filter(tab => tab.id !== props.worktree?.id);
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    onCleanup(() => { stopped = true; clearTimeout(timer); });

    async function refresh() {
      if (!document.hidden) {
        const dirty = new Set<string>();
        for (const { id, path } of backgroundTabs) {
          const files = await git<FileStatus[]>({ repo: path, action: "status" }).catch(() => undefined);
          if (stopped) return;
          if (files?.length) dirty.add(id);
        }
        dirtyRepositories.value = dirty;
      }
      timer = setTimeout(refresh, 10_000);
    }

    if (backgroundTabs.length) void refresh();
  },
  { immediate: true },
);

function hasChanges(id: string) {
  return (id === props.active && !!props.worktree?.dirty)
    || (id !== props.worktree?.id && dirtyRepositories.value.has(id));
}

const dragged = ref("");
const preview = ref<string[]>();
let pointer: { id: string; pointerId: number; x: number } | undefined;
let suppressClick = false;

watch([strip, () => props.active, () => props.tabs], () => {
  strip.value?.querySelector('[aria-current="page"]')
    ?.scrollIntoView({ block: "nearest", inline: "nearest" });
}, { flush: "post" });

watch([preview, order], useReorderAnimation(strip, "x"));

function startDrag(event: PointerEvent, id: string) {
  if (event.button !== 0 || !event.isPrimary || props.busy) return;
  suppressClick = false;
  pointer = { id, pointerId: event.pointerId, x: event.clientX };
  (event.currentTarget as HTMLButtonElement).setPointerCapture(event.pointerId);
}

function previewDrag(event: PointerEvent) {
  if (event.pointerId !== pointer?.pointerId || !strip.value) return;
  if (!preview.value && Math.abs(event.clientX - pointer.x) < 5) return;
  dragged.value = pointer.id;
  suppressClick = true;
  const { left, right } = strip.value.getBoundingClientRect();
  if (event.clientX > right - 16) strip.value.scrollLeft += 16;
  else if (event.clientX < left + 16) strip.value.scrollLeft -= 16;

  const others = orderedTabs.value.map(tab => tab.id).filter(id => id !== pointer?.id);
  const x = event.clientX - left + strip.value.scrollLeft;
  let index = 0;
  for (const tab of strip.value.querySelectorAll<HTMLElement>("[data-repository-tab]")) {
    if (tab.dataset.repositoryTab === pointer.id) continue;
    if (x >= tab.offsetLeft + tab.offsetWidth / 2) index++;
  }
  if (preview.value?.[index] === pointer.id) return;
  others.splice(index, 0, pointer.id);
  preview.value = others;
}

function endDrag(event: PointerEvent) {
  if (event.pointerId !== pointer?.pointerId) return;
  const bounds = strip.value?.getBoundingClientRect();
  if (preview.value && bounds && !props.busy &&
    event.clientX >= bounds.left && event.clientX <= bounds.right &&
    event.clientY >= bounds.top && event.clientY <= bounds.bottom)
    order.value = preview.value;
  cancelDrag();
}

function cancelDrag(event?: PointerEvent) {
  if (event && event.pointerId !== pointer?.pointerId) return;
  pointer = undefined;
  dragged.value = "";
  preview.value = undefined;
}

function select(event: MouseEvent, id: string, path: string) {
  if ((!suppressClick || event.detail === 0) && id !== props.active) emit("select", path);
}

async function moveWithKeyboard(event: KeyboardEvent, id: string, delta: number) {
  const ids = orderedTabs.value.map(tab => tab.id);
  const from = ids.indexOf(id);
  const to = from + delta;
  if (props.busy || from < 0 || to < 0 || to >= ids.length) return;
  ids.splice(from, 1);
  ids.splice(to, 0, id);
  order.value = ids;
  const button = event.currentTarget as HTMLButtonElement;
  await nextTick();
  button.focus();
}
</script>

<template>
  <nav aria-label="Repository tabs"
    class="flex min-w-0 items-center gap-[3px] border-b border-[var(--line)] bg-[var(--panel)] px-[4px] py-[1px]">
    <div ref="strip" class="relative flex min-w-0 flex-1 items-center gap-[2px] overflow-x-auto select-none [scrollbar-width:thin]"
      @pointermove="previewDrag" @pointerup="endDrag" @pointercancel="cancelDrag" @lostpointercapture="cancelDrag"
      @keydown.esc="dragged && cancelDrag()">
      <AppButton v-for="{ id, path, name, favorite } in orderedTabs" :key="id"
        class="h-[22px] min-w-[72px] flex-1 basis-0 justify-start gap-[4px] rounded-[3px] px-[5px] py-0 text-[11px] text-[var(--fg-secondary)] focus-visible:outline-offset-[-2px] aria-[current=page]:bg-[var(--selection)] aria-[current=page]:text-[var(--fg)] data-[dragged]:bg-[var(--selection)] data-[dragged]:ring-1 data-[dragged]:ring-inset data-[dragged]:ring-[var(--accent)] data-[dragged]:cursor-grabbing data-[dragged]:z-[1]"
        :disabled="busy"
        :data-repository-tab="id"
        :data-dragged="dragged === id ? '' : undefined"
        :style="preview ? { order: preview.indexOf(id) } : undefined"
        :title="hasChanges(id) ? `${path}\nLocal changes` : path"
        :aria-label="hasChanges(id) ? `${name}, local changes` : undefined"
        :aria-current="id === active ? 'page' : undefined"
        aria-haspopup="menu"
        aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
        @pointerdown="startDrag($event, id)"
        @click="select($event, id, path)"
        @keydown.alt.left.prevent="moveWithKeyboard($event, id, -1)"
        @keydown.alt.right.prevent="moveWithKeyboard($event, id, 1)"
        @contextmenu="emit('context', $event, path)"
        @keydown.shift.f10.prevent="emit('context', $event, path)"
        @keydown.context-menu.prevent="emit('context', $event, path)">
        <Star v-if="favorite" :size="12" class="text-[var(--warning)]" aria-hidden="true" />
        <FolderGit2 v-else :size="12" aria-hidden="true" />
        <span class="truncate">{{ name }}</span>
        <span v-if="hasChanges(id)" class="ml-auto size-[6px] shrink-0 rounded-full bg-[var(--warning)]" aria-hidden="true" />
      </AppButton>
    </div>
    <AppButton class="h-[22px] w-[24px] shrink-0 p-0 text-[var(--muted)]" aria-label="Open repository" title="Open repository"
      :disabled="busy" @click="emit('open')">
      <Plus :size="14" aria-hidden="true" />
    </AppButton>
  </nav>
</template>
