/* WebP compatibility for older browsers. Keep the original markup intact so the
   visual editor and modern browsers continue to use the optimised WebP files.
   Only browsers that fail a real WebP decode test look for companion images.
   JPEG is used for opaque artwork and PNG for transparency. */
(function () {
  "use strict";
  var sample = new Image(), checked = false;
  function unsupported() {
    if (checked) return;
    checked = true;
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
    else apply();
  }
  sample.onload = function () { if (sample.width !== 1 || sample.height !== 1) unsupported(); else checked = true; };
  sample.onerror = unsupported;
  sample.src = "data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAgA0JaQAA3AA/vuUAAA=";
  function apply() {
    var cached = {};
    function local(raw, base) {
      if (!raw || !/\.webp(?:[?#]|$)/i.test(raw)) return null;
      var a = document.createElement("a");
      try { a.href = new URL(raw, base || document.baseURI).href; } catch (e) { a.href = raw; }
      if (a.host !== window.location.host || !/\/images\/.+\.webp$/i.test(a.pathname)) return null;
      return a.href;
    }
    function find(raw, base, done) {
      var href = local(raw, base);
      if (!href) { done(raw); return; }
      if (cached[href]) {
        if (cached[href].ready) done(cached[href].value);
        else cached[href].queue.push(done);
        return;
      }
      var state = cached[href] = {ready:false, value:raw, queue:[done]};
      function finish(value) {
        state.ready = true; state.value = value;
        for (var i = 0; i < state.queue.length; i++) state.queue[i](value);
        state.queue = [];
      }
      function probe(ext, next) {
        var url = href.replace(/\.webp(?=[?#]|$)/i, ".webp." + ext);
        var xhr = new XMLHttpRequest(), ended = false;
        function result(ok) { if (ended) return; ended = true; if (ok) finish(url); else next(); }
        try {
          xhr.open("HEAD", url, true);
          xhr.onload = function () { result(xhr.status >= 200 && xhr.status < 300 && /^image\//i.test(xhr.getResponseHeader("Content-Type") || "")); };
          xhr.onerror = xhr.ontimeout = function () { result(false); };
          xhr.timeout = 8000;
          xhr.send();
        } catch (err) { result(false); }
      }
      probe("jpg", function () { probe("png", function () { finish(raw); }); });
    }
    function attr(el, name) {
      var initial = el.getAttribute(name);
      find(initial, document.baseURI, function (value) {
        if (value && value !== initial && el.getAttribute(name) === initial) {
          if (el.tagName === "IMG") el.removeAttribute("srcset");
          el.setAttribute(name, value);
        }
      });
    }
    function css(style, base) {
      if (!style || !/\.webp/i.test(style.cssText)) return;
      var initial = style.cssText, matches = [], re = /url\(\s*(['"]?)([^'")]+\.webp(?:[?#][^'")]*)?)\1\s*\)/gi, match;
      while ((match = re.exec(initial))) matches.push({start:match.index,end:re.lastIndex,url:match[2],value:match[0]});
      var left = matches.length;
      for (var i = 0; i < matches.length; i++) (function (item) {
        find(item.url, base, function (value) {
          if (value && value !== item.url) item.value = 'url("' + value.replace(/"/g, "%22") + '")';
          if (--left === 0 && style.cssText === initial) {
            var after = initial;
            for (var j = matches.length - 1; j >= 0; j--) after = after.slice(0,matches[j].start) + matches[j].value + after.slice(matches[j].end);
            if (after !== initial) style.cssText = after;
          }
        });
      })(matches[i]);
    }
    function rules(sheet, base) {
      var list;
      try { list = sheet.cssRules || sheet.rules; } catch (e) { return; }
      if (!list) return;
      for (var i = 0; i < list.length; i++) {
        if (list[i].style) css(list[i].style, base);
        if (list[i].styleSheet) rules(list[i].styleSheet, list[i].styleSheet.href || base);
        else if (list[i].cssRules) rules(list[i], base);
      }
    }
    function each(selector, fn) { Array.prototype.forEach.call(document.querySelectorAll(selector), fn); }
    each("img[src]", function (el) { attr(el, "src"); });
    each("a[href]", function (el) { attr(el, "href"); });
    each("[style]", function (el) { css(el.style, document.baseURI); });
    for (var i = 0; i < document.styleSheets.length; i++) {
      var sheet = document.styleSheets[i]; rules(sheet, sheet.href || document.baseURI);
    }
    // Covers images inserted after the first scan, without interfering with other scripts.
    document.addEventListener("error", function (event) {
      if (event.target && event.target.tagName === "IMG") attr(event.target, "src");
    }, true);
  }
})();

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
