// Wholesale catalogue and basket preview. No checkout or order submission.
(function(){
"use strict";
const G=window.GSWholesale,el=id=>document.getElementById(id);
const grid=el("products"),basket=el("basket-items");
if(!G){grid.textContent="Could not load games. Please refresh or email us.";grid.setAttribute("aria-busy","false");return;}
const details={
  "GPS-1001": {
    "name": "Bag of Dungeon",
    "href": "bag-of-dungeon/",
    "description": "A dungeon crawler in a bag."
  },
  "GPS-1002": {
    "name": "Bag of Dungeon 2",
    "href": "bag-of-dungeon-2/",
    "description": "The Cursed Forest."
  },
  "GPS-1003": {
    "name": "Legends",
    "href": "bag-of-dungeon-legends/",
    "description": "Character expansion."
  },
  "GPS-1004": {
    "name": "Legends 2: Relics",
    "href": "bag-of-dungeon-legends/",
    "description": "A four-in-one adventure pack."
  },
  "GPS-1006": {
    "name": "7 Moons Deluxe",
    "href": "7moons/",
    "description": "Build, trade and defend the kingdom."
  },
  "GPS-1007": {
    "name": "Rabbito",
    "href": "rabbito/",
    "description": "A game for very pushy rabbits."
  },
  "GPS-1008": {
    "name": "Who Stole My Cheese?",
    "href": "cheese/",
    "description": "A family bluffing game."
  },
  "GPS-1009": {
    "name": "Kastles",
    "href": "kastles-card-game/",
    "description": "Crush thy neighbour!"
  },
  "GPS-1010": {
    "name": "Book of Dungeon · Paperback",
    "href": "book-of-dungeon/",
    "description": "100 deadly dungeons to draw and explore."
  },
  "GPS-1011": {
    "name": "Book of Dungeon · Hardback",
    "href": "book-of-dungeon/",
    "description": "The BIG hardback edition."
  }
};
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const root=new URL("../",location.href);
const url=path=>new URL(path,root).href;
const products=G.products.filter(p=>p[2]!==null).map(([sku,name,price,image])=>({sku,name:details[sku]?.name||name,price,image,href:details[sku]?.href,description:details[sku]?.description||""}));
const params=new URLSearchParams(location.search);
let rows=params.has("basket")?G.decode(params.get("basket")):G.load();
if(params.has("basket")){G.save(rows);params.delete("basket");history.replaceState(null,"",location.pathname+(params.toString()?"?"+params.toString():"")+location.hash);}
const quantity=sku=>rows.find(i=>i.sku===sku)?.qty||0;
function change(sku,n,focus){
  if(!products.some(p=>p.sku===sku)||!Number.isSafeInteger(n))return;
  rows=G.normalize([...rows.filter(i=>i.sku!==sku),{sku,qty:Math.min(1000,Math.max(0,n))}]);G.save(rows);
  render(focus);
  el("cart-announcement").textContent=products.find(p=>p.sku===sku).name+" · "+quantity(sku)+" in your basket.";
}
grid.innerHTML=products.map(p=>'<article class="product"><a class="product-image" href="'+escapeText(url(p.href))+'"><img src="'+escapeText(url(p.image))+'" alt="'+escapeText(p.name)+'" width="600" height="600" loading="lazy" decoding="async"></a><div class="product-copy"><h2><a href="'+escapeText(url(p.href))+'">'+escapeText(p.name)+'</a></h2><p>'+escapeText(p.description)+'</p><div class="product-actions"><span class="price">'+G.pounds(p.price)+'<small>RRP each</small></span><button class="add-button" type="button" data-add="'+escapeText(p.sku)+'" aria-label="Add '+escapeText(p.name)+' to wholesale basket">Add to basket</button></div></div></article>').join("");
grid.setAttribute("aria-busy","false");
function render(focus){
 const s=G.summary(rows);
 el("header-count").textContent=s.units;
 el("basket-link").setAttribute("aria-label","View wholesale basket, "+s.units+" item"+(s.units===1?"":"s"));
 el("basket-count").textContent=s.units+" "+(s.units===1?"item":"items");
 el("trade-pct").textContent=s.pct===null?"Quote required":s.pct+"% off";
 el("trade-fill").style.width=s.pos+"%";el("trade-marker").style.left=s.pos+"%";
 el("trade-bands").innerHTML=G.bands.map(([min,pct],i)=>'<li class="'+(i===s.band?"here":i<s.band?"done":"")+'"'+(i===s.band?' aria-current="step"':'')+'><b>'+(pct===null?"Quote":pct+"%")+'</b><span>£'+(min/100).toLocaleString("en-GB")+'</span></li>').join("");
 el("trade-next").textContent=s.next?"Add "+G.pounds(s.next[0]-s.rrp)+" (RRP) "+(s.next[1]===null?"to qualify for a custom quote.":"for "+s.next[1]+"% off."):"Email us to agree your large-order discount.";
 el("trade-rrp").textContent=G.pounds(s.rrp);
 el("trade-saving-label").textContent=s.pct===null?"Discount (to agree)":"Discount ("+s.pct+"%)";
 el("trade-saving").textContent=s.savings===null?"To be agreed":s.savings?"−"+G.pounds(s.savings):G.pounds(0);
 el("trade-total").textContent=s.total===null?"Quote required":G.pounds(s.total);
 basket.innerHTML=s.items.length?s.items.map(item=>{const p=products.find(p=>p.sku===item.sku);
 return '<div class="basket-row"><img src="'+escapeText(url(p.image))+'" alt="" loading="lazy"><div class="item-info"><div class="item-head"><strong>'+escapeText(p.name)+'</strong><strong class="line-total">'+G.pounds(item.total)+'</strong></div><div class="item-controls"><div class="quantity"><button type="button" data-sku="'+p.sku+'" data-delta="-1" aria-label="Decrease '+escapeText(p.name)+' quantity">−</button><input type="number" inputmode="numeric" step="1" min="0" max="1000" data-sku="'+p.sku+'" value="'+item.qty+'" aria-label="'+escapeText(p.name)+' quantity"><button type="button" data-sku="'+p.sku+'" data-delta="1" aria-label="Increase '+escapeText(p.name)+' quantity"'+(item.qty>=1000?' disabled':'')+'>+</button></div><button class="remove" type="button" data-sku="'+p.sku+'" data-remove="true" aria-label="Remove '+escapeText(p.name)+'">Remove</button></div></div></div>';
 }).join(""):'<p class="empty">Your basket is empty. Add a game to get started.</p>';
 for(const btn of grid.querySelectorAll("[data-add]")){btn.disabled=quantity(btn.dataset.add)>=1000;btn.textContent=btn.disabled?"Limit reached":"Add to basket";}
 if(focus){const controls=[...basket.querySelectorAll("button[data-sku]")];const same=controls.find(b=>b.dataset.sku===focus.sku&&b.dataset.delta===focus.delta&&!b.disabled);(same||controls[0]||el("basket-link")).focus({preventScroll:true});}
}
grid.addEventListener("click",e=>{const btn=e.target.closest("[data-add]");if(btn)change(btn.dataset.add,quantity(btn.dataset.add)+1);});
basket.addEventListener("click",e=>{const btn=e.target.closest("button[data-sku]");if(!btn)return;const {sku,delta,remove}=btn.dataset;change(sku,remove?0:quantity(sku)+Number(delta),{sku,delta});});
basket.addEventListener("change",e=>{const input=e.target.closest("input[data-sku]");if(!input)return;const n=Number(input.value);if(input.value===""||!Number.isSafeInteger(n)||n<0||n>1000){input.value=quantity(input.dataset.sku);return;}change(input.dataset.sku,n);});
window.addEventListener("storage",e=>{if(e.key==="gs-wholesale-basket-v1"||e.key===null){rows=G.load();render();}});
render();
})();
