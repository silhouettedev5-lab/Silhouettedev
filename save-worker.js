"use strict";

const { createStorage } = require("./storage");

let storage = null;
let storageKey = "";

function getWorkerStorage(paths) {
  const userDataPath = paths && paths.userDataPath ? paths.userDataPath : "";
  const legacyFilePath = paths && paths.legacyFilePath ? paths.legacyFilePath : "";
  const nextKey = `${userDataPath}::${legacyFilePath}`;
  if (!storage || storageKey !== nextKey) {
    storage = createStorage({ userDataPath, legacyFilePath });
    storageKey = nextKey;
  }
  return storage;
}

process.on("message", async (message) => {
  if (!message) return;
  try {
    const store = getWorkerStorage(message.paths || {});
    if (message.type === "load") {
      const data = typeof store.loadDataAsync === "function" ? await store.loadDataAsync() : store.loadData();
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || {} });
      return;
    }
    if (message.type === "save") {
      const result = typeof store.saveDataAsync === "function"
        ? await store.saveDataAsync(message.data || {}, { reason: message.reason || "save-worker" })
        : store.saveData(message.data || {}, { reason: message.reason || "save-worker" });
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: true } });
    }
  } catch (error) {
    if (process.send) process.send({
      type: message.type === "load" ? "load-result" : "save-result",
      id: message.id,
      error: error && error.message ? error.message : String(error),
      result: { success: false, error: error && error.message ? error.message : String(error) },
      data: {}
    });
  }
});

