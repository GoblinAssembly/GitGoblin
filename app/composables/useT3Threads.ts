import { computed, onMounted, onUnmounted, ref, shallowRef, watch, type Ref } from "vue";
import { chatActivity, updateChatActivities, type ChatTabsState } from "~/lib/chat-tabs";
import { desktop, invoke } from "~/lib/native";
import { isThreadSettled, isThreadSnoozed, threadForWindowTitles } from "~/lib/threads";
import { parsePairing, T3Client } from "~/lib/t3";
import type { T3Project, T3Thread } from "~/lib/types";

export function useT3Threads(
  tabs: Ref<ChatTabsState>, hideSnoozed: Ref<boolean>, autoCloseSettled: Ref<boolean>,
  example: Ref<boolean>, selectTab: (id: string) => void,
) {
  const client = new T3Client(() => invoke<string>("t3_ticket"));
  const threads = shallowRef<T3Thread[]>([]);
  const projects = shallowRef<T3Project[]>([]);
  const selectedId = computed(() => tabs.value.selected);
  const connected = ref(false);
  const error = ref("");
  const origin = ref("http://127.0.0.1:3773");
  const settlingId = ref("");
  const activity = shallowRef<Record<string, ReturnType<typeof chatActivity>>>({});
  const syncEnabled = ref(false);
  const syncError = ref("");
  const incomingId = ref("");
  let environmentId = "";
  let navigationRevision = 0;
  onMounted(() => { syncEnabled.value = localStorage.getItem("sync-active-thread") === "true"; });
  function setThreadSync(enabled: boolean) {
    syncError.value = "";
    syncEnabled.value = enabled;
    localStorage.setItem("sync-active-thread", String(enabled));
  }
  watch([connected, syncEnabled, origin], ([online, enabled], _, cleanup) => {
    environmentId = "";
    if (!online || !enabled || !desktop()) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let lastWindowId = "";
    cleanup(() => { stopped = true; clearTimeout(timer); });
    async function poll() {
      const revision = navigationRevision;
      try {
        if (!environmentId) {
          const config = await client.call("server.getConfig", {});
          if (stopped) return;
          if (!config.environment?.environmentId) throw new Error("T3 Code did not provide an environment ID.");
          environmentId = config.environment.environmentId;
        }
        const titles = await invoke<string[]>("t3_window_titles");
        if (stopped || revision !== navigationRevision) return;
        const id = threadForWindowTitles(titles, threads.value, projects.value);
        const thread = threads.value.find(t => t.id === id);
        if (thread && ((hideSnoozed.value && isThreadSnoozed(thread))
          || (autoCloseSettled.value && isThreadSettled(thread)))) { lastWindowId = ""; return; }
        if (id && id !== lastWindowId && id !== selectedId.value) {
          incomingId.value = id;
          selectTab(id);
        }
        lastWindowId = id;
      } catch (error) {
        if (!stopped) syncError.value = String(error);
      } finally {
        if (!stopped) timer = setTimeout(poll, 900);
      }
    }
    void poll();
  });
  watch(selectedId, id => {
    client.selectThread(id);
    const incoming = incomingId.value === id;
    incomingId.value = "";
    if (incoming || !id || !environmentId || !syncEnabled.value || !connected.value) return;
    ++navigationRevision;
    void invoke("t3_open_thread", { environmentId, threadId: id })
      .catch(error => { syncError.value = String(error); });
  });

  const activityByThread = new Map<string, ReturnType<typeof chatActivity>>();
  const changedProjections = new Set<string>();
  let chatSyncQueued = false, chatDisposed = false;
  client.onChange = (changedThreadId) => {
    if (changedThreadId) changedProjections.add(changedThreadId);
    if (chatSyncQueued || chatDisposed) return;
    chatSyncQueued = true;
    queueMicrotask(() => {
      chatSyncQueued = false;
      if (chatDisposed) return;
      connected.value = client.status === "connected";
      error.value = client.error;
      const shellChanged = threads.value !== client.threads || projects.value !== client.projects;
      threads.value = client.threads;
      projects.value = client.projects;
      if (connected.value && (shellChanged || !changedProjections.size)) client.watchThreads(
        threads.value.filter(thread => !thread.deletedAt && (!thread.archivedAt || tabs.value.ids.includes(thread.id))).map(thread => thread.id),
      );
      activity.value = updateChatActivities(activityByThread, client.projections, changedProjections);
      changedProjections.clear();
    });
  };

  async function pair(pairing: string, server: string) {
    if (!desktop()) throw new Error("Pairing is available in the desktop app.");
    const input = parsePairing(pairing, server);
    await invoke("t3_pair", input);
    origin.value = input.origin;
    await client.connect();
    if (client.status !== "connected") throw new Error(client.error || "Could not connect to T3 Code.");
  }
  async function settle(id: string) {
    if (!connected.value || example.value)
      throw new Error("Connect T3 Code to settle this conversation.");
    if (settlingId.value)
      throw new Error(
        "Wait for the current conversation action to finish, then try again.",
      );
    settlingId.value = id;
    error.value = "";
    try {
      await client.settle(id);
    } finally {
      settlingId.value = "";
    }
  }
  onMounted(async () => {
    if (desktop()) {
      try {
        const saved = await invoke<string | null>("t3_restore");
        if (chatDisposed) return;
        if (saved) {
          origin.value = saved;
          await client.connect();
        } else {
          const found = await invoke<string | null>("t3_discover");
          if (found) origin.value = found;
        }
      } catch (e) {
        error.value = String(e);
      }
    }
  });
  onUnmounted(() => {
    chatDisposed = true;
    client.disconnect();
  });
  return {
    threads, projects, connected, origin, activity, syncEnabled, syncError, setThreadSync, pair, settle,
    connectionError: computed(() => connected.value ? "" : error.value),
    stop: (thread: T3Thread) => client.stop(thread),
  };
}
