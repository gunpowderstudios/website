// Live retail basket preparation. Separate from the sandbox and Box Packer.
import {retailDeliveryPence} from './delivery.mjs?v=1';
import {RETAIL_DELIVERY_NOTE} from './terms.mjs?v=2';
import {vatSummary} from '../basket/vat.mjs?v=1';
const STORAGE_KEY='gs-retail-live-basket-v1';
const PENDING_KEY='gs-retail-live-pending-v1';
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
// Owner-approved live test; public shop navigation stays unchanged until verified.
const CHECKOUT_ENABLED=false; // Temporary shipping review; keep order-status verification available.
const CHECKOUT_ENDPOINT='https://gunpowder-retail-checkout-live.tim-c02.workers.dev/checkout';
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function start(){
  const el=id=>document.getElementById(id);
  const grid=el('products'),rows=el('basket-items'),checkout=el('checkout'),message=el('checkout-message');
  let products;
  try{
    const response=await fetch('../basket/catalogue.json?v=1',{credentials:'same-origin'});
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
    const delivery=retailDeliveryPence(subtotal);
    el('delivery').textContent=count?(delivery?money(delivery):'Free'):'—';
    el('order-total').textContent=money(subtotal+delivery);
    el('included-vat').textContent=money(vatSummary(items,delivery).vat);
    el('delivery-note').textContent=RETAIL_DELIVERY_NOTE;
    rows.innerHTML=items.length?items.map(p=>'<div class="basket-row"><img src="'+escapeText(url(p.image))+'" alt="" loading="lazy"><div class="item-info"><div class="item-head"><strong>'+escapeText(p.name)+'</strong><strong class="line-total">'+money(p.total)+'</strong></div><div class="item-controls"><div class="quantity"><button type="button" data-cart-id="'+escapeText(p.id)+'" data-delta="-1" aria-label="Decrease '+escapeText(p.name)+' quantity">−</button><span aria-label="Quantity">'+p.quantity+'</span><button type="button" data-cart-id="'+escapeText(p.id)+'" data-delta="1" aria-label="Increase '+escapeText(p.name)+' quantity"'+(p.quantity>=MAX_QUANTITY?' disabled':'')+'>+</button></div><button class="remove" type="button" data-cart-id="'+escapeText(p.id)+'" data-remove="true" aria-label="Remove '+escapeText(p.name)+'">Remove</button></div></div></div>').join(''):'<p class="empty">Your basket is empty. Add a game to get started.</p>';
    checkout.disabled=!CHECKOUT_ENABLED||!CHECKOUT_ENDPOINT||!count||sending;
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
  if(params.get('checkout')==='cancelled')message.textContent='Checkout cancelled. Your basket is saved. If you have already paid, please contact us before trying again.';
  if(CHECKOUT_ENDPOINT&&params.get('checkout')==='returned'){
    const sid=params.get('session_id');
    message.textContent='Verifying your payment with Stripe…';
    if(sid){
      sending=true;
      // Strip the session ID from the address and retain it only in this tab for refresh/retry.
      try{sessionStorage.setItem('gs-retail-live-return-v1',sid)}catch{}
      params.delete('session_id');history.replaceState(null,'',location.pathname+'?'+params.toString()+location.hash);
    }
    let sessionId=sid;
    try{sessionId=sessionId||sessionStorage.getItem('gs-retail-live-return-v1')}catch{}
    async function confirmOrder(){
      if(!sessionId){message.textContent='Unable to verify this payment. Please contact us before trying again.';return;}
      sending=true;render();
      try{
        const response=await fetch(CHECKOUT_ENDPOINT.replace(/\/checkout$/,'/order-status'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId})});
        const order=await response.json();
        if(!response.ok)throw new Error('Verification unavailable');
        if(order.status!=='paid'){message.textContent='Stripe has not confirmed this payment. Refresh to check again, or contact us before paying again.';return;}
        const panel=el('order-confirmation');
        panel.hidden=false;
        el('order-reference').textContent=order.reference;
        el('confirmed-items').replaceChildren(...order.items.map(i=>{const li=document.createElement('li');li.textContent=i.quantity+' × '+i.name+' — '+money(i.price*i.quantity);return li;}));
        el('confirmed-delivery').textContent=money(order.shipping);
        el('confirmed-total').textContent=money(order.total);
        el('confirmed-vat').textContent=money(order.vat);
        message.textContent='Payment verified. Thank you for your order.';
        try{
          const pending=JSON.parse(sessionStorage.getItem(PENDING_KEY)||'null');
          const now=cartSummary(load(),products).items.map(i=>[i.id,i.quantity]);
          if(pending?.sessionId===sessionId&&JSON.stringify(now)===JSON.stringify(pending.items)){
            cart={};save();
          }
          if(pending?.sessionId===sessionId)sessionStorage.removeItem(PENDING_KEY);
        }catch{}
        panel.scrollIntoView({block:'start'});
      }catch{message.textContent='Could not verify your payment. Refresh to retry or contact us before paying again.';}
      finally{sending=false;render();}
    }
    confirmOrder();
  }
  if(CHECKOUT_ENABLED&&CHECKOUT_ENDPOINT){el('shop-notice').hidden=true;checkout.textContent='Checkout with Stripe';if(!params.has('checkout'))message.textContent='Secure checkout in GBP via Stripe.';}
  let retryAttempt=null;
  checkout.addEventListener('click',async()=>{
    if(!CHECKOUT_ENABLED||!CHECKOUT_ENDPOINT||sending)return;
    const {items,count}=cartSummary(cart,products);if(!count)return;
    sending=true;render();message.textContent='Preparing secure checkout…';
    const lines=items.map(p=>({id:p.id,quantity:p.quantity}));
    const fingerprint=JSON.stringify(lines);
    try{
      if(!retryAttempt||retryAttempt.fingerprint!==fingerprint)retryAttempt={fingerprint,id:crypto.randomUUID()};
      const response=await fetch(CHECKOUT_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:lines,requestId:retryAttempt.id})});
      let data;try{data=await response.json();}catch{message.textContent='Could not start checkout (reference: RESPONSE-'+response.status+'). Please contact us.';sending=false;render();return;}
      if(!response.ok){
        const reasons={'Not allowed':'ORIGIN','Checkout unavailable':'SERVICE','Checkout not open yet':'CONFIG','Too many requests; please try again shortly':'LIMIT','Invalid request':'REQUEST','Invalid basket':'BASKET','Stock availability not configured':'STOCK','Requested quantity unavailable':'QUANTITY','Stripe checkout unavailable':'PAYMENT'};
        const reason=Object.hasOwn(reasons,data?.error)?reasons[data.error]:'HTTP';
        message.textContent=response.status===409?'One or more games are unavailable in the requested quantity. Please reduce the quantity or contact us.':'Could not start checkout (reference: '+reason+'-'+response.status+'). Please try again later.';
        sending=false;render();return;
      }
      const target=new URL(data.url);if(target.protocol!=='https:'||target.hostname!=='checkout.stripe.com')throw new Error('LINK');
      if(typeof data.sessionId!=='string'||!/^cs_live_[A-Za-z0-9]{20,200}$/.test(data.sessionId))throw new Error('SESSION');
      try{sessionStorage.setItem(PENDING_KEY,JSON.stringify({sessionId:data.sessionId,items:items.map(i=>[i.id,i.quantity])}));}catch{}
      location.assign(target.href);
    }catch(error){const code=error?.message==='LINK'?'LINK':error?.message==='SESSION'?'SESSION':'CONNECTION';message.textContent='Could not start checkout (reference: '+code+'). Please try again later.';sending=false;render();}
  });
  render();
}
if(typeof document!=='undefined')start();

