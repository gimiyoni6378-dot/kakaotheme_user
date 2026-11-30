// Android APK session and download flow. Resource generation is in android-project.js.
let androidReadyDownload = null,
  androidPendingBuild = null;
const APK_CACHE = "talktheme-apk-v6-lock1";
function androidInvalidateDownload() {
  const design = JSON.stringify(current());
  if (androidReadyDownload && androidReadyDownload.design !== design) {
    URL.revokeObjectURL(androidReadyDownload.url);
    androidReadyDownload = null;
    androidButton("안드로이드 저장", "변경한 테마 APK 생성");
  }
  if (androidPendingBuild && androidPendingBuild.design !== design)
    androidPendingBuild = null;
}
function androidButton(label, detail) {
  const button = document.querySelector("#exportAndroid"),
    small = document.createElement("small");
  button.replaceChildren(document.createTextNode(label + " "));
  small.textContent = detail;
  button.append(small);
  button.setAttribute("aria-label", label + " · " + detail);
}
// Retry only GET requests; never duplicate a session or build POST automatically.
async function androidFetch(url, options = {}) {
  const retries = (options.method || "GET") === "GET" ? 2 : 0;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(retries ? 20_000 : 65_000),
      });
      if (attempt < retries && response.status >= 500) throw Error("retry");
      return response;
    } catch {
      if (attempt >= retries)
        throw Error(
          "빌드 서버 연결이 잠시 끊겼어요. 진행 중인 빌드는 다시 눌러 이어서 확인할 수 있습니다.",
        );
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
}
async function androidRequest(url, options = {}) {
  const response = await androidFetch(url, options);
  let data;
  try {
    data = await response.json();
  } catch {
    throw Error("빌드 서버 응답을 읽지 못했어요. 다시 시도해주세요.");
  }
  if (!response.ok) throw Error(data.error || "APK 생성 요청에 실패했어요.");
  return data;
}
// Local browser cache only. Never store session tokens or signing credentials here.
async function androidCachedApk(design, blob = null) {
  try {
    if (!window.caches || !window.crypto?.subtle) return null;
    const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(design),
      ),
      hash = Array.from(new Uint8Array(bytes), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join(""),
      key = new URL(".apk-cache/" + hash, document.baseURI).href,
      cache = await caches.open(APK_CACHE);
    if (!blob) {
      const found = await cache.match(key);
      return found ? found.blob() : null;
    }
    await cache.put(key, new Response(blob));
    const keys = await cache.keys();
    for (const old of keys.slice(0, Math.max(0, keys.length - 3)))
      await cache.delete(old);
  } catch {
    /* Private/full storage must not prevent downloading the APK. */
  }
  return null;
}
function androidSaveReady() {
  const link = document.createElement("a");
  link.href = androidReadyDownload.url;
  link.download = androidReadyDownload.name + ".apk";
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
}
function androidSetReady(blob, name, design) {
  if (androidReadyDownload) URL.revokeObjectURL(androidReadyDownload.url);
  androidReadyDownload = { url: URL.createObjectURL(blob), name, design };
  androidButton("안드로이드 저장", "APK 다시 저장");
  androidSaveReady();
  toast(
    "APK 저장을 시작했어요. 파일이 보이지 않으면 안드로이드 저장을 다시 눌러주세요. 재빌드하지 않습니다.",
  );
}
async function exportAndroidApk() {
  const button = document.querySelector("#exportAndroid");
  if (button.disabled) return;
  androidInvalidateDownload();
  if (androidReadyDownload) {
    androidSaveReady();
    return;
  }
  const service = String(window.ANDROID_APK_SERVICE || "").replace(/\/$/, "");
  if (
    !/^https:\/\/[^/]+$/.test(service) &&
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(service)
  ) {
    toast("APK 서버 연결이 아직 준비되지 않았어요. 운영자에게 문의해주세요.");
    return;
  }
  const theme = current(),
    design = JSON.stringify(theme);
  // Freeze the uploaded photo as well as the colors at the click.
  theme.images = structuredClone(theme.images);
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    androidButton("안드로이드 저장", "저장된 APK 확인 중");
    const cached = await androidCachedApk(design);
    if (cached) {
      androidSetReady(cached, safeName(theme.name), design);
      return;
    }
    if (
      androidPendingBuild &&
      Date.now() >= androidPendingBuild.expires - 30_000
    )
      androidPendingBuild = null;
    if (!androidPendingBuild) {
      androidButton("안드로이드 저장", "테마 이미지 생성 중");
      const project = await ANDROID_THEME_EXPORTER.build(theme);
      if (project.zip.size > 24 * 1024 * 1024)
        throw Error(
          "APK용 이미지가 너무 큽니다. 배경 이미지를 줄인 뒤 다시 저장해주세요.",
        );
      androidButton("안드로이드 저장", "빌드 서버 연결 중");
      const session = await androidRequest(service + "/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ designSpecVersion: THEME_DESIGN.spec.version }),
      });
      if (
        session.bubbleRendererVersion !== 2 ||
        session.designSpecVersion !== THEME_DESIGN.spec.version
      )
        throw Error(
          "빌드 서버가 업데이트 중이에요. 페이지를 새로고침한 뒤 다시 저장해주세요.",
        );
      const base = new URL(session.builderUrl),
        expires = Number(session.expiresAt);
      if (
        (base.protocol !== "https:" && base.hostname !== "127.0.0.1") ||
        !session.token ||
        !Number.isFinite(expires)
      )
        throw Error("빌드 세션 정보가 올바르지 않습니다.");
      const headers = { Authorization: "Bearer " + session.token };
      const job = await androidRequest(base.origin + "/build", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/zip" },
        body: project.zip,
      });
      androidPendingBuild = {
        base: base.origin,
        expires,
        headers,
        jobId: job.jobId,
        name: project.name,
        design,
      };
    }
    const pending = androidPendingBuild;
    while (Date.now() < pending.expires - 30_000) {
      const status = await androidRequest(
        pending.base + "/status/" + encodeURIComponent(pending.jobId),
        { headers: pending.headers },
      );
      if (status.error) {
        androidPendingBuild = null;
        throw Error(status.error);
      }
      if (status.done) {
        androidButton("안드로이드 저장", "APK 파일 받는 중");
        const response = await androidFetch(
          pending.base + "/download/" + encodeURIComponent(pending.jobId),
          { headers: pending.headers },
        );
        if (!response.ok)
          throw Error(
            "APK를 받지 못했어요. 다시 누르면 재빌드 없이 이어받습니다.",
          );
        const blob = await response.blob();
        if (
          new Uint8Array(await blob.slice(0, 2).arrayBuffer()).join(",") !==
          "80,75"
        )
          throw Error("APK 파일 응답이 올바르지 않습니다. 다시 눌러주세요.");
        androidPendingBuild = null;
        androidSetReady(blob, pending.name, design);
        await androidCachedApk(design, blob);
        return;
      }
      androidButton("안드로이드 저장", status.stage || "빌드 진행 중");
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    androidPendingBuild = null;
    throw Error("빌드 세션이 만료됐어요. 다시 생성해주세요.");
  } catch (error) {
    console.error("Android export:", error);
    androidButton(
      "안드로이드 저장",
      androidPendingBuild ? "진행 중인 빌드 이어받기" : "APK 다시 시도",
    );
    toast(error.message);
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}
