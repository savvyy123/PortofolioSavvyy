// ============================================
//  top：上のバーのタグ（#Programming など）で、その種類の作品だけを並べる
//  - 作品の種類は index.html の各作品（li.work）の data-tags に書く（空白で区切る。例：data-tags="programming editorial"）
//    タグの名前：programming / font / graphic / movie-photo / editorial
//  - タグを押すと、その種類の作品だけを残す（作品が 1 つもないまとまりは見出しごと隠す）。もう一度押すと全部に戻す
//  - 名前（Ishikawa Sota）を押しても全部に戻す（絞り込んでいないときは、ページの上へ戻るだけ）
//  - 選んだタグは URL（index.html?tag=programming）に残す。ほかのページのタグも、この URL で top に来る
// ============================================

(() => {
  const main = document.querySelector("main.top");
  if (!main) return;

  const links = [...document.querySelectorAll(".header__tags a")];
  const sections = [...main.querySelectorAll(".works-section")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const FADE_MS = 200;  // css と同じ
  const tagOf = (link) => new URL(link.href).searchParams.get("tag");

  let current = null;
  let timer = 0;

  function apply(tag) {
    current = tag;
    sections.forEach((section) => {
      const works = [...section.querySelectorAll(".work")];
      works.forEach((work) => {
        work.hidden = Boolean(tag) && !(work.dataset.tags || "").split(/\s+/).includes(tag);
        work.classList.remove("is-last");
      });
      const shown = works.filter((work) => !work.hidden);
      shown.at(-1)?.classList.add("is-last");
      section.hidden = shown.length === 0;
    });
    sections.forEach((section) => section.classList.remove("is-first"));
    sections.find((section) => !section.hidden)?.classList.add("is-first");
    links.forEach((link) => {
      if (tagOf(link) === tag) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    // 横一列の並びの < > と位置を測り直す（js/top.js）
    document.dispatchEvent(new CustomEvent("works:filter"));
  }

  function select(tag) {
    const next = tag === current ? null : tag;
    const url = new URL(location.href);
    if (next) url.searchParams.set("tag", next);
    else url.searchParams.delete("tag");
    history.replaceState(history.state, "", url);

    // ふっと消してから入れ替え、ページの上に戻してから出す
    clearTimeout(timer);
    main.classList.add("is-filtering");
    timer = setTimeout(() => {
      apply(next);
      window.scrollTo(0, 0);
      main.classList.remove("is-filtering");
    }, reduce.matches ? 0 : FADE_MS);
  }

  // 新しいタブで開くとき（⌘ / Ctrl / Shift クリック）は、ふつうのリンクのまま
  const plainClick = (event) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

  links.forEach((link) => {
    link.addEventListener("click", (event) => {
      if (!plainClick(event)) return;
      event.preventDefault();
      select(tagOf(link));
    });
  });

  // 名前：全部に戻す
  document.querySelector(".header__name")?.addEventListener("click", (event) => {
    if (!plainClick(event)) return;
    event.preventDefault();
    if (current) select(current);  // 選んでいるタグをもう一度押したのと同じ（全部に戻して、ページの上へ）
    else window.scrollTo({ top: 0, behavior: reduce.matches ? "auto" : "smooth" });
  });

  // ほかのページのタグから来たとき（index.html?tag=…）は、はじめから絞り込んでおく
  const initial = new URLSearchParams(location.search).get("tag");
  if (initial && links.some((link) => tagOf(link) === initial)) apply(initial);
})();
