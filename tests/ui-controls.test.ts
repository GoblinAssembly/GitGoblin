// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { compileScript, parse } from "@vue/compiler-sfc";
import { ModuleKind, transpile } from "typescript";
import * as Vue from "vue";
import * as Reka from "reka-ui";
import * as Icons from "lucide-vue-next";
import * as theme from '../app/composables/useTheme';
import * as reorderAnimation from '../app/composables/useReorderAnimation';
import * as sidebar from '../app/lib/sidebar';
import { afterEach, expect, it, vi } from "vitest";

const repositoryNative = { desktop: vi.fn(() => false), git: vi.fn() };

// Exercise the production templates and Reka controls, including their portals.
function component(name: string): Vue.Component {
  const { descriptor } = parse(
    readFileSync(`app/components/${name}.vue`, "utf8"),
  );
  const compiled = compileScript(descriptor, {
    id: name,
    inlineTemplate: true,
  });
  const exports: { default?: Vue.Component } = {};
  const modules = {
    vue: Vue,
    "reka-ui": Reka,
    "lucide-vue-next": Icons,
    "~/composables/useTheme": theme,
    "~/composables/useReorderAnimation": reorderAnimation,
    "~/lib/sidebar": sidebar,
    "~/lib/native": repositoryNative,
  };
  new Function(
    "require",
    "exports",
    transpile(compiled.content, { module: ModuleKind.CommonJS }),
  )(
    (name: keyof typeof modules) =>
      name.endsWith(".vue")
        ? { default: component(name.split("/").at(-1)!.replace(".vue", "")) }
        : modules[name],
    exports,
  );
  return exports.default!;
}
const AppSelect = component("AppSelect"),
  AppDialog = component("AppDialog"),
  ContextMenu = component("ContextMenu");
const AppButton = component("AppButton"),
  AppInput = component("AppInput"),
  AppTextarea = component("AppTextarea");
const cleanup: (() => void)[] = [];
function mount(render: () => Vue.VNode, components: Record<string, Vue.Component> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  const app = Vue.createApp({ setup: () => render });
  app.component('AppButton', AppButton);
  app.component('AppInput', AppInput);
  app.component('AppDialog', AppDialog);
  app.component('AppDialogPanel', component('AppDialogPanel'));
  for (const [name, componentValue] of Object.entries(components)) app.component(name, componentValue);
  app.mount(host);
  cleanup.push(() => {
    app.unmount();
    host.remove();
  });
  return host;
}
function key(element: Element, key: string) {
  element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
}
afterEach(async () => {
  cleanup
    .splice(0)
    .reverse()
    .forEach((fn) => fn());
  await Vue.nextTick();
  document.body.innerHTML = "";
});

it("resizes a horizontal split from its current height and resets the saved size", async () => {
  const handle = component("ResizeHandle");
  const update = vi.fn();
  const host = mount(() => Vue.h(handle, {
    label: "Resize file groups", controls: "unstaged staged", storageKey: "test.splitHeight",
    min: 60, max: 400, horizontal: true, "onUpdate:modelValue": update,
  }));
  const separator = host.querySelector<HTMLElement>('[role="separator"]')!;
  separator.parentElement!.getBoundingClientRect = () => new DOMRect(0, 0, 500, 284);
  key(separator, "ArrowUp");
  expect(update).toHaveBeenLastCalledWith(268);
  expect(localStorage.getItem("test.splitHeight")).toBe("268");
  separator.dispatchEvent(new MouseEvent("dblclick"));
  expect(update).toHaveBeenLastCalledWith(undefined);
  expect(localStorage.getItem("test.splitHeight")).toBeNull();
});

