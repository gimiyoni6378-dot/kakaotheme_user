// Category picker owns only its dialog; the page controller commits the chosen ID.
(() => {
  let choose,
    selected,
    category = "nature",
    visible = 96,
    results = [];
  const dialog = document.querySelector("#emoji-dialog"),
    grid = dialog.querySelector("#emoji-grid"),
    search = dialog.querySelector("#emoji-search"),
    more = dialog.querySelector("#emoji-more"),
    status = dialog.querySelector("#emoji-count"),
    filters = dialog.querySelector("#emoji-categories");
  for (const [key, label] of THEME_EMOJI.categories) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.emojiCategory = key;
    button.textContent = label;
    button.addEventListener("click", () => {
      category = key;
      visible = 96;
      render();
    });
    filters.append(button);
  }
  function render() {
    const query = search.value.trim().toLowerCase();
    results = THEME_EMOJI.items.filter(
      (item) =>
        item.category === category &&
        (!query ||
          (item.name + " " + item.glyph + " " + item.keywords)
            .toLowerCase()
            .includes(query)),
    );
    for (const button of filters.children)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.emojiCategory === category),
      );
    grid.replaceChildren();
    for (const item of results.slice(0, visible)) {
      const button = document.createElement("button"),
        image = document.createElement("img");
      button.type = "button";
      button.dataset.emojiId = item.id;
      button.title = item.name;
      button.setAttribute("aria-label", item.glyph + " " + item.name);
      button.setAttribute("aria-pressed", String(item.id === selected));
      image.src = THEME_EMOJI.source(item.id);
      image.alt = "";
      image.loading = "lazy";
      image.width = image.height = 40;
      button.append(image);
      button.addEventListener("click", () => {
        choose(item.id);
        dialog.close();
      });
      grid.append(button);
    }
    status.textContent = results.length
      ? `${results.length}개 중 ${Math.min(visible, results.length)}개 표시`
      : "이 카테고리에서 검색 결과가 없습니다.";
    more.hidden = visible >= results.length;
  }
  search.addEventListener("input", () => {
    visible = 96;
    render();
  });
  more.addEventListener("click", () => {
    visible += 96;
    render();
  });
  dialog
    .querySelector("[data-emoji-close]")
    .addEventListener("click", () => dialog.close());
  window.THEME_EMOJI_PICKER = {
    open({ title, value, onChoose }) {
      choose = onChoose;
      selected = value;
      category = THEME_EMOJI.get(value)?.category || "nature";
      visible = 96;
      search.value = "";
      dialog.querySelector("#emoji-title").textContent = title + " 이모지 선택";
      render();
      dialog.showModal();
    },
  };
})();
