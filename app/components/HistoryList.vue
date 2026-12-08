<script setup lang="ts">
import { computed, inject, ref, watch, onMounted, onUnmounted, type Ref } from "vue";
import { historyRefs } from "~/lib/history-refs";
import { commitGraph } from "~/lib/graph";
import type { Commit } from "~/lib/types";
const props = defineProps<{
  commits: Commit[];
  selected?: string;
  loading: boolean;
  hasMore: boolean;
}>();
const emit = defineEmits<{
  select: [commit: Commit];
  loadMore: [];
  context: [event: MouseEvent | KeyboardEvent, commit: Commit];
}>();
const list = ref<HTMLElement>();
const scroll = ref(0),
  height = ref(400);
const compactMode = inject<Ref<boolean> | null>("compactMode", null);
const rowHeight = computed(() => compactMode?.value ? 18 : 22);
const headerHeight = computed(() => compactMode?.value ? 20 : 24);
const graph = computed(() => commitGraph(props.commits));
const graphWidth = computed(() =>
  graph.value.reduce((width, row) => Math.max(width, row.width * 12 + 10), 24),
);
const start = computed(() =>
  Math.max(0, Math.floor((scroll.value - headerHeight.value) / rowHeight.value) - 15),
);
const end = computed(() =>
  Math.min(
    props.commits.length,
    start.value + Math.ceil(height.value / rowHeight.value) + 30,
  ),
);
const visible = computed(() =>
  props.commits.slice(start.value, end.value).map((commit) => ({
    ...commit,
    refs: historyRefs(commit.refs),
  })),
);
let observer: ResizeObserver | undefined;
function onScroll() {
  if (!list.value) return;
  scroll.value = list.value.scrollTop;
  if (
    props.hasMore &&
    !props.loading &&
    list.value.scrollHeight - scroll.value - height.value < 180
  )
    emit("loadMore");
}
onMounted(() => {
  observer = new ResizeObserver(() => {
    height.value = list.value?.clientHeight || 400;
  });
  if (list.value) observer.observe(list.value);
});
onUnmounted(() => observer?.disconnect());
watch(
  () => props.commits[0]?.id,
  () => {
    if (list.value) list.value.scrollTop = 0;
    scroll.value = 0;
  },
);
function reveal(index: number) {
  const el = list.value;
  if (!el || index < 0) return;
  const top = index * rowHeight.value;
  if (top < el.scrollTop) el.scrollTop = top;
  else if (top + rowHeight.value > el.scrollTop + el.clientHeight - headerHeight.value)
    el.scrollTop = top + rowHeight.value - el.clientHeight + headerHeight.value;
  scroll.value = el.scrollTop;
}
defineExpose({ revealCommit: (id: string) => reveal(props.commits.findIndex(commit => commit.id === id)) });

function navigate(event: KeyboardEvent) {
  if (
    !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) ||
    !props.commits.length
  )
    return;
  event.preventDefault();
  const current = props.commits.findIndex(
    (commit) => commit.id === props.selected,
  );
  const index =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? props.commits.length - 1
        : Math.max(
            0,
            Math.min(
              props.commits.length - 1,
              current + (event.key === "ArrowDown" ? 1 : -1),
            ),
          );
  emit("select", props.commits[index]!);
  reveal(index);
  list.value?.focus({ preventScroll: true });
}
</script>

