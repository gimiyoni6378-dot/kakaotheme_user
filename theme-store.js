// Local projects only: no account, upload, or paid storage service.
(() => {
  let database;
  const ready =
    typeof indexedDB === "undefined"
      ? Promise.resolve(null)
      : new Promise((resolve, reject) => {
          const request = indexedDB.open("talktheme-projects", 1);
          request.onupgradeneeded = () =>
            request.result.createObjectStore("projects", { keyPath: "id" });
          request.onsuccess = () => resolve(request.result);
          request.onerror = () =>
            reject(
              Error(
                "브라우저 저장소를 열 수 없습니다. 원본 백업을 사용해주세요.",
              ),
            );
        }).then((db) => (database = db));
  async function operation(mode, action) {
    await ready;
    if (!database) return action(null);
    return new Promise((resolve, reject) => {
      const tx = database.transaction("projects", mode),
        request = action(tx.objectStore("projects"));
      let result;
      request.onsuccess = () => (result = request.result);
      tx.oncomplete = () => resolve(result);
      tx.onerror = tx.onabort = () =>
        reject(
          Error(
            "임시저장에 실패했습니다. 저장 공간을 확인하고 원본을 백업해주세요.",
          ),
        );
    });
  }
  function fallback() {
    try {
      return JSON.parse(localStorage.getItem("talktheme-projects") || "[]");
    } catch {
      return [];
    }
  }
  async function list() {
    const rows = await operation("readonly", (s) =>
      s ? s.getAll() : fallback(),
    );
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async function save(design) {
    const row = {
      id: design.projectId,
      name: design.name,
      updatedAt: Date.now(),
      design: structuredClone(design),
    };
    if (!row.id) throw Error("작업 ID가 없습니다.");
    await operation("readwrite", (s) => {
      if (s) return s.put(row);
      const rows = fallback().filter((x) => x.id !== row.id);
      rows.push(row);
      localStorage.setItem("talktheme-projects", JSON.stringify(rows));
      return row;
    });
    localStorage.setItem("talktheme-last-project", row.id);
    return row;
  }
  async function load(id) {
    return operation("readonly", (s) =>
      s ? s.get(id) : fallback().find((x) => x.id === id),
    );
  }
  function backup(design) {
    return new Blob(
      [JSON.stringify({ format: "talktheme-project", version: 1, design })],
      { type: "application/json" },
    );
  }
  function restore(text) {
    if (text.length > 80_000_000) throw Error("백업 파일이 너무 큽니다.");
    const value = JSON.parse(text);
    if (
      value.format !== "talktheme-project" ||
      value.version !== 1 ||
      !value.design ||
      typeof value.design !== "object"
    )
      throw Error("지원하지 않는 원본 백업입니다.");
    return THEME_DESIGN.normalize(value.design);
  }
  window.THEME_STORE = { ready, list, save, load, backup, restore };
})();