it("keeps native button refs and forwards disabled, click, and submit behavior", async () => {
  const button = Vue.ref<HTMLButtonElement>(),
    submit = vi.fn(),
    click = vi.fn();
  const disabled = Vue.ref(false);
  mount(() =>
    Vue.h(
      "form",
      {
        onSubmit: (event: Event) => {
          event.preventDefault();
          submit();
        },
      },
      [
        Vue.h(
          AppButton,
          {
            ref: button,
            type: "submit",
            disabled: disabled.value,
            variant: "primary",
            onClick: click,
          },
          { default: () => "Save" },
        ),
      ],
    ),
  );
  expect(button.value).toBeInstanceOf(HTMLButtonElement);
  button.value!.focus();
  expect(document.activeElement).toBe(button.value);
  button.value!.click();
  expect(click).toHaveBeenCalledOnce();
  expect(submit).toHaveBeenCalledOnce();
  disabled.value = true;
  await Vue.nextTick();
  button.value!.click();
  expect(click).toHaveBeenCalledOnce();

  const row = Vue.ref<HTMLButtonElement>(), rowClick = vi.fn();
  const AppTreeRow = component('AppTreeRow');
  mount(() => Vue.h(AppTreeRow, { ref: row, onClick: rowClick }, { default: () => 'main' }));
  expect(row.value).toBeInstanceOf(HTMLButtonElement);
  expect(row.value!.textContent).toBe('main');
  row.value!.click(); expect(rowClick).toHaveBeenCalledOnce();
});

it("preserves native input models, composition, checkbox values, textarea events, and selection refs", async () => {
  const input = Vue.ref<HTMLInputElement>(),
    textarea = Vue.ref<HTMLTextAreaElement>();
  const text = Vue.ref("hello"),
    checked = Vue.ref(""),
    notes = Vue.ref("draft"),
    onInput = vi.fn();
  const host = mount(() =>
    Vue.h("div", [
      Vue.h(AppInput, {
        ref: input,
        modelValue: text.value,
        "onUpdate:modelValue": (value: string) => (text.value = value),
      }),
      Vue.h(AppInput, {
        type: "checkbox",
        "true-value": "force",
        "false-value": "",
        modelValue: checked.value,
        "onUpdate:modelValue": (value: string) => (checked.value = value),
      }),
      Vue.h(AppTextarea, {
        ref: textarea,
        modelValue: notes.value,
        "onUpdate:modelValue": (value: string) => (notes.value = value),
        onInput,
      }),
    ]),
  );
  expect(input.value).toBeInstanceOf(HTMLInputElement);
  expect(input.value!.value).toBe("hello");
  input.value!.dispatchEvent(new CompositionEvent("compositionstart"));
  input.value!.value = "composing";
  input.value!.dispatchEvent(new Event("input"));
  expect(text.value).toBe("hello");
  input.value!.dispatchEvent(new CompositionEvent("compositionend"));
  expect(text.value).toBe("composing");
  const checkbox = host.querySelector<HTMLInputElement>("[type=checkbox]")!;
  checkbox.click();
  expect(checked.value).toBe("force");
  await Vue.nextTick();
  checkbox.click();
  expect(checked.value).toBe("");
  expect(textarea.value).toBeInstanceOf(HTMLTextAreaElement);
  textarea.value!.value = "updated";
  textarea.value!.dispatchEvent(new Event("input"));
  expect(notes.value).toBe("updated");
  expect(onInput).toHaveBeenCalledOnce();
  textarea.value!.setSelectionRange(1, 3);
  expect(textarea.value!.selectionStart).toBe(1);
});

it("selects an empty provider default and skips disabled choices with the keyboard", async () => {
  const value = Vue.ref("feature");
  const host = mount(() =>
    Vue.h(AppSelect, {
      modelValue: value.value,
      "onUpdate:modelValue": (next: string) => (value.value = next),
      options: [
        { value: "", label: "Provider default" },
        { value: "blocked", label: "Unavailable", disabled: true },
        { value: "feature", label: "Feature" },
      ],
    }),
  );
  const trigger = host.querySelector("button")!;
  key(trigger, "ArrowDown");
  await vi.waitFor(() =>
    expect(document.querySelector('[role="listbox"]')).not.toBeNull(),
  );
  const choices = [...document.querySelectorAll('[role="option"]')];
  choices[2]!.focus();
  key(choices[2]!, "Home");
  await vi.waitFor(() => expect(document.activeElement).toBe(choices[0]));
  key(choices[0]!, "ArrowDown");
  await vi.waitFor(() => expect(document.activeElement).toBe(choices[2]));
  key(choices[2]!, "Home");
  await vi.waitFor(() => expect(document.activeElement).toBe(choices[0]));
  key(choices[0]!, "Enter");
  await vi.waitFor(() => expect(value.value).toBe(""));
  expect(trigger.textContent).toContain("Provider default");
});

