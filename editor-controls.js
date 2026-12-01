(() => {
  const label = {
    Friends: "친구",
    Chats: "채팅",
    Now: "지금",
    Shopping: "쇼핑",
    More: "더보기",
  };
  function color(title, path, value, { reset = true } = {}) {
    return `<div class="setting-row"><label>${title}<input type="color" aria-label="${title}" data-edit="${path}" value="${value}"></label><code>${value}</code>${reset ? `<button type="button" class="quiet" data-clear="${path}" aria-label="${title} 초기화" title="이 항목만 초기화하고 상위 설정의 색상을 사용합니다.">초기화</button>` : ""}</div>`;
  }
  function photo(v, key, title, { crop = true } = {}) {
    const image = v.images[key],
      p = image?.crop || { x: 50, y: 50, zoom: 1 };
    return `<fieldset class="photo-control"><legend>${title}</legend><label class="upload-button">이미지 선택<input type="file" data-image-input="${key}" accept="image/png,image/jpeg,image/webp"></label><button type="button" data-remove-image="${key}" ${image ? "" : "disabled"}>제거</button><small>${image ? "이미지 적용 중" : "선택한 이미지 없음"}</small>${image && crop ? ["x", "y", "zoom"].map((axis) => `<label class="slider-label">${{ x: "가로 위치", y: "세로 위치", zoom: "확대" }[axis]}<input aria-label="${title} ${{ x: "가로 위치", y: "세로 위치", zoom: "확대" }[axis]}" type="range" min="${axis === "zoom" ? 1 : 0}" max="${axis === "zoom" ? 3 : 100}" step="${axis === "zoom" ? 0.05 : 1}" value="${p[axis]}" data-edit="images.${key}.crop.${axis}"></label>`).join("") : ""}</fieldset>`;
  }
  function commonBubbles(v) {
    return (
      '<fieldset><legend>공통 말풍선</legend><div id="bubble-templates">' +
      Object.entries(THEME_DESIGN.spec.bubble.styles)
        .map(([key, style]) => {
          const g = THEME_DESIGN.bubbleGeometry(key, "send");
          return `<button type="button" data-bubble-style="${key}" aria-pressed="${v.bubbleStyle === key}"><svg aria-hidden="true" viewBox="0 0 ${g.width} ${g.height}"><path d="${g.path}" fill="${v.send}" stroke="${v.accent}" stroke-width="1"/>${g.detailPath ? `<path d="${g.detailPath}" fill="none" stroke="${v.accent}" stroke-width="1"/>` : ""}</svg><span>${style.label}</span></button>`;
        })
        .join("") +
      '</div><p class="panel-note">선택한 모양은 내·상대 말풍선과 연속 메시지에 모두 적용됩니다. 아이폰·안드로이드 저장에도 반영됩니다.</p></fieldset>'
    );
  }
  function render(v, tab) {
    const c = THEME_DESIGN.colors(v);
    let html = "";
    if (tab === "all") {
      html =
        '<p class="panel-note">전체 색상을 먼저 고르세요. 화면별로 색상을 따로 지정할 수 있습니다.</p>';
      html += THEME_DESIGN.spec.colors
        .map(({ key, label }) => color(label, key, v[key], { reset: false }))
        .join("");
      html +=
        "<fieldset><legend>추천 색상</legend>" +
        [
          "라벤더",
          "소프트 모닝",
          "블루 아워",
          "피치 티",
          "말차 크림",
          "체리 소다",
          "다크 네이비",
          "모던 그레이",
          "웜 그레이지",
        ]
          .map(
            (name, i) =>
              `<button type="button" data-palette="${i}">${name}</button>`,
          )
          .join("") +
        "</fieldset>";
    } else {
      html = THEME_DESIGN.spec.detailColors
        .filter((x) => x.group === tab)
        .map(({ key, label }) => color(label, "details." + key, c[key]))
        .join("");
      if (tab === "friends") {
        html += photo(v, "friends", "친구 목록 배경");
        html +=
          '<fieldset><legend>하단 탭 아이콘 · 텍스트 없음</legend><p class="panel-note">기본 아이콘의 색상을 바꾸거나 Flat 이모지를 선택하세요. 이모지는 원본 색상을 유지합니다.</p>';
        for (const [type, name] of Object.entries(label)) {
          const emoji = THEME_DESIGN.tabEmoji(v, type);
          html +=
            `<section class="tab-asset-setting"><div class="tab-icon-setting">${emoji ? `<img class="tab-emoji-image" src="${THEME_EMOJI.source(emoji)}" alt="${name} 선택 이모지">` : `<span class="tab-icon" style="mask-image:url('${THEME_ICONS.source(type)}');-webkit-mask-image:url('${THEME_ICONS.source(type)}')"></span>`}<b>${name}</b><button type="button" data-choose-emoji="${type}" aria-label="${name} 이모지 선택">이모지</button>${emoji ? `<button type="button" data-default-tab="${type}" aria-label="${name} 기본 아이콘으로 복원">기본 아이콘</button>` : ""}</div>` +
            (emoji
              ? '<p class="panel-note">이모지 적용 중 · 색상 변경 불가</p>'
              : ["normal", "selected"]
                  .map((state) =>
                    color(
                      name + (state === "normal" ? " 기본" : " 선택"),
                      "tabs." + type + "." + state,
                      THEME_DESIGN.tabColor(v, type, state === "selected"),
                    ),
                  )
                  .join("")) +
            "</section>";
        }
        html +=
          (THEME_DESIGN.tabEmoji(v, "Friends")
            ? ""
            : '<button type="button" data-tabs-apply>친구 색상을 기본 아이콘들에 적용</button>') +
          "</fieldset>";
      }
      if (tab === "chat") {
        html +=
          '<p class="panel-note">보내기 화살표는 배경과 구분되도록 대비가 부족한 색상을 자동 보정합니다.</p>';
        html +=
          photo(v, "chat", "채팅방 배경") +
          commonBubbles(v) +
          `<fieldset><legend>말풍선 상태</legend><label class="check-label"><input type="checkbox" data-edit="bubbles.linked" ${v.bubbles.linked ? "checked" : ""}>모든 말풍선을 공통 설정과 연결</label>`;
        if (!v.bubbles.linked)
          for (const [key, title] of [
            ["send", "내 기본형"],
            ["sendGroup", "내 연속형"],
            ["receive", "상대 기본형"],
            ["receiveGroup", "상대 연속형"],
          ]) {
            const role = key.startsWith("send") ? "send" : "receive",
              settings = THEME_DESIGN.bubble(v, role, key.endsWith("Group"));
            html +=
              `<h3>${title}</h3><label class="select-label">모양<select aria-label="${title} 모양" data-edit="bubbles.${key}.style">${Object.entries(
                THEME_DESIGN.spec.bubble.styles,
              )
                .map(
                  ([id, style]) =>
                    `<option value="${id}" ${id === settings.style ? "selected" : ""}>${style.label}</option>`,
                )
                .join("")}</select></label>` +
              color(
                title + " 배경",
                "bubbles." + key + ".fill",
                settings.fill,
              ) +
              color(
                title + " 테두리",
                "bubbles." + key + ".border",
                settings.border,
              );
          }
        html += "</fieldset>";
      }
      if (tab === "lock") {
        html +=
          '<p class="panel-note">카카오톡 앱 암호 화면을 편집합니다. Android도 샘플 리소스에 반영하며 기기별 적용 확인이 필요합니다.</p>' +
          photo(v, "lock", "잠금화면 상단 배경");
        for (let n = 0; n < 4; n++) {
          html += `<details><summary>${n + 1}번째 비밀번호 표시</summary>`;
          for (const state of ["empty", "filled"]) {
            const title = `${n + 1}번째 ${state === "empty" ? "입력 전" : "입력 후"}`;
            html +=
              color(
                title,
                "lock." + state + "." + n,
                v.lock[state][n] || v.accent,
              ) +
              photo(
                v,
                "code" + n + (state === "filled" ? "Filled" : ""),
                title + " 이미지",
                { crop: false },
              );
          }
          html += "</details>";
        }
        html +=
          '<button type="button" data-lock-apply>첫 번째 표시 설정을 네 칸에 적용</button>';
        html +=
          photo(v, "lockPress", "숫자 누름 이미지 · iOS 전용", {
            crop: false,
          }) +
          '<p class="panel-note">Android 숫자 누름 효과는 색상으로 반영됩니다.</p>';
      }
    }
    document.querySelector("#editor-fields").innerHTML = html;
  }
  window.THEME_CONTROLS = { render };
})();
