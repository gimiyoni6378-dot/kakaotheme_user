// Alpha masks from Kakao's published default-theme screenshot. See assets/tabs/SOURCE.md.
(() => {
  const cache = new Map();
  const aliases = { Local: "Now", Piccoma: "Shopping", Call: "Chats" };
  function source(type) {
    return "assets/tabs/" + (aliases[type] || type) + ".png";
  }
  async function canvas(type, color, width, height, emoji = null) {
    const path = emoji ? THEME_EMOJI.source(emoji) : source(type);
    if (!cache.has(path))
      cache.set(
        path,
        fetch(path)
          .then((r) => {
            if (!r.ok) throw Error("기본 탭 아이콘을 불러오지 못했습니다.");
            return emoji ? r.text() : r.blob();
          })
          .then(async (b) => {
            if (!emoji) return createImageBitmap(b);
            const image = new Image();
            image.src =
              "data:image/svg+xml;base64," +
              btoa(
                Array.from(new TextEncoder().encode(b), (n) =>
                  String.fromCharCode(n),
                ).join(""),
              );
            await image.decode();
            return image;
          })
          .catch((error) => {
            cache.delete(path);
            throw error;
          }),
      );
    const image = await cache.get(path),
      c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const x = c.getContext("2d"),
      size = Math.min(width, height);
    x.drawImage(image, (width - size) / 2, (height - size) / 2, size, size);
    if (!emoji) {
      x.globalCompositeOperation = "source-in";
      x.fillStyle = color;
      x.fillRect(0, 0, width, height);
    }
    return c;
  }
  window.THEME_ICONS = { source, canvas };
})();