it("keeps a busy dialog open and restores focus to its opener when dismissed", async () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const open = Vue.ref(true),
    dismissible = Vue.ref(false);
  mount(() =>
    open.value
      ? Vue.h(
          AppDialog,
          {
            title: "Save changes",
            dismissible: dismissible.value,
            onClose: () => (open.value = false),
          },
          {
            default: () =>
              Vue.h("button", { id: "save-dialog-action" }, "Save"),
          },
        )
      : Vue.h("span"),
  );
  await vi.waitFor(() =>
    expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
  );
  const action = document.querySelector("#save-dialog-action")!;
  key(action, "Escape");
  await Vue.nextTick();
  expect(open.value).toBe(true);
  dismissible.value = true;
  await Vue.nextTick();
  key(action, "Escape");
  await vi.waitFor(() =>
    expect(document.querySelector('[role="dialog"]')).toBeNull(),
  );
  await vi.waitFor(() => expect(document.activeElement).toBe(opener));
});

it("opens a context menu at a requested location and invokes the chosen action", async () => {
  const menu = Vue.ref<any>(),
    run = vi.fn();
  const host = mount(() =>
    Vue.h("div", [
      Vue.h(
        "button",
        {
          onContextmenu: (event: MouseEvent) =>
            menu.value.open(event, [{ label: "Open file", run }]),
        },
        "File",
      ),
      Vue.h(ContextMenu, { ref: menu }),
    ]),
  );
  host.querySelector("button")!.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      clientX: 100,
      clientY: 120,
    }),
  );
  await vi.waitFor(() =>
    expect(document.querySelector('[role="menuitem"]')).not.toBeNull(),
  );
  const item = document.querySelector('[role="menuitem"]')!;
  item.focus();
  key(item, "Enter");
  await vi.waitFor(() => expect(run).toHaveBeenCalledOnce());
  await vi.waitFor(() =>
    expect(document.querySelector('[role="menu"]')).toBeNull(),
  );
});

it('navigates settings categories and appearance tabs by keyboard', async () => {
  const settings = component('AppSettings');
  const chosen = vi.fn();
  mount(() => Vue.h(settings, { theme: 'system', error: '', onTheme: chosen }));
  await Vue.nextTick();
  const midnight = document.querySelector<HTMLButtonElement>('button[aria-label="Midnight"]')!;
  expect(midnight.getAttribute('aria-pressed')).toBe('false');
  const system = document.querySelector('button[aria-label="System"][aria-pressed="true"]')!;
  expect(system.querySelector('svg')).not.toBeNull();
  midnight.click();
  expect(chosen).toHaveBeenCalledWith('midnight');
  document.querySelector<HTMLButtonElement>('button[aria-label="Graphite"]')!.click();
  expect(chosen).toHaveBeenCalledWith('graphite');
  const themeTab = document.querySelector<HTMLButtonElement>('[aria-label="Appearance settings"] [role="tab"][aria-selected="true"]')!;
  expect(themeTab.textContent).toBe('Theme');
  themeTab.focus();
  key(themeTab, 'ArrowRight');
  await Vue.nextTick(); await Vue.nextTick();
  expect(document.activeElement?.textContent).toBe('Compact mode');
  expect(document.activeElement?.getAttribute('aria-selected')).toBe('true');
  await vi.waitFor(() => expect(document.getElementById(themeTab.getAttribute('aria-controls')!)?.hidden).toBe(true));

  const appearance = document.querySelector<HTMLButtonElement>('[aria-label="Settings categories"] [role="tab"][aria-selected="true"]')!;
  appearance.focus();
  key(appearance, 'ArrowDown');
  await Vue.nextTick(); await Vue.nextTick();
  expect(document.activeElement?.textContent).toContain('Shortcuts');
});

