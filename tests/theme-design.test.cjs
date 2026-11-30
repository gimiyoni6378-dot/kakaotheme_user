const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const spec = JSON.parse(
  fs.readFileSync(
    path.join(root, "android-apk-service/theme-spec.json"),
    "utf8",
  ),
);
const source = fs.readFileSync(path.join(root, "theme-design.js"), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));

async function model() {
  const window = {};
  const context = vm.createContext({
    window,
    structuredClone,
    Date,
    fetch: async () => ({ ok: true, json: async () => structuredClone(spec) }),
  });
  vm.runInContext(source, context);
  await window.THEME_DESIGN.ready;
  return window.THEME_DESIGN;
}

test("dark navy lock screen uses readable white title text", async () => {
  const m = await model(),
    colors = m.colors(
      m.normalize({ ...spec.defaults, bg: "#101C30", ink: "#172740" }),
    );
  assert.equal(colors.lockTitle, "#FFFFFF");
  assert(m.contrast(colors.lockTitle, colors.lockBg) >= 4.5);
});

test("send arrows keep contrast when foreground and background settings are identical", async () => {
  const m = await model();
  for (const bg of ["#000000", "#FFFFFF", "#777777", "#A899C8"]) {
    const design = m.normalize({
        ...spec.defaults,
        ink: bg,
        details: { sendButtonBg: bg, sendButtonInk: bg },
      }),
      colors = m.colors(design);
    assert.equal(colors.sendButtonBg, bg);
    assert(m.contrast(colors.sendButtonInk, colors.sendButtonBg) >= 3);
  }
  const colors = m.colors(
    m.normalize({
      ...spec.defaults,
      details: { sendButtonBg: "#000000", sendButtonInk: "#FFFFFF" },
    }),
  );
  assert.equal(colors.sendButtonInk, "#FFFFFF");
});

test("common templates, six colors and role padding come from one specification", async () => {
  const m = await model();
  assert.deepEqual(Object.keys(m.spec.bubble.styles), [
    "square",
    "rounded",
    "roundtail",
    "seed",
    "folded",
    "diagonal",
  ]);
  assert.equal(m.spec.colors.length, 6);
  assert.equal(m.padding("send"), "14px 23px 10px 11px");
  assert.equal(
    m.padding("receive", "px", ["top", "left", "bottom", "right"]),
    "14px 23px 10px 11px",
  );
  const input = {
    ...spec.defaults,
    bg: "#aBcDeF",
    images: { chat: { data: "data:image/png;base64,dGVzdA==", name: "photo" } },
  };
  const snapshot = m.snapshot(input);
  assert.equal(snapshot.bg, "#ABCDEF");
  assert(snapshot.buildVersion >= 101 && snapshot.buildVersion <= 2100000000);
  assert(m.snapshot(input).buildVersion > snapshot.buildVersion);
  input.images.chat.data = "changed-after-click";
  assert.equal(snapshot.images.chat.data, "data:image/png;base64,dGVzdA==");
  for (const { key } of spec.colors)
    assert.equal(m.resolve("$" + key, snapshot), snapshot[key]);
});

test("legacy patterns migrate explicitly, while exports reject unsupported patterns", async () => {
  const m = await model();
  for (const bubbleStyle of ["dashed", "wave", "cloud", "__proto__"]) {
    assert.equal(
      m.normalize({ ...spec.defaults, bubbleStyle }).bubbleStyle,
      "rounded",
    );
    assert.throws(() => m.snapshot({ ...spec.defaults, bubbleStyle }));
  }
  assert.throws(() => m.snapshot({ ...spec.defaults, ink: "rgba(0,0,0,0)" }));
  assert.deepEqual(plain(m.normalize(null)), plain(m.normalize({})));
  assert.deepEqual(
    Object.fromEntries(
      Object.keys(spec.defaults).map((key) => [key, m.normalize(null)[key]]),
    ),
    {
      ...spec.defaults,
    },
  );
});

test("screen overrides, bubble states and safe crops survive independent snapshots", async () => {
  const m = await model(),
    v = m.normalize({
      ...spec.defaults,
      details: { friendBg: "#123456" },
      bubbles: {
        linked: false,
        send: { fill: "#112233" },
        sendGroup: { fill: "#223344", style: "square" },
      },
      images: {
        friends: {
          data: "data:image/png;base64,dGVzdA==",
          crop: { x: -20, y: 120, zoom: 8 },
        },
      },
    });
  assert.equal(m.colors(v).friendBg, "#123456");
  assert.equal(m.colors(v).statusInk, v.ink);
  assert.equal(m.bubble(v, "send", false).fill, "#112233");
  assert.equal(m.bubble(v, "send", true).fill, "#223344");
  assert.deepEqual(plain(v.images.friends.crop), { x: 0, y: 100, zoom: 3 });
  assert.equal(
    m.normalize({ images: { chat: { data: "javascript:alert(1)" } } }).images
      .chat,
    null,
  );
  const frozen = m.snapshot(v);
  v.details.friendBg = "#FFFFFF";
  assert.equal(frozen.details.friendBg, "#123456");
});

test("iOS and Android adapters declare support independently before common features are enabled", async () => {
  const m = await model();
  const window = {};
  const context = vm.createContext({ window });
  vm.runInContext(
    fs.readFileSync(path.join(root, "ios-export.js"), "utf8"),
    context,
  );
  vm.runInContext(
    fs.readFileSync(path.join(root, "android-project.js"), "utf8"),
    context,
  );
  assert.deepEqual(Object.keys(window).sort(), [
    "ANDROID_THEME_EXPORTER",
    "IOS_THEME_EXPORTER",
  ]);
  assert.equal(vm.runInContext("typeof glyphAsset", context), "undefined");
  assert.equal(vm.runInContext("typeof androidResource", context), "undefined");
  m.assertSupport("iOS", window.IOS_THEME_EXPORTER);
  m.assertSupport("Android", window.ANDROID_THEME_EXPORTER);
  const incomplete = {
    features: window.ANDROID_THEME_EXPORTER.features.filter(
      (f) => f !== "chat.image",
    ),
  };
  assert.throws(
    () => m.assertSupport("Android", incomplete),
    (error) => {
      assert.deepEqual(plain(error.unsupportedFeatures), ["chat.image"]);
      return true;
    },
  );
  assert(
    !fs
      .readFileSync(path.join(root, "ios-export.js"), "utf8")
      .includes("src/main/"),
  );
  assert(
    !fs
      .readFileSync(path.join(root, "android-project.js"), "utf8")
      .includes("KakaoTalkTheme.css"),
  );
  assert.equal(
    m.padding("send", "px", undefined, spec.bubble.strokeWidth),
    "13px 22px 9px 10px",
  );
});
