/* Development only: version number and Edit link, top right of every page.
   Before launch, delete this file and the <script ... dev-tools.js> line on each page, or move the link. */
(function () {
  "use strict";
  var VERSION = "v3.44"; /* change this one line to bump the version */
  window.SITE_VERSION = VERSION;

  /* The editor only needs the number, which it shows in its own header. */
  var label = document.getElementById("siteVersion");
  if (label) { label.textContent = VERSION; return; }

  var root = new URL(".", document.currentScript.src).pathname;
  var page = location.pathname.slice(root.length);
  if (!page || page.slice(-1) === "/") page += "index.html";

  var bar = document.createElement("div");
  bar.id = "devTools";
  bar.style.cssText = "display:flex;justify-content:flex-end;align-items:center;gap:10px;padding:4px 12px;background:#000;color:#d8cbb7;font:700 12px/1.4 system-ui,sans-serif";
  var version = document.createElement("span");
  version.textContent = VERSION;
  var edit = document.createElement("a");
  edit.href = root + "editor/?page=" + encodeURIComponent(page);
  edit.textContent = "✎ Edit";
  edit.style.cssText = "color:#21170a;background:#f89317;border-radius:999px;padding:3px 12px;text-decoration:none;white-space:nowrap";
  bar.append(version, edit);
  document.body.prepend(bar);

  /* After a save in the editor, this browser shows the saved page straight away,
     while GitHub is still publishing it. Nobody else is affected. */
  var KEY = "gs-saved:" + page, WAIT = 15 * 60 * 1000;

  function read() {
    try {
      var saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && saved.html && Date.now() - saved.time < WAIT) return saved;
      if (saved) localStorage.removeItem(KEY);
    } catch (e) {}
    return null;
  }
  function forget() { try { localStorage.removeItem(KEY); } catch (e) {} }
  function hash(text) { /* matches textHash in the editor */
    var h = 5381, i;
    for (i = 0; i < text.length; i++) h = (h * 33 ^ text.charCodeAt(i)) >>> 0;
    return text.length + ":" + h;
  }
  function published() {
    return fetch(location.pathname, { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("not available");
      return response.text();
    }).then(hash);
  }
  /* New pictures may not be published yet, so fetch them from GitHub itself. */
  function fromGitHub(event) {
    var img = event.target;
    if (!img || img.tagName !== "IMG") return;
    var url = new URL(img.src, location.href);
    if (url.origin !== location.origin || url.pathname.indexOf(root + "images/uploads/") !== 0) return;
    event.stopImmediatePropagation();
    img.src = "https://raw.githubusercontent.com/gunpowderstudios/website/main/" + url.pathname.slice(root.length);
  }
  function show(saved) {
    window.gsSaved = saved;
    document.open();
    document.addEventListener("error", fromGitHub, true);
    document.write(saved.html);
    document.close();
    /* The same for pictures behind sections and cards. */
    document.querySelectorAll("main>[data-gs-picture], main [data-gs-cardpic]").forEach(function (section) {
      var found = section.style.backgroundImage.match(/url\("?([^")]+)/);
      if (!found || found[1].indexOf("images/uploads/") < 0) return;
      var test = new Image();
      test.onerror = function () {
        section.style.backgroundImage = section.style.backgroundImage.replace(found[1],
          "https://raw.githubusercontent.com/gunpowderstudios/website/main/" + found[1].slice(found[1].indexOf("images/uploads/")));
      };
      test.src = new URL(found[1], location.href).href;
    });
  }

  /* Update an open tab as soon as the editor saves, and when you come back with the Back button. */
  window.addEventListener("storage", function (event) { if (event.key === KEY && event.newValue) location.reload(); });
  window.addEventListener("pageshow", function (event) { if (event.persisted && read()) location.reload(); });

  var saved = window.gsSaved || read();
  if (!saved) return;
  if (window.gsSaved) { /* the saved page is on screen: say so, and watch for it to be published */
    var note = document.createElement("span");
    note.setAttribute("role", "status");
    var look = document.createElement("style"); /* glows while publishing, turns green when it is live */
    look.textContent = "#devTools .gs-note{margin-right:auto;min-width:0;padding:3px 12px;border:1px solid;border-radius:14px;transition:background-color .6s,border-color .6s,color .6s}" +
      "#devTools .gs-wait{color:#ffe2ad;background:#33210a;border-color:#f89317;animation:gsGlow 1.6s ease-in-out infinite}" +
      "#devTools .gs-live{color:#fff;background:#15803d;border-color:#4ade80;animation:gsLive 2s ease-out 1}" +
      "#devTools .gs-late{color:#ffd08a;border-color:#8a5a14}" +
      "@keyframes gsGlow{0%,100%{box-shadow:0 0 2px 0 rgba(248,147,23,.35)}50%{box-shadow:0 0 13px 3px rgba(248,147,23,.9)}}" +
      "@keyframes gsLive{0%{box-shadow:0 0 18px 6px rgba(74,222,128,.95)}100%{box-shadow:0 0 0 0 rgba(74,222,128,0)}}" +
      "@media (prefers-reduced-motion:reduce){#devTools .gs-wait{animation:none;box-shadow:0 0 9px 2px rgba(248,147,23,.7)}#devTools .gs-live{animation:none}}";
    bar.style.padding = "8px 12px"; /* room for the glow */
    bar.prepend(look, note);
    var say = function (state, words) { note.className = "gs-note gs-" + state; note.textContent = words; };
    var check = function () {
      if (saved.done) { say("live", "Your latest save is published \u2713"); return; }
      if (Date.now() - saved.time > WAIT) { say("late", "Not published yet. Refresh in a few minutes."); return; }
      say("wait", "Showing your latest save. GitHub is still publishing it for everyone else\u2026");
      setTimeout(function () {
        published().then(function (live) {
          if (live === hash(saved.html)) { saved.done = true; forget(); }
        }).catch(function () {}).then(check);
      }, 15000);
    };
    check();
    return;
  }
  var shade = document.documentElement.style;
  shade.visibility = "hidden"; /* avoids a flash of the old page while checking */
  var reveal = function () { shade.visibility = ""; };
  var ready = new Promise(function (resolve) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(resolve); });
    else setTimeout(resolve);
  });
  var latest = published().then(function (live) {
    if (live === hash(saved.html)) { saved.done = true; forget(); return true; }
    if (saved.older.indexOf(live) >= 0) return true;
    forget(); return false; /* something newer has been published, so show that */
  }, function () { return true; });
  Promise.all([latest, ready]).then(function (result) { if (result[0]) show(saved); else reveal(); }).catch(reveal);
  setTimeout(reveal, 4000);
})();
