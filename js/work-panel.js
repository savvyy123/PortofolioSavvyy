// ============================================
//  top：作品を押すと、その作品ページの中身を右から出るパネルに 1 列で見せる（Figma 287:111）
//  - 中身は作品ページ（works/*.html）を読み込んで取り出す：メイン（画像・動画・YouTube）、下の写真、作品情報
//    作品名は top の作品名（例：Spotify_LyricMotion）をそのまま使う
//  - 左上の >>（と Esc）：右へたたんで閉じる
//  - 右上の ↗↙：パネルが左（と上）へ伸びて、画面いっぱいの作品ページになる。伸びきったら、その作品ページへ移る
//    （伸びるあいだは、作品ページの main をパネルの中に入れて見せる。移った先と同じ見た目なので、切り替わりが見えない）
//  - パネルが出ている間も、左の top はそのまま見て操作できる。別の作品を押すと中身を入れ替える
//  - パネルの中の写真・動画を押すと、画面の真ん中に拡大して見せる（js/lightbox.js。背景は透かす）
//  - スマホ（767px 以下）では使わず、今までどおり作品ページへ移る
//  - 作品ページを読み込めなかったときも、そのまま作品ページへ移る
// ============================================

(() => {
  const panel = document.getElementById("work-panel");
  if (!panel) return;

  const scroller = panel.querySelector(".work-panel__scroll");
  const body = panel.querySelector(".work-panel__body");
  const collapse = panel.querySelector(".work-panel__collapse");
  const expand = panel.querySelector(".work-panel__expand");
  const page = panel.querySelector(".work-panel__page");
  const wide = matchMedia("(min-width: 768px)");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const SLIDE_MS = 500;   // 出る・たたむ（css と同じ）
  const FULL_MS = 600;    // 画面いっぱいに広がる（css と同じ）
  const SWAP_MS = 200;    // 中身の入れ替えのフェード（css と同じ）

  const pages = new Map();  // href → 読み込んだ作品ページ（Promise）
  let opener = null;        // 開いた作品のリンク（閉じたらフォーカスを戻す）
  let current = null;       // いま出している作品の href
  let showing = 0;          // 開くたびに増やす（読み込みが遅れて届いたときに古いものを出さないため）

  const isOpen = () => panel.classList.contains("is-open");
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reduce.matches ? 0 : ms));

  // ---- 作品ページを読み込む（1 ページにつき 1 回）。../assets などは作品ページから見た場所に直す ----
  function load(href) {
    if (!pages.has(href)) {
      const url = new URL(href, location.href);
      const page = fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error(`${response.status} ${url}`);
          return response.text();
        })
        .then((html) => {
          const doc = new DOMParser().parseFromString(html, "text/html");
          doc.querySelectorAll("[src], [poster]").forEach((el) => {
            for (const name of ["src", "poster"]) {
              const value = el.getAttribute(name);
              if (value) el.setAttribute(name, new URL(value, url).href);
            }
          });
          return doc;
        });
      page.catch(() => pages.delete(href));  // 失敗したら次はもう一度読む
      pages.set(href, page);
    }
    return pages.get(href);
  }

  // ---- 読み込んだ作品ページから、パネルの中身を組み立てる ----
  function build(title, doc) {
    const frag = document.createDocumentFragment();

    const heading = document.createElement("h2");
    heading.className = "work-panel__title";
    heading.textContent = title;
    frag.append(heading);

    // メイン：作品ページと同じ要素（.work-hero__image）をそのまま使う。幅いっぱいで 900:506
    const hero = doc.querySelector(".work-hero__image");
    if (hero) frag.append(document.importNode(hero, true));

    // 下の写真：作品ページでは 2 列（Palette World は左に縦長 1 枚）。パネルでは順に 1 列に並べる
    const gallery = document.createElement("div");
    gallery.className = "work-panel__gallery";
    doc.querySelectorAll(".work-gallery img").forEach((img) => {
      const photo = document.createElement("div");
      photo.className = "work-panel__photo";
      // 写真に重ねる薄い影・薄いグレーは、作品ページと同じものを付ける
      for (const name of ["work-gallery__shade", "work-gallery__veil"]) {
        if (img.parentElement.classList.contains(name)) photo.classList.add(name);
      }
      if (img.classList.contains("work-gallery__tall")) photo.classList.add("work-panel__photo--tall");
      const copy = document.importNode(img, true);
      copy.removeAttribute("class");
      copy.loading = "lazy";
      copy.decoding = "async";
      photo.append(copy);
      gallery.append(photo);
    });
    frag.append(gallery);

    const info = doc.querySelector(".work-info");
    if (info) {
      const copy = document.importNode(info, true);
      copy.className = "work-panel__info";
      frag.append(copy);
    }
    return frag;
  }

  // 中身を消す（動画は止めてから）
  function clear(box = body) {
    box.querySelectorAll("video").forEach((video) => {
      video.pause();
      video.removeAttribute("src");
      video.load();
    });
    box.replaceChildren();
  }

  // ↗↙ で広げるときに見せる作品ページ：作品ページの main をそのまま入れる
  // （YouTube は移った先で読み込むので、ここでは入れない。黒い枠だけ残る）
  function fillPage(doc) {
    const main = doc.querySelector("main");
    if (!main) return;
    const copy = document.importNode(main, true);
    copy.querySelectorAll("iframe").forEach((frame) => frame.remove());
    clear(page);
    page.append(copy);
    copy.querySelectorAll("video").forEach((video) => {
      video.muted = true;
      video.play().catch(() => {});
    });
  }

  // ---- 開く・入れ替える ----
  async function open(link) {
    const href = link.getAttribute("href");
    const title = (link.querySelector(".work__title")?.textContent || "").trim();
    opener = link;
    expand.href = href;
    panel.setAttribute("aria-label", title);
    if (isOpen() && href === current) {
      panel.focus({ preventScroll: true });
      return;
    }

    const token = ++showing;
    const wasOpen = isOpen();
    current = href;
    panel.inert = false;
    panel.classList.add("is-open");
    body.classList.add("is-loading");

    let doc;
    try {
      [doc] = await Promise.all([load(href), wasOpen ? wait(SWAP_MS) : null]);
    } catch (error) {
      location.href = href;
      return;
    }
    if (token !== showing) return;

    clear();
    body.append(build(title, doc));
    // 写真・動画を押したら拡大して見せる（js/lightbox.js）
    window.siteLightbox?.use(body.querySelectorAll(".work-hero__image:is(img, video), .work-panel__photo img"), { overlay: true });
    scroller.scrollTop = 0;
    body.querySelectorAll("video").forEach((video) => {
      video.muted = true;
      video.play().catch(() => {});
    });
    body.classList.remove("is-loading");
    panel.focus({ preventScroll: true });
  }

  // ---- たたむ ----
  async function close() {
    if (!isOpen()) return;
    const token = ++showing;
    current = null;
    // パネルの中にあるフォーカスは、開いた作品に戻す
    if (panel.contains(document.activeElement) && opener) opener.focus({ preventScroll: true });
    panel.classList.remove("is-open");
    panel.inert = true;
    await wait(SLIDE_MS);
    if (token === showing) clear();  // 右へ出ていったあとで中身を消す（動画を止める）
  }

  // ---- 作品の写真・作品名を押したとき ----
  // 作品ページ（works/ の中）へのリンクだけ。公開サイト（Netlify）ではリンクが works/zine.html → /works/zine のように
  // 書き換わることがあるので、書き方ではなく行き先で見分ける
  const workLinks = [...document.querySelectorAll(".top .work a[href]")]
    .filter((link) => link.origin === location.origin && link.pathname.includes("/works/"));
  workLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      // スマホ、新しいタブで開くとき（⌘ / Ctrl / Shift クリック）は、ふつうのリンクのまま
      if (!wide.matches || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      open(link);
    });
    // マウスを乗せた時点で作品ページを読み込み始める（押したときにすぐ出せるように）
    link.addEventListener("pointerenter", () => {
      if (wide.matches) load(link.getAttribute("href")).catch(() => {});
    }, { once: true });
  });

  collapse.addEventListener("click", close);

  // ↗↙：左へ伸びて画面いっぱいの作品ページになってから、作品ページへ（⌘ / Ctrl クリックなどは、ふつうのリンクのまま新しいタブで）
  expand.addEventListener("click", async (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (panel.classList.contains("is-full")) return;
    const href = expand.href;
    try {
      fillPage(await load(expand.getAttribute("href")));
    } catch (error) {
      location.href = href;  // 読み込めなかったら、そのまま移る
      return;
    }
    page.getBoundingClientRect();  // 伸びる前の形を一度決めてから伸ばす
    panel.classList.add("is-full");
    await wait(FULL_MS);
    location.href = href;
  });

  // Esc：拡大表示を開いているときは、そちらだけ閉じる（js/lightbox.js）
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !isOpen()) return;
    if (document.documentElement.classList.contains("is-lightbox-open")) return;
    close();
  });

  // 画面がスマホの幅になったら閉じる
  wide.addEventListener("change", () => {
    if (!wide.matches) close();
  });

  // ブラウザの「戻る」でこのページに戻ったとき（前の状態がそのまま出る場合）は、広げる前のパネルに戻す
  addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    panel.classList.remove("is-full");
    clear(page);
  });
})();
