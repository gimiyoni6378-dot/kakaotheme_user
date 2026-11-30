const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm"),
  { webcrypto } = require("node:crypto"),
  { JSDOM } = require("jsdom");
test("transient failure resumes one build, auto-downloads locally and reuses the browser APK cache", async () => {
  const dom = new JSDOM('<button id="exportAndroid"></button>', {
      url: "https://unit.test/editor/",
      runScripts: "outside-only",
    }),
    w = dom.window,
    context = dom.getInternalVMContext(),
    values = new Map(),
    downloads = [];
  let sessions = 0,
    builds = 0,
    polls = 0,
    files = 0,
    exports = 0,
    fetches = 0;
  const theme = { name: "검증", bg: "#123456" };
  Object.defineProperty(w, "crypto", { value: webcrypto });
  Object.assign(w, {
    Blob,
    structuredClone,
    Response,
    URL,
    TextEncoder,
    AbortSignal,
    setTimeout: (fn) => {
      fn();
      return 0;
    },
    toast: () => {},
    safeName: (n) => n,
    current: () => structuredClone(theme),
    ANDROID_APK_SERVICE: "https://service.unit.test",
    THEME_DESIGN: { spec: { version: 7 } },
    ANDROID_THEME_EXPORTER: {
      build: async () => {
        exports++;
        return { zip: new Blob(["project"]), name: "검증" };
      },
    },
    caches: {
      open: async () => ({
        match: async (key) => values.get(key)?.clone(),
        put: async (key, res) => values.set(key, res.clone()),
        keys: async () => [...values.keys()],
        delete: async (key) => values.delete(key),
      }),
    },
    fetch: async (input, options) => {
      fetches++;
      const path = new URL(input).pathname;
      if (path === "/api/session") {
        sessions++;
        return new Response(
          JSON.stringify({
            builderUrl: "https://builder.unit.test",
            token: "test-capability",
            expiresAt: Date.now() + 600000,
            bubbleRendererVersion: 2,
            designSpecVersion: 7,
          }),
        );
      }
      if (path === "/build") {
        builds++;
        assert.equal(options.method, "POST");
        return new Response(JSON.stringify({ jobId: "job" }));
      }
      if (path === "/status/job") {
        polls++;
        if (polls <= 3) throw Error("temporary offline");
        return new Response(JSON.stringify({ done: true }));
      }
      if (path === "/download/job") {
        files++;
        if (files === 1) return new Response("temporary", { status: 503 });
        return new Response(new Uint8Array([80, 75, 3, 4]));
      }
      throw Error("Unexpected request");
    },
  });
  w.console.error = () => {};
  w.HTMLAnchorElement.prototype.click = function () {
    downloads.push({ name: this.download, url: this.href });
  };
  vm.runInContext(fs.readFileSync("android-export.js", "utf8"), context);
  await w.exportAndroidApk();
  assert.match(w.document.querySelector("button").textContent, /이어받기/);
  await w.exportAndroidApk();
  assert.equal(sessions, 1);
  assert.equal(builds, 1);
  assert.equal(exports, 1);
  assert.equal(files, 2);
  assert.equal(downloads.length, 1);
  assert.equal(new URL(downloads[0].url).protocol, "blob:");
  const count = fetches;
  await w.exportAndroidApk();
  assert.equal(fetches, count);
  assert.equal(downloads.length, 2);
  vm.runInContext(
    "androidReadyDownload=null;androidPendingBuild=null",
    context,
  );
  await w.exportAndroidApk();
  assert.equal(fetches, count);
  assert.equal(downloads.length, 3);
  assert.equal(values.size, 1);
  assert(![...values.keys()][0].includes("test-capability"));
  theme.bg = "#654321";
  await w.exportAndroidApk();
  assert.equal(builds, 2);
  dom.window.close();
});
