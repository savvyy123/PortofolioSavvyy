// ============================================
//  PC の上のバー（塗らずに透かしている）：うしろが暗いところでは、文字と線を白にする
//  - 名前・タグ・nav の文字は 1 つずつ、そのうしろの明るさを測って、暗ければ白（.is-on-dark）
//  - 線は 1 本として、バー全体（上の線・真ん中・下の線）のうしろの明るさをまとめて測り、暗ければ白にする（.is-dark-line）
//  - 明るさは、うしろにある写真・動画の実際の色（その場所の画素）か、背景色で測る。YouTube は黒とみなす
//  - スクロールしたとき、画面の大きさが変わったとき、写真を読み込んだとき、それと 0.3 秒ごと（動画の絵が変わるため）に測り直す
//  - スマホ（767px 以下）のヘッダーはバーではないので使わない
// ============================================

(() => {
  const header = document.querySelector(".header");
  if (!header) return;

  const wide = matchMedia("(min-width: 768px)");
  const items = [...header.querySelectorAll(".header__name, .header__tags a, .header__nav a")];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 4;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  // 白にする・黒に戻すのしきい値（明るさ 0〜1）。少し離しておき、境目でちらつかないようにする
  const TO_LIGHT = 0.42;
  const TO_DARK = 0.52;
  const SAMPLE = 6;  // 1 か所で測る範囲（px）

  // University のホバーの写真は、押せないようにしてあるので elementsFromPoint に出てこない。ここだけ別に見る
  const backdrop = document.querySelector(".university-backdrop");

  const luminance = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

  // 背景色（不透明なときだけ）の明るさ
  function backgroundTone(el) {
    const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
    if (!m) return null;
    const [r, g, b, a = 1] = m.map(Number);
    return a >= 0.5 ? luminance(r, g, b) : null;
  }

  // 写真・動画の、画面の (x, y) のまわりの明るさ。object-fit（cover / contain / fill）に合わせて元の画素の位置に直す
  function mediaTone(el, x, y) {
    const iw = el.naturalWidth || el.videoWidth;
    const ih = el.naturalHeight || el.videoHeight;
    if (!iw || !ih) return null;
    if (el instanceof HTMLImageElement && !el.complete) return null;
    if (el instanceof HTMLVideoElement && el.readyState < 2) return null;

    const box = el.getBoundingClientRect();
    const fit = getComputedStyle(el).objectFit;
    let sx = box.width / iw;
    let sy = box.height / ih;
    if (fit === "cover") sx = sy = Math.max(sx, sy);
    else if (fit === "contain" || fit === "scale-down") sx = sy = Math.min(sx, sy);
    const left = box.left + (box.width - iw * sx) / 2;
    const top = box.top + (box.height - ih * sy) / 2;
    const px = (x - left) / sx;
    const py = (y - top) / sy;
    if (px < 0 || py < 0 || px > iw || py > ih) return null;  // 写真の外（contain の余白など）

    const w = SAMPLE / sx;
    const h = SAMPLE / sy;
    try {
      ctx.clearRect(0, 0, 4, 4);
      ctx.drawImage(el, Math.max(0, px - w / 2), Math.max(0, py - h / 2), w, h, 0, 0, 4, 4);
      const data = ctx.getImageData(0, 0, 4, 4).data;
      let sum = 0;
      let alpha = 0;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3] / 255;
        sum += luminance(data[i], data[i + 1], data[i + 2]) * a;
        alpha += a;
      }
      return alpha >= 8 ? sum / alpha : null;  // 半分以上が透明な PNG は、そのうしろを見る
    } catch {
      return null;  // 別のサイトの写真などで読めないとき
    }
  }

  // 画面の (x, y) で、バーのうしろに見えているものの明るさ
  function toneAt(x, y) {
    if (backdrop) {
      const item = backdrop.querySelector(".university-backdrop__item.is-active");
      const box = backdrop.getBoundingClientRect();
      if (item && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
        const tone = mediaTone(item.querySelector("img"), x, y);
        const shade = parseFloat(getComputedStyle(item).getPropertyValue("--shade")) || 0.5;
        if (tone != null) return tone * (1 - shade);  // 写真に黒を重ねてある
      }
    }
    for (const el of document.elementsFromPoint(x, y)) {
      if (header.contains(el)) continue;
      if (el instanceof HTMLIFrameElement) return 0;  // YouTube：黒
      if (el instanceof HTMLImageElement || el instanceof HTMLVideoElement) {
        const tone = mediaTone(el, x, y);
        if (tone != null) return tone;
      }
      const tone = backgroundTone(el);
      if (tone != null) return tone;
    }
    return 1;
  }

  const average = (points) => points.reduce((sum, [x, y]) => sum + toneAt(x, y), 0) / points.length;

  // いまの状態から、白にする・黒に戻すを決める
  const decide = (dark, tone) => (dark ? tone < TO_DARK : tone < TO_LIGHT);

  // 白黒はフェードさせずに一度に切り替える（文字にはホバーの帯のための color のフェードが付いているので、そのときだけ止める）
  function setClass(el, name, on) {
    if (el.classList.contains(name) === on) return;
    el.style.transition = "none";
    el.classList.toggle(name, on);
    getComputedStyle(el).color;  // フェードなしの色をここで決めてから、フェードを戻す
    el.style.transition = "";
  }

  function update() {
    if (!wide.matches) {
      items.forEach((item) => setClass(item, "is-on-dark", false));
      header.classList.remove("is-dark-line");
      return;
    }

    items.forEach((item) => {
      const box = item.getBoundingClientRect();
      if (!box.width) return;  // 出していないタグ（幅 1200 未満）
      const y = box.top + box.height / 2;
      const tone = average([0.2, 0.5, 0.8].map((t) => [box.left + box.width * t, y]));
      setClass(item, "is-on-dark", decide(item.classList.contains("is-on-dark"), tone));
    });

    // 線：上の線・真ん中・下の線の 3 段を、丸い端をのぞいて 12 か所ずつ測り、まとめた明るさで 1 本ごと切り替える
    // （真ん中も入れるので、動画などがバーに半分ほどかかったところで、文字と同じころに切り替わる）
    const bar = header.getBoundingClientRect();
    const xs = Array.from({ length: 12 }, (_, i) => bar.left + 26 + ((bar.width - 52) * i) / 11);
    const ys = [bar.top + 1, bar.top + bar.height / 2, bar.bottom - 1];
    const tone = average(xs.flatMap((x) => ys.map((y) => [x, y])));
    header.classList.toggle("is-dark-line", decide(header.classList.contains("is-dark-line"), tone));
  }

  let frame = 0;
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  };

  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule);
  addEventListener("load", schedule);
  document.addEventListener("load", schedule, true);  // 写真・動画を読み込んだとき（load は泡立たないので、捕まえる側で）
  wide.addEventListener("change", schedule);
  // 動画の絵、パネルが広がるところ、ホバーの写真などは、スクロールなしで変わるので、ときどき測り直す
  setInterval(() => {
    if (!document.hidden) schedule();
  }, 300);
  schedule();
})();
