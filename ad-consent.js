/* ChatGPT Ads measurement (the OpenAI pixel).
   Nothing is loaded from OpenAI, and no advertising cookie is set, until a visitor presses Accept.
   It then counts only clicks on Amazon and Etsy links (custom events named amazon and etsy).
   The Pixel ID and event names must match OpenAI Ads Manager. */
(function () {
  "use strict";
  var PIXEL = "2ZneURtH5HQWS33J4RGaoX", KEY = "gs-ad-consent", WHEN = "gs-ad-consent-date";
  var LIFE = 183 * 24 * 60 * 60 * 1000; /* ask again after six months */
  var root = new URL(".", document.currentScript.src).pathname;

  function choice() {
    try {
      var value = localStorage.getItem(KEY);
      if (!value) return window.gsAdChoice;
      var when = Number(localStorage.getItem(WHEN));
      if (!when) localStorage.setItem(WHEN, Date.now());
      else if (Date.now() - when > LIFE) {
        localStorage.removeItem(KEY);
        localStorage.removeItem(WHEN);
        clearCookies();
        return window.gsAdChoice = undefined;
      }
      return value;
    } catch (e) { return window.gsAdChoice; }
  }
  function remember(value) {
    window.gsAdChoice = value;
    try { localStorage.setItem(WHEN, Date.now()); localStorage.setItem(KEY, value); } catch (e) {}
  }
  function clearCookies() {
    ["__oppref", "__obref"].forEach(function (name) {
      ["", "; domain=" + location.hostname, "; domain=." + location.hostname.replace(/^www\./, "")].forEach(function (domain) {
        document.cookie = name + "=; Max-Age=0; path=/" + domain;
      });
    });
  }

  function start() {
    if (window.gsAdsStarted) return;
    window.gsAdsStarted = true;
    (function (w, d, s, u) {
      if (w.oaiq) return;
      var q = function () { q.q.push(arguments); };
      q.q = [];
      w.oaiq = q;
      var js = d.createElement(s);
      js.async = true;
      js.src = u;
      var f = d.getElementsByTagName(s)[0];
      f.parentNode.insertBefore(js, f);
    })(window, document, "script", "https://bzrcdn.openai.com/sdk/oaiq.min.js");
    window.oaiq("consent", true);
    window.oaiq("init", { pixelId: PIXEL });
  }

  function stop() {
    if (!window.gsAdsStarted) return;
    window.oaiq("consent", false);
    clearCookies();
    location.reload(); /* so nothing from OpenAI is left running */
  }

  /* Clicks through to the shops. Reads the link as clicked, after amazon-country.js has set the country. */
  function clicked(event) {
    if (event.type === "auxclick" && event.button !== 1) return;
    var link = event.target.closest && event.target.closest("a[href]");
    if (!link || !window.gsAdsStarted || choice() !== "accepted") return;
    var host = link.hostname;
    var name = /(^|\.)(amazon\.(com|ca|fr|de|it|es|nl|pl|se|co\.uk|com\.mx)|amzn\.(to|eu))$/.test(host) ? "amazon"
      : /(^|\.)etsy\.com$/.test(host) ? "etsy" : "";
    if (name) window.oaiq("measure", "custom", { type: "custom" }, { custom_event_name: name });
  }
  document.addEventListener("click", clicked, true);
  document.addEventListener("auxclick", clicked, true);

  function banner() {
    if (document.getElementById("gsCookies")) return;
    var box = document.createElement("div");
    box.id = "gsCookies";
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Advertising cookies");
    box.innerHTML = '<style>' +
      '#gsCookies{position:fixed;left:16px;right:16px;bottom:16px;z-index:900;max-width:760px;margin:0 auto;display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px;padding:16px 20px;background:#fff8e8;color:#171511;border:1px solid #cbbca7;border-radius:18px;box-shadow:0 14px 44px rgba(0,0,0,.35);font:500 15px/1.45 "Figtree",system-ui,sans-serif;text-align:left}' +
      '#gsCookies p{flex:1 1 320px;margin:0;color:#171511;font:inherit}' +
      '#gsCookies a{display:inline;white-space:nowrap;color:#8c1f19;font:inherit;text-decoration:underline}' +
      '#gsCookies div{display:flex;gap:10px;flex:1 0 240px}' +
      '#gsCookies button{flex:1;min-height:46px;margin:0;padding:8px 18px;border:2px solid #171511;border-radius:999px;background:#171511;color:#fff8e8;font:700 15px/1.2 "Figtree",system-ui,sans-serif;cursor:pointer}' +
      '#gsCookies button:focus-visible{outline:3px solid #f89317;outline-offset:2px}' +
      '@media(max-width:600px){#gsCookies{left:8px;right:8px;bottom:8px;padding:12px 14px;font-size:14px}#gsCookies p{flex-basis:100%}}' +
      '@media print{#gsCookies{display:none}}</style>' +
      '<p><strong>Cookies.</strong> With your permission, we use advertising cookies to count clicks on our Amazon and Etsy links, including clicks that follow one of our adverts. These clicks are the only activity we measure. <a href="' + root + 'privacy-policy/">Who receives this data</a></p>' +
      '<div><button type="button" data-choice="declined">Decline</button><button type="button" data-choice="accepted">Accept</button></div>';
    box.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-choice]");
      if (!button) return;
      var value = button.getAttribute("data-choice");
      remember(value);
      box.remove();
      if (value === "accepted") start(); else stop();
    });
    document.body.append(box);
  }

  /* A way to change your mind, at the foot of every page. */
  var foot = document.querySelector(".site-footer .copyright");
  if (foot && !foot.querySelector("[data-gs-cookies]")) {
    var line = document.createElement("div");
    line.setAttribute("data-gs-cookies", "");
    line.innerHTML = '<a href="' + root + 'privacy-policy/" style="display:inline-block;margin:8px 18px 0 0;padding:4px 0">Privacy &amp; cookies</a>' +
      '<button type="button" style="margin:8px 0 0;padding:4px 0;border:0;background:none;color:#bfb4a2;font:inherit;cursor:pointer;text-decoration:underline">Cookie settings</button>';
    line.querySelector("button").addEventListener("click", banner);
    foot.append(line);
  }
  document.querySelectorAll("[data-cookie-settings]").forEach(function (button) { button.addEventListener("click", banner); });

  /* If the choice is changed in another tab, follow it. */
  window.addEventListener("storage", function (event) { if (event.key === KEY) { if (event.newValue === "accepted") start(); else stop(); var box = document.getElementById("gsCookies"); if (box) box.remove(); } });

  var now = choice();
  if (now === "accepted") start();
  else if (now !== "declined") banner();
})();
