// Page controller. Platform resource generation stays in its own adapters.
const $ = (selector) => document.querySelector(selector);
let s = null,
  activeTab = "all",
  previewScreen = "chat",
  selectedTab = "Friends",
  digits = 2,
  pressed = null;
let saveTimer,
  editingPath = null,
  saveQueue = Promise.resolve(),
  saveRevision = 0;
const undoStack = [],
  redoStack = [];
const palettes = [
  ["#F2EFF8", "#FBFAFE", "#A899C8", "#DDD3EF", "#FFFFFF", "#3F3A4A"],
  ["#F4F0E8", "#FCFAF6", "#B7C8B3", "#D8E6D3", "#FFFFFF", "#31352F"],
  ["#EAF1F6", "#F8FBFD", "#8EAFC8", "#C8DCEB", "#FFFFFF", "#2F3E4B"],
  ["#FFF0E7", "#FFFAF6", "#D89678", "#F8D2BE", "#FFFFFF", "#523B35"],
  ["#EEF1E5", "#FAFBF5", "#8B9D6A", "#D9E4C0", "#FFFFFF", "#35402D"],
  ["#FCEEF0", "#FFFAFB", "#CF7C8C", "#F6CED4", "#FFFFFF", "#4A343A"],
  ["#101C30", "#FFFFFF", "#243C60", "#DCE6F3", "#FFFFFF", "#172740"],
  ["#E8EAED", "#F8F9FA", "#4B5563", "#D1D5DB", "#FFFFFF", "#202124"],
  ["#F3F1ED", "#FFFEFC", "#8A8177", "#E5DFD6", "#FFFFFF", "#38342F"],
];
function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (el.hidden = true), 5000);
}
function current() {
  return THEME_DESIGN.normalize(s);
}
function projectId() {
  return crypto.randomUUID();
}
function setPath(object, path, value) {
  const keys = path.split(".");
  let target = object;
  for (const key of keys.slice(0, -1)) target = target[key] ??= {};
  target[keys.at(-1)] = value;
}
function remember() {
  undoStack.push(structuredClone(s));
  if (undoStack.length > 20) undoStack.shift();
  redoStack.length = 0;
}
function commit(change) {
  const next = structuredClone(s);
  change(next);
  const normalized = THEME_DESIGN.normalize(next);
  remember();
  s = normalized;
  persist();
  render();
}
function persist() {
  clearTimeout(saveTimer);
  saveRevision++;
  $("#save-status").textContent = "변경 있음 · 저장 대기";
  saveTimer = setTimeout(() => saveNow().catch(() => {}), 600);
}
async function saveNow() {
  clearTimeout(saveTimer);
  const revision = saveRevision,
    design = current();
  $("#save-status").textContent = "임시저장 중…";
  saveQueue = saveQueue.catch(() => {}).then(() => THEME_STORE.save(design));
  try {
    await saveQueue;
    if (revision === saveRevision)
      $("#save-status").textContent = "이 브라우저에 임시저장됨";
    return true;
  } catch (error) {
    $("#save-status").textContent = "저장 실패 · 저장 공간 확인";
    toast(error.message);
    throw error;
  }
}
function preview() {
  if (!s) return;
  androidInvalidateDownload();
  window.PREVIEW_READY = THEME_PREVIEW.render(current(), {
    active: activeTab,
    screen: previewScreen,
    selectedTab,
    digits,
    pressed,
  });
}
function render() {
  if (!s) return;
  $("#name").value = s.name;
  THEME_CONTROLS.render(s, activeTab);
  document
    .querySelectorAll("[data-editor-tab]")
    .forEach((button) =>
      button.setAttribute(
        "aria-selected",
        String(button.dataset.editorTab === activeTab),
      ),
    );
  $("#undo").disabled = !undoStack.length;
  $("#redo").disabled = !redoStack.length;
  $("#editor-title").textContent = {
    all: "전체 색상",
    friends: "친구탭",
    chat: "대화방",
    lock: "잠금화면",
  }[activeTab];
  preview();
}
async function openProjects() {
  try {
    await saveNow();
    const rows = await THEME_STORE.list(),
      list = $("#project-list");
    list.replaceChildren();
    for (const row of rows) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.loadProject = row.id;
      button.className = "project-card";
      button.setAttribute("aria-label", row.name + " 이어서 편집");
      const design = THEME_DESIGN.normalize(row.design),
        cover = document.createElement("span");
      cover.className = "project-cover";
      cover.style.backgroundColor = THEME_DESIGN.colors(design).friendBg;
      const photo = design.images.chat || design.images.friends;
      if (photo) {
        cover.style.backgroundImage = 'url("' + photo.data + '")';
        cover.style.backgroundPosition =
          (photo.crop.x ?? 50) + "% " + (photo.crop.y ?? 50) + "%";
      }
      for (const [role, group] of [
        ["receive", false],
        ["send", false],
        ["receive", true],
      ]) {
        const settings = THEME_DESIGN.bubble(design, role, group),
          bubble = document.createElement("span");
        bubble.className = "project-mini-bubble " + role;
        bubble.style.background = settings.fill;
        bubble.style.borderColor = settings.border;
        bubble.style.borderRadius =
          THEME_DESIGN.spec.bubble.styles[settings.style].radius + "px";
        cover.append(bubble);
      }
      const icons = document.createElement("span");
      icons.className = "project-mini-tabs";
      icons.style.background = THEME_DESIGN.colors(design).tabBg;
      for (const type of ["Friends", "Chats", "Now", "Shopping", "More"]) {
        const icon = document.createElement("i");
        const emoji = THEME_DESIGN.tabEmoji(design, type);
        if (emoji) {
          icon.style.background = `center / contain no-repeat url("${THEME_EMOJI.source(emoji)}")`;
        } else {
          icon.style.maskImage = icon.style.webkitMaskImage =
            'url("' + THEME_ICONS.source(type) + '")';
          icon.style.background = THEME_DESIGN.tabColor(
            design,
            type,
            type === "Friends",
          );
        }
        icons.append(icon);
      }
      cover.append(icons);
      const title = document.createElement("b"),
        date = document.createElement("small");
      title.textContent = row.name;
      const modified = new Date(row.updatedAt);
      date.textContent =
        modified.toLocaleDateString() === new Date().toLocaleDateString()
          ? "오늘"
          : modified.toLocaleDateString("ko-KR");
      if (row.id === s.projectId) date.textContent += " · 편집 중";
      button.append(cover, title, date);
      list.append(button);
    }
    if (!rows.length) list.textContent = "저장한 작업이 없습니다.";
    $("#project-count").textContent = rows.length + "개";
    $("#projects-dialog").showModal();
  } catch (error) {
    toast(error.message);
  }
}
async function normalizeUserImage(file, key) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 20 * 1024 * 1024
  )
    throw Error("PNG·JPEG·WebP 이미지(20MB 이하)를 선택해주세요.");
  const image = await createImageBitmap(file);
  try {
    const size = /^code\d|^lockPress$/.test(key) ? 256 : 1440;
    const scale = Math.min(1, size / Math.max(image.width, image.height)),
      c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(image.width * scale));
    c.height = Math.max(1, Math.round(image.height * scale));
    c.getContext("2d").drawImage(image, 0, 0, c.width, c.height);
    const data = c.toDataURL(
      file.type === "image/png" ? "image/png" : "image/jpeg",
      0.85,
    );
    if (data.length > 6_000_000)
      throw Error(
        "이미지의 저장 크기가 큽니다. 해상도를 줄인 뒤 다시 선택해주세요.",
      );
    return {
      name: file.name,
      data,
      crop: { x: 50, y: 50, zoom: 1 },
    };
  } finally {
    image.close();
  }
}
let colorDraft = null;
function syncColorDialog(value) {
  colorDraft.value = value.toUpperCase();
  $("#color-hex").value = colorDraft.value;
  $("#color-swatch").style.backgroundColor = value;
  $("#color-error").textContent = "";
  document.querySelectorAll("[data-color-channel]").forEach((slider, i) => {
    slider.value = parseInt(value.slice(1 + i * 2, 3 + i * 2), 16);
    slider.nextElementSibling.value = slider.value;
  });
}
document.addEventListener("click", async (event) => {
  const color = event.target.closest('input[type="color"][data-edit]');
  if (color) {
    event.preventDefault();
    colorDraft = { path: color.dataset.edit, value: color.value };
    $("#color-title").textContent = color.getAttribute("aria-label") + " 색상";
    syncColorDialog(color.value);
    $("#color-dialog").showModal();
    return;
  }
  if (event.target.closest("#color-done")) {
    const value = $("#color-hex").value.trim();
    if (!/^#[0-9a-f]{6}$/i.test(value)) {
      $("#color-error").textContent = "#과 6자리 색상 코드를 입력해주세요.";
      return;
    }
    commit((v) => setPath(v, colorDraft.path, value.toUpperCase()));
    $("#color-dialog").close();
    try {
      await saveNow();
    } catch {
      /* saveNow reports storage errors. */
    }
    return;
  }
  const button = event.target.closest("button");
  if (!button || !s) return;
  if (button.hasAttribute("data-new-project")) {
    $("#projects-dialog").close();
    $("#new-project").click();
    return;
  }
  if (button.dataset.previewTab) {
    selectedTab = button.dataset.previewTab;
    preview();
    return;
  }
  if (button.dataset.chooseEmoji) {
    const type = button.dataset.chooseEmoji;
    THEME_EMOJI_PICKER.open({
      title: TAB_LABELS[type],
      value: THEME_DESIGN.tabEmoji(s, type),
      onChoose: (id) => {
        selectedTab = type;
        commit((v) => {
          v.tabs[type].emoji = id;
        });
      },
    });
    return;
  }
  if (button.dataset.defaultTab) {
    const type = button.dataset.defaultTab;
    selectedTab = type;
    commit((v) => {
      delete v.tabs[type].emoji;
    });
    return;
  }
  if (button.dataset.editorTab) {
    activeTab = button.dataset.editorTab;
    if (activeTab !== "all") previewScreen = activeTab;
    render();
    return;
  }
  if (button.dataset.screenSelect) {
    previewScreen = button.dataset.screenSelect;
    preview();
    return;
  }
  if (button.dataset.bubbleStyle) {
    commit((v) => {
      v.bubbleStyle = button.dataset.bubbleStyle;
      // A common template replaces every shape, while retaining per-state colors.
      for (const key of ["send", "sendGroup", "receive", "receiveGroup"])
        if (v.bubbles?.[key]) delete v.bubbles[key].style;
    });
    return;
  }
  if (button.hasAttribute("data-clear")) {
    commit((v) => setPath(v, button.dataset.clear, null));
    return;
  }
  if (button.hasAttribute("data-palette")) {
    commit((v) =>
      THEME_DESIGN.spec.colors.forEach(
        ({ key }, n) => (v[key] = palettes[Number(button.dataset.palette)][n]),
      ),
    );
    return;
  }
  if (button.hasAttribute("data-remove-image")) {
    commit((v) => (v.images[button.dataset.removeImage] = null));
    return;
  }
  if (button.hasAttribute("data-tabs-apply")) {
    commit((v) => {
      for (const type of Object.keys(v.tabs)) {
        if (v.tabs[type].emoji) continue;
        for (const state of ["normal", "selected"])
          if (v.tabs.Friends[state])
            v.tabs[type][state] = v.tabs.Friends[state];
          else delete v.tabs[type][state];
      }
    });
    return;
  }
  if (button.hasAttribute("data-lock-apply")) {
    commit((v) => {
      for (let n = 1; n < 4; n++)
        for (const state of ["empty", "filled"]) {
          v.lock[state][n] = v.lock[state][0];
          const suffix = state === "filled" ? "Filled" : "";
          v.images["code" + n + suffix] = structuredClone(
            v.images["code0" + suffix],
          );
        }
    });
    return;
  }
  if (button.dataset.keypad) {
    pressed = button.dataset.keypad;
    digits =
      pressed === "취소"
        ? 0
        : pressed === "⌫"
          ? Math.max(0, digits - 1)
          : Math.min(4, digits + 1);
    preview();
    return;
  }
  if (button.dataset.loadProject) {
    try {
      await saveNow();
      const row = await THEME_STORE.load(button.dataset.loadProject);
      if (!row) throw Error("작업을 찾지 못했습니다.");
      s = THEME_DESIGN.normalize(row.design);
      undoStack.length = redoStack.length = 0;
      persist();
      render();
      $("#projects-dialog").close();
    } catch (error) {
      toast(error.message);
    }
    return;
  }
  if (button.hasAttribute("data-close-dialog"))
    button.closest("dialog").close();
});
document.addEventListener("input", (event) => {
  if (event.target.hasAttribute("data-color-channel")) {
    const value =
      "#" +
      [...document.querySelectorAll("[data-color-channel]")]
        .map((slider) => Number(slider.value).toString(16).padStart(2, "0"))
        .join("");
    syncColorDialog(value);
    return;
  }
  if (event.target.id === "color-hex") {
    const value = event.target.value.trim();
    if (/^#[0-9a-f]{6}$/i.test(value)) syncColorDialog(value);
    return;
  }
  const el = event.target,
    path = el.dataset.edit || (el.id === "name" ? "name" : null);
  if (!path || !s) return;
  if (editingPath !== path) {
    remember();
    editingPath = path;
  }
  setPath(
    s,
    path,
    el.type === "range"
      ? Number(el.value)
      : el.type === "checkbox"
        ? el.checked
        : el.value,
  );
  if (path.startsWith("tabs."))
    selectedTab = path.endsWith(".selected") ? path.split(".")[1] : "";
  if (path.startsWith("lock."))
    digits =
      Number(path.split(".")[2]) + (path.split(".")[1] === "filled" ? 1 : 0);
  persist();
  preview();
  if (el.type === "color")
    el.closest(".setting-row").querySelector("code").textContent =
      el.value.toUpperCase();
});
document.addEventListener("change", async (event) => {
  const el = event.target;
  editingPath = null;
  if (el.dataset.edit || el.id === "name") {
    // Native color controls may emit change for every slider movement on iOS.
    // Keep the originating node alive instead of dismissing the system picker.
    if (el.type === "color") return;
    s = THEME_DESIGN.normalize(s);
    render();
    return;
  }
  if (el.dataset.imageInput) {
    const file = el.files?.[0];
    if (!file) return;
    const key = el.dataset.imageInput;
    try {
      const image = await normalizeUserImage(file, key);
      commit((v) => (v.images[key] = image));
    } catch (error) {
      toast(error.message);
    }
    return;
  }
});
$("#undo").onclick = () => {
  if (!undoStack.length) return;
  redoStack.push(structuredClone(s));
  s = undoStack.pop();
  persist();
  render();
};
$("#redo").onclick = () => {
  if (!redoStack.length) return;
  undoStack.push(structuredClone(s));
  s = redoStack.pop();
  persist();
  render();
};
$("#reset").onclick = () =>
  commit((v) => {
    const id = v.projectId;
    Object.keys(v).forEach((key) => delete v[key]);
    Object.assign(v, THEME_DESIGN.normalize({ projectId: id }));
  });
$("#save-project").onclick = () =>
  saveNow()
    .then(() => toast("이 브라우저에 저장했습니다."))
    .catch(() => {});
$("#load-project").onclick = openProjects;
$("#new-project").onclick = async () => {
  try {
    await saveNow();
    s = THEME_DESIGN.normalize({ projectId: projectId(), name: "새 테마" });
    undoStack.length = redoStack.length = 0;
    persist();
    render();
  } catch (error) {
    toast(error.message);
  }
};
$("#export").onclick = async () => {
  const button = $("#export");
  button.disabled = true;
  try {
    const result = await IOS_THEME_EXPORTER.build(current());
    download(result.zip, result.name + ".ktheme");
    toast(
      `패키지 확인 완료 · ${result.report.images}개 이미지 · ZIP ${result.archiveCheck.fileCount}개 파일 검증`,
    );
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
};
$("#exportAndroid").onclick = exportAndroidApk;
$("#installGuide").onclick = () => $("#install-modal").showModal();
window.addEventListener("pagehide", () => {
  if (s) saveNow().catch(() => {});
});
window.addEventListener("beforeunload", (event) => {
  if ($("#save-status").textContent !== "이 브라우저에 임시저장됨") {
    event.preventDefault();
    event.returnValue = "";
  }
});
window.THEME_READY = THEME_DESIGN.ready
  .then(async () => {
    THEME_DESIGN.assertSupport("아이폰", IOS_THEME_EXPORTER);
    THEME_DESIGN.assertSupport("안드로이드", ANDROID_THEME_EXPORTER);
    let saved;
    try {
      const id = localStorage.getItem("talktheme-last-project");
      if (id) saved = (await THEME_STORE.load(id))?.design;
      if (!saved) saved = JSON.parse(localStorage.getItem("talktheme") || "{}");
    } catch (error) {
      toast(error.message || "기존 임시저장을 읽지 못했습니다.");
    }
    s = THEME_DESIGN.normalize(saved);
    s.projectId ||= projectId();
    render();
    document
      .querySelectorAll("[data-ready]")
      .forEach((el) => (el.disabled = false));
    persist();
    if (
      saved?.bubbleStyle &&
      !Object.hasOwn(THEME_DESIGN.spec.bubble.styles, saved.bubbleStyle)
    )
      toast("이전 점선·물결은 두 기기 공통 둥근 모서리로 변경됐습니다.");
    return THEME_DESIGN.spec;
  })
  .catch((error) => {
    toast(error.message + " 페이지를 새로고침해주세요.");
    throw error;
  });
