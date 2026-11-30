(() => {
  // iOS adapter: official CSS and 2x/3x PNG resources only.
  async function glyphAsset(data, glyph, color) {
    const im = new Image();
    im.src = data;
    await im.decode();
    const c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const x = c.getContext("2d");
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = color;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.font = `${Math.round(c.height * (glyph === "•••" ? 0.29 : 0.43))}px Arial`;
    x.fillText(glyph, c.width / 2, c.height * 0.5);
    return canvasBlob(c);
  }
  async function solidPng(data, color) {
    const im = new Image();
    im.src = data;
    await im.decode();
    const c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const x = c.getContext("2d");
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    return canvasBlob(c);
  }
  async function neutralProfile(data, v) {
    const im = new Image();
    im.src = data;
    await im.decode();
    const c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const x = c.getContext("2d");
    x.fillStyle = v.accent;
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = v.main;
    x.beginPath();
    x.arc(c.width / 2, c.height * 0.36, c.width * 0.14, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.ellipse(
      c.width / 2,
      c.height * 0.82,
      c.width * 0.3,
      c.height * 0.31,
      0,
      Math.PI,
      Math.PI * 2,
    );
    x.fill();
    return canvasBlob(c);
  }
  function iosBubbleCanvas(scale, fill, border, style, role) {
    const spec = THEME_DESIGN.spec.bubble,
      geometry = THEME_DESIGN.bubbleGeometry(style, role),
      c = document.createElement("canvas");
    c.width = Math.round(geometry.width * scale);
    c.height = Math.round(geometry.height * scale);
    const x = c.getContext("2d");
    x.scale(scale, scale);
    x.beginPath();
    for (const [op, ...args] of geometry.commands)
      x[
        { M: "moveTo", L: "lineTo", Q: "quadraticCurveTo", Z: "closePath" }[op]
      ](...args);
    x.fillStyle = fill;
    x.fill();
    x.lineWidth = spec.strokeWidth;
    x.strokeStyle = border;
    x.stroke();
    if (geometry.detailCommands.length) {
      x.beginPath();
      for (const [op, ...args] of geometry.detailCommands)
        x[{ M: "moveTo", L: "lineTo", Q: "quadraticCurveTo" }[op]](...args);
      x.stroke();
    }
    return c;
  }
  async function cleanBubble(data, fill, border, style, role) {
    const im = new Image();
    im.src = data;
    await im.decode();
    return canvasBlob(
      iosBubbleCanvas(
        im.naturalHeight / THEME_DESIGN.spec.bubble.height,
        fill,
        border,
        style,
        role,
      ),
    );
  }
  // iOS custom tab assets include the label, so reserve separate icon and text areas.
  async function iosTabAsset(data, type, selected, v) {
    const im = new Image();
    im.src = data;
    await im.decode();
    return canvasBlob(
      await THEME_ICONS.canvas(
        type,
        THEME_DESIGN.tabColor(v, type, selected),
        im.naturalWidth,
        im.naturalHeight,
        THEME_DESIGN.tabEmoji(v, type),
      ),
    );
  }
  async function iosImageAsset(data, image) {
    const template = new Image(),
      source = new Image();
    template.src = data;
    source.src = image.data;
    await Promise.all([template.decode(), source.decode()]);
    const c = document.createElement("canvas");
    c.width = template.naturalWidth;
    c.height = template.naturalHeight;
    const scale = Math.min(
      c.width / source.naturalWidth,
      c.height / source.naturalHeight,
    );
    c.getContext("2d").drawImage(
      source,
      (c.width - source.naturalWidth * scale) / 2,
      (c.height - source.naturalHeight * scale) / 2,
      source.naturalWidth * scale,
      source.naturalHeight * scale,
    );
    return canvasBlob(c);
  }
  async function themeIcon(data, v) {
    const im = new Image();
    im.src = data;
    await im.decode();
    const c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const x = c.getContext("2d");
    x.fillStyle = v.main;
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = v.send;
    x.strokeStyle = v.accent;
    x.lineWidth = Math.max(2, c.width * 0.018);
    x.beginPath();
    x.roundRect(
      c.width * 0.14,
      c.height * 0.18,
      c.width * 0.65,
      c.height * 0.38,
      c.width * 0.1,
    );
    x.fill();
    x.stroke();
    x.beginPath();
    x.moveTo(c.width * 0.32, c.height * 0.54);
    x.lineTo(c.width * 0.25, c.height * 0.67);
    x.lineTo(c.width * 0.47, c.height * 0.54);
    x.fill();
    x.fillStyle = v.receive;
    x.beginPath();
    x.roundRect(
      c.width * 0.35,
      c.height * 0.46,
      c.width * 0.51,
      c.height * 0.34,
      c.width * 0.1,
    );
    x.fill();
    x.stroke();
    return canvasBlob(c);
  }
  async function passcodeDot(data, color, filled) {
    const im = new Image();
    im.src = data;
    await im.decode();
    const c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const x = c.getContext("2d");
    x.clearRect(0, 0, c.width, c.height);
    x.beginPath();
    x.arc(
      c.width / 2,
      c.height / 2,
      Math.min(c.width, c.height) * 0.3,
      0,
      Math.PI * 2,
    );
    x.fillStyle = color;
    x.lineWidth = Math.max(2, Math.min(c.width, c.height) * 0.06);
    x.strokeStyle = color;
    if (filled) x.fill();
    else x.stroke();
    return canvasBlob(c);
  }
  function setBlock(css, selector, updates) {
    const re = new RegExp("(" + selector + "\\s*\\{)([\\s\\S]*?)(\\})");
    return css.replace(re, (_, a, body, z) => {
      for (const [prop, val] of Object.entries(updates)) {
        const p = prop.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&"),
          rx = new RegExp("(^|\\n)(\\s*" + p + "\\s*:\\s*)([^;]*)(;)", "m");
        if (rx.test(body))
          body = body.replace(rx, (_, n, k) => n + k + val + ";");
        else body += "\n    " + prop + ": " + val + ";";
      }
      return a + body + z;
    });
  }
  function themeId(name) {
    const slug =
      safeName(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "custom";
    let h = 2166136261;
    for (const ch of name) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 16777619);
    }
    return "com.talktheme.studio." + slug + "-" + (h >>> 0).toString(36);
  }
  function themeCss(v) {
    let c = window.SAMPLE_THEME_CSS;
    if (!c) throw Error("공식 샘플 CSS가 로드되지 않았습니다.");
    const replacements = [
      [
        /(-kakaotalk-theme-name:\s*)'[^']*'/,
        `$1'${v.name.replace(/['\\]/g, "")}'`,
      ],
      [
        /-kakaotalk-author-name:\s*'[^']*'/,
        "-kakaotalk-author-name: 'TalkTheme Studio'",
      ],
      [
        /-kakaotalk-theme-id:\s*'[^']*'/,
        "-kakaotalk-theme-id: '" +
          (v.projectId
            ? "com.talktheme.studio." + v.projectId
            : themeId(v.name)) +
          "'",
      ],
    ];
    for (const [re, to] of replacements) c = c.replace(re, to);
    c = c.replace(/-kakaotalk-theme-version:\s*'[^']*'/, (manifest) => {
      // Keep the official sample's platform version separate from our design schema.
      const version = manifest.match(/'([^']+)'/)[1].split(".");
      version[2] = String(
        v.buildVersion || THEME_DESIGN.snapshot(v).buildVersion,
      );
      return "-kakaotalk-theme-version: '" + version.join(".") + "'";
    });
    const spec = THEME_DESIGN.spec,
      sets = Object.fromEntries(
        Object.entries(spec.ios.styles).map(([selector, props]) => [
          selector,
          Object.fromEntries(
            Object.entries(props).map(([key, value]) => [
              key,
              THEME_DESIGN.resolve(value, v),
            ]),
          ),
        ]),
      );
    for (const [role, selector] of [
      ["send", "MessageCellStyle-Send"],
      ["receive", "MessageCellStyle-Receive"],
    ]) {
      const padding = THEME_DESIGN.padding(role, "px", [
        "top",
        "left",
        "bottom",
        "right",
      ]);
      sets[selector]["-ios-title-edgeinsets"] = padding;
      sets[selector]["-ios-group-title-edgeinsets"] = padding;
    }
    for (const [k, u] of Object.entries(sets)) c = setBlock(c, k, u);
    c = c.replace(
      /(-ios-(?:selected-|group-|group-selected-)?background-image:\s*'chatroomBubble[^']+\.png')\s+\d+px\s+\d+px;/g,
      (_, ref) =>
        ref +
        " " +
        THEME_DESIGN.bubbleGeometry(
          "rounded",
          ref.includes("Receive") ? "receive" : "send",
        ).stretch.x +
        "px " +
        spec.bubble.stretch.y +
        "px;",
    );
    c = c
      .replace(/-ios-background-image:\s*'chatroomBgImage\.png';/g, "")
      .replace(/-ios-background-image:\s*'mainBgImage\.png';/g, "")
      .replace(/-ios-background-image:\s*'passcodeBgImage\.png';/g, "");
    c = c.replace(/-ios-background-image:\s*'maintabBgImage\.png';/g, "");
    if (v.images?.chat?.data)
      c = c.replace(
        "BackgroundStyle-ChatRoom\n{",
        "BackgroundStyle-ChatRoom\n{\n    -ios-background-image: 'chatroomBgImage.png';",
      );
    for (const [key, selector, file] of [
      ["friends", "MainViewStyle-Primary", "mainBgImage.png"],
      ["lock", "BackgroundStyle-Passcode", "passcodeBgImage.png"],
    ]) {
      if (v.images[key])
        c = setBlock(c, selector, {
          "-ios-background-image": "'" + file + "'",
        });
    }
    return c;
  }
  async function assertCenterColor(entry, color) {
    const blob =
      entry.data instanceof Blob ? entry.data : new Blob([entry.data]);
    const bmp = await createImageBitmap(blob),
      c = document.createElement("canvas");
    c.width = bmp.width;
    c.height = bmp.height;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(bmp, 0, 0);
    const px = x.getImageData(
        Math.floor(c.width / 2),
        Math.floor(c.height / 2),
        1,
        1,
      ).data,
      [r, g, b] = rgba(color);
    if (
      Math.abs(px[0] - r) > 1 ||
      Math.abs(px[1] - g) > 1 ||
      Math.abs(px[2] - b) > 1 ||
      px[3] < 250
    )
      throw Error("이미지 색상이 미리보기 설정과 다릅니다: " + entry.name);
    bmp.close();
  }
  async function validateThemeEntries(entries, v) {
    const byName = new Map(entries.map((e) => [e.name, e]));
    if (
      !byName.has("KakaoTalkTheme.css") ||
      ![...byName.keys()].some((n) => n.startsWith("Images/"))
    )
      throw Error("테마 CSS 또는 Images 폴더가 없습니다.");
    if (
      [...byName.keys()].some(
        (n) =>
          n.startsWith("/") ||
          n.includes("..") ||
          n.includes("__MACOSX") ||
          n.includes(".DS_Store") ||
          n.includes("/._"),
      )
    )
      throw Error("압축에 허용되지 않는 경로 또는 메타데이터가 있습니다.");
    const names = [...byName.keys()]
      .filter((n) => n.startsWith("Images/"))
      .map((n) => n.slice(7));
    const missing = Object.keys(window.THEME_FILES).filter(
      (n) => !names.includes(n),
    );
    if (missing.length)
      throw Error("샘플 이미지 누락: " + missing.slice(0, 3).join(", "));
    const css = new TextDecoder().decode(byName.get("KakaoTalkTheme.css").data);
    for (const color of [v.bg, v.main, v.accent, v.ink])
      if (!css.toLowerCase().includes(color.toLowerCase()))
        throw Error("선택한 색상이 CSS에 반영되지 않았습니다: " + color);
    const refs = [
      ...css.matchAll(/-ios-[\w-]*image\s*:\s*'([^']+\.png)'/g),
    ].map((m) => m[1]);
    for (const ref of refs) {
      const base = ref.replace(/\.png$/, "");
      if (!names.some((n) => n === ref || n.startsWith(base + "@")))
        throw Error("CSS 이미지 참조가 패키지에 없습니다: " + ref);
    }
    for (const e of entries) {
      if (e.name.endsWith(".png")) {
        const data =
          e.data instanceof Blob
            ? new Uint8Array(await e.data.arrayBuffer())
            : e.data;
        if (
          data[0] !== 137 ||
          data[1] !== 80 ||
          data[2] !== 78 ||
          data[3] !== 71
        )
          throw Error("PNG 리소스가 손상되었습니다: " + e.name);
      }
    }
    for (const e of entries) {
      const n = e.name.slice(7);
      if (n.startsWith("chatroomBubbleSend"))
        await assertCenterColor(
          e,
          THEME_DESIGN.bubble(v, "send", n.includes("02")).fill,
        );
      else if (n.startsWith("chatroomBubbleReceive"))
        await assertCenterColor(
          e,
          THEME_DESIGN.bubble(v, "receive", n.includes("02")).fill,
        );
      else if (
        n === "chatroomBgImage@3x.png" ||
        n === "passcodeBgImage@3x.png"
      ) {
        const key = n.startsWith("chatroom") ? "chat" : "lock";
        if (!v.images[key])
          await assertCenterColor(
            e,
            key === "chat" ? v.bg : THEME_DESIGN.colors(v).lockBg,
          );
      } else if (
        (n === "mainBgImage@3x.png" && !v.images.friends) ||
        n === "maintabBgImage@2x.png" ||
        n === "maintabBgImage@3x.png"
      )
        await assertCenterColor(
          e,
          n.startsWith("mainBg")
            ? THEME_DESIGN.colors(v).friendBg
            : THEME_DESIGN.colors(v).tabBg,
        );
    }
    return {
      fileCount: entries.length,
      images: names.length,
      cssReferences: refs.length,
    };
  }
  async function buildKtheme(v) {
    v = THEME_DESIGN.snapshot(v);
    if (!window.THEME_FILES || !window.SAMPLE_THEME_CSS)
      throw Error("공식 샘플 파일을 읽지 못했습니다.");
    const entries = [
      {
        name: "KakaoTalkTheme.css",
        data: new TextEncoder().encode(
          themeCss(v) +
            "\n/* Microsoft Fluent Emoji (Flat)\n" +
            THEME_EMOJI.license +
            "\n*/\n",
        ),
      },
    ];
    const assets = window.THEME_FILES;
    for (const [name, data] of Object.entries(assets)) {
      let image;
      const colors = THEME_DESIGN.colors(v),
        backgrounds = {
          "chatroomBgImage@3x.png": ["chat", v.bg],
          "mainBgImage@3x.png": ["friends", colors.friendBg],
          "maintabBgImage@2x.png": [null, colors.tabBg],
          "maintabBgImage@3x.png": [null, colors.tabBg],
          "passcodeBgImage@3x.png": ["lock", colors.lockBg],
        };
      if (backgrounds[name]) {
        const [key, color] = backgrounds[name],
          photo = v.images[key];
        image = photo
          ? await commonBackground(photo.data, photo.crop)
          : await solidPng(data, color);
      } else if (name === "commonIcoTheme.png")
        image = await themeIcon(data, v);
      else if (name.startsWith("findBtnAddFriend@"))
        image = await glyphAsset(data, "+", v.accent);
      else if (name === "profileImg01@3x.png")
        image = await neutralProfile(data, v);
      else if (/^maintabIco/.test(name)) {
        const type =
            Object.keys(TAB_LABELS).find((k) => name.includes(k)) || "More",
          selected = name.includes("Selected");
        image = await iosTabAsset(data, type, selected, v);
      } else if (/^chatroomBubble(Send|Receive)/.test(name)) {
        const role = name.includes("Send") ? "send" : "receive",
          bubble = THEME_DESIGN.bubble(v, role, name.includes("02"));
        image = await cleanBubble(
          data,
          bubble.fill,
          bubble.border,
          bubble.style,
          role,
        );
      } else if (/^passcodeImgCode/.test(name)) {
        const filled = name.includes("Selected"),
          index = Number(name.match(/Code(\d+)/)[1]) - 1;
        const custom = v.images["code" + index + (filled ? "Filled" : "")];
        image = custom
          ? await iosImageAsset(data, custom)
          : await passcodeDot(
              data,
              v.lock[filled ? "filled" : "empty"][index] || v.accent,
              filled,
            );
      } else if (name === "passcodeKeypadPressed@3x.png")
        image = v.images.lockPress
          ? await iosImageAsset(data, v.images.lockPress)
          : await solidPng(data, colors.lockPress);
      else
        image = await fetch(data)
          .then((r) => r.arrayBuffer())
          .then((b) => new Uint8Array(b));
      entries.push({ name: "Images/" + name, data: image });
    }
    const report = await validateThemeEntries(entries, v);
    const zip = await createZip(entries);
    const archiveCheck = await verifyZip(zip, entries);
    if (zip.size < 1000)
      throw Error("생성된 테마 압축 파일 크기가 비정상적으로 작습니다.");
    return { zip, report, archiveCheck, name: safeName(v.name) };
  }
  window.IOS_THEME_EXPORTER = {
    features: [
      "color.bg",
      "color.main",
      "color.accent",
      "color.send",
      "color.receive",
      "color.ink",
      "bubble.square",
      "bubble.rounded",
      "bubble.roundtail",
      "bubble.seed",
      "bubble.folded",
      "bubble.diagonal",
      "chat.image",
      "colors.detail",
      "tabs.colors",
      "tabs.emoji",
      "bubbles.states",
      "friends.image",
      "lock.editor",
      "images.crop",
    ],
    build: buildKtheme,
  };
})();
