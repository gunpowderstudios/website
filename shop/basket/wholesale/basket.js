(function(){
"use strict";
const G=window.GSWholesale,el=id=>document.getElementById(id);
if(!G){el("trade-basket-items").textContent="Could not load the basket. Return to the wholesale order page.";return;}
const params=new URLSearchParams(location.search);
let rows=params.has("basket")?G.decode(params.get("basket")):G.load();
const root=new URL("../../../",location.href);
const orderURL=()=>new URL("wholesale-board-games/",root);
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function link(hash){const u=orderURL();u.searchParams.set("basket",G.encode(rows));u.hash=hash;return u.href;}
function store(){G.save(rows);const u=new URL(location.href);u.searchParams.set("basket",G.encode(rows));history.replaceState(null,"",u.href);}
function update(sku,n,focus){
 const current=rows.filter(i=>i.sku!==sku);
 if(n>0)current.push({sku,qty:Math.min(1000,Math.max(1,Math.floor(n)))});
 rows=G.normalize(current);store();render(focus);
 el("trade-announcement").textContent="Wholesale basket updated.";
}
function render(focus){
 const s=G.summary(rows);
 el("trade-count").textContent=s.units;el("trade-items-count").textContent=s.units+" "+(s.units===1?"item":"items");
 el("trade-rrp").textContent=G.pounds(s.rrp);
 el("trade-pct").textContent=s.pct===null?"Email us":s.pct+"% off";
 el("trade-fill").style.width=s.pos+"%";el("trade-marker").style.left=s.pos+"%";
 el("trade-bands").innerHTML=G.bands.map(([min,pct],i)=>'<li class="'+(i===s.band?"here":i<s.band?"done":"")+'"><b>'+(pct===null?"Email":pct+"%")+'</b><span>£'+(min/100).toLocaleString("en-GB")+'</span></li>').join("");
 el("trade-next").textContent=s.next?"Add "+G.pounds(s.next[0]-s.rrp)+" (RRP) "+(s.next[1]===null?"and email us for a better price.":"for "+s.next[1]+"% off."):"Contact us for an agreed discount on large orders.";
 el("trade-saving-label").textContent=s.pct===null?"Discount (to agree)":"Discount ("+s.pct+"%)";
 el("trade-saving").textContent=s.savings===null?"To be agreed":s.savings?"−"+G.pounds(s.savings):G.pounds(0);
 el("trade-total").textContent=s.total===null?"Quote required":G.pounds(s.total);
 el("trade-back").href=link("wholesale-order");el("trade-more").href=link("wholesale-order");el("trade-continue").href=link("trade-address");el("trade-continue").hidden=!s.units;
 el("trade-basket-items").innerHTML=s.items.length?s.items.map(p=>'<article class="trade-item"><img src="'+escapeText(new URL(p.image,root).href)+'" alt="" width="84" height="84" loading="lazy"><div><div class="item-head"><strong>'+escapeText(p.name)+'</strong><strong class="line-total">'+G.pounds(p.total)+'</strong></div><p class="unit-price">'+G.pounds(p.price)+' each at RRP</p><div class="item-controls"><div class="quantity"><button type="button" data-sku="'+p.sku+'" data-delta="-1" aria-label="Decrease '+escapeText(p.name)+'">−</button><input type="number" inputmode="numeric" step="1" min="0" max="1000" data-sku="'+p.sku+'" value="'+p.qty+'" aria-label="'+escapeText(p.name)+' quantity"><button type="button" data-sku="'+p.sku+'" data-delta="1" aria-label="Increase '+escapeText(p.name)+'"'+(p.qty>=1000?' disabled':'')+'>+</button></div><button type="button" class="remove" data-sku="'+p.sku+'" data-remove="true" aria-label="Remove '+escapeText(p.name)+'">Remove</button></div></div></article>').join(""):'<p class="trade-empty">Your wholesale basket is empty. Select your games on the wholesale page.</p>';
 if(focus){const controls=[...el("trade-basket-items").querySelectorAll("button")];const btn=controls.find(b=>b.dataset.sku===focus.sku&&b.dataset.delta===focus.delta&&!b.disabled);if(btn)btn.focus({preventScroll:true});else if(controls[0])controls[0].focus({preventScroll:true});else el("trade-more").focus({preventScroll:true});}
}
el("trade-basket-items").addEventListener("click",e=>{const btn=e.target.closest("button[data-sku]");if(!btn)return;const i=rows.find(i=>i.sku===btn.dataset.sku);if(!i)return;update(i.sku,btn.dataset.remove?0:i.qty+Number(btn.dataset.delta),{sku:i.sku,delta:btn.dataset.delta});});
el("trade-basket-items").addEventListener("change",e=>{const input=e.target.closest("input[data-sku]");if(!input)return;const current=rows.find(i=>i.sku===input.dataset.sku);const n=Number(input.value);if(input.value===""||!Number.isSafeInteger(n)||n<0||n>1000){input.value=current?current.qty:0;return;}update(input.dataset.sku,n);});
store();render();
})();
