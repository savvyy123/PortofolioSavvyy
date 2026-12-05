// ============================================
//  写真・動画をクリックすると拡大して見せる（Figma 179:67）
//  - 背景色（#f2f2f2）の画面の 1200 幅の枠に、切らずに収める
//  - 右上の × / Esc / 写真の外をクリックで閉じる
//  - 左右の < > / ← → キー / スワイプで前後へ。最初と最後では止まり（反対の端には戻らない）、そちら側の矢印は消す
//  - 3 秒操作がなければ × と < > をフェードアウトし、カーソルも消す。操作があれば戻す
//
//  まとまり（いっしょに < > で送るもの）ごとに登録する（window.siteLightbox.use）。押したもののまとまりを開く
//  作品ページ：メイン画像・メインの動画（YouTube は除く）と下の写真。同じ写真が 2 回出てくるときは 1 枚として数える
//    拡大用の高解像度の画像は、同じフォルダの zoom/ に同じ名前で置く
//    （例：assets/yourBalm/02.webp → assets/yourBalm/zoom/02.webp）。無いときはふつうの画像を出す
//  Movie：一覧の動画（js/movie.js が付けた data-order = 新しい順に送る）とメインの動画（いま流れている動画を開く）
//  top の作品パネル：パネルの中の写真・動画（js/work-panel.js が中身を入れるたびに登録する）
//  YouTube：data-youtube に動画の ID を書いたもの（top の動画）。押すと、同じ画面に YouTube を出して流す
//    （新しいタブで開くとき（⌘ / Ctrl / Shift クリック）は、ふつうのリンクのまま YouTube へ）
//  top では写真・YouTube を画面の真ん中に出し、背景は透かして、うしろの top が見えるようにする（lightbox--overlay）
// ============================================

