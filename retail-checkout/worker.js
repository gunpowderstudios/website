// Standalone Stripe Checkout test-mode Worker. No Box Packer or live payment credentials.
import {handleStripeWebhook} from './notifications.mjs';
import {inventoryEnabled,reserveInventory,attachSession} from './inventory.mjs';
import catalogue from '../shop/basket/catalogue.json';
import {deliveryPence} from '../shop/basket/delivery.mjs';
import {vatSummary,vatRate} from '../shop/basket/vat.mjs';
const origins=new Set(['https://www.gunpowderstudios.co.uk','https://gunpowderstudios.co.uk']);
const returnPage='https://www.gunpowderstudios.co.uk/shop/basket/';
const maxQuantity=20;
const podIds=new Set(['book-paper','book-hard']);
export function parseRetailStock(raw,products=catalogue){
  const data=JSON.parse(raw||'null');
  if(!data||typeof data.asOf!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data.asOf)||!data.counts||typeof data.counts!=='object'||Array.isArray(data.counts))throw new Error('Stock not configured');
  for(const p of products){
    if(!podIds.has(p.id)&&(!Object.hasOwn(data.counts,p.id)||!Number.isSafeInteger(data.counts[p.id])||data.counts[p.id]<0))throw new Error('Stock not configured');
  }
  return data.counts;
}
export function validateStock(items,stock){
  for(const i of items){
    if(!podIds.has(i.id)&&(!Number.isSafeInteger(stock[i.id])||stock[i.id]<i.quantity))throw new Error('Insufficient stock');
  }
}