it("controls Repository tabs independently of Compact mode", async () => {
  const settings = component("AppSettings");
  const compactMode = Vue.ref(false);
  const showRepositoryTabs = Vue.ref(false);
  mount(() => Vue.h(settings, {
    theme: "system",
    error: "",
    compactMode: compactMode.value,
    "onUpdate:compactMode": (value: boolean) => { compactMode.value = value; },
    showRepositoryTabs: showRepositoryTabs.value,
    "onUpdate:showRepositoryTabs": (value: boolean) => { showRepositoryTabs.value = value; },
  }));
  await Vue.nextTick();
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Appearance settings"] [role="tab"]')];
  const toolbar = tabs.find(tab => tab.textContent === "Toolbar")!;
  const compact = tabs.find(tab => tab.textContent === "Compact mode")!;
  const panel = (tab: HTMLButtonElement) => document.getElementById(tab.getAttribute("aria-controls")!);
  toolbar.focus();
  await vi.waitFor(() => expect(panel(toolbar)?.querySelector('[role="switch"]')).not.toBeNull());
  const repoSwitch = panel(toolbar)!.querySelector<HTMLInputElement>('[role="switch"]')!;
  expect(repoSwitch.labels?.[0]?.textContent?.trim()).toBe("Repository tabs");
  expect(compactMode.value).toBe(false);
  repoSwitch.click();
  expect(showRepositoryTabs.value).toBe(true);

  compact.focus();
  await vi.waitFor(() => expect(panel(compact)?.querySelectorAll('[role="switch"]')).toHaveLength(1));
  panel(compact)!.querySelector<HTMLInputElement>('[role="switch"]')!.click();
  expect(compactMode.value).toBe(true);
  expect(showRepositoryTabs.value).toBe(true);

  toolbar.focus();
  await vi.waitFor(() => expect(panel(toolbar)?.querySelector<HTMLInputElement>('[role="switch"]')?.checked).toBe(true));
  panel(toolbar)!.querySelector<HTMLInputElement>('[role="switch"]')!.click();
  expect(showRepositoryTabs.value).toBe(false);
  expect(compactMode.value).toBe(true);
});

it("chooses where the Git toolbar appears", async () => {
  const settings = component("AppSettings");
  const position = Vue.ref<"left" | "right" | "above">("right");
  mount(() => Vue.h(settings, {
    theme: "system",
    error: "",
    gitToolbarPosition: position.value,
    "onUpdate:gitToolbarPosition": (value: typeof position.value) => { position.value = value; },
  }));
  await Vue.nextTick();
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Appearance settings"] [role="tab"]')];
  tabs.find(tab => tab.textContent === "Toolbar")!.focus();
  await vi.waitFor(() => expect(document.querySelector('input[name="git-toolbar-position"]')).not.toBeNull());
  const radio = (value: string) => document.querySelector<HTMLInputElement>(`input[name="git-toolbar-position"][value="${value}"]`)!;
  for (const side of ["left", "right", "above"]) {
    const preview = radio(side).closest("label")?.querySelector(`.toolbar-layout[data-position="${side}"]`);
    expect(preview?.getAttribute("aria-hidden")).toBe("true");
    expect(preview?.querySelector(".toolbar-layout-actions")).not.toBeNull();
  }
  expect(radio("right").checked).toBe(true);
  radio("above").closest("label")!.click();
  expect(position.value).toBe("above");
  await Vue.nextTick();
  radio("left").click();
  expect(position.value).toBe("left");
});

