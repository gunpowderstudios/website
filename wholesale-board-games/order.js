(()=>{"use strict";const form=document.getElementById("trade-form");if(!form)return;const GS=window.GSWholesale;const products=GS?GS.products:[["GPS-1001","Bag of Dungeon",4499],["GPS-1002","Bag of Dungeon 2",4499],["GPS-1003","Legends",1999],["GPS-1004","Legends 2",2999],["GPS-1005","7 Moons Classic Edition (reprinting)",null],["GPS-1006","7 Moons Deluxe",2999],["GPS-1007","Rabbito",2999],["GPS-1008","Who Stole My Cheese?",1699],["GPS-1009","Kastles",1499],["GPS-1010","Book of Dungeon (paperback, stock due soon)",1499],["GPS-1011","Book of Dungeon (BIG hardback, stock due soon)",1999]];const $=id=>document.getElementById(id),money=n=>"£"+(n/100).toFixed(2);// Quantities are individual games or books.
$("trade-products").innerHTML=products.map(([sku,name,p])=>{const off=p===null?"disabled ":"",unit=sku==="GPS-1010"||sku==="GPS-1011"?"copies":"games";return '<div class="trade-row"><div><strong>'+name+'</strong><small>'+(p===null?"Out of stock":money(p)+" each")+'</small></div><div class="stepper"><button type="button" data-step="-1" '+off+'aria-label="Fewer '+name+'">−</button><input aria-label="'+name+', number of '+unit+'" type="number" inputmode="numeric" min="0" max="1000" step="1" value="0" '+off+'data-sku="'+sku+'"><button type="button" data-step="1" '+off+'aria-label="More '+name+'">+</button><em>'+unit+'</em></div></div>';}).join("");
const count=i=>Math.min(1000,Math.max(0,Math.floor(Number(i.value)||0)));
const items=()=>[...form.querySelectorAll("[data-sku]")].filter(i=>!i.disabled).map(i=>({sku:i.dataset.sku,qty:count(i)})).filter(i=>i.qty>0);
const basketButton=$("trade-add-basket");
if(GS){
 const params=new URLSearchParams(location.search);
 const selected=params.has("basket")?GS.decode(params.get("basket")):GS.load();
 for(const i of form.querySelectorAll("[data-sku]")){const row=selected.find(r=>r.sku===i.dataset.sku);if(row&&!i.disabled)i.value=row.qty;}
 if(params.has("basket")){params.delete("basket");history.replaceState(null,"",location.pathname+(params.toString()?"?"+params.toString():"")+location.hash);if(location.hash==="#trade-address")requestAnimationFrame(()=>$("trade-address")?.scrollIntoView({block:"start"}));}
 if(basketButton){basketButton.hidden=false;basketButton.addEventListener("click",()=>{const rows=items();if(!rows.length)return;GS.save(rows);location.href="../shop/basket/wholesale/?basket="+encodeURIComponent(GS.encode(rows));});}
}

$("trade-products").addEventListener("click",e=>{const btn=e.target.closest("[data-step]");if(!btn)return;const i=btn.parentNode.querySelector("input");i.value=Math.min(Number(i.max),Math.max(0,count(i)+Number(btn.dataset.step)));total();});
// Trade discount bands, on the whole order at RRP (pence). null = agreed with us, up to 60%.
const bands=GS?GS.bands:[[0,0],[12000,15],[29000,30],[92500,35],[200000,40],[400000,null]];
const pounds=n=>"£"+(n/100).toLocaleString("en-GB",{minimumFractionDigits:2,maximumFractionDigits:2});
function total(){
const units=items().reduce((s,i)=>s+i.qty,0);
if(GS){GS.save(items());if(basketButton){basketButton.disabled=!units;basketButton.textContent=units?"Add to basket ("+units+" "+(units===1?"item":"items")+")":"Add to basket";}}
const rrp=items().reduce((s,i)=>s+i.qty*products.find(p=>p[0]===i.sku)[2],0);
let b=0;while(b<bands.length-1&&rrp>=bands[b+1][0])b++;
const pct=bands[b][1],next=bands[b+1],part=next?(rrp-bands[b][0])/(next[0]-bands[b][0]):.5,pos=(b+part)/bands.length*100;
$("meter-fill").style.width=pos+"%";$("meter-marker").style.left=pos+"%";
[...$("meter-steps").children].forEach((el,i)=>{el.classList.toggle("done",i<b);el.classList.toggle("here",i===b);});
$("meter-off").textContent=pct===null?"Email us":pct+"% off";
$("meter-price").textContent=pct===null?"Email us for your price":pct?"You pay about "+pounds(rrp-Math.round(rrp*pct/100)):"Total "+pounds(rrp);
if(units)$("meter-price").textContent+=" · "+units+(units===1?" item":" items");
$("meter-next").innerHTML=!next?'<a href="mailto:info@gunpowderstudios.co.uk?subject=Large%20wholesale%20order">Email us about your discount →</a>':"Add "+pounds(next[0]-rrp)+" (RRP) "+(next[1]===null?"and email us for a better price":"for "+next[1]+"% off");
}
// Delivery: free in the UK; a live UPS estimate for the listed countries; otherwise we quote.
const api="https://boxpacker.gunpowderstudios.co.uk/api/wholesale-submit",where=form.elements.country,postcode=form.elements.postcode,line=$("meter-delivery");
let timer,asked="";
const show=t=>{line.textContent=t;line.hidden=!t;};
function delivery(){
const code=where.selectedOptions[0]?.dataset.code,other=where.value==="Other",rows=items(),pc=postcode.value.trim();
$("other-country").hidden=!other;form.elements.otherCountry.required=other;
const key=JSON.stringify([code,pc.toUpperCase(),rows]);if(key===asked)return;asked=key;clearTimeout(timer);
if(!where.value)return show("");
if(code==="GB")return show("Free UK delivery");
if(other)return show("Delivery: we'll quote you");
if(!rows.length)return show("");
if(pc.length<3)return show("Add your postcode to see a delivery estimate");
show("Checking UPS price…");
timer=setTimeout(async()=>{let text="Delivery: we'll quote you";try{const r=await fetch(api,{method:"POST",credentials:"omit",headers:{"Content-Type":"application/json"},body:JSON.stringify({quote:true,country:code,postcode:pc,items:rows})});const j=await r.json();if(r.ok&&j.pence>0)text="Delivery about "+pounds(j.pence)+" by UPS, confirmed on your invoice";}catch{}if(key===asked)show(text);},1500);
}
const update=()=>{total();delivery();};
form.addEventListener("input",update);form.addEventListener("change",update);$("trade-products").addEventListener("click",delivery);form.addEventListener("reset",()=>setTimeout(update));update();const siteKey="0x4AAAAAAGurNfck0m1rF71u"; // Cloudflare Turnstile public site key
let token="",widget;const status=$("trade-status"),button=$("trade-submit");if(siteKey){const script=document.createElement("script");script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";script.onload=()=>{widget=turnstile.render("#trade-turnstile",{sitekey:siteKey,action:"wholesale-order",callback:t=>{token=t;button.disabled=false;if(!status.classList.contains("error"))status.textContent="Ready to submit.";}, "expired-callback":()=>{token="";button.disabled=true;}});};document.head.appendChild(script);}$("trade-again").onclick=()=>{$("trade-done").hidden=true;form.hidden=false;form.scrollIntoView();};form.onsubmit=async e=>{e.preventDefault();if(!siteKey||!token)return;const rows=items();if(!rows.length){status.textContent="Choose at least one game or book.";return;}button.disabled=true;status.classList.remove("error");status.textContent="Sending your order…";try{const data=Object.fromEntries(new FormData(form));const r=await fetch(api,{method:"POST",credentials:"omit",headers:{"Content-Type":"application/json"},body:JSON.stringify({...data,country:data.country==="Other"?data.otherCountry:data.country,address:(data.address+"\n"+data.postcode).slice(0,1000),items:rows,token})});const j=await r.json();if(!r.ok||!j.id)throw Error(j.error||"Request failed");$("done-text").textContent=data.country==="United Kingdom"?"We'll just check your order and email you back your invoice. UK delivery is free.":"We'll just check the best shipping rates and email you back a quote.";$("done-ref").textContent="Order reference: "+j.id;if(GS)GS.clear();form.reset();status.textContent="";form.hidden=true;const done=$("trade-done");done.hidden=false;done.focus({preventScroll:true});done.scrollIntoView({block:"start"});}catch(e){status.classList.add("error");status.textContent="Could not submit: "+e.message+". Please email us if needed.";}finally{token="";turnstile.reset(widget);}};})();