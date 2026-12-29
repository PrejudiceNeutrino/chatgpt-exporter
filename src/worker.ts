chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (
    request?.type === "sample" &&
    sender.origin === "https://chatgpt.com" &&
    sender.frameId === 0
  ) {
    void chrome.tabs.create({
      url: chrome.runtime.getURL("editor.html#sample"),
    });
    return;
  }
  if (
    request?.type !== "preview" ||
    sender.tab?.id === undefined ||
    sender.frameId !== 0 ||
    sender.origin !== "https://chatgpt.com" ||
    !/^[-a-f0-9]{36}$/.test(request.key)
  )
    return;
  chrome.tabs
    .create({
      url: chrome.runtime.getURL(
        "editor.html#" + sender.tab.id + "/" + request.key,
      ),
    })
    .then(
      () => respond(true),
      () => respond(false),
    );
  return true;
});
chrome.action.onClicked.addListener((tab) => {
  if (tab.id !== undefined)
    chrome.tabs
      .sendMessage(tab.id, { type: "settings" })
      .catch(() => chrome.tabs.create({ url: "https://chatgpt.com/" }));
});
