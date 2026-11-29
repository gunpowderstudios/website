/* Click a picture to see it bigger. Esc, the ✕ button or a click anywhere around it closes it.
   Pictures that are links, buttons, the header, the footer and the home slideshow are left alone.
   To stop one picture enlarging, select it in the editor and press the Enlarge button. */
(function () {
  "use strict";
  var NEVER = "a,button,label,header,footer,nav,dialog,.hero-slider,[data-no-zoom]";
  if (!window.HTMLDialogElement) return;

  function allowed(img) {
    return img && img.tagName === "IMG" && img.closest("main") && !img.closest(NEVER) &&
      !/section-placeholder/.test(img.getAttribute("src") || "");
  }
  /* Small icons stay as they are. */
  function bigEnough(img) {
    var r = img.getBoundingClientRect();
    return img.naturalWidth > 0 && r.width >= 110 && r.height >= 80;
  }

  var style = document.createElement("style");
  style.textContent =
    "img[data-zoom]{cursor:zoom-in}" +
    "img[data-zoom]:focus-visible{outline:3px solid #f89317;outline-offset:3px}" +
    "dialog.gs-lightbox{position:fixed;inset:0;width:100%;height:100%;max-width:100%;max-height:100%;box-sizing:border-box;margin:0;padding:0;border:0;background:rgba(10,8,6,.93);overflow:hidden}" +
    "dialog.gs-lightbox[open]{display:grid;place-items:center;animation:gsZoom .18s ease-out}" +
    "dialog.gs-lightbox::backdrop{background:transparent}" +
    "dialog.gs-lightbox>img{display:block;margin:0;padding:0;border:0;border-radius:8px;box-shadow:0 18px 60px rgba(0,0,0,.6);object-fit:contain;cursor:default}" +
    "dialog.gs-lightbox>button{position:absolute;top:max(10px,env(safe-area-inset-top));right:12px;width:48px;height:48px;min-width:0;margin:0;padding:0;border:2px solid #fff;border-radius:50%;background:#17120e;color:#fff;font:400 24px/1 system-ui,sans-serif;cursor:pointer}" +
    "dialog.gs-lightbox>button:focus-visible{outline:3px solid #f89317;outline-offset:2px}" +
    "@keyframes gsZoom{from{opacity:0}to{opacity:1}}" +
    "@media (prefers-reduced-motion:reduce){dialog.gs-lightbox[open]{animation:none}}" +
    "@media print{dialog.gs-lightbox{display:none!important}}";
  document.head.appendChild(style);

  var box = document.createElement("dialog");
  box.className = "gs-lightbox";
  box.setAttribute("aria-label", "Enlarged picture");
  var close = document.createElement("button");
  close.type = "button";
  close.textContent = "✕";
  close.setAttribute("aria-label", "Close the enlarged picture");
  var big = document.createElement("img");
  box.append(close, big);

  /* As large as the screen allows, without stretching a small picture until it blurs. */
  function fit() {
    if (!box.open || !big.naturalWidth) return;
    var ratio = big.naturalWidth / big.naturalHeight;
    var width = Math.min(box.clientWidth - 24, (box.clientHeight - 128) * ratio, big.naturalWidth * 1.6);
    big.style.width = Math.max(1, Math.round(width)) + "px";
    big.style.height = "auto";
  }
  function show(img) {
    if (!box.isConnected) document.body.appendChild(box);
    big.style.width = "";
    big.alt = img.alt;
    big.src = img.currentSrc || img.src;
    box.showModal();
    document.documentElement.style.overflow = "hidden";
    fit();
  }

  big.addEventListener("load", fit);
  window.addEventListener("resize", fit);
  box.addEventListener("click", function (event) { if (event.target !== big) box.close(); });
  box.addEventListener("close", function () { document.documentElement.style.overflow = ""; });

  document.addEventListener("click", function (event) {
    var img = event.target;
    if (event.defaultPrevented || event.button || !allowed(img) || !bigEnough(img)) return;
    show(img);
  });
  document.addEventListener("keydown", function (event) {
    var img = event.target;
    // A picture that is a link: its link has no box of its own, so the picture takes the keyboard for it.
    if (event.key === "Enter" && img.matches && img.matches("a.gs-piclink > img")) { event.preventDefault(); img.parentNode.click(); return; }
    if ((event.key !== "Enter" && event.key !== " ") || !img.hasAttribute || !img.hasAttribute("data-zoom") || !allowed(img)) return;
    event.preventDefault();
    show(img);
  });

  /* Marks the pictures that enlarge, so they show a magnifying glass and work from the keyboard. */
  function mark() {
    Array.prototype.forEach.call(document.querySelectorAll("main a.gs-piclink > img"), function (img) { img.setAttribute("tabindex", "0"); });
    Array.prototype.forEach.call(document.querySelectorAll("main img"), function (img) {
      if (!allowed(img) || !bigEnough(img)) return;
      img.setAttribute("data-zoom", "");
      img.setAttribute("tabindex", "0");
      img.setAttribute("aria-haspopup", "dialog");
    });
  }
  mark();
  window.addEventListener("load", mark);
  document.addEventListener("load", function (event) { if (event.target.tagName === "IMG" && event.target !== big) mark(); }, true);
})();
