/* Amazon country routing; existing button styling stays unchanged.
   Shop links go to the visitor's Amazon shop. Links to a single UK product (amazon.co.uk/dp/...)
   stay on that product for UK visitors and go to the local Gunpowder shop elsewhere. */
(function () {
  "use strict";
  var stores = {
  "GB": [
    "https://www.amazon.co.uk/stores/page/D555A78A-1CEB-4FA7-8283-CC6BA0D48D96?language=en_GB",
    "UK"
  ],
  "US": [
    "https://www.amazon.com/stores/page/3AF05BAF-9B9F-4949-A9C3-55C721A30733",
    "USA"
  ],
  "CA": [
    "https://www.amazon.ca/stores/page/8C34510D-B4B8-4A9B-8FDB-9DEDECB014E8",
    "Canada"
  ],
  "FR": [
    "https://www.amazon.fr/stores/page/1369DECC-5C73-4A34-862D-BFC8B9480420",
    "France"
  ],
  "DE": [
    "https://www.amazon.de/stores/page/B849F2E1-032D-41BE-82A2-B466A937418F",
    "Germany"
  ],
  "IT": [
    "https://www.amazon.it/stores/page/85926F52-636A-4F2A-91EA-A7F00D839C3B",
    "Italy"
  ],
  "ES": [
    "https://www.amazon.es/stores/page/C53698DD-CE29-4F46-A553-407FF22D3968",
    "Spain"
  ],
  "NL": [
    "https://www.amazon.nl/stores/page/39F72F7F-E16F-42A7-82AC-7E499ECE5FCA",
    "Netherlands"
  ],
  "PL": [
    "https://www.amazon.pl/stores/page/632BF8CD-E325-4522-964E-FF49DC50F6D7",
    "Poland"
  ],
  "SE": [
    "https://www.amazon.se/stores/page/FD50C91C-C6BB-4749-809C-DB26F70F982D",
    "Sweden"
  ],
  "MX": [
    "https://www.amazon.com.mx/stores/page/E816FBEE-5FA7-4409-B92A-BA531815E3A1",
    "Mexico"
  ]
};
  /* Book of Dungeon books (KDP): visitors in a country where the book is sold go straight to that
     country's product page. Other countries fall back to the Gunpowder shop as before.
     Markets taken from KDP, 16 Dec 2026. */
  var domains = {GB:"amazon.co.uk",US:"amazon.com",DE:"amazon.de",FR:"amazon.fr",ES:"amazon.es",IT:"amazon.it",NL:"amazon.nl",PL:"amazon.pl",SE:"amazon.se",BE:"amazon.com.be",IE:"amazon.ie",CA:"amazon.ca"};
  var books = {
    "B0G2JTKKNB": ["GB","US","DE","FR","ES","IT","NL","PL","SE","BE","IE","CA"],
    "B0HVCTKSY4": ["GB","US","DE","FR","ES","IT","NL","PL","SE","BE","IE"]
  };
  var ukStore = stores.GB[0];
  var ukProduct = "https://www.amazon.co.uk/dp/";
  var links = Array.prototype.slice.call(document.querySelectorAll('a[href]')).filter(function (link) {
    var href = link.getAttribute('href');
    return href.indexOf(ukStore) === 0 || href.indexOf(ukProduct) === 0;
  });
  if (!links.length) return;
  fetch("/cdn-cgi/trace", { credentials: "omit" })
    .then(function (response) {
      if (!response.ok) throw new Error("Cloudflare country lookup unavailable");
      return response.text();
    })
    .then(function (data) {
      var match = data.match(/^loc=([A-Z]{2})\s*$/m);
      if (!match) return;
      links.forEach(function (link) {
        var asin = link.getAttribute('href').replace(ukProduct, "");
        if (books[asin] && books[asin].indexOf(match[1]) !== -1) {
          link.href = "https://www." + domains[match[1]] + "/dp/" + asin;
          link.setAttribute("data-geo-done", "1");
        }
      });
      if (!stores[match[1]]) return;
      var store = stores[match[1]];
      links.forEach(function (link) {
        if (link.getAttribute("data-geo-done")) return;
        var keepProduct = match[1] === "GB" && link.getAttribute('href').indexOf(ukProduct) === 0;
        if (!keepProduct) link.href = store[0];
        /* Keep page's design and label, but add country when label already names Amazon. */
        if (/Amazon/i.test(link.textContent)) {
          var text = link.textContent;
          if (/\bAmazon\s+(UK|USA|Canada|France|Germany|Italy|Spain|Netherlands|Poland|Sweden|Mexico)\b/i.test(text)) {
            link.textContent = text.replace(/\bAmazon\s+(UK|USA|Canada|France|Germany|Italy|Spain|Netherlands|Poland|Sweden|Mexico)\b/i, "Amazon " + store[1]);
          } else {
            link.textContent = text.replace(/Amazon/i, "Amazon " + store[1]);
          }
        }
      });
    })
    .catch(function () {
      /* UK storefront remains the fallback, including on github.io staging. */
    });
})();
