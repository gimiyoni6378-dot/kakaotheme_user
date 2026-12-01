const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm");
const spec = JSON.parse(
  fs.readFileSync("android-apk-service/theme-spec.json", "utf8"),
);
async function storage() {
  const values = new Map(),
    window = {},
    localStorage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    };
  const context = vm.createContext({
    window,
    localStorage,
    structuredClone,
    Date,
    Blob,
    fetch: async () => ({ ok: true, json: async () => spec }),
  });
  vm.runInContext(fs.readFileSync("theme-design.js", "utf8"), context);
  await window.THEME_DESIGN.ready;
  context.THEME_DESIGN = window.THEME_DESIGN;
  vm.runInContext(fs.readFileSync("theme-store.js", "utf8"), context);
  return {
    store: window.THEME_STORE,
    model: window.THEME_DESIGN,
    localStorage,
  };
}
test("local projects preserve independent settings, images and crop", async () => {
  const { store, model, localStorage } = await storage();
  const first = model.normalize({
    projectId: "12345678-first",
    name: "첫 작업",
    details: { lockBg: "#123456" },
    tabs: { Friends: { normal: "#234567" } },
    images: {
      chat: {
        data: "data:image/png;base64,dGVzdA==",
        crop: { x: 10, y: 90, zoom: 2 },
      },
    },
  });
  await store.save(first);
  first.name = "저장 후 변경";
  const second = model.normalize({
    projectId: "12345678-second",
    name: "두 번째 작업",
  });
  await store.save(second);
  assert.equal((await store.list()).length, 2);
  assert.equal((await store.load(first.projectId)).name, "첫 작업");
  const restored = (await store.load(first.projectId)).design;
  assert.equal(restored.details.lockBg, "#123456");
  assert.equal(restored.tabs.Friends.normal, "#234567");
  assert.equal(restored.images.chat.crop.zoom, 2);
  assert.equal(restored.projectId, first.projectId);
  await store.remove(second.projectId);
  assert.equal(await store.load(second.projectId), undefined);
  assert.equal((await store.list()).length, 1);
  assert.equal(localStorage.getItem("talktheme-last-project"), null);
  assert.equal((await store.load(first.projectId)).name, "첫 작업");
});
test("storage failure is reported instead of claiming autosave succeeded", async () => {
  const { store, model, localStorage } = await storage();
  localStorage.setItem = () => {
    throw Error("QuotaExceededError");
  };
  await assert.rejects(
    store.save(model.normalize({ projectId: "12345678-failed" })),
    /QuotaExceededError/,
  );
});
