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
      color = THEME_DESIGN.colors(v)[role + "Ink"];
    return `<div class="bubble ${role === "send" ? "outgoing" : "incoming"}" style="background:${b.fill};border-color:${b.border};border-radius:${THEME_DESIGN.spec.bubble.styles[b.style].radius}px;color:${color}">${text}</div>`;
  }
  function render(
    v,
    {
      platform = "ios",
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
    chat.innerHTML = `<div class="chat-screen"><div class="chat-nav" style="color:${c.nameInk}"><span>‹</span><b>오후의 작은 대화</b><span>⌕ ☰</span></div><div class="day-pill">오늘 · 오후 2:41</div><div class="messages"><small>민지</small>${bubble(v, "receive", false, "오늘 날씨 너무 좋다 ☁️<br>산책 갈래?")}<time>오후 2:41</time>${bubble(v, "receive", true, "짧은 연속 메시지")}${bubble(v, "send", false, "좋아! 좋아하는 카페도<br>들러가자 🌿")}${bubble(v, "send", true, "한 글자<br>여러 줄도 확인해요")}<time>오후 2:42 <span style="color:${c.unread}">1</span></time></div><div class="inputbar" style="background:${c.inputBg};color:${c.inputIcon}"><span>＋</span><div style="color:${c.inputInk}">메시지를 입력하세요</div><span>☺</span></div></div>`;
    friends.innerHTML = `<div class="friends-screen"><div class="friends-nav"><b>친구</b><span>⌕ ＋ ☰</span></div><div class="friend-search">친구 이름 검색</div><div class="friend-caption">내 프로필</div>${["나", "민지", "서연", "지우"].map((name) => `<div class="friend-item"><div class="friend-avatar profile-placeholder"></div><div><b style="color:${c.nameInk}">${name}</b><small style="color:${c.statusInk}">오늘도 좋은 하루</small></div></div>`).join("")}<nav class="fake-tab" style="background:${c.tabBg}">${["Friends", "Chats", "Now", "Shopping", "More"].map((type, i) => `<button type="button" data-preview-tab="${type}" aria-label="${TAB_LABELS[type]} 탭 선택 미리보기" style="background:${THEME_DESIGN.tabColor(v, type, type === selectedTab)};mask-image:url('${THEME_ICONS.source(type)}');-webkit-mask-image:url('${THEME_ICONS.source(type)}')"></button>`).join("")}</nav></div>`;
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
    if (platform === "ios" && v.images.lockPress && pressed) {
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
      platform === "android"
        ? "Android 샘플의 잠금 리소스를 포함합니다. 실제 적용 범위는 카카오톡 버전·기기에서 확인해주세요."
        : "iOS 공식 샘플의 잠금화면 설정으로 생성합니다. 카카오톡 앱 잠금 화면이며 휴대폰 잠금화면은 바뀌지 않습니다.";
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
