// One design contract for the preview, iOS archive, and Android build service.
(() => {
  let spec;
  let lastBuildVersion = 100;
  const ready = fetch("android-apk-service/theme-spec.json?v=20261130-fold7")
    .then((response) => {
      if (!response.ok) throw Error("공통 테마 설정을 불러오지 못했습니다.");
      return response.json();
    })
    .then((value) => {
      if (
        value.version !== 7 ||
        !value.bubble?.styles?.square ||
        !value.bubble?.styles?.rounded ||
        value.colors?.length !== 6
      ) {
        throw Error("지원하지 않는 공통 테마 설정입니다.");
      }
      spec = value;
      return spec;
    });
  const isColor = (value) =>
    typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  function normalize(value = {}) {
    if (!spec) throw Error("공통 테마 설정이 아직 준비되지 않았습니다.");
    if (!value || typeof value !== "object") value = {};
    const result = { ...spec.defaults };
    for (const { key } of spec.colors)
      if (isColor(value[key])) result[key] = value[key].toUpperCase();
    if (typeof value.name === "string" && value.name.trim())
      result.name = value.name.slice(0, 30);
    if (Object.hasOwn(spec.bubble.styles, value.bubbleStyle))
      result.bubbleStyle = value.bubbleStyle;
    result.projectId =
      typeof value.projectId === "string" &&
      /^[a-z0-9-]{8,64}$/i.test(value.projectId)
        ? value.projectId
        : null;
    result.details = {};
    for (const { key } of spec.detailColors)
      if (isColor(value.details?.[key]))
        result.details[key] = value.details[key].toUpperCase();
    result.tabs = {};
    for (const type of [
      "Friends",
      "Chats",
      "Now",
      "Shopping",
      "More",
      "Local",
      "Piccoma",
      "Call",
    ]) {
      result.tabs[type] = {};
      for (const state of ["normal", "selected"])
        if (isColor(value.tabs?.[type]?.[state]))
          result.tabs[type][state] = value.tabs[type][state].toUpperCase();
      if (window.THEME_EMOJI?.get(value.tabs?.[type]?.emoji))
        result.tabs[type].emoji = value.tabs[type].emoji;
    }
    result.bubbles = { linked: value.bubbles?.linked !== false };
    for (const role of ["send", "receive", "sendGroup", "receiveGroup"]) {
      const input = value.bubbles?.[role] || {},
        output = {};
      for (const key of ["fill", "border"])
        if (isColor(input[key])) output[key] = input[key].toUpperCase();
      if (Object.hasOwn(spec.bubble.styles, input.style))
        output.style = input.style;
      result.bubbles[role] = output;
    }
    result.lock = { empty: [], filled: [] };
    for (const state of ["empty", "filled"])
      for (let n = 0; n < 4; n++)
        result.lock[state][n] = isColor(value.lock?.[state]?.[n])
          ? value.lock[state][n].toUpperCase()
          : null;
    result.images = {};
    for (const key of [
      "chat",
      "friends",
      "lock",
      "lockPress",
      ...Array.from({ length: 4 }, (_, n) => [
        "code" + n,
        "code" + n + "Filled",
      ]).flat(),
    ]) {
      const image = value.images?.[key];
      result.images[key] =
        image &&
        typeof image.data === "string" &&
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(
          image.data,
        ) &&
        image.data.length <= 6_000_000
          ? {
              data: image.data,
              name: String(image.name || "이미지").slice(0, 100),
              crop: {
                x: bounded(image.crop?.x, 0, 100, 50),
                y: bounded(image.crop?.y, 0, 100, 50),
                zoom: bounded(image.crop?.zoom, 1, 3, 1),
              },
            }
          : null;
    }
    return result;
  }
  function snapshot(value) {
    if (!spec || !Object.hasOwn(spec.bubble.styles, value.bubbleStyle)) {
      throw Error("아이폰·안드로이드 공통 템플릿을 선택해주세요.");
    }
    for (const { key } of spec.colors)
      if (!isColor(value[key]))
        throw Error("올바르지 않은 색상 설정입니다: " + key);
    const result = normalize(value);
    // A fresh package version also prevents an older same-name design being reused.
    result.buildVersion = Math.max(
      lastBuildVersion + 1,
      Math.floor(Date.now() / 1000),
    );
    if (result.buildVersion > 2100000000)
      throw Error("기기 날짜·시간 설정을 확인해주세요.");
    lastBuildVersion = result.buildVersion;
    return result;
  }
  function resolve(value, design) {
    return typeof value === "string" && value.startsWith("$")
      ? colors(design)[value.slice(1)]
      : value;
  }
  function bounded(value, min, max, fallback) {
    return Number.isFinite(value)
      ? Math.min(max, Math.max(min, value))
      : fallback;
  }
  function colors(design) {
    const result = Object.fromEntries(
      spec.colors.map(({ key }) => [key, design[key]]),
    );
    for (const { key, fallback } of spec.detailColors)
      result[key] = design.details?.[key] || design[fallback];
    if (contrast(result.lockTitle, result.lockBg) < 4.5)
      result.lockTitle =
        contrast("#FFFFFF", result.lockBg) >= 4.5 ? "#FFFFFF" : "#000000";
    // Native send arrows use a foreground color, separate from the button fill.
    // Keep them visible even when a saved theme assigns both the same color.
    if (contrast(result.sendButtonInk, result.sendButtonBg) < 3) {
      result.sendButtonInk = [design.ink, "#000000", "#FFFFFF"].find(
        (color) => contrast(color, result.sendButtonBg) >= 3,
      );
    }
    return result;
  }
  function contrast(a, b) {
    const luminance = (color) =>
      [1, 3, 5]
        .map((n) => parseInt(color.slice(n, n + 2), 16) / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const x = luminance(a),
      y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function bubble(design, role, group = false) {
    const base = {
      fill: design[role],
      border: design.accent,
      style: design.bubbleStyle,
    };
    if (design.bubbles?.linked !== false) return base;
    return {
      ...base,
      ...design.bubbles?.[role],
      ...(group ? design.bubbles?.[role + "Group"] : {}),
    };
  }
  function tabColor(design, type, selected) {
    return (
      design.tabs?.[type]?.[selected ? "selected" : "normal"] ||
      (selected ? design.ink : design.accent)
    );
  }
  function tabEmoji(design, type) {
    const canonical =
      { Local: "Now", Piccoma: "Shopping", Call: "Chats" }[type] || type;
    return (
      design.tabs?.[type]?.emoji || design.tabs?.[canonical]?.emoji || null
    );
  }
  function padding(
    role,
    unit = "px",
    order = ["top", "right", "bottom", "left"],
    inset = 0,
  ) {
    return order
      .map(
        (side) => Math.max(0, spec.bubble.padding[role][side] - inset) + unit,
      )
      .join(" ");
  }
  // Geometry only. Each platform writes its own image format and stretch metadata.
  // A transparent gutter keeps the painted edge away from the profile/cell edge.
  function bubbleGeometry(style, role) {
    const b = spec.bubble,
      gap = b.gutter,
      offset = role === "receive" ? gap : 0,
      mirror = role === "receive",
      radius = b.styles[style].radius,
      w = b.width - gap,
      h = b.height,
      p = b.strokeWidth / 2,
      r = radius - p;
    let commands,
      detailCommands = [];
    if (style === "roundtail") {
      commands = [
        ["M", 16, 3.5],
        ["L", 24, 3.5],
        ["Q", 29, 3.5, 32, 6.5],
        ["L", 35, 3.5],
        ["Q", 39.5, 0.5, 39, 4.5],
        ["Q", 39, 6, 36.5, 8.5],
        ["Q", 39.5, 12, 39.5, 17.5],
        ["L", 39.5, 20.5],
        ["Q", 39.5, 34.5, 25.5, 34.5],
        ["L", 14.5, 34.5],
        ["Q", 0.5, 34.5, 0.5, 20.5],
        ["L", 0.5, 17.5],
        ["Q", 0.5, 3.5, 16, 3.5],
        ["Z"],
      ];
    } else if (style === "folded") {
      const fold = 8;
      commands = [
        ["M", p + r, p],
        ["L", w - p - fold, p],
        ["L", w - p, p + fold],
        ["L", w - p, h - p - r],
        ["Q", w - p, h - p, w - p - r, h - p],
        ["L", p + r, h - p],
        ["Q", p, h - p, p, h - p - r],
        ["L", p, p + r],
        ["Q", p, p, p + r, p],
        ["Z"],
      ];
      detailCommands = [
        ["M", w - p - fold, p],
        ["L", w - p - fold, p + 4],
        ["Q", w - p - fold, p + fold, w - p - 4, p + fold],
        ["L", w - p, p + fold],
      ];
    } else if (style === "diagonal") {
      commands = [
        ["M", p + r, p],
        ["L", w - p, p],
        ["L", w - p, h - p - r],
        ["Q", w - p, h - p, w - p - r, h - p],
        ["L", p, h - p],
        ["L", p, p + r],
        ["Q", p, p, p + r, p],
        ["Z"],
      ];
    } else {
      const sharp = style === "seed";
      commands = [
        ["M", p + r, p],
        ["L", sharp ? w - p : w - p - r, p],
      ];
      if (!sharp) commands.push(["Q", w - p, p, w - p, p + r]);
      commands.push(
        ["L", w - p, h - p - r],
        ["Q", w - p, h - p, w - p - r, h - p],
        ["L", p + r, h - p],
        ["Q", p, h - p, p, h - p - r],
        ["L", p, p + r],
        ["Q", p, p, p + r, p],
        ["Z"],
      );
    }
    const transform = ([op, ...values]) => [
      op,
      ...values.map((n, i) =>
        i % 2 === 0 ? offset + (mirror ? w - n : n) : n,
      ),
    ];
    commands = commands.map(transform);
    detailCommands = detailCommands.map(transform);
    return {
      width: b.width,
      height: h,
      commands,
      detailCommands,
      detailPath: detailCommands.map((c) => c.join(" ")).join(" "),
      path: commands.map((c) => c.join(" ")).join(" "),
      stretch: { x: offset + b.stretch.x, y: b.stretch.y },
    };
  }
  function assertSupport(platform, adapter) {
    const missing = spec.commonFeatures.filter(
      (feature) => !adapter.features.includes(feature),
    );
    if (missing.length) {
      const error = Error(
        platform +
          "용으로 아직 준비되지 않은 설정이 있습니다. 페이지를 새로고침해주세요.",
      );
      error.unsupportedFeatures = missing;
      throw error;
    }
  }
  window.THEME_DESIGN = {
    ready,
    get spec() {
      return spec;
    },
    normalize,
    snapshot,
    resolve,
    padding,
    bubbleGeometry,
    assertSupport,
    colors,
    contrast,
    bubble,
    tabColor,
    tabEmoji,
  };
})();
