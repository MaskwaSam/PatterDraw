import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const script = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
const origin = "chrome-extension://patterdraw/";
const editorUrl = origin + "index.html";

function tabEvent() {
  const listeners = new Set();
  return {
    addListener: (fn) => listeners.add(fn),
    removeListener: (fn) => listeners.delete(fn),
    emit: (...args) => listeners.forEach((fn) => fn(...args)),
    size: () => listeners.size,
  };
}

function launcher() {
  const action = tabEvent();
  const activated = [];
  const created = [];
  const focused = [];
  const tabs = {
    onUpdated: tabEvent(),
    onRemoved: tabEvent(),
    async query(filter) {
      assert.deepEqual({ ...filter }, { url: editorUrl });
      return [{ id: 42, url: editorUrl, discarded: true, status: "unloaded" }];
    },
    async update(id, change) {
      assert.deepEqual({ ...change }, { active: true });
      activated.push(id);
      return { id, windowId: 3, status: "loading" };
    },
    async get(id) { return { id, status: "loading" }; },
    async create({ url }) {
      created.push(url);
      return { id: 43, status: "complete" };
    },
  };
  const chrome = {
    action: { onClicked: action },
    runtime: {
      getURL: (file) => origin + file,
      // Memory Saver unloads the renderer, so no TAB context survives.
      async getContexts({ contextTypes, documentUrls }) {
        assert.deepEqual([...contextTypes], ["TAB"]);
        assert.deepEqual([...documentUrls], [editorUrl]);
        return [];
      },
    },
    tabs,
    windows: { async update(id, change) { if (change.focused) focused.push(id); } },
  };
  vm.runInNewContext(script, { chrome, setTimeout, clearTimeout });
  async function click() {
    action.emit();
    await new Promise((resolve) => setImmediate(resolve));
  }
  return { activated, created, focused, chrome, tabs, click };
}

test("the toolbar wakes an unloaded editor and coalesces repeated clicks until it loads", async () => {
  const { click, activated, created, focused, tabs } = launcher();
  await click();
  tabs.onUpdated.emit(7, { status: "complete" });
  await click();
  tabs.onUpdated.emit(42, { status: "complete" });
  assert.deepEqual(activated, [42]);
  assert.deepEqual(focused, [3]);
  assert.deepEqual(created, []);
  assert.equal(tabs.onUpdated.size(), 0);
  assert.equal(tabs.onRemoved.size(), 0);
});

test("a live editor takes precedence over a discarded copy", async () => {
  const { click, chrome, tabs, activated, created } = launcher();
  chrome.runtime.getContexts = async () => [{ tabId: 11 }];
  await click();
  tabs.onRemoved.emit(11);
  assert.deepEqual(activated, [11]);
  assert.deepEqual(created, []);
});

test("an editor with a URL fragment is the same document", async () => {
  const { click, tabs, activated, created } = launcher();
  tabs.query = async () => [{ id: 15, url: editorUrl + "#lesson", discarded: true }];
  await click();
  tabs.onUpdated.emit(15, { status: "complete" });
  assert.deepEqual(activated, [15]);
  assert.deepEqual(created, []);
});

test("a failed window focus does not create a second writer after tab activation", async () => {
  const { click, chrome, tabs, activated, created } = launcher();
  chrome.windows.update = async () => { throw new Error("Window cannot be focused"); };
  await click();
  tabs.onUpdated.emit(42, { status: "complete" });
  assert.deepEqual(activated, [42]);
  assert.deepEqual(created, []);
});

test("a closed editor or a different extension page cannot swallow a toolbar click", async () => {
  const { click, tabs, created, activated } = launcher();
  tabs.query = async () => [
    { id: 23, url: origin + "other.html" },
    { id: 42, url: editorUrl, discarded: true },
  ];
  tabs.update = async (id) => {
    activated.push(id);
    throw new Error("Tab already closed");
  };
  await click();
  assert.deepEqual(activated, [42]);
  assert.deepEqual(created, [editorUrl]);
});
