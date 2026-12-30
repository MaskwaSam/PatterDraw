// Look up only our own editor. No access to other sites or browsing history.
const editorUrl = chrome.runtime.getURL("index.html");
let opening;

function waitForEditorTab(tabId) {
  // Creating or waking a tab can finish before its document is ready.
  // Coalesce repeated toolbar clicks until that tab loads or is closed.
  return new Promise((resolve) => {
    const loaded = (id, change) => {
      if (id === tabId && change.status === "complete") finish();
    };
    const removed = (id) => {
      if (id === tabId) finish();
    };
    const timeout = setTimeout(finish, 10_000);
    function finish() {
      clearTimeout(timeout);
      chrome.tabs.onUpdated.removeListener(loaded);
      chrome.tabs.onRemoved.removeListener(removed);
      resolve();
    }
    chrome.tabs.onUpdated.addListener(loaded);
    chrome.tabs.onRemoved.addListener(removed);
    // The local page might already have loaded before listener registration.
    chrome.tabs.get(tabId).then(({ status }) => loaded(tabId, { status }), finish);
  });
}

async function activateEditor(tabId) {
  let tab;
  try {
    tab = await chrome.tabs.update(tabId, { active: true });
  } catch {
    // The editor may have closed between lookup and activation.
    return false;
  }
  // A focus failure doesn't mean the activated editor needs a second copy.
  await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
  if (tab.status !== "complete") await waitForEditorTab(tabId);
  return true;
}

async function openEditor() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["TAB"],
    documentUrls: [editorUrl],
  });
  for (const { tabId } of contexts) {
    if (await activateEditor(tabId)) return;
  }
  // Memory Saver can discard the document and replace its tab ID. Look up
  // only our own editor URL, which is visible without a tabs permission.
  const editors = await chrome.tabs.query({ url: editorUrl });
  for (const tab of editors) {
    // A fragment keeps the same editor document. During navigation Chrome
    // can expose its destination as pendingUrl before the document commits.
    const documentUrl = (tab.pendingUrl || tab.url)?.split("#", 1)[0];
    if (tab.id !== undefined && documentUrl === editorUrl && await activateEditor(tab.id)) return;
  }
  const tab = await chrome.tabs.create({ url: editorUrl });
  if (tab.id !== undefined && tab.status !== "complete") await waitForEditorTab(tab.id);
}

chrome.action.onClicked.addListener(() => {
  opening ??= openEditor().finally(() => { opening = undefined; });
});
