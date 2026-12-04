// ============================================
//  サイト全体：右クリックのメニューを出さない（写真・動画を「名前を付けて保存」などで持ち出しにくくする）
//  あわせて、写真・動画をドラッグしてデスクトップなどへ持ち出せないようにする
//  （スマホの長押しで出る保存のメニューは css/style.css の img, video で止める）
//  YouTube の埋め込みの中は YouTube のページなので、ここからは止められない
// ============================================

document.addEventListener("contextmenu", (event) => event.preventDefault());

document.addEventListener("dragstart", (event) => {
  if (event.target instanceof Element && event.target.closest("img, video")) event.preventDefault();
});