it("animates, cancels and saves a dragged sidebar order, and supports keyboard moves", async () => {
  const media = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: false } as MediaQueryList);
  cleanup.push(() => media.mockRestore());
  const settings = component("AppSettings");
  const order = Vue.ref(sidebar.restoreSidebarSectionOrder());
  mount(() => Vue.h(settings, {
    theme: "system",
    error: "",
    sidebarSectionOrder: order.value,
    "onUpdate:sidebarSectionOrder": (value: sidebar.SidebarSection[]) => { order.value = value; },
  }));
  await Vue.nextTick();
  const selector = '[aria-label="Reorder Worktrees"]';
  expect(document.querySelector(selector)).toBeNull();
  const appearanceTabs = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Appearance settings"] [role="tab"]')];
  appearanceTabs.find(tab => tab.textContent === 'Sidebar')!.focus();
  await vi.waitFor(() => expect(document.querySelector(selector)).not.toBeNull());
  const handle = document.querySelector<HTMLButtonElement>(selector)!;
  const row = handle.closest('li')!;
  const list = row.closest('ol')!;
  handle.setPointerCapture = vi.fn();
  list.getBoundingClientRect = () => new DOMRect(0, 0, 200, 160);
  for (const [index, section] of [...list.querySelectorAll('li')].entries()) {
    Object.defineProperties(section, {
      offsetTop: { get: () => Number(section.style.order || index) * 32 },
      offsetHeight: { value: 32 },
    });
    section.getBoundingClientRect = () => new DOMRect(0, section.offsetTop, 200, 32);
    section.animate = vi.fn().mockReturnValue({ cancel: vi.fn() });
  }
  function pointer(type: string, clientY: number) {
    handle.dispatchEvent(new PointerEvent(type, {
      bubbles: true, isPrimary: true, pointerId: 1, clientX: 180, clientY,
    }));
  }

  pointer('pointerdown', 48);
  pointer('pointermove', 85);
  await Vue.nextTick();
  expect(row.style.order).toBe('2');
  await Vue.nextTick();
  expect(list.querySelector('[data-sidebar-section="remotes"]')?.animate).toHaveBeenCalledWith(
    [{ transform: "translateY(32px)" }, { transform: "translateY(0)" }],
    { duration: 160, easing: "ease-out" },
  );
  expect(order.value).toEqual(["branches", "worktrees", "remotes", "tags", "stashes"]);
  pointer('pointerup', 180);
  await Vue.nextTick();
  expect(row.style.order).toBe('');
  expect(order.value[1]).toBe('worktrees');

  pointer('pointerdown', 48);
  pointer('pointermove', 85);
  await Vue.nextTick();
  pointer('pointerup', 85);
  await Vue.nextTick();
  expect(order.value).toEqual(["branches", "remotes", "worktrees", "tags", "stashes"]);
  expect([...list.children].map(section => section.textContent?.trim()))
    .toEqual(["Branches", "Remotes", "Worktrees", "Tags", "Stashes"]);
  key(handle, 'ArrowUp');
  await Vue.nextTick();
  expect(order.value[1]).toBe('worktrees');
});

it("opens a context menu for a remote that has no fetched branches", async () => {
  const branchTree = component("BranchTree");
  const remoteContext = vi.fn();
  const host = mount(() => Vue.h(branchTree, {
    nodes: [{ name: "upstream", path: "upstream", remote: "upstream", children: [] }],
    onRemoteContext: remoteContext,
  }), { AppTreeRow: component("AppTreeRow") });
  const remote = host.querySelector("summary")!;
  expect(remote.getAttribute("aria-haspopup")).toBe("menu");
  remote.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
  expect(remoteContext.mock.calls[0]?.[1]).toBe("upstream");
});

it("searches Quick Launch and runs the selected command with the keyboard", async () => {
  const quickLaunch = component("GitQuickLaunch");
  const selected = vi.fn();
  const commands = [
    { label: "Create branch", run: vi.fn() },
    { label: "Create tag", run: vi.fn() },
    { label: "Delete tag", disabled: true, run: vi.fn() },
  ];
  mount(() => Vue.h(quickLaunch, { commands, onSelect: selected }));
  await vi.waitFor(() => expect(document.activeElement?.getAttribute("aria-label")).toBe("Search Git commands"));
  const search = document.activeElement as HTMLInputElement;
  search.value = "create";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await Vue.nextTick();
  expect([...document.querySelectorAll('[role="option"]')].map(option => option.textContent?.trim()))
    .toEqual(["Create branch", "Create tag"]);
  key(search, "ArrowDown");
  await Vue.nextTick();
  expect(search.getAttribute("aria-activedescendant")).toBe("git-command-1");
  key(search, "Enter");
  expect(selected).toHaveBeenCalledWith(commands[1]);
  search.value = "tag delete";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await Vue.nextTick();
  expect(document.querySelector('[role="status"]')?.textContent).toBe("No matching commands");
});

