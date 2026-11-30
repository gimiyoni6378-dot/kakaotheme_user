// One design contract for the preview, iOS archive, and Android build service.
(() => {
  let spec;
  let lastBuildVersion = 100;
  const ready = fetch("android-apk-service/theme-spec.json?v=20261130-editor2")
    .then((response) => {
      if (!response.ok) throw Error("공통 테마 설정을 불러오지 못했습니다.");
      return response.json();
    })
    .then((value) => {
      if (
        value.version !== 2 ||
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
    return result;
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
    assertSupport,
    colors,
    bubble,
    tabColor,
  };
})();
