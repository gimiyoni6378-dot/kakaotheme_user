// Node DOM/graphics unit tests only. This does not open or validate a browser.
const fs = require("node:fs/promises"),
  path = require("node:path"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const root = path.resolve(__dirname, "..");
const output = path.join(root, ".test-output");
function canvas(width = 300, height = 150) {
  const c = createCanvas(width, height),
    ctx = c.getContext("2d");
  const proxy = new Proxy(ctx, {
    get(t, k) {
      if (k === "drawImage")
        return (image, ...args) => t.drawImage(image.native || image, ...args);
      const v = t[k];
      return typeof v === "function" ? v.bind(t) : v;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  });
  c.getContext = () => proxy;
  c.toBlob = (callback) =>
    c.encode("png").then((buffer) => callback(new Blob([buffer])));
  return c;
}
class UnitImage {
  set src(data) {
    this.loaded = loadImage(data).then((image) => {
      this.native = image;
      this.naturalWidth = image.width;
      this.naturalHeight = image.height;
    });
  }
  decode() {
    return this.loaded;
  }
}
function unzip(blob) {
  return blob.arrayBuffer().then((ab) => {
    const b = Buffer.from(ab),
      files = new Map();
    let o = 0;
    while (b.readUInt32LE(o) === 0x04034b50) {
      const size = b.readUInt32LE(o + 22),
        nl = b.readUInt16LE(o + 26),
        el = b.readUInt16LE(o + 28),
        start = o + 30 + nl + el;
      files.set(
        b.toString("utf8", o + 30, o + 30 + nl),
        b.subarray(start, start + size),
      );
      o = start + size;
    }
    return files;
  });
}
async function image(bytes) {
  const im = await loadImage(bytes),
    c = canvas(im.width, im.height);
  c.getContext("2d").drawImage(im, 0, 0);
  return c;
}
function stretch(image, trim, band, width, height, point = [60, 51]) {
  const c = canvas(width, height),
    ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  const w = image.width - trim * 2,
    h = image.height - trim * 2,
    x = point[0],
    y = point[1],
    sx = [0, x, x + band, w],
    sy = [0, y, y + band, h],
    dx = [0, x, width - (w - x - band), width],
    dy = [0, y, height - (h - y - band), height];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++)
      ctx.drawImage(
        image,
        trim + sx[i],
        trim + sy[j],
        sx[i + 1] - sx[i],
        sy[j + 1] - sy[j],
        dx[i],
        dy[j],
        dx[i + 1] - dx[i],
        dy[j + 1] - dy[j],
      );
  return c;
}
function maxDelta(a, b) {
  assert.equal(a.length, b.length);
  let max = 0;
  for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - b[i]));
  return max;
}
require("node:test")(
  "separate platform files match common colors, geometry, photos and stretch references (Node/Skia only)",
  async () => {
    await fs.mkdir(output, { recursive: true });
    let blockAndroidTemplate = false;
    const html = await fs.readFile(path.join(root, "index.html"), "utf8"),
      dom = new JSDOM(html, {
        url: "https://unit.test/",
        runScripts: "outside-only",
      }),
      w = dom.window,
      context = dom.getInternalVMContext();
    Object.assign(w, {
      Blob,
      Response,
      TextEncoder,
      TextDecoder,
      DecompressionStream,
      structuredClone,
      Image: UnitImage,
      URL,
      createImageBitmap: async (blob) => {
        const im = await loadImage(Buffer.from(await blob.arrayBuffer()));
        im.close = () => {};
        return im;
      },
      fetch: async (input) => {
        if (String(input).startsWith("data:")) return fetch(input);
        const url = new URL(input, "https://unit.test/");
        if (url.origin !== "https://unit.test")
          throw Error("No external network is allowed in file tests");
        if (blockAndroidTemplate && url.pathname.endsWith("/template.zip"))
          throw Error("iOS must not read the Android template");
        return new Response(
          await fs.readFile(
            path.join(root, decodeURIComponent(url.pathname).slice(1)),
          ),
          { status: 200 },
        );
      },
    });
    const create = w.document.createElement.bind(w.document);
    w.HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    w.HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    w.document.createElement = (tag, ...args) =>
      tag === "canvas" ? canvas() : create(tag, ...args);
    w.localStorage.setItem(
      "talktheme",
      JSON.stringify({ bubbleStyle: "dashed" }),
    );
    for (const script of w.document.querySelectorAll("script[src]")) {
      const name = script.getAttribute("src").split("?")[0];
      vm.runInContext(
        await fs.readFile(path.join(root, name), "utf8"),
        context,
        { filename: name },
      );
    }
    await w.THEME_READY;
    assert.equal(w.current().bubbleStyle, "rounded");
    assert.equal(
      w.document.querySelectorAll("button[data-bubble-style]").length,
      6,
    );
    assert.equal(w.document.querySelector("#export").disabled, false);
    assert.equal(w.document.querySelector("#exportAndroid").disabled, false);
    const v = {
      ...w.THEME_DESIGN.spec.defaults,
      name: "공통 검증",
      bg: "#E8F4F8",
      main: "#FAF2DE",
      accent: "#B13A60",
      send: "#C6E6BC",
      receive: "#FFE1C6",
      ink: "#24364A",
      images: { chat: null },
    };
    const photoCanvas = canvas(180, 300),
      px = photoCanvas.getContext("2d");
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 3; x++) {
        px.fillStyle = [
          "#f44336",
          "#ffeb3b",
          "#2196f3",
          "#4caf50",
          "#9c27b0",
          "#ff9800",
          "#80cbc4",
          "#b39ddb",
          "#222222",
        ][y * 3 + x];
        px.fillRect(x * 60, y * 100, 60, 100);
      }
    const photo = photoCanvas.toDataURL(),
      results = [];
    for (const style of Object.keys(w.THEME_DESIGN.spec.bubble.styles))
      for (const withPhoto of [false, true]) {
        const key = style + "-" + (withPhoto ? "photo" : "plain"),
          theme = {
            ...v,
            bubbleStyle: style,
            images: {
              chat: withPhoto ? { data: photo, name: "검증용 도형.png" } : null,
            },
          };
        w.unitDesign = theme;
        vm.runInContext("s=structuredClone(unitDesign);render()", context);
        w.document.querySelector(`[data-bubble-style="${style}"]`).click();
        assert.equal(w.current().bubbleStyle, style);
        await w.PREVIEW_READY;
        const chat = w.document.querySelector("#chat-preview .chat-screen");
        for (const { key } of w.THEME_DESIGN.spec.colors)
          assert.equal(chat.style.getPropertyValue("--" + key), theme[key]);
        assert.equal(
          chat.style.getPropertyValue("--bubble-radius"),
          w.THEME_DESIGN.spec.bubble.styles[style].radius + "px",
        );
        assert.equal(
          chat.style.getPropertyValue("--bubble-pad-send"),
          "13px 22px 9px 10px",
        );
        const savedAndroid = w.ANDROID_THEME_EXPORTER;
        delete w.ANDROID_THEME_EXPORTER;
        blockAndroidTemplate = true;
        const ios = await w.IOS_THEME_EXPORTER.build(w.current());
        w.ANDROID_THEME_EXPORTER = savedAndroid;
        blockAndroidTemplate = false;
        const savedIos = w.IOS_THEME_EXPORTER,
          savedImages = w.THEME_FILES,
          savedCss = w.SAMPLE_THEME_CSS;
        delete w.IOS_THEME_EXPORTER;
        delete w.THEME_FILES;
        delete w.SAMPLE_THEME_CSS;
        const android = await w.ANDROID_THEME_EXPORTER.build(w.current());
        Object.assign(w, {
          IOS_THEME_EXPORTER: savedIos,
          THEME_FILES: savedImages,
          SAMPLE_THEME_CSS: savedCss,
        });
        const im = await unzip(ios.zip),
          am = await unzip(android.zip);
        assert(
          [...im.keys()].every(
            (n) => n === "KakaoTalkTheme.css" || n.startsWith("Images/"),
          ),
        );
        assert(
          !am.has("KakaoTalkTheme.css") &&
            ![...am.keys()].some((n) => n.startsWith("Images/")),
        );
        const css = im.get("KakaoTalkTheme.css").toString(),
          design = JSON.parse(am.get("talktheme-bubbles.json"));
        assert.equal(design.version, 3);
        assert.equal(design.style, style);
        for (const { key } of w.THEME_DESIGN.spec.colors)
          assert.equal(design.colors[key], theme[key]);
        assert.equal(
          [...css.matchAll(/'chatroomBubble[^']+\.png'\s+(?:20|26)px\s+19px/g)]
            .length,
          8,
        );
        let delta = 0,
          scaledDelta = 0;
        for (const [role, ir, ar] of [
          ["send", "Send", "me"],
          ["receive", "Receive", "you"],
        ]) {
          const a = await image(
              im.get("Images/chatroomBubble" + ir + "01@3x.png"),
            ),
            b = await image(
              am.get(
                "src/main/theme/drawable-xxhdpi/theme_chatroom_bubble_" +
                  ar +
                  "_01_image.9.png",
              ),
            );
          assert.equal(a.width, 138);
          assert.equal(a.height, 105);
          assert.equal(b.width, 140);
          assert.equal(b.height, 107);
          // The 6pt gutter is transparent on the profile/cell side in both formats.
          const gutterX = role === "receive" ? 0 : a.width - 18;
          assert(
            a
              .getContext("2d")
              .getImageData(gutterX, 0, 18, a.height)
              .data.every((value, index) => index % 4 !== 3 || value === 0),
          );
          const block = css.match(
            new RegExp("MessageCellStyle-" + ir + "\\s*\\{([\\s\\S]*?)\\}"),
          )[1];
          const pad = [
            ...block.match(
              /-ios-title-edgeinsets:\s*(\d+)px\s+(\d+)px\s+(\d+)px\s+(\d+)px/,
            ),
          ]
            .slice(1)
            .map(Number);
          const point = [
            ...block.match(/-ios-background-image:[^;]*?\s(\d+)px\s+(\d+)px/),
          ]
            .slice(1)
            .map(Number);
          const ctx = b.getContext("2d"),
            black = (x, y) => {
              const p = ctx.getImageData(x, y, 1, 1).data;
              if (!p[3]) return false;
              assert.deepEqual(Array.from(p), [0, 0, 0, 255]);
              return true;
            };
          const top = Array.from({ length: b.width }, (_, i) => i).filter((i) =>
              black(i, 0),
            ),
            left = Array.from({ length: b.height }, (_, i) => i).filter((i) =>
              black(0, i),
            );
          assert.deepEqual(top, [
            1 + point[0] * 3,
            2 + point[0] * 3,
            3 + point[0] * 3,
          ]);
          assert.deepEqual(left, [
            1 + point[1] * 3,
            2 + point[1] * 3,
            3 + point[1] * 3,
          ]);
          const bottom = Array.from({ length: b.width }, (_, i) => i).filter(
              (i) => black(i, b.height - 1),
            ),
            right = Array.from({ length: b.height }, (_, i) => i).filter((i) =>
              black(b.width - 1, i),
            );
          assert.equal(bottom[0], 1 + pad[1] * 3);
          assert.equal(bottom.at(-1), a.width - pad[3] * 3);
          assert.equal(right[0], 1 + pad[0] * 3);
          assert.equal(right.at(-1), a.height - pad[2] * 3);
          const border = a
            .getContext("2d")
            .getImageData(
              role === "send" ? 60 : 78,
              style === "roundtail" ? 11 : 1,
              1,
              1,
            ).data;
          assert.deepEqual(Array.from(border), [
            parseInt(v.accent.slice(1, 3), 16),
            parseInt(v.accent.slice(3, 5), 16),
            parseInt(v.accent.slice(5, 7), 16),
            255,
          ]);

          delta = Math.max(
            delta,
            maxDelta(
              a.getContext("2d").getImageData(0, 0, a.width, a.height).data,
              b.getContext("2d").getImageData(1, 1, a.width, a.height).data,
            ),
          );
          for (const [width, height] of [
            [144, 600],
            [180, 126],
            [720, 180],
            [720, 450],
            [1440, 1800],
          ]) {
            const ai = stretch(
                a,
                0,
                1,
                width,
                height,
                point.map((v) => v * 3),
              ),
              bi = stretch(b, 1, top.length, width, height, [
                top[0] - 1,
                left[0] - 1,
              ]);
            // All four corner blocks (including the tail) must remain unchanged.
            // Cover a narrow, tall message as well as long and multiline messages.
            const [cx, cy] = point.map((n) => n * 3);
            for (const [sx, sy, cw, ch, dx, dy] of [
              [0, 0, cx, cy, 0, 0],
              [cx + 1, 0, a.width - cx - 1, cy, width - (a.width - cx - 1), 0],
              [
                0,
                cy + 1,
                cx,
                a.height - cy - 1,
                0,
                height - (a.height - cy - 1),
              ],
              [
                cx + 1,
                cy + 1,
                a.width - cx - 1,
                a.height - cy - 1,
                width - (a.width - cx - 1),
                height - (a.height - cy - 1),
              ],
            ])
              assert.equal(
                maxDelta(
                  a.getContext("2d").getImageData(sx, sy, cw, ch).data,
                  ai.getContext("2d").getImageData(dx, dy, cw, ch).data,
                ),
                0,
              );
            scaledDelta = Math.max(
              scaledDelta,
              maxDelta(
                ai.getContext("2d").getImageData(0, 0, width, height).data,
                bi.getContext("2d").getImageData(0, 0, width, height).data,
              ),
            );
          }
        }
        assert(
          delta <= 1 && scaledDelta <= 1,
          `Bubble pixel mismatch: ${key} ${delta}/${scaledDelta}`,
        );
        for (const [name, bytes] of am)
          if (
            name.endsWith("/theme_background_image.png") ||
            (!withPhoto &&
              name.endsWith("/theme_chatroom_background_image.png"))
          ) {
            const made = await image(bytes),
              expected = name.endsWith("/theme_background_image.png")
                ? v.main
                : v.bg,
              rgba = [
                parseInt(expected.slice(1, 3), 16),
                parseInt(expected.slice(3, 5), 16),
                parseInt(expected.slice(5, 7), 16),
                255,
              ];
            for (const xf of [0.1, 0.5, 0.9])
              for (const yf of [0.1, 0.5, 0.9])
                assert.deepEqual(
                  Array.from(
                    made
                      .getContext("2d")
                      .getImageData(
                        Math.floor(made.width * xf),
                        Math.floor(made.height * yf),
                        1,
                        1,
                      ).data,
                  ),
                  rgba,
                );
          }
        if (withPhoto) {
          const expected = Buffer.from(
            await (await w.commonBackground(photo)).arrayBuffer(),
          );
          assert(im.get("Images/chatroomBgImage@3x.png").equals(expected));
          for (const [name, bytes] of am)
            if (name.endsWith("/theme_chatroom_background_image.png"))
              assert(bytes.equals(expected));
        }
        await fs.writeFile(
          path.join(output, "common-" + key + ".ktheme"),
          Buffer.from(await ios.zip.arrayBuffer()),
        );
        await fs.writeFile(
          path.join(output, "common-" + key + ".zip"),
          Buffer.from(await android.zip.arrayBuffer()),
        );
        results.push({
          key,
          iosFiles: im.size,
          androidFiles: am.size,
          pixelDelta: delta,
          stretchDelta: scaledDelta,
          environment: "Node DOM/Skia; browser and devices not verified",
        });
        console.log(
          "PASS",
          key,
          "separate files, colors, photo, bubble pixels and stretch reference",
        );
      }
    // Detailed controls must reach each platform's files, including the Android lock resources.
    const advanced = w.THEME_DESIGN.normalize({
      ...v,
      projectId: "12345678-1234-4234-8234-123456789abc",
      details: Object.fromEntries(
        w.THEME_DESIGN.spec.detailColors.map(({ key }, n) => [
          key,
          "#" + (0x283040 + n * 0x040302).toString(16),
        ]),
      ),
      bubbles: {
        linked: false,
        send: { fill: "#114477", border: "#CC4411", style: "folded" },
        sendGroup: { fill: "#225588", border: "#DD5522", style: "seed" },
        receive: { fill: "#336699", border: "#EE6633", style: "diagonal" },
        receiveGroup: {
          fill: "#4477AA",
          border: "#FF7744",
          style: "roundtail",
        },
      },
      tabs: Object.fromEntries(
        ["Friends", "Chats", "Now", "Shopping", "More"].map((type) => [
          type,
          { normal: "#A12345", selected: "#1267AB" },
        ]),
      ),
      lock: {
        empty: ["#112233", "#223344", "#334455", "#445566"],
        filled: ["#556677", "#667788", "#778899", "#8899AA"],
      },
      images: {
        chat: { data: photo, crop: { x: 0, y: 100, zoom: 1.5 } },
        friends: { data: photo, crop: { x: 100, y: 0, zoom: 2 } },
        lock: { data: photo, crop: { x: 30, y: 70, zoom: 1.2 } },
        code0: { data: photo },
        code0Filled: { data: photo },
        lockPress: { data: photo },
      },
    });
    const ia = await w.IOS_THEME_EXPORTER.build(advanced),
      aa = await w.ANDROID_THEME_EXPORTER.build(advanced);
    const ifiles = await unzip(ia.zip),
      afiles = await unzip(aa.zip),
      css = ifiles.get("KakaoTalkTheme.css").toString();
    const resolved = w.THEME_DESIGN.colors(advanced);
    for (const [selector, props] of Object.entries(
      w.THEME_DESIGN.spec.ios.styles,
    )) {
      const body = css.match(
        new RegExp(selector + "\\s*\\{([\\s\\S]*?)\\}"),
      )?.[1];
      assert(body, selector);
      for (const [property, binding] of Object.entries(props))
        assert(
          body.includes(property + ": " + resolved[binding.slice(1)]) ||
            new RegExp(
              property + "\\s*:\\s*" + resolved[binding.slice(1)],
            ).test(body),
          selector + " " + property,
        );
    }
    for (const [path, bindings] of [
      ["src/main/theme/values/colors.xml", w.THEME_DESIGN.spec.android.colors],
      ["src/main/res/values/colors.xml", w.THEME_DESIGN.spec.android.appColors],
    ]) {
      const xml = afiles.get(path).toString();
      for (const [key, binding] of Object.entries(bindings))
        assert(
          new RegExp(
            '<color name="' +
              key +
              '">' +
              resolved[binding.slice(1)] +
              "</color>",
            "i",
          ).test(xml),
          key,
        );
    }
    for (const [role, iosRole, androidRole] of [
      ["send", "Send", "me"],
      ["receive", "Receive", "you"],
    ])
      for (const sequence of ["01", "02"]) {
        const a = await image(
            ifiles.get(`Images/chatroomBubble${iosRole}${sequence}@3x.png`),
          ),
          b = await image(
            afiles.get(
              `src/main/theme/drawable-xxhdpi/theme_chatroom_bubble_${androidRole}_${sequence}_image.9.png`,
            ),
          );
        assert.equal(
          maxDelta(
            a.getContext("2d").getImageData(0, 0, a.width, a.height).data,
            b.getContext("2d").getImageData(1, 1, a.width, a.height).data,
          ),
          0,
        );
      }
    for (const [key, iosName, androidName] of [
      ["chat", "chatroomBgImage", "theme_chatroom_background_image"],
      ["friends", "mainBgImage", "theme_background_image"],
      ["lock", "passcodeBgImage", "theme_passcode_background_image"],
    ]) {
      const expected = Buffer.from(
        await (
          await w.commonBackground(
            advanced.images[key].data,
            advanced.images[key].crop,
          )
        ).arrayBuffer(),
      );
      assert(ifiles.get("Images/" + iosName + "@3x.png").equals(expected));
      const counterparts = [...afiles].filter(([path]) =>
        path.endsWith("/" + androidName + ".png"),
      );
      assert(counterparts.length > 0, key);
      for (const [, bytes] of counterparts) assert(bytes.equals(expected), key);
    }
    for (const [type] of Object.entries(advanced.tabs).filter(
      ([, states]) => states.normal,
    ))
      for (const selected of [false, true]) {
        const name = `Images/maintabIco${type}${selected ? "Selected" : ""}@3x.png`,
          im = await image(ifiles.get(name));
        const pixels = im
            .getContext("2d")
            .getImageData(0, 0, im.width, im.height).data,
          color = selected ? [0x12, 0x67, 0xab] : [0xa1, 0x23, 0x45];
        let found = false;
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i + 3] > 250) {
            assert.deepEqual(Array.from(pixels.slice(i, i + 3)), color);
            found = true;
            break;
          }
        assert(found, type);
      }
    async function assertOpaqueColor(bytes, hex) {
      const im = await image(bytes),
        pixels = im
          .getContext("2d")
          .getImageData(0, 0, im.width, im.height).data;
      const rgb = hex.match(/[a-f0-9]{2}/gi).map((x) => parseInt(x, 16));
      let found = false;
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i + 3] > 250) {
          assert.deepEqual(Array.from(pixels.slice(i, i + 3)), rgb);
          found = true;
          break;
        }
      assert(found, "missing visible pixels");
    }
    for (let n = 1; n < 4; n++)
      for (const filled of [false, true]) {
        const color = advanced.lock[filled ? "filled" : "empty"][n],
          suffix = String(n + 1).padStart(2, "0");
        await assertOpaqueColor(
          ifiles.get(
            `Images/passcodeImgCode${suffix}${filled ? "Selected" : ""}@3x.png`,
          ),
          color,
        );
        const matches = [...afiles].filter(([path]) =>
          path.endsWith(
            `/theme_passcode_${suffix}${filled ? "_checked" : ""}_image.png`,
          ),
        );
        assert(matches.length > 0);
        for (const [, bytes] of matches) await assertOpaqueColor(bytes, color);
      }
    for (const [name, bytes] of afiles) {
      const match = name.match(
        /theme_maintab_ico_(friends|chats|now|shopping|more)(_focused)?_image\.png$/,
      );
      if (!match) continue;
      await assertOpaqueColor(bytes, match[2] ? "#1267AB" : "#A12345");
    }
    for (const [platform, result, extension] of [
      ["ios", ia, "ktheme"],
      ["android", aa, "zip"],
    ])
      await fs.writeFile(
        path.join(output, "advanced-" + platform + "." + extension),
        Buffer.from(await result.zip.arrayBuffer()),
      );
    const renamed = await w.ANDROID_THEME_EXPORTER.build({
      ...advanced,
      name: "이름만 변경",
    });
    assert.equal(renamed.packageId, aa.packageId);
    await fs.writeFile(
      path.join(output, "common-results.json"),
      JSON.stringify(results, null, 2),
    );
    // Validate actual native send-arrow colors in both downloaded formats, including iOS pressed state.
    for (const bg of ["#111111", "#EEEEEE"]) {
      const arrow = w.THEME_DESIGN.normalize({
          ...advanced,
          ink: bg,
          details: { ...advanced.details, sendButtonBg: bg, sendButtonInk: bg },
        }),
        colors = w.THEME_DESIGN.colors(arrow),
        ios = await unzip((await w.IOS_THEME_EXPORTER.build(arrow)).zip),
        android = await unzip(
          (await w.ANDROID_THEME_EXPORTER.build(arrow)).zip,
        ),
        css = ios.get("KakaoTalkTheme.css").toString(),
        xml = android.get("src/main/theme/values/colors.xml").toString();
      const officialVersion = w.SAMPLE_THEME_CSS.match(
        /-kakaotalk-theme-version:\s*'(\d+\.\d+)\./,
      )[1];
      assert.equal(
        css.match(/-kakaotalk-theme-version:\s*'(\d+\.\d+)\.\d+'/)[1],
        officialVersion,
        "iOS manifest keeps the official sample version, independently of the design schema",
      );
      assert(
        w.THEME_DESIGN.contrast(colors.sendButtonInk, colors.sendButtonBg) >= 3,
      );
      for (const state of ["normal", "highlighted"]) {
        assert(
          css.includes(
            `-ios-send-${state}-background-color: ${colors.sendButtonBg}`,
          ),
        );
        assert(
          css.includes(
            `-ios-send-${state}-foreground-color: ${colors.sendButtonInk}`,
          ),
        );
      }
      assert(
        xml.includes(
          `<color name="theme_chatroom_input_bar_send_button_color">${colors.sendButtonBg}</color>`,
        ),
      );
      assert(
        xml.includes(
          `<color name="theme_chatroom_input_bar_send_icon_color">${colors.sendButtonInk}</color>`,
        ),
      );
    }
    // Exercise the page download handlers without opening a browser or a build session.
    w.unitDesign = advanced;
    vm.runInContext(
      "s=structuredClone(unitDesign);activeTab='all';render()",
      context,
    );
    // Mobile color editing stays open; only Done commits the draft.
    const colorInput = w.document.querySelector(
      'input[type="color"][data-edit="bg"]',
    );
    const originalColor = w.current().bg;
    colorInput.click();
    const colorDialog = w.document.querySelector("#color-dialog");
    assert(colorDialog.open);
    const hex = w.document.querySelector("#color-hex");
    hex.value = "#123456";
    hex.dispatchEvent(new w.Event("input", { bubbles: true }));
    hex.dispatchEvent(new w.Event("change", { bubbles: true }));
    assert(colorDialog.open);
    assert.equal(w.current().bg, originalColor);
    w.document.querySelector("#color-done").click();
    assert.equal(w.current().bg, "#123456");
    assert(!colorDialog.open);
    w.document.querySelector('input[type="color"][data-edit="bg"]').click();
    hex.value = "#ABCDEF";
    hex.dispatchEvent(new w.Event("input", { bubbles: true }));
    colorDialog.querySelector("[data-close-dialog]").click();
    assert.equal(w.current().bg, "#123456");
    for (const style of ["folded", "diagonal"]) {
      w.document.querySelector(`[data-bubble-style="${style}"]`).click();
      const selected = w.current();
      for (const role of ["send", "receive"])
        for (const group of [false, true]) {
          const chosen = w.THEME_DESIGN.bubble(selected, role, group);
          assert.equal(chosen.style, style);
          assert.equal(
            chosen.fill,
            w.THEME_DESIGN.bubble(advanced, role, group).fill,
          );
        }
    }
    w.unitDesign = v;
    vm.runInContext("s=structuredClone(unitDesign);render()", context);
    // Select through the actual category picker and commit independently to all five tabs.
    w.unitDesign = { ...advanced, projectId: "12345678-emoji-project" };
    vm.runInContext(
      "s=structuredClone(unitDesign);activeTab='friends';render()",
      context,
    );
    const emojiNames = {
      Friends: "rabbit face",
      Chats: "red heart",
      Now: "shortcake",
      Shopping: "light bulb",
      More: "cherry blossom",
    };
    for (const [type, name] of Object.entries(emojiNames)) {
      const item = w.THEME_EMOJI.items.find((item) => item.name === name);
      assert(item, name);
      w.document.querySelector(`[data-choose-emoji="${type}"]`).click();
      assert(w.document.querySelector("#emoji-dialog").open);
      w.document
        .querySelector(`[data-emoji-category="${item.category}"]`)
        .click();
      const search = w.document.querySelector("#emoji-search");
      search.value = name;
      search.dispatchEvent(new w.Event("input", { bubbles: true }));
      w.document.querySelector(`[data-emoji-id="${item.id}"]`).click();
      assert.equal(w.document.querySelector("#emoji-dialog").open, false);
      assert.equal(w.current().tabs[type].emoji, item.id);
      assert.equal(
        w.document.querySelector(`[data-edit="tabs.${type}.normal"]`),
        null,
      );
      const preview = w.document.querySelector(`[data-preview-tab="${type}"]`);
      assert.equal(preview.getAttribute("aria-pressed"), "true");
      assert.equal(
        preview.querySelector("img").getAttribute("src"),
        w.THEME_EMOJI.source(item.id),
      );
    }
    const emojiTheme = w.current();
    await w.THEME_STORE.save(emojiTheme);
    assert.deepEqual(
      (await w.THEME_STORE.load(emojiTheme.projectId)).design.tabs,
      emojiTheme.tabs,
    );
    const emojiIos = await w.IOS_THEME_EXPORTER.build(emojiTheme),
      emojiAndroid = await w.ANDROID_THEME_EXPORTER.build(emojiTheme),
      ei = await unzip(emojiIos.zip),
      ea = await unzip(emojiAndroid.zip);
    assert(
      ei.get("KakaoTalkTheme.css").toString().includes(w.THEME_EMOJI.license),
    );
    assert.equal(
      ea.get("src/main/assets/fluent-emoji-LICENSE.txt").toString(),
      w.THEME_EMOJI.license,
    );
    for (const type of [
      ...Object.keys(emojiNames),
      "Local",
      "Piccoma",
      "Call",
    ]) {
      for (const state of ["", "Selected"]) {
        const made = await image(
          ei.get(`Images/maintabIco${type}${state}@3x.png`),
        );
        const expected = await w.THEME_ICONS.canvas(
          type,
          "#00FF00",
          made.width,
          made.height,
          w.THEME_DESIGN.tabEmoji(emojiTheme, type),
        );
        assert.equal(
          maxDelta(
            made.getContext("2d").getImageData(0, 0, made.width, made.height)
              .data,
            expected
              .getContext("2d")
              .getImageData(0, 0, made.width, made.height).data,
          ),
          0,
        );
      }
      const matches = [...ea].filter(([p]) =>
        new RegExp(
          `theme_maintab_ico_${type.toLowerCase()}(?:_focused)?_image\\.png$`,
        ).test(p),
      );
      if (["Local", "Piccoma", "Call"].includes(type) && matches.length === 0)
        continue;
      assert(matches.length > 0);
      for (const [, bytes] of matches) {
        const made = await image(bytes),
          expected = await w.THEME_ICONS.canvas(
            type,
            "#FF00FF",
            made.width,
            made.height,
            w.THEME_DESIGN.tabEmoji(emojiTheme, type),
          );
        assert.equal(
          maxDelta(
            made.getContext("2d").getImageData(0, 0, made.width, made.height)
              .data,
            expected
              .getContext("2d")
              .getImageData(0, 0, made.width, made.height).data,
          ),
          0,
        );
      }
    }
    // CI compiles these actual Flat emoji resources, along with the advanced bubble/lock settings.
    await fs.writeFile(
      path.join(output, "emoji-android.zip"),
      Buffer.from(await emojiAndroid.zip.arrayBuffer()),
    );
    w.document.querySelector('[data-default-tab="Friends"]').click();
    assert.equal(w.current().tabs.Friends.emoji, undefined);
    assert(w.document.querySelector('[data-edit="tabs.Friends.normal"]'));
    assert.equal(w.current().tabs.Chats.emoji, emojiTheme.tabs.Chats.emoji);
    w.unitDesign = v;
    vm.runInContext("s=structuredClone(unitDesign);render()", context);
    const downloads = [];
    w.download = (blob, name) => downloads.push({ blob, name });
    w.IOS_THEME_EXPORTER.build = async (theme) => {
      assert.equal(theme.name, v.name);
      return {
        zip: new Blob(["test-ios"]),
        name: "test-ios",
        report: { images: 66 },
        archiveCheck: { fileCount: 67 },
      };
    };
    await w.document.querySelector("#export").onclick();
    assert.equal(downloads[0].name, "test-ios.ktheme");
    assert.equal(w.document.querySelector("#export").disabled, false);

    w.ANDROID_THEME_EXPORTER.build = async (theme) => {
      assert.equal(theme.name, v.name);
      return { zip: new Blob(["test-android"]), name: "test-android" };
    };
    w.fetch = async (input, options) => {
      const url = new URL(input);
      if (url.pathname === "/api/session") {
        assert.equal(options.method, "POST");
        assert.equal(options.headers["Content-Type"], "application/json");
        assert.deepEqual(JSON.parse(options.body), { designSpecVersion: 7 });
        return new Response(
          JSON.stringify({
            builderUrl: "https://build.unit.test",
            token: "test-capability",
            expiresAt: Date.now() + 60_000,
            bubbleRendererVersion: 2,
            designSpecVersion: 7,
          }),
        );
      }
      assert.equal(url.origin, "https://build.unit.test");
      assert.equal(options.headers.Authorization, "Bearer test-capability");
      if (url.pathname === "/build") {
        assert.equal(await options.body.text(), "test-android");
        return new Response(JSON.stringify({ jobId: "unit" }));
      }
      if (url.pathname === "/download/unit")
        return new Response(new Uint8Array([80, 75, 3, 4]));
      assert.equal(url.pathname, "/status/unit");
      return new Response(JSON.stringify({ done: true }));
    };
    w.HTMLAnchorElement.prototype.click = function () {
      downloads.push({ name: this.download, href: this.href });
    };
    const androidButton = w.document.querySelector("#exportAndroid");
    await androidButton.onclick();
    assert.match(androidButton.textContent, /APK 다시 저장/);
    assert.equal(androidButton.disabled, false);
    await androidButton.onclick();
    assert.equal(downloads[1].name, "test-android.apk");
    assert.equal(new URL(downloads[1].href).protocol, "blob:");
    assert.equal(downloads[2].name, "test-android.apk");
    dom.window.close();
  },
);
