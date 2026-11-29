/* Development only: version number and Edit link, top right of every page.
   Before launch, delete this file and the <script ... dev-tools.js> line on each page, or move the link. */
(function () {
  "use strict";
  var VERSION = "v3.28"; /* change this one line to bump the version */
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
  edit.style.cssText = "color:#21170a;background:#f89317;border-radius:999px;padding:3px 12px;text-decoration:none";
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
  }

  /* Update an open tab as soon as the editor saves, and when you come back with the Back button. */
  window.addEventListener("storage", function (event) { if (event.key === KEY && event.newValue) location.reload(); });
  window.addEventListener("pageshow", function (event) { if (event.persisted && read()) location.reload(); });

  var saved = window.gsSaved || read();
  if (!saved) return;
  if (window.gsSaved) { /* the saved page is on screen: say so, and watch for it to be published */
    var note = document.createElement("span");
    note.setAttribute("role", "status");
    note.style.cssText = "margin-right:auto;color:#ffd08a";
    bar.prepend(note);
    var check = function () {
      if (saved.done) { note.textContent = "Your latest save is published \u2713"; return; }
      note.textContent = "Showing your latest save. GitHub is still publishing it for everyone else\u2026";
      if (Date.now() - saved.time > WAIT) { note.textContent = "Not published yet. Refresh in a few minutes."; return; }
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
