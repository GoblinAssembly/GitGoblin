<script setup lang="ts">
import { Search } from "lucide-vue-next";
import { computed, onMounted, ref, watch } from "vue";
import type { ContextMenuItem } from "~/lib/context-menu";

const props = defineProps<{ commands: ContextMenuItem[] }>();
const emit = defineEmits<{ close: []; select: [command: ContextMenuItem] }>();
const search = ref("");
const active = ref(0);
const input = ref<HTMLInputElement>();
const results = computed(() => {
  const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return props.commands.filter(command => {
    const label = command.label.toLowerCase();
    return !command.disabled && words.every(word => label.includes(word));
  });
});
watch(results, () => { active.value = 0; });
onMounted(() => input.value?.focus());

function move(offset: number) {
  if (!results.value.length) return;
  active.value = (active.value + offset + results.value.length) % results.value.length;
  document.getElementById(`git-command-${active.value}`)?.scrollIntoView({ block: "nearest" });
}

function choose(command = results.value[active.value]) {
  if (command) emit("select", command);
}
</script>

<template>
  <AppDialog title="Quick Launch" @close="emit('close')">
    <AppDialogPanel class="flex max-h-[calc(100dvh-32px)] w-[min(640px,calc(100vw-32px))] flex-col p-3">
      <div class="flex shrink-0 items-center gap-3 px-2">
        <Search :size="18" class="text-[var(--muted)]" aria-hidden="true" />
        <AppInput ref="input" v-model="search" role="combobox" aria-label="Search Git commands"
          aria-autocomplete="list" aria-expanded="true" aria-controls="git-command-list"
          :aria-activedescendant="results.length ? `git-command-${active}` : undefined"
          placeholder="Search Git commands…" class="min-h-[42px] min-w-0 flex-1 border-0 text-[14px]!"
          @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="choose()" />
      </div>
      <div id="git-command-list" role="listbox" aria-label="Git commands"
        class="mt-2 min-h-0 max-h-[min(480px,65dvh)] overflow-y-auto border-t border-[var(--line)] pt-1">
        <AppButton v-for="(command, index) in results" :id="`git-command-${index}`" :key="command.label"
          role="option" tabindex="-1" :aria-selected="index === active"
          class="flex min-h-[32px] w-full justify-start rounded px-3 py-1.5 text-left text-[13px] aria-selected:bg-[var(--selection)]"
          @pointermove="active = index" @mousedown.prevent @click="choose(command)">
          {{ command.label }}
        </AppButton>
      </div>
      <div v-if="!results.length" role="status" class="px-3 py-2 text-xs text-[var(--muted)]">No matching commands</div>
    </AppDialogPanel>
  </AppDialog>
</template>
