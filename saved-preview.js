/* After a save in the editor, the browser that saved it sees the new page straight away,
   with a badge that turns green once GitHub has published it for everyone.
   Visitors never see this: it does nothing unless this browser has just saved the page. */
(function () {
  "use strict";
  var root = new URL(".", document.currentScript.src).pathname;
  var page = location.pathname.slice(root.length);
  if (!page || page.slice(-1) === "/") page += "index.html";
  var KEY = "gs-saved:" + page, WAIT = 15 * 60 * 1000;

  /* An "Edit this page" bar for the owner only. The editor leaves a note in this browser when it is
     connected; a visitor's browser has no such note, so nobody else ever sees it. */
  try {
    var pages = JSON.parse(localStorage.getItem("gs-editor") || "[]");
    if (pages.indexOf(page) > -1 && !/\/editor\//.test(location.pathname)) {
      var bar = document.createElement("div");
      bar.setAttribute("style", "background:#17100d;text-align:right;padding:5px 18px;font:700 13px/1.2 system-ui,sans-serif");
      var edit = document.createElement("a");
      edit.href = root + "editor/?page=" + encodeURIComponent(page);
      edit.textContent = "\u270E Edit this page";
      edit.setAttribute("style", "color:#fff;text-decoration:none;background:#2563eb;border-radius:999px;padding:4px 12px;display:inline-block");
      bar.appendChild(edit);
      var place = function () { var top = window.pageYOffset; document.documentElement.style.overflowAnchor = "none"; document.body.insertBefore(bar, document.body.firstChild); if (!top) { window.scrollTo({ top: 0, behavior: "instant" }); setTimeout(function () { if (window.pageYOffset === bar.offsetHeight) window.scrollTo({ top: 0, behavior: "instant" }); }, 50); } };
      if (document.body) place(); else document.addEventListener("DOMContentLoaded", place);
    }
  } catch (e) {}

  /* The editor numbers every save. Comparing numbers still works when Cloudflare alters the page. */
  function mark(html) {
    var found = /<meta name="gs-saved" content="(\d+)"/.exec(html);
    return found ? Number(found[1]) : 0;
  }
  function read() {
    try {
      var saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && saved.html && mark(saved.html) && Date.now() - saved.time < WAIT) return saved;
      if (saved) localStorage.removeItem(KEY);
    } catch (e) {}
    return null;
  }
  function forget() { try { localStorage.removeItem(KEY); } catch (e) {} }
  function published() {
    return fetch(location.pathname, { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("not available");
      return response.text();
    }).then(mark);
  }
  function badge() {
    var bar = document.createElement("div"), note = document.createElement("span"), look = document.createElement("style");
    bar.id = "gsSaveBar";
    bar.style.cssText = "display:flex;padding:8px 12px;background:#000;font:700 12px/1.4 system-ui,sans-serif"; /* room for the glow */
    note.setAttribute("role", "status");
    look.textContent = "#gsSaveBar .gs-note{min-width:0;padding:3px 12px;border:1px solid;border-radius:14px;transition:background-color .6s,border-color .6s,color .6s}" +
      "#gsSaveBar .gs-wait{color:#ffe2ad;background:#33210a;border-color:#f89317;animation:gsGlow 1.6s ease-in-out infinite}" +
      "#gsSaveBar .gs-live{color:#fff;background:#15803d;border-color:#4ade80;animation:gsLive 2s ease-out 1}" +
      "#gsSaveBar .gs-late{color:#ffd08a;border-color:#8a5a14}" +
      "@keyframes gsGlow{0%,100%{box-shadow:0 0 2px 0 rgba(248,147,23,.35)}50%{box-shadow:0 0 13px 3px rgba(248,147,23,.9)}}" +
      "@keyframes gsLive{0%{box-shadow:0 0 18px 6px rgba(74,222,128,.95)}100%{box-shadow:0 0 0 0 rgba(74,222,128,0)}}" +
      "@media (prefers-reduced-motion:reduce){#gsSaveBar .gs-wait{animation:none;box-shadow:0 0 9px 2px rgba(248,147,23,.7)}#gsSaveBar .gs-live{animation:none}}";
    bar.append(look, note);
    document.body.prepend(bar);
    return function (state, words) { note.className = "gs-note gs-" + state; note.textContent = words; };
  }
  var LIVE = "Your latest save is published ✓";

  /* New pictures may not be published yet, so fetch them from GitHub itself. */
  var GITHUB = "https://raw.githubusercontent.com/gunpowderstudios/website/main/";
  function fromGitHub(event) {
    var img = event.target;
    if (!img || img.tagName !== "IMG") return;
    var url = new URL(img.src, location.href);
    if (url.origin !== location.origin || url.pathname.indexOf(root + "images/uploads/") !== 0) return;
    event.stopImmediatePropagation();
    img.src = GITHUB + url.pathname.slice(root.length);
  }
  function show(saved) {
    window.gsSaved = saved;
    document.open();
    document.addEventListener("error", fromGitHub, true);
    /* The "?gs=" stops Cloudflare remembering "not found" against a picture's real address. */
    document.write(saved.html.replace(/(images\/uploads\/[\w.%-]+\.(?:webp|png|jpe?g|gif|avif|svg))(?=["'()\s&])/gi, "$1?gs=" + mark(saved.html)));
    document.close();
    /* The same for pictures behind sections and cards. */
    document.querySelectorAll("main>[data-gs-picture], main [data-gs-cardpic]").forEach(function (section) {
      var found = section.style.backgroundImage.match(/url\("?([^")]+)/);
      if (!found || found[1].indexOf("images/uploads/") < 0) return;
      var test = new Image();
      test.onerror = function () {
        section.style.backgroundImage = section.style.backgroundImage.replace(found[1],
          GITHUB + found[1].slice(found[1].indexOf("images/uploads/")));
      };
      test.src = new URL(found[1], location.href).href;
    });
  }

  /* Update an open tab as soon as the editor saves, and when you come back with the Back button. */
  window.addEventListener("storage", function (event) { if (event.key === KEY && event.newValue) location.reload(); });
  window.addEventListener("pageshow", function (event) { if (event.persisted && read()) location.reload(); });

  if (window.gsSaved) { /* the saved page is on screen: say so, and watch for it to be published */
    var saved = window.gsSaved, say = badge();
    var check = function () {
      if (saved.done) { say("live", LIVE); return; }
      if (Date.now() - saved.time > WAIT) { say("late", "Not published yet. Refresh in a few minutes."); return; }
      say("wait", "Showing your latest save. It is still being published for everyone else…");
      setTimeout(function () {
        published().then(function (live) {
          if (live >= mark(saved.html)) { saved.done = true; forget(); }
        }).catch(function () {}).then(check);
      }, 10000);
    };
    check();
    return;
  }
  var waiting = read();
  if (!waiting) return;
  var shade = document.documentElement.style;
  shade.visibility = "hidden"; /* avoids a flash of the old page while checking */
  var reveal = function () { shade.visibility = ""; };
  var ready = new Promise(function (resolve) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(resolve); });
    else setTimeout(resolve);
  });
  var latest = published().catch(function () { return 0; });
  Promise.all([latest, ready]).then(function (result) {
    var live = result[0], mine = mark(waiting.html);
    if (live < mine) { show(waiting); return; } /* GitHub is still catching up */
    forget();
    reveal();
    if (live === mine) badge()("live", LIVE); /* otherwise something newer is published */
  }).catch(reveal);
  setTimeout(reveal, 4000);
})();
