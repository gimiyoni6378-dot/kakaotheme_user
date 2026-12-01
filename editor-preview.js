(() => {
  let revision = 0,
    urls = [];
  const escape = (v) =>
    String(v).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  function bubble(v, role, group, text) {
    const b = THEME_DESIGN.bubble(v, role, group),
      color = THEME_DESIGN.colors(v)[role + "Ink"],
      g = THEME_DESIGN.bubbleGeometry(b.style, role),
      slices = [
        g.stretch.y,
        g.width - g.stretch.x - 1,
        g.height - g.stretch.y - 1,
        g.stretch.x,
      ],
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${g.width}" height="${g.height}" viewBox="0 0 ${g.width} ${g.height}"><path d="${g.path}" fill="${b.fill}" stroke="${b.border}" stroke-width="${THEME_DESIGN.spec.bubble.strokeWidth}"/>${g.detailPath ? `<path d="${g.detailPath}" fill="none" stroke="${b.border}" stroke-width="1"/>` : ""}</svg>`,
      source =
        "data:image/svg+xml," + encodeURIComponent(svg).replace(/'/g, "%27");
    return `<div class="bubble ${role === "send" ? "outgoing" : "incoming"}" data-bubble-shape="${b.style}" style="--bubble-image:url('${source}');--bubble-slice:${slices.join(" ")};--bubble-edges:${slices.map((n) => `calc(${n} * var(--preview-unit, 1px))`).join(" ")};padding:${THEME_DESIGN.padding(role).replace(/(\d+)px/g, "calc($1 * var(--preview-unit, 1px))")};color:${color}"><span>${text}</span></div>`;
  }
  function tab(v, type, selectedTab) {
    const emoji = THEME_DESIGN.tabEmoji(v, type),
      selected = type === selectedTab;
    const image = emoji
      ? `<img src="${THEME_EMOJI.source(emoji)}" alt="">`
      : `<span style="background:${THEME_DESIGN.tabColor(v, type, selected)};mask-image:url('${THEME_ICONS.source(type)}');-webkit-mask-image:url('${THEME_ICONS.source(type)}')"></span>`;
    return `<button type="button" data-preview-tab="${type}" aria-label="${TAB_LABELS[type]} 탭 선택 미리보기" aria-pressed="${selected}" class="${emoji ? "emoji-tab" : ""}">${image}</button>`;
  }
  function render(
    v,
    {
      active = "all",
      screen = "chat",
      selectedTab = "Friends",
      digits = 2,
      pressed = null,
    } = {},
  ) {
    const thisRevision = ++revision,
      c = THEME_DESIGN.colors(v);
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
    const chat = document.querySelector("#chat-preview"),
      friends = document.querySelector("#friends-preview"),
      lock = document.querySelector("#lock-preview");
    chat.innerHTML = `<div class="chat-screen"><div class="chat-nav" style="color:${c.nameInk}"><span>‹</span><b>오후의 작은 대화</b><span>⌕ ☰</span></div><div class="day-pill">오늘 · 오후 2:41</div><div class="messages"><div class="chat-avatar profile-placeholder" aria-label="민지 프로필"></div><small>민지</small>${bubble(v, "receive", false, "오늘 날씨 너무 좋다 ☁️<br>산책 갈래?")}<time>오후 2:41</time>${bubble(v, "receive", true, "짧은 연속 메시지")}${bubble(v, "send", false, "좋아! 좋아하는 카페도<br>들러가자 🌿")}${bubble(v, "send", true, "한 글자<br>여러 줄도 확인해요")}<time>오후 2:42 <span style="color:${c.unread}">1</span></time></div><div class="inputbar" style="background:${c.inputBg};color:${c.inputIcon}"><span>＋</span><div style="color:${c.inputInk}">메시지를 입력하세요<span style="color:${c.inputIcon}">☺</span></div><button type="button" class="preview-send" aria-label="보내기 화살표 미리보기" style="background:${c.sendButtonBg};color:${c.sendButtonInk}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div></div>`;
    friends.innerHTML = `<div class="friends-screen"><div class="friends-nav"><b>친구</b><span>⌕ ＋ ☰</span></div><div class="friend-search">친구 이름 검색</div><div class="friend-caption">내 프로필</div>${["나", "민지", "서연", "지우"].map((name) => `<div class="friend-item"><div class="friend-avatar profile-placeholder"></div><div><b style="color:${c.nameInk}">${name}</b><small style="color:${c.statusInk}">오늘도 좋은 하루</small></div></div>`).join("")}<nav class="fake-tab" style="background:${c.tabBg}">${["Friends", "Chats", "Now", "Shopping", "More"].map((type) => tab(v, type, selectedTab)).join("")}</nav></div>`;
    lock.innerHTML = `<div class="lock-screen"><div class="lock-top"><b style="color:${c.lockTitle}">암호 입력</b><p style="color:${c.lockTitle}">카카오톡 암호를 입력해 주세요.</p><div class="passcode-dots">${Array.from(
      { length: 4 },
      (_, n) => {
        const filled = n < digits,
          image = v.images["code" + n + (filled ? "Filled" : "")],
          color = v.lock[filled ? "filled" : "empty"][n] || v.accent;
        return image
          ? `<img alt="${n + 1}번째 ${filled ? "입력 후" : "입력 전"}" src="${escape(image.data)}">`
          : `<i style="border-color:${color};background:${filled ? color : "transparent"}"></i>`;
      },
    ).join(
      "",
    )}</div></div><div class="keypad" style="background:${c.keypadBg};color:${c.keypadInk}">${["1", "2", "3", "4", "5", "6", "7", "8", "9", "취소", "0", "⌫"].map((n) => `<button type="button" data-keypad="${n}" style="color:${c.keypadInk};${pressed === n ? "background:" + c.lockPress : ""}">${n}</button>`).join("")}</div></div>`;
    if (v.images.lockPress && pressed) {
      const key = lock.querySelector('[data-keypad="' + pressed + '"]');
      if (key) {
        key.style.backgroundImage = 'url("' + v.images.lockPress.data + '")';
        key.style.backgroundSize = "contain";
        key.style.backgroundRepeat = "no-repeat";
        key.style.backgroundPosition = "center";
      }
    }
    chat.firstElementChild.style.backgroundColor = v.bg;
    friends.firstElementChild.style.backgroundColor = c.friendBg;
    friends.firstElementChild.style.color = c.nameInk;
    lock.firstElementChild.style.backgroundColor = c.lockBg;
    for (const el of [
      chat.firstElementChild,
      friends.firstElementChild,
      lock.firstElementChild,
    ])
      for (const { key } of THEME_DESIGN.spec.colors)
        el.style.setProperty("--" + key, v[key]);
    const b = THEME_DESIGN.spec.bubble;
    chat.firstElementChild.style.setProperty(
      "--bubble-radius",
      b.styles[v.bubbleStyle].radius + "px",
    );
    chat.firstElementChild.style.setProperty(
      "--bubble-pad-send",
      THEME_DESIGN.padding("send", "px", undefined, b.strokeWidth),
    );
    chat.firstElementChild.style.setProperty(
      "--bubble-pad-receive",
      THEME_DESIGN.padding("receive", "px", undefined, b.strokeWidth),
    );
    document
      .querySelectorAll(".phone-card")
      .forEach((el) =>
        el.classList.toggle(
          "focused",
          el.dataset.screen === active || active === "all",
        ),
      );
    document
      .querySelectorAll(".phone-card")
      .forEach((el) =>
        el.classList.toggle("selected", el.dataset.screen === screen),
      );
    document
      .querySelectorAll("[data-screen-select]")
      .forEach((el) =>
        el.setAttribute(
          "aria-pressed",
          String(el.dataset.screenSelect === screen),
        ),
      );
    document.querySelector("#lock-support").textContent =
      "카카오톡 앱의 암호 화면입니다. Android는 기기·앱 버전에 따라 적용 범위가 다를 수 있습니다.";
    const tasks = [
      ["chat", chat.firstElementChild],
      ["friends", friends.firstElementChild],
      ["lock", lock.firstElementChild],
    ].map(async ([key, el]) => {
      const image = v.images[key];
      if (!image) return;
      const blob = await commonBackground(image.data, image.crop);
      if (thisRevision !== revision) return;
      const url = URL.createObjectURL(blob);
      urls.push(url);
      el.style.backgroundImage = `url("${url}")`;
      el.style.backgroundSize = "cover";
      el.style.backgroundPosition = "center";
    });
    return Promise.all(tasks);
  }
  window.THEME_PREVIEW = { render };
})();
