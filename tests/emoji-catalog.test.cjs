const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm");
test("pinned Flat catalog contains every local image and rejects arbitrary sources", () => {
  const window = {},
    context = vm.createContext({ window });
  vm.runInContext(fs.readFileSync("fluent-emoji-data.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("theme-emoji.js", "utf8"), context);
  const emoji = window.THEME_EMOJI;
  assert.equal(emoji.items.length, 3145);
  assert.equal(new Set(emoji.items.map((item) => item.id)).size, 3145);
  for (const item of emoji.items) {
    assert(/^[a-f0-9]{20}$/.test(item.id));
    assert(emoji.categories.some(([id]) => id === item.category));
    const svg = fs.readFileSync(emoji.source(item.id), "utf8");
    assert(svg.includes("<svg"));
    assert(!/<script|<image|href=/i.test(svg));
  }
  assert.throws(() => emoji.source("../../private"));
  assert.equal(emoji.get("https://untrusted.test/image.svg"), null);
});