it("previews nested branches on a single click when double-click checkout is enabled", async () => {
  const branchTree = component("BranchTree");
  const checkedOut = vi.fn();
  const previewed = vi.fn();
  const doubleClickCheckout = Vue.ref(false);
  const local = { name: "refs/heads/topic/local" };
  const remote = { name: "refs/remotes/origin/remote" };
  const nodes = [{
    path: "topic",
    name: "topic",
    children: [
      { path: "topic/local", name: "local", branch: local, children: [] },
      { path: "topic/remote", name: "remote", branch: remote, children: [] },
    ],
  }];
  const host = mount(() => Vue.h(branchTree, { nodes, doubleClickCheckout: doubleClickCheckout.value, onSelect: checkedOut, onPreview: previewed }),
    { BranchTree: branchTree, AppTreeRow: component("AppTreeRow") });
  const click = (row: HTMLButtonElement, detail: number) => row.dispatchEvent(new MouseEvent("click", { detail, bubbles: true }));
  const [localRow, remoteRow] = host.querySelectorAll<HTMLButtonElement>(".branch-row > .tree-row");
  click(localRow!, 1);
  click(localRow!, 2);
  localRow!.dispatchEvent(new MouseEvent("dblclick", { detail: 2, bubbles: true }));
  expect(checkedOut.mock.calls).toEqual([[local]]);
  expect(previewed).not.toHaveBeenCalled();

  doubleClickCheckout.value = true;
  await Vue.nextTick();
  click(remoteRow!, 1);
  click(remoteRow!, 2);
  expect(previewed.mock.calls).toEqual([[remote]]);
  expect(checkedOut.mock.calls).toEqual([[local]]);
  remoteRow!.dispatchEvent(new MouseEvent("dblclick", { detail: 2, bubbles: true }));
  click(localRow!, 0);
  expect(checkedOut.mock.calls).toEqual([[local], [remote], [local]]);
  expect(previewed.mock.calls).toEqual([[remote]]);
});

it("marks both active and inactive repositories with local changes", async () => {
  const repositoryTabs = component("RepositoryTabs");
  const tabs = ["a", "b", "c"].map(id => ({ id, path: id, name: id, favorite: false }));
  const worktree = Vue.ref({ id: "a", dirty: true });
  repositoryNative.desktop.mockReturnValue(true);
  repositoryNative.git.mockResolvedValueOnce([{ path: "edit.txt" }]).mockRejectedValueOnce(new Error("Folder unavailable"));
  vi.useFakeTimers();
  cleanup.push(() => {
    vi.useRealTimers();
    repositoryNative.desktop.mockReset().mockReturnValue(false);
    repositoryNative.git.mockReset();
  });
  const host = mount(() => Vue.h(repositoryTabs, {
    tabs,
    active: "a",
    busy: false,
    worktree: worktree.value,
    order: [],
  }));

  await vi.waitFor(() => expect(host.querySelector('[aria-label="b, local changes"]')).not.toBeNull());
  expect(host.querySelector('[aria-label="a, local changes"]')).not.toBeNull();
  expect(host.querySelector('[aria-label="c, local changes"]')).toBeNull();
  expect(repositoryNative.git.mock.calls).toEqual([
    [{ repo: "b", action: "status" }],
    [{ repo: "c", action: "status" }],
  ]);

  worktree.value = { id: "a", dirty: false };
  repositoryNative.git.mockResolvedValue([]);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(host.querySelector('[aria-label$="local changes"]')).toBeNull();
});

