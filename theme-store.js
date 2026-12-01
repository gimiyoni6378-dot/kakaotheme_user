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
                "브라우저 저장소를 열 수 없습니다. 브라우저의 저장 설정을 확인해주세요.",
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
            "임시저장에 실패했습니다. 브라우저의 저장 공간과 설정을 확인해주세요.",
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
  async function remove(id) {
    await operation("readwrite", (s) => {
      if (s) return s.delete(id);
      localStorage.setItem(
        "talktheme-projects",
        JSON.stringify(fallback().filter((row) => row.id !== id)),
      );
    });
    if (localStorage.getItem("talktheme-last-project") === id)
      localStorage.removeItem("talktheme-last-project");
  }
  window.THEME_STORE = { ready, list, save, load, remove };
})();
