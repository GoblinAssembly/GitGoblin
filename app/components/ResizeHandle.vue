<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";

const props = defineProps<{
  modelValue?: number;
  label: string;
  controls: string;
  storageKey: string;
  min: number;
  max: number;
  horizontal?: boolean;
  reverse?: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: number | undefined];
}>();
const handle = ref<HTMLElement>();
const size = ref(0),
  dragging = ref(false);
const maximum = computed(() => Math.max(props.min, props.max));
let pointer: number | undefined,
  start = 0,
  startSize = 0;
let observer: ResizeObserver | undefined;
const clamp = (value: number) =>
  Math.round(Math.max(props.min, Math.min(maximum.value, value)));
function measure() {
  const rect = handle.value!.parentElement!.getBoundingClientRect();
  size.value = Math.round(props.horizontal ? rect.height : rect.width);
}
function save(value: number | undefined) {
  try {
    if (value === undefined) localStorage.removeItem(props.storageKey);
    else localStorage.setItem(props.storageKey, String(value));
  } catch {
    /* Resizing remains available without storage. */
  }
}
function startResize(event: PointerEvent) {
  if (event.button !== 0) return;
  event.preventDefault();
  pointer = event.pointerId;
  start = props.horizontal ? event.clientY : event.clientX;
  measure();
  startSize = size.value;
  dragging.value = true;
  handle.value!.focus({ preventScroll: true });
  handle.value!.setPointerCapture(pointer);
}
function move(event: PointerEvent) {
  if (event.pointerId !== pointer) return;
  const delta = (props.horizontal ? event.clientY : event.clientX) - start;
  emit(
    "update:modelValue",
    clamp(startSize + delta * (props.reverse ? -1 : 1)),
  );
}
function stop(event: PointerEvent) {
  if (event.pointerId !== pointer) return;
  pointer = undefined;
  dragging.value = false;
  save(props.modelValue);
  if (handle.value?.hasPointerCapture(event.pointerId))
    handle.value.releasePointerCapture(event.pointerId);
}
function keydown(event: KeyboardEvent) {
  measure();
  const decrease = props.horizontal ? "ArrowUp" : "ArrowLeft";
  const increase = props.horizontal ? "ArrowDown" : "ArrowRight";
  let value: number;
  if (event.key === "Home") value = props.min;
  else if (event.key === "End") value = maximum.value;
  else if (event.key === decrease || event.key === increase)
    value = clamp(
      size.value +
        (event.key === increase ? 1 : -1) *
          (props.reverse ? -1 : 1) *
          (event.shiftKey ? 32 : 16),
    );
  else return;
  event.preventDefault();
  event.stopPropagation();
  emit("update:modelValue", value);
  save(value);
}
function reset() {
  emit("update:modelValue", undefined);
  save(undefined);
}
onMounted(() => {
  try {
    const saved = localStorage.getItem(props.storageKey);
    if (saved !== null && Number.isFinite(Number(saved)))
      emit("update:modelValue", Number(saved));
  } catch {
    /* Use the layout's default size when storage is unavailable. */
  }
  observer = new ResizeObserver(measure);
  observer.observe(handle.value!.parentElement!);
});
onUnmounted(() => observer?.disconnect());
</script>

<template>
  <div
    ref="handle"
    class="pane-resize absolute top-0 bottom-0 right-[-4px] w-[8px] z-[30] cursor-col-resize touch-none outline-none [&::after]:[content:''] [&::after]:absolute [&::after]:[inset:0_3px] [&::after]:bg-[transparent] [&::after]:[transition:background_.12s] [&.reverse]:right-auto [&.reverse]:left-[-4px] [&.horizontal]:top-auto [&.horizontal]:left-0 [&.horizontal]:right-0 [&.horizontal]:bottom-[-4px] [&.horizontal]:w-auto [&.horizontal]:h-[8px] [&.horizontal]:cursor-row-resize [&.horizontal.reverse]:top-[-4px] [&.horizontal.reverse]:bottom-auto [&.horizontal::after]:[inset:3px_0] [&:hover::after]:bg-[var(--accent)] [&:focus-visible::after]:bg-[var(--accent)] [&.dragging::after]:bg-[var(--accent)]"
    :class="{ horizontal, reverse, dragging }"
    role="separator"
    tabindex="0"
    :aria-label="label"
    :aria-controls="controls"
    :aria-orientation="horizontal ? 'horizontal' : 'vertical'"
    :aria-valuenow="size"
    :aria-valuemin="min"
    :aria-valuemax="maximum"
    title="Drag to resize; double-click to reset. Arrow keys also resize."
    @pointerdown="startResize"
    @pointermove="move"
    @pointerup="stop"
    @pointercancel="stop"
    @lostpointercapture="stop"
    @keydown="keydown"
    @dblclick="reset"
  />
</template>