it.each([false, true])("previews and commits tab moves (reduced motion: %s)", async (reducedMotion) => {
  const media = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: reducedMotion } as MediaQueryList);
  cleanup.push(() => media.mockRestore());
  const componentValue = component("RepositoryTabs");
  const tabs = ["a", "b", "c"].map(id => ({ id, path: id, name: id, favorite: false }));
  const order = Vue.ref<string[]>([]);
  const select = vi.fn();
  const host = mount(() => Vue.h(componentValue, {
    tabs,
    active: "b",
    busy: false,
    order: order.value,
    "onUpdate:order": (value: string[]) => { order.value = value; },
    onSelect: select,
  }));
  function tab(id: string) {
    return host.querySelector<HTMLButtonElement>(`[data-repository-tab="${id}"]`)!;
  }
  function pointer(target: Element, type: string, x: number, y = 10) {
    target.dispatchEvent(new PointerEvent(type, {
      bubbles: true, isPrimary: true, pointerId: 1, clientX: x, clientY: y,
    }));
  }
  const first = tab("a");
  first.setPointerCapture = vi.fn();
  first.parentElement!.getBoundingClientRect = () => new DOMRect(0, 0, 300, 22);
  for (const [index, { id }] of tabs.entries()) {
    const button = tab(id);
    Object.defineProperties(button, {
      offsetLeft: { get: () => Number(button.style.order || index) * 100 },
      offsetWidth: { value: 100 },
    });
    button.getBoundingClientRect = () => new DOMRect(button.offsetLeft, 0, 100, 22);
    button.animate = vi.fn().mockReturnValue({ cancel: vi.fn() });
  }

  pointer(first, "pointerdown", 50);
  pointer(first, "pointermove", 270);
  await Vue.nextTick();
  expect(tab("a").style.order).toBe("2");
  expect(tab("a").hasAttribute("data-dragged")).toBe(true);
  await Vue.nextTick();
  if (reducedMotion) expect(tab("b").animate).not.toHaveBeenCalled();
  else expect(tab("b").animate).toHaveBeenCalledWith(
    [{ transform: "translateX(100px)" }, { transform: "translateX(0)" }],
    { duration: 160, easing: "ease-out" },
  );
  expect(order.value).toEqual([]);
  pointer(first, "pointerup", 270, 40);
  await Vue.nextTick();
  expect(tab("a").style.order).toBe("");
  expect(order.value).toEqual([]);

  pointer(first, "pointerdown", 50);
  pointer(first, "pointermove", 270);
  await Vue.nextTick();
  pointer(first, "pointerup", 270);
  first.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  await Vue.nextTick();
  expect(select).not.toHaveBeenCalled();
  expect(order.value).toEqual(["b", "c", "a"]);
  expect([...host.querySelectorAll<HTMLButtonElement>("[data-repository-tab]")].map(tab => tab.dataset.repositoryTab))
    .toEqual(order.value);
  tab("a").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true, bubbles: true }));
  await Vue.nextTick();
  expect(order.value).toEqual(["b", "a", "c"]);
});

it('pairs inside settings, keeps failed input for retry and clears it on success', async () => {
  const settings = component('AppSettings');
  const connected = Vue.ref(false);
  const pair = vi.fn().mockRejectedValueOnce(new Error('Invalid pairing code')).mockImplementationOnce(async () => { connected.value = true; });
  mount(() => Vue.h(settings, { theme: 'system', error: '', category: 't3', t3Origin: 'http://127.0.0.1:4000', t3Connected: connected.value, pairT3: pair }));
  await Vue.nextTick();
  const input = document.querySelector<HTMLInputElement>('input[type="password"]')!;
  const submit = document.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  expect(submit.disabled).toBe(true);
  expect(document.querySelector('[role="status"]')?.textContent).toBe('Not connected.');
  input.value = 'pairing-code';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await Vue.nextTick();
  const form = document.querySelector('form')!;
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(document.querySelector('[role="alert"]')?.textContent).toContain('Invalid pairing code'));
  expect(pair).toHaveBeenCalledWith('pairing-code', 'http://127.0.0.1:4000');
  expect(input.value).toBe('pairing-code');
  expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(input.value).toBe(''));
  expect(document.querySelector('[role="status"]')?.textContent).toBe('Connected to T3 Code.');
  expect(document.querySelector('[role="alert"]')).toBeNull();
});