<template>
  <div
    ref="list"
    class="history-list overflow-auto flex-1 min-h-[140px] [overflow-anchor:none] [&_.history-graph]:block"
    tabindex="0"
    aria-label="Commit history"
    :aria-busy="loading"
    :style="{ '--graph-width': `${graphWidth}px`, '--history-row-height': `${rowHeight}px`, '--history-header-height': `${headerHeight}px` }"
    @scroll="onScroll"
    @keydown="navigate"
  >
    <div
      class="history-columns grid grid-cols-[var(--graph-width)_minmax(120px,_1fr)_140px_65px_130px] items-center w-full gap-[8px] py-0 px-[8px] text-left rounded-none text-[8px] tracking-[1px] text-[var(--muted)] border-t-[1px] border-solid border-t-[var(--line)] border-b-[1px] border-b-[var(--line)] sticky top-0 bg-[var(--panel)] z-[1] min-w-[620px] h-[var(--history-header-height)] box-border"
    >
      <span>GRAPH</span><span>COMMIT</span><span>AUTHOR</span><span>HASH</span
      ><span>DATE</span>
    </div>
    <div :style="{ height: `${start * rowHeight}px` }" aria-hidden="true" />
    <AppButton
      v-for="(commit, i) in visible"
      :key="commit.id"
      class="commit-row [.segmented_button&.active]:bg-[var(--hover)] [.segmented_button&.active]:text-[var(--fg)] [.segmented_button&.active]:shadow-[0_1px_3px_#0004] grid grid-cols-[var(--graph-width)_minmax(120px,_1fr)_140px_65px_130px] items-center w-full gap-[8px] py-0 px-[8px] text-left rounded-none h-[var(--history-row-height)] text-[11px] border-b-[1px] border-solid border-b-[var(--line)] [&.active]:bg-[var(--selection)] [&.active]:text-[var(--fg)] [&.active]:shadow-[inset_2px_0_var(--accent)] [&_code]:text-[10px] [&_code]:text-[var(--muted)] min-w-[620px] min-h-[var(--history-row-height)] border-0"
      :class="[{ active: selected === commit.id }]"
      :aria-current="selected === commit.id ? 'true' : undefined"
      aria-haspopup="menu"
      @contextmenu="emit('context', $event, commit)"
      @keydown.shift.f10.prevent="emit('context', $event, commit)"
      @keydown.context-menu.prevent="emit('context', $event, commit)"
      @click="emit('select', commit)"
    >
      <HistoryGraph :row="graph[start + i]!" :height="rowHeight" />
      <span
        class="commit-subject overflow-hidden text-ellipsis whitespace-nowrap flex items-center gap-[6px]"
        :title="`${commit.refs ? commit.refs + '\n' : ''}${commit.subject}`"
        ><span
          v-for="reference in commit.refs.split(', ').filter(Boolean)"
          :key="reference"
          :title="reference"
          class="ref-label inline-block py-0 px-[6px] border-[1px] border-solid text-[9px] rounded-full shrink-0 max-w-[42%] overflow-hidden text-ellipsis m-0 leading-[15px]"
          :class="reference.startsWith('tag: ') ? 'tag-label border-[var(--line)] bg-[var(--warning-bg)] text-[var(--warning)]' : 'border-[var(--line)] bg-[var(--raised)] text-[var(--accent)]'"
          >{{ reference }}</span
        >{{ commit.subject }}</span
      >
      <span
        class="commit-author text-[10px] text-[var(--muted)] overflow-hidden text-ellipsis flex items-center gap-[5px] whitespace-nowrap"
        :title="commit.author"
        ><span
          class="commit-avatar shrink-0 grid place-items-center h-[14px] w-[14px] rounded-[3px] bg-[var(--selection)] text-[var(--fg)] text-[7px]"
          >{{
            commit.author
              .split(" ")
              .map((part) => part[0])
              .slice(0, 2)
              .join("")
          }}</span
        >{{ commit.author }}</span
      >
      <code
        class="[:where(&)]:font-['Cascadia_Code',_'JetBrains_Mono',_Consolas,_monospace]"
        :title="commit.id"
        >{{ commit.id.slice(0, 7) }}</code
      ><time
        class="commit-date text-[var(--muted)] text-[10px] whitespace-nowrap"
        :title="commit.date"
        >{{ commit.date.slice(0, 16).replace("T", " ") }}</time
      >
    </AppButton>
    <div
      :style="{ height: `${Math.max(0, commits.length - end) * rowHeight}px` }"
      aria-hidden="true"
    />
    <div
      class="history-footer flex justify-between items-center py-[6px] px-[12px] min-h-[30px] text-[10px] text-[var(--muted)]"
    >
      <span>{{ commits.length }} commits loaded</span
      ><AppButton
        v-if="hasMore"
        class="small text-[11px] py-[4px] px-[7px] [border-color:var(--line)] rounded-[4px]"
        :disabled="loading"
        @click="emit('loadMore')"
      >
        {{ loading ? "Loading…" : "Load older commits" }}</AppButton
      ><span v-else>{{
        loading
          ? "Loading…"
          : commits.length
            ? "End of history"
            : "No matching commits"
      }}</span>
    </div>
  </div>
</template>
