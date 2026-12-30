// Retail basket preview. No dependencies and no connection to Box Packer.
import {deliveryPence,FREE_DELIVERY_THRESHOLD,UK_DELIVERY_PENCE} from './delivery.mjs?v=1';
import {vatSummary} from './vat.mjs?v=1';
const STORAGE_KEY='gs-retail-basket-v1';
const PENDING_KEY='gs-retail-pending-v1';
export const MAX_QUANTITY=20;
export const money=p=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(p/100);
export function normalizeCart(data,products){
  const out={};
  if(!data||typeof data!=='object'||Array.isArray(data))return out;
  for(const p of products){const q=data[p.id];if(Number.isSafeInteger(q)&&q>0)out[p.id]=Math.min(MAX_QUANTITY,q);}
  return out;
}
export function setQuantity(cart,id,quantity,products){
  const result=normalizeCart(cart,products);
  if(!products.some(p=>p.id===id))return result;
  const q=Number.isFinite(quantity)?Math.min(MAX_QUANTITY,Math.max(0,Math.floor(quantity))):0;
  if(q)result[id]=q;else delete result[id];
  return result;
}
export function cartSummary(cart,products){
  const clean=normalizeCart(cart,products);
  const items=products.filter(p=>clean[p.id]).map(p=>({...p,quantity:clean[p.id],total:p.price*clean[p.id]}));
  return {items,count:items.reduce((s,p)=>s+p.quantity,0),subtotal:items.reduce((s,p)=>s+p.total,0)};
}
// Set to the separate test-mode Cloudflare Worker URL only after deploying it.
// The Worker refuses live Stripe keys. Never put secret keys in the website.
const CHECKOUT_ENDPOINT='https://gunpowder-retail-checkout-test.tim-c02.workers.dev/checkout';
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function start(){
  const el=id=>document.getElementById(id);
  const grid=el('products'),rows=el('basket-items'),checkout=el('checkout'),message=el('checkout-message');
  let products;
  try{
    const response=await fetch('./catalogue.json?v=1',{credentials:'same-origin'});
    if(!response.ok)throw new Error('Product catalogue unavailable');
    products=await response.json();
    if(!Array.isArray(products)||!products.every(p=>typeof p.id==='string'&&typeof p.name==='string'&&Number.isSafeInteger(p.price)&&p.price>0))throw new Error('Invalid catalogue');
  }catch{
    grid.textContent='Could not load the shop. Please refresh or buy through Amazon or Etsy.';
    grid.setAttribute('aria-busy','false');return;
  }
  const root=new URL('../../',location.href);
  const url=path=>new URL(path,root).href;
  function load(){try{return normalizeCart(JSON.parse(localStorage.getItem(STORAGE_KEY)),products)}catch{return {}}}
  let cart=load(),sending=false;
  function save(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(cart))}catch{}}
  function change(id,quantity,announce){
    cart=setQuantity(cart,id,quantity,products);save();render();
    const p=products.find(p=>p.id===id);
    if(announce&&p)el('cart-announcement').textContent=p.name+' · '+(cart[id]||0)+' in your basket.';
  }
  function updateAddButtons(){
    for(const btn of grid.querySelectorAll('[data-add]')){const qty=cart[btn.dataset.add]||0;btn.disabled=qty>=MAX_QUANTITY;btn.textContent=qty>=MAX_QUANTITY?'Limit reached':'Add to basket';}
  }
  grid.innerHTML=products.map(p=>'<article class="product"><a class="product-image" href="'+escapeText(url(p.href))+'"><img src="'+escapeText(url(p.image))+'" alt="'+escapeText(p.name)+'" width="600" height="600" loading="lazy" decoding="async"></a><div class="product-copy"><h2><a href="'+escapeText(url(p.href))+'">'+escapeText(p.name)+'</a></h2><p>'+escapeText(p.description)+'</p><div class="product-actions"><span class="price">'+money(p.price)+'</span><button class="add-button" type="button" data-add="'+escapeText(p.id)+'" aria-label="Add '+escapeText(p.name)+' to basket">Add to basket</button></div></div></article>').join('');
  grid.setAttribute('aria-busy','false');
  function render(focusKey){
    const {items,count,subtotal}=cartSummary(cart,products);
    el('header-count').textContent=count;
    el('basket-link').setAttribute('aria-label','View basket, '+count+' item'+(count===1?'':'s'));
    el('basket-count').textContent=count+' item'+(count===1?'':'s');
    el('subtotal').textContent=money(subtotal);
    const delivery=deliveryPence(subtotal);
    el('delivery').textContent=count?(delivery?money(delivery):'Free'):'—';
    el('order-total').textContent=money(subtotal+delivery);
    el('included-vat').textContent=money(vatSummary(items,delivery).vat);
    el('delivery-note').textContent=!count?'UK delivery '+money(UK_DELIVERY_PENCE)+'; free on orders of '+money(FREE_DELIVERY_THRESHOLD)+' or more.':delivery?'Add '+money(FREE_DELIVERY_THRESHOLD-subtotal)+' for free UK delivery.':'Your order qualifies for free UK delivery.';
    rows.innerHTML=items.length?items.map(p=>'<div class="basket-row"><img src="'+escapeText(url(p.image))+'" alt="" loading="lazy"><div class="item-info"><div class="item-head"><strong>'+escapeText(p.name)+'</strong><strong class="line-total">'+money(p.total)+'</strong></div><div class="item-controls"><div class="quantity"><button type="button" data-cart-id="'+escapeText(p.id)+'" data-delta="-1" aria-label="Decrease '+escapeText(p.name)+' quantity">−</button><span aria-label="Quantity">'+p.quantity+'</span><button type="button" data-cart-id="'+escapeText(p.id)+'" data-delta="1" aria-label="Increase '+escapeText(p.name)+' quantity"'+(p.quantity>=MAX_QUANTITY?' disabled':'')+'>+</button></div><button class="remove" type="button" data-cart-id="'+escapeText(p.id)+'" data-remove="true" aria-label="Remove '+escapeText(p.name)+'">Remove</button></div></div></div>').join(''):'<p class="empty">Your basket is empty. Add a game to get started.</p>';
    checkout.disabled=!CHECKOUT_ENDPOINT||!count||sending;
    updateAddButtons();
    if(focusKey){
      const controls=[...rows.querySelectorAll('button')];
      const same=controls.find(b=>b.dataset.cartId===focusKey.id&&b.dataset.delta===focusKey.delta&&!b.disabled);
      if(same)same.focus({preventScroll:true});else if(controls[0])controls[0].focus({preventScroll:true});else el('basket-link').focus({preventScroll:true});
    }
  }
  grid.addEventListener('click',e=>{const btn=e.target.closest('[data-add]');if(!btn)return;const id=btn.dataset.add;change(id,(cart[id]||0)+1,true)});
  rows.addEventListener('click',e=>{const btn=e.target.closest('[data-cart-id]');if(!btn)return;const id=btn.dataset.cartId,delta=btn.dataset.delta;
    cart=setQuantity(cart,id,btn.dataset.remove?0:(cart[id]||0)+Number(delta),products);save();render({id,delta});el('cart-announcement').textContent='Basket updated.';});
  window.addEventListener('storage',e=>{if(e.key===STORAGE_KEY){cart=load();render()}});
  // Product-page links can use ?add=product-id. Strip the parameter so reloads do not add again.
  const params=new URLSearchParams(location.search),add=params.get('add');
  if(add&&products.some(p=>p.id===add)){change(add,(cart[add]||0)+1,true);params.delete('add');history.replaceState(null,'',location.pathname+(params.size?'?'+params.toString():'')+location.hash);}
  if(params.get('checkout')==='cancelled')message.textContent='Checkout cancelled. Your basket is saved; no money has been taken.';
  if(params.get('checkout')==='returned'){
    const sid=params.get('session_id');
    message.textContent='Verifying your test payment with Stripe…';
    if(sid){
      sending=true;
      // Strip the session ID from the address and retain it only in this tab for refresh/retry.
      try{sessionStorage.setItem('gs-retail-return-v1',sid)}catch{}
      params.delete('session_id');history.replaceState(null,'',location.pathname+'?'+params.toString()+location.hash);
    }
    let sessionId=sid;
    try{sessionId=sessionId||sessionStorage.getItem('gs-retail-return-v1')}catch{}
    async function confirmOrder(){
      if(!sessionId){message.textContent='Unable to verify this test payment. Check your Stripe dashboard.';return;}
      sending=true;render();
      try{
        const response=await fetch(CHECKOUT_ENDPOINT.replace(/\/checkout$/,'/order-status'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId})});
        const order=await response.json();
        if(!response.ok)throw new Error('Verification unavailable');
        if(order.status!=='paid'){message.textContent='Stripe has not confirmed this test payment. Your basket is saved. Refresh to check again.';return;}
        const panel=el('order-confirmation');
        panel.hidden=false;
        el('order-reference').textContent=order.reference;
        el('confirmed-items').replaceChildren(...order.items.map(i=>{const li=document.createElement('li');li.textContent=i.quantity+' × '+i.name+' — '+money(i.price*i.quantity);return li;}));
        el('confirmed-delivery').textContent=money(order.shipping);
        el('confirmed-total').textContent=money(order.total);
        el('confirmed-vat').textContent=money(order.vat);
        message.textContent='Test payment verified. No real money was taken.';
        try{
          const pending=JSON.parse(sessionStorage.getItem(PENDING_KEY)||'null');
          const now=cartSummary(load(),products).items.map(i=>[i.id,i.quantity]);
          if(pending?.sessionId===sessionId&&JSON.stringify(now)===JSON.stringify(pending.items)){
            cart={};save();
          }
          if(pending?.sessionId===sessionId)sessionStorage.removeItem(PENDING_KEY);
        }catch{}
        panel.scrollIntoView({block:'start'});
      }catch{message.textContent='Could not verify your test payment. Your basket is saved. Refresh to retry or check Stripe.';}
      finally{sending=false;render();}
    }
    confirmOrder();
  }
  if(CHECKOUT_ENDPOINT){checkout.textContent='Test checkout with Stripe';if(!params.has('checkout'))message.textContent='Stripe test mode — no real money will be taken.';}
  checkout.addEventListener('click',async()=>{
    if(!CHECKOUT_ENDPOINT||sending)return;
    const {items,count}=cartSummary(cart,products);if(!count)return;
    sending=true;render();message.textContent='Preparing secure test checkout…';
    try{
      const response=await fetch(CHECKOUT_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:items.map(p=>({id:p.id,quantity:p.quantity}))})});
      const data=await response.json();if(response.status===409){message.textContent='One or more games are unavailable in the requested quantity. Please reduce the quantity or contact us.';sending=false;render();return;}if(!response.ok)throw new Error(data.error||'Checkout unavailable');
      const target=new URL(data.url);if(target.protocol!=='https:'||target.hostname!=='checkout.stripe.com')throw new Error('Invalid checkout link');
      if(typeof data.sessionId!=='string'||!/^cs_test_[A-Za-z0-9]{20,200}$/.test(data.sessionId))throw new Error('Invalid session');
      try{sessionStorage.setItem(PENDING_KEY,JSON.stringify({sessionId:data.sessionId,items:items.map(i=>[i.id,i.quantity])}));}catch{}
      location.assign(target.href);
    }catch{message.textContent='Could not start checkout. Please try again later.';sending=false;render();}
  });
  render();
}
if(typeof document!=='undefined')start();