export function validateItems(items,products=catalogue){
  if(!Array.isArray(items)||!items.length||items.length>products.length)throw new Error('Choose at least one game');
  const ids=new Set();
  return items.map(i=>{
    const p=products.find(p=>i&&p.id===i.id);
    if(!p||ids.has(i.id)||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>maxQuantity)throw new Error('Invalid basket');
    ids.add(i.id);return{...p,quantity:i.quantity};
  });
}
export function checkoutParameters(items){
  const subtotal=items.reduce((sum,i)=>sum+i.price*i.quantity,0);
  const shippingPence=deliveryPence(subtotal);
  const p=new URLSearchParams({mode:'payment','adaptive_pricing[enabled]':'false',success_url:returnPage+'?checkout=returned&session_id={CHECKOUT_SESSION_ID}',cancel_url:returnPage+'?checkout=cancelled','shipping_address_collection[allowed_countries][0]':'GB','shipping_options[0][shipping_rate_data][type]':'fixed_amount','shipping_options[0][shipping_rate_data][display_name]':shippingPence===0?'Free UK delivery (test)':'UK delivery (test)','shipping_options[0][shipping_rate_data][fixed_amount][amount]':String(shippingPence),'shipping_options[0][shipping_rate_data][fixed_amount][currency]':'gbp','payment_method_types[0]':'card'});
  const tax=vatSummary(items,shippingPence);
  const metadata={order_channel:'gunpowder_retail_test_v1',order_reference:'GS-T-'+crypto.randomUUID().replaceAll('-','').slice(0,20).toUpperCase(),order_items:JSON.stringify(items.map(i=>[i.id,i.quantity,i.price])),vat_scheme:'uk_inclusive_preview_v1',vat_20_goods_gross_pence:tax.standardGoods,vat_0_goods_gross_pence:tax.zeroGoods,vat_20_delivery_gross_pence:tax.standardDelivery,vat_0_delivery_gross_pence:tax.zeroDelivery,vat_goods_pence:tax.goodsVat,vat_delivery_pence:tax.deliveryVat,vat_included_pence:tax.vat,order_total_gbp_pence:tax.total,net_gbp_pence:tax.net};
  for(const [key,value] of Object.entries(metadata)){
    p.set('metadata['+key+']',String(value));
    p.set('payment_intent_data[metadata]['+key+']',String(value));
  }
  p.set('custom_text[submit][message]','UK VAT included in the GBP order total: £'+(tax.vat/100).toFixed(2)+'. Test checkout only.');
  p.set('client_reference_id',metadata.order_reference);
  items.forEach((i,n)=>{
    const prefix='line_items['+n+']';
    p.set(prefix+'[quantity]',String(i.quantity));
    p.set(prefix+'[price_data][currency]','gbp');
    p.set(prefix+'[price_data][unit_amount]',String(i.price));
    p.set(prefix+'[price_data][product_data][name]',i.name);
    p.set(prefix+'[price_data][product_data][metadata][sku]',i.id);
    p.set(prefix+'[price_data][product_data][metadata][uk_vat_rate]',String(vatRate(i.id)));
  });
  return p;
}
// Only return non-personal order details for sessions created by this preview.
export function verifiedOrder(session,products=catalogue){
  const m=session?.metadata||{};
  if(session?.object!=='checkout.session'||session.livemode!==false||session.mode!=='payment'||m.order_channel!=='gunpowder_retail_test_v1'||!/^GS-T-[A-F0-9]{20}$/.test(m.order_reference||'')||session.client_reference_id!==m.order_reference)throw new Error('Unknown order');
  if(session.status!=='complete'||session.payment_status!=='paid')return{status:'pending'};
  if(session.currency!=='gbp')throw new Error('Unexpected currency');
  const entries=JSON.parse(m.order_items||'null');
  if(!Array.isArray(entries)||!entries.length||entries.length>products.length)throw new Error('Invalid order');
  const seen=new Set();
  const items=entries.map(e=>{
    if(!Array.isArray(e)||e.length!==3)throw new Error('Invalid line');
    const [id,quantity,price]=e,p=products.find(p=>p.id===id);
    if(!p||seen.has(id)||!Number.isSafeInteger(quantity)||quantity<1||quantity>maxQuantity||!Number.isSafeInteger(price)||price<=0)throw new Error('Invalid line');
    seen.add(id);return{id,name:p.name,quantity,price};
  });
  const subtotal=items.reduce((n,i)=>n+i.quantity*i.price,0);
  const shipping=Number(m.vat_20_delivery_gross_pence)+Number(m.vat_0_delivery_gross_pence);
  const vat=Number(m.vat_included_pence),total=Number(m.order_total_gbp_pence);
  if(![subtotal,shipping,vat,total].every(n=>Number.isSafeInteger(n)&&n>=0)||shipping!==deliveryPence(subtotal)||vat!==vatSummary(items,shipping).vat||total!==subtotal+shipping||session.amount_subtotal!==subtotal||session.amount_total!==total)throw new Error('Order totals do not match');
  return{status:'paid',reference:m.order_reference,items,subtotal,shipping,total,vat};
}
export default {async fetch(request,env){
  if(new URL(request.url).pathname==='/stripe-webhook')return handleStripeWebhook(request,env,verifiedOrder);
  const origin=request.headers.get('Origin');
  const cors=origins.has(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}:{};
  const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(!origins.has(origin))return response({error:'Not allowed'},403);
  if(request.method==='OPTIONS')return response({});
  const path=new URL(request.url).pathname;
  if(!['/checkout','/order-status'].includes(path)||request.method!=='POST')return response({error:'Not found'},404);
  if(env.CHECKOUT_ENABLED!=='yes'||!(/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY||'')))return response({error:'Test checkout not enabled'},503);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return response({error:'Invalid request'},400);
  if(path==='/order-status'){
    let id;try{const raw=await request.text();if(raw.length>512)throw new Error();id=JSON.parse(raw).sessionId;if(typeof id!=='string'||!/^cs_test_[A-Za-z0-9]{20,200}$/.test(id))throw new Error();}catch{return response({error:'Invalid order reference'},400);}
    try{
      const res=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(id),{headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY},signal:AbortSignal.timeout(12000)});
      if(!res.ok)return response({error:'Order could not be verified'},502);
      return response(verifiedOrder(await res.json()));
    }catch{return response({error:'Order could not be verified'},502);}
  }
  let items;try{
    const raw=await request.text();if(raw.length>4000)return response({error:'Request too large'},413);
    items=validateItems(JSON.parse(raw).items);
  }catch{return response({error:'Invalid basket'},400);}
  let stock;
  try{stock=parseRetailStock(env.RETAIL_STOCK_JSON);}catch{return response({error:'Stock availability not configured'},503);}
  try{validateStock(items,stock);}catch{return response({error:'Requested quantity unavailable'},409);}
  const params=checkoutParameters(items);
  let reservation;
  if(inventoryEnabled(env)){
    if(!env.RETAIL_ORDERS_DB)return response({error:'Stock service unavailable'},503);
    try{reservation=await reserveInventory(env.RETAIL_ORDERS_DB,stock,params);}
    catch(e){return String(e?.message).includes('Insufficient inventory')?response({error:'Requested quantity unavailable'},409):response({error:'Stock service unavailable'},503);}
  }
  try{
    const res=await fetch('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY,'Content-Type':'application/x-www-form-urlencoded',...(reservation?{'Idempotency-Key':reservation}:{})},body:params,signal:AbortSignal.timeout(12000)});
    const body=await res.json();if(!res.ok||typeof body.url!=='string')return response({error:'Stripe checkout unavailable'},502);
    const dest=new URL(body.url);if(dest.protocol!=='https:'||dest.hostname!=='checkout.stripe.com')return response({error:'Stripe checkout unavailable'},502);
    if(typeof body.id!=='string'||!/^cs_test_[A-Za-z0-9]{20,200}$/.test(body.id))return response({error:'Stripe checkout unavailable'},502);
    if(reservation)await attachSession(env.RETAIL_ORDERS_DB,reservation,body.id);
    return response({url:dest.href,sessionId:body.id});
  }catch{return response({error:'Stripe checkout unavailable'},502);}
}};