(() => {
  const IDLE_MS = 3000;

  const srcOf = (el) => el.currentSrc || el.src;
  const zoomUrl = (src) => src.replace(/\/([^/]+)$/, "/zoom/$1");

  let items = [];     // いま開いているまとまり
  let single = true;

  // 高解像度の画像を読み込む（1 枚につき 1 回だけ）。読めなかったらふつうの画像を使う
  function load(item) {
    if (item.type !== "image") return Promise.resolve(item.src);
    if (!item.ready) {
      item.ready = new Promise((resolve) => {
        const pre = new Image();
        pre.onload = () => resolve(item.zoom);
        pre.onerror = () => resolve(item.src);
        pre.src = item.zoom;
      });
    }
    return item.ready;
  }

  // ---- 拡大表示の画面（線は Figma と同じ 1.5px の黒）。はじめて使うときに作る ----
  let box, image, video, embed, closeButton, prevButton, nextButton;

  let current = 0;
  let showing = 0;          // 表示の切り替えごとに増やす（読み込みが遅れて届いたときに古いものを出さないため）
  let opener = null;        // 閉じたらフォーカスを戻す写真・動画
  let byKeyboard = false;   // キーボードで開いたか（マウスのときは × に枠を出さない）
  let pausedOnPage = [];    // 開いている間止めておく、ページの動画
  let idleTimer = 0;

  const isOpen = () => box?.classList.contains("is-open");

  function stopVideo() {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  // YouTube を止める（iframe ごと外す）
  function stopEmbed() {
    embed.hidden = true;
    embed.replaceChildren();
  }

  // 最初では < を、最後では > を消す
  function updateArrows() {
    prevButton.hidden = current === 0;
    nextButton.hidden = current === items.length - 1;
    // 押した矢印が消えたときは、フォーカスを拡大表示の画面に戻す
    if (document.activeElement?.hidden) box.focus({ preventScroll: true });
  }

  function show(index) {
    if (index < 0 || index >= items.length) return;  // 端では止まる
    current = index;
    updateArrows();
    const item = items[current];
    const token = ++showing;

    if (item.type === "youtube") {
      stopVideo();
      image.hidden = true;
      video.hidden = true;
      embed.hidden = false;
      const frame = document.createElement("iframe");
      frame.src = `https://www.youtube.com/embed/${item.id}?autoplay=1&rel=0&playsinline=1`;
      frame.title = item.label;
      frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.allowFullscreen = true;
      embed.replaceChildren(frame);
      return;
    }

    stopEmbed();
    if (item.type === "video") {
      image.hidden = true;
      video.hidden = false;
      video.poster = item.poster;
      video.src = item.src;
      video.setAttribute("aria-label", item.label);
      video.play().catch(() => {});
      return;
    }

    // 画像：高解像度の画像が届いてから出す。1.5 秒かかるときは、先にふつうの画像を出す
    stopVideo();
    video.hidden = true;
    image.hidden = false;
    image.alt = item.label;
    image.classList.add("is-loading");
    let fellBack = false;
    const timer = setTimeout(() => {
      if (token !== showing) return;
      fellBack = true;
      image.src = item.src;
      image.classList.remove("is-loading");
    }, 1500);
    load(item).then((url) => {
      if (token !== showing || fellBack) return;
      clearTimeout(timer);
      image.src = url;
      image.classList.remove("is-loading");
    });
    // 前後も先に読み込んでおく
    if (current + 1 < items.length) load(items[current + 1]);
    if (current > 0) load(items[current - 1]);
  }

  // ---- 3 秒操作がなければ × と < > とカーソルを隠す ----
  function wake() {
    box.classList.remove("is-idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => box.classList.add("is-idle"), IDLE_MS);
  }

  function open(group, index, from, viaKeyboard) {
    items = group.items;
    single = items.length < 2;
    box.classList.toggle("lightbox--overlay", group.overlay);
    opener = from;
    byKeyboard = viaKeyboard;
    // ページで流れている動画は、開いている間止めておく
    pausedOnPage = [...document.querySelectorAll("video")].filter((v) => v !== video && !v.paused);
    pausedOnPage.forEach((v) => v.pause());
    show(index);
    box.classList.add("is-open");
    document.documentElement.classList.add("is-lightbox-open");
    (viaKeyboard ? closeButton : box).focus({ preventScroll: true });
    wake();
  }

  function close() {
    box.classList.remove("is-open", "is-idle");
    clearTimeout(idleTimer);
    document.documentElement.classList.remove("is-lightbox-open");
    stopVideo();
    stopEmbed();
    pausedOnPage.forEach((v) => v.play().catch(() => {}));
    pausedOnPage = [];
    if (byKeyboard && opener?.isConnected) opener.focus({ preventScroll: true });
    else document.activeElement?.blur();
  }

  function build() {
    if (box) return;
    box = document.createElement("div");
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "拡大表示");
    box.innerHTML = `
      <div class="lightbox__frame">
        <img class="lightbox__image" alt="">
        <video class="lightbox__video" muted loop playsinline hidden></video>
        <div class="lightbox__embed" hidden></div>
        <button class="lightbox__close" type="button" aria-label="閉じる">
          <svg width="50.68" height="41.68" viewBox="0 0 50.68 41.68" aria-hidden="true"><path d="M0 0l17.68 17.68M17.68 24 0 41.68M50.68 0 33 17.68M33 24l17.68 17.68" vector-effect="non-scaling-stroke"/></svg>
        </button>
        <button class="lightbox__prev" type="button" aria-label="前へ">
          <svg width="17.68" height="41.68" viewBox="0 0 17.68 41.68" aria-hidden="true"><path d="M17.68 0 0 17.68M0 24l17.68 17.68"/></svg>
        </button>
        <button class="lightbox__next" type="button" aria-label="次へ">
          <svg width="17.68" height="41.68" viewBox="0 0 17.68 41.68" aria-hidden="true"><path d="M0 0l17.68 17.68M17.68 24 0 41.68"/></svg>
        </button>
      </div>`;
    document.body.append(box);
    box.tabIndex = -1;

    image = box.querySelector(".lightbox__image");
    video = box.querySelector(".lightbox__video");
    embed = box.querySelector(".lightbox__embed");
    closeButton = box.querySelector(".lightbox__close");
    prevButton = box.querySelector(".lightbox__prev");
    nextButton = box.querySelector(".lightbox__next");

    ["mousemove", "mousedown", "keydown", "touchstart", "wheel"].forEach((type) => {
      document.addEventListener(type, () => {
        if (isOpen()) wake();
      }, { passive: true, capture: true });
    });

    // ---- 閉じる・前後 ----
    closeButton.addEventListener("click", close);
    prevButton.addEventListener("click", () => show(current - 1));
    nextButton.addEventListener("click", () => show(current + 1));

    // 写真・動画とボタン以外（背景のところ）をクリックしたら閉じる
    box.addEventListener("click", (e) => {
      if (!e.target.closest(".lightbox__image, .lightbox__video, .lightbox__embed iframe, button")) close();
    });

    document.addEventListener("keydown", (e) => {
      if (!isOpen()) return;
      if (e.key === "Escape") {
        e.stopImmediatePropagation();  // 拡大表示だけ閉じる（うしろの作品パネルまで閉じない。js/work-panel.js）
        close();
      }
      else if (e.key === "ArrowLeft" && !single) show(current - 1);
      else if (e.key === "ArrowRight" && !single) show(current + 1);
    });

    // スマホ：左右にスワイプで前後へ（横に 50px 以上、縦より大きく動かしたとき）
    let touchX = null;
    let touchY = null;
    box.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) { touchX = null; return; }
      touchX = e.touches[0].clientX;
      touchY = e.touches[0].clientY;
    }, { passive: true });
    box.addEventListener("touchend", (e) => {
      if (touchX === null || single) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - touchX;
      const dy = t.clientY - touchY;
      touchX = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) show(current + (dx < 0 ? 1 : -1));
    }, { passive: true });
  }

  // ---- クリック（キーボードでは Enter / Space）で開く。pick() は [まとまり, 何番目] ----
  function makeZoomable(el, pick) {
    el.classList.add("is-zoomable");
    // リンク（YouTube）：⌘ / Ctrl / Shift クリックなどは、ふつうのリンクのまま新しいタブで。Enter はリンクのまま click になる
    if (el.tagName === "A") {
      el.addEventListener("click", (e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        open(...pick(), el, e.detail === 0);
      });
      return;
    }
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    const label = el.alt || el.getAttribute("aria-label") || "";
    if (el.tagName === "IMG") el.setAttribute("aria-label", `${label}（拡大して見る）`);
    el.addEventListener("click", () => open(...pick(), el, false));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(...pick(), el, true); }
    });
  }

  function itemOf(el) {
    if (el.dataset.youtube) return { type: "youtube", id: el.dataset.youtube, label: el.getAttribute("aria-label") || "YouTube" };
    if (el.tagName === "VIDEO") return { type: "video", src: srcOf(el), poster: el.poster, label: el.getAttribute("aria-label") || "" };
    const src = srcOf(el);
    return { type: "image", src, zoom: zoomUrl(src), label: el.alt, ready: null };
  }

  // ---- 写真・動画のまとまりを登録する。overlay: true のときは、画面の真ん中に出して背景を透かす（top） ----
  function use(elements, { overlay = false } = {}) {
    const sources = [...elements]
      .map((el, i) => ({ el, order: Number(el.dataset.order ?? i) }))
      .sort((a, b) => a.order - b.order)
      .map(({ el }) => el);
    if (sources.length === 0) return null;
    build();

    // 同じもの（src が同じ）はまとめる
    const group = { items: [], indexOf: new Map(), overlay };
    sources.forEach((el) => {
      const key = el.dataset.youtube || srcOf(el);
      if (group.indexOf.has(key)) return;
      group.indexOf.set(key, group.items.length);
      group.items.push(itemOf(el));
    });

    sources.forEach((el) => {
      const index = group.indexOf.get(el.dataset.youtube || srcOf(el));
      makeZoomable(el, () => [group, index]);
      // 写真はマウスを乗せた時点で高解像度の画像を読み込み始める
      if (el.tagName === "IMG") el.addEventListener("pointerenter", () => load(group.items[index]), { once: true });
    });
    return group;
  }

  window.siteLightbox = { use };

  // ---- このページの写真・動画（作品ページ・Movie） ----
  const page = use(document.querySelectorAll(".work-hero__image:is(img, video), .work-gallery img, video.movie-tile"));

  // Movie のメインの動画：いま流れている動画を開く
  const hero = document.getElementById("movie-hero");
  if (hero && page) makeZoomable(hero, () => [page, page.indexOf.get(srcOf(hero)) ?? 0]);

  // YouTube を開くもの（top の動画）：1 つずつ、画面の真ん中に出して背景を透かす
  document.querySelectorAll("[data-youtube]").forEach((el) => use([el], { overlay: true }));
})();
