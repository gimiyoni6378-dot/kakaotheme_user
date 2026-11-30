// Pinned, local Flat assets. Catalog identifiers never accept arbitrary URLs.
(() => {
  const data = window.FLUENT_EMOJI_DATA,
    items = data.items,
    byId = new Map(items.map((item) => [item.id, item])),
    categories = [
      ["nature", "동물·자연"],
      ["hearts-flowers", "하트·꽃"],
      ["food", "음식·음료"],
      ["objects", "사물"],
      ["faces", "표정"],
      ["people", "사람·손짓"],
      ["activities", "취미·스포츠"],
      ["travel", "여행·장소"],
      ["symbols", "기호"],
      ["flags", "깃발"],
    ];
  function get(id) {
    return byId.get(id) || null;
  }
  function source(id) {
    if (!get(id)) throw Error("선택한 이모지를 찾을 수 없습니다.");
    return "assets/fluent-emoji/" + id + ".svg";
  }
  window.THEME_EMOJI = {
    items,
    categories,
    get,
    source,
    license: data.license,
  };
})();
