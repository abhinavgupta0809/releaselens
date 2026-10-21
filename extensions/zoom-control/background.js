// Worker-only helper. The runner calls these through the service worker;
// nothing here acts on its own. Tabs are matched by exact URL prefix, never "active tab".
async function findTab(urlPrefix) {
  const tabs = await chrome.tabs.query({});
  const matches = tabs.filter((t) => t.url && t.url.startsWith(urlPrefix));
  if (matches.length !== 1) throw new Error(`Expected exactly one tab for ${urlPrefix}, found ${matches.length}`);
  return matches[0];
}

globalThis.releaselensZoom = {
  async set(urlPrefix, factor, scope) {
    const tab = await findTab(urlPrefix);
    await chrome.tabs.setZoomSettings(tab.id, { mode: 'automatic', scope });
    await chrome.tabs.setZoom(tab.id, factor);
    return { tabId: tab.id, zoom: await chrome.tabs.getZoom(tab.id), settings: await chrome.tabs.getZoomSettings(tab.id) };
  },
  async get(urlPrefix) {
    const tab = await findTab(urlPrefix);
    return { tabId: tab.id, zoom: await chrome.tabs.getZoom(tab.id) };
  },
};
