// ============================================
//  top：作品のまとまりを横一列に並べて < > で 1 枚ずつ送る（Spotify のような並び。左右の余白に前後の 1 枚がうっすら見える）
//  「All View」で 4 列の一覧に切り替え、もう一度押す（Close）と一列に戻す
//  対象は .works-section--carousel のまとまり。作品が一列に収まるとき（4 つ以下）は < > も All View も出さない
//  大きい画面などで、作品が画面の右端まで届かずに全部見えているときも、< > と All View と端のグラデーションを出さない（is-fit）
// ============================================

(() => {
  document.querySelectorAll(".works-section--carousel").forEach((section) => {
    const list = section.querySelector(".works");
    const prev = section.querySelector(".works-carousel__prev");
    const next = section.querySelector(".works-carousel__next");
    const toggle = section.querySelector(".works-section__more");
    const carousel = section.querySelector(".works-carousel");
    if (!list || !prev || !next || !carousel) return;

    // 本文の左端・右端から画面の端（スクロールバーは除く）までの長さ。並びをそこまで伸ばして、画面の端でだけ切れるようにする
    // （大きい画面では本文を左へ寄せるので、左右で長さが違う。css/style.css）
    function setBleed() {
      const box = carousel.getBoundingClientRect();
      section.style.setProperty("--bleed-left", `${Math.max(0, box.left)}px`);
      section.style.setProperty("--bleed-right", `${Math.max(0, document.documentElement.clientWidth - box.right)}px`);
    }

    // 1 枚ぶん（作品の幅 + 間）
    function stepWidth() {
      const item = list.querySelector(".work");
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      return item.getBoundingClientRect().width + gap;
    }

    // 端まで来た側の矢印は消す（一覧のときと、全部画面に収まっているときは両方消す）。
    // あわせて、最後の 1 回を送るあいだの進み具合を --end（0 → 1）に入れる（薄くするところをずらす。css/style.css）
    function update() {
      const still = section.classList.contains("is-expanded") || section.classList.contains("is-fit");  // 送らないとき
      const max = list.scrollWidth - list.clientWidth;
      prev.classList.toggle("is-hidden", still || list.scrollLeft <= 1);
      next.classList.toggle("is-hidden", still || list.scrollLeft >= max - 1);

      const step = stepWidth();
      let last = max % step;  // 最後の 1 回で動く長さ（列にそろって終わるときは 1 枚ぶん）
      if (last < 1) last = step;
      const end = Math.min(1, Math.max(0, 1 - (max - list.scrollLeft) / last));
      section.style.setProperty("--end", end.toFixed(3));
    }

    // 1 回で 1 枚ずつ送る
    function step(direction) {
      list.scrollBy({ left: direction * stepWidth(), behavior: "smooth" });
    }

    // 作品が 4 つ以下（一列に収まる）ときと、最後の作品の右端まで画面に収まって送る必要がないとき（is-fit）は、All View を出さない
    // （タグで絞り込んだときや、大きい画面など）。一覧（All View）のあいだは測れないので、一列のときに測る
    // （並びの右には、最後の 1 枚を本文の右端で止めるための余白があるので、並び全体の幅ではなく最後の作品の位置で見る）
    function updateMore() {
      const last = [...list.querySelectorAll(".work:not([hidden])")].at(-1);
      if (last && !section.classList.contains("is-expanded")) {
        const right = last.getBoundingClientRect().right + list.scrollLeft;
        const fit = right <= list.getBoundingClientRect().right + 1;
        section.classList.toggle("is-fit", fit);
        if (fit) list.scrollLeft = 0;
      }
      if (toggle) {
        toggle.hidden = list.querySelectorAll(".work:not([hidden])").length < 5 || section.classList.contains("is-fit");
      }
    }

    prev.addEventListener("click", () => step(-1));
    next.addEventListener("click", () => step(1));
    list.addEventListener("scroll", update, { passive: true });
    new ResizeObserver(update).observe(list);

    // タグで作品を絞り込んだとき（js/work-filter.js）は、先頭に戻して測り直す
    document.addEventListener("works:filter", () => {
      list.scrollLeft = 0;
      updateMore();
      update();
    });
    // 画面の幅が変わったとき（スクロールバーが出たり消えたりしたときも）に測り直す
    new ResizeObserver(() => {
      setBleed();
      updateMore();
      update();
    }).observe(document.documentElement);

    if (toggle) {
      toggle.addEventListener("click", () => {
        const expanded = section.classList.toggle("is-expanded");
        toggle.setAttribute("aria-expanded", String(expanded));
        toggle.textContent = expanded ? "Close" : "All View";
        list.scrollLeft = 0;
        // 一列に戻したときに見出しが画面の上に隠れていたら、見出しまで戻す
        if (!expanded && section.getBoundingClientRect().top < 0) {
          section.scrollIntoView({ block: "start" });
        }
        update();
      });
    }

    setBleed();
    updateMore();
    update();
  });
})();
