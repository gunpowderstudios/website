// Standalone Stripe Checkout test-mode Worker. No Box Packer or live payment credentials.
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
  const p=new URLSearchParams({mode:'payment',success_url:returnPage+'?checkout=returned',cancel_url:returnPage+'?checkout=cancelled','shipping_address_collection[allowed_countries][0]':'GB','shipping_options[0][shipping_rate_data][type]':'fixed_amount','shipping_options[0][shipping_rate_data][display_name]':shippingPence===0?'Free UK delivery (test)':'UK delivery (test)','shipping_options[0][shipping_rate_data][fixed_amount][amount]':String(shippingPence),'shipping_options[0][shipping_rate_data][fixed_amount][currency]':'gbp','payment_method_types[0]':'card'});
  const tax=vatSummary(items,shippingPence);
  const metadata={vat_scheme:'uk_inclusive_preview_v1',vat_20_goods_gross_pence:tax.standardGoods,vat_0_goods_gross_pence:tax.zeroGoods,vat_20_delivery_gross_pence:tax.standardDelivery,vat_0_delivery_gross_pence:tax.zeroDelivery,vat_goods_pence:tax.goodsVat,vat_delivery_pence:tax.deliveryVat,vat_included_pence:tax.vat,order_total_gbp_pence:tax.total,net_gbp_pence:tax.net};
  for(const [key,value] of Object.entries(metadata)){
    p.set('metadata['+key+']',String(value));
    p.set('payment_intent_data[metadata]['+key+']',String(value));
  }
  p.set('custom_text[submit][message]','UK VAT included in the GBP order total: £'+(tax.vat/100).toFixed(2)+'. Test checkout only.');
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
export default {async fetch(request,env){
  const origin=request.headers.get('Origin');
  const cors=origins.has(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}:{};
  const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(!origins.has(origin))return response({error:'Not allowed'},403);
  if(request.method==='OPTIONS')return response({});
  if(new URL(request.url).pathname!=='/checkout'||request.method!=='POST')return response({error:'Not found'},404);
  if(env.CHECKOUT_ENABLED!=='yes'||!(/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY||'')))return response({error:'Test checkout not enabled'},503);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return response({error:'Invalid request'},400);
  let items;try{
    const raw=await request.text();if(raw.length>4000)return response({error:'Request too large'},413);
    items=validateItems(JSON.parse(raw).items);
  }catch{return response({error:'Invalid basket'},400);}
  let stock;
  try{stock=parseRetailStock(env.RETAIL_STOCK_JSON);}catch{return response({error:'Stock availability not configured'},503);}
  try{validateStock(items,stock);}catch{return response({error:'Requested quantity unavailable'},409);}
  try{
    const params=checkoutParameters(items);
    const res=await fetch('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY,'Content-Type':'application/x-www-form-urlencoded'},body:params,signal:AbortSignal.timeout(12000)});
    const body=await res.json();if(!res.ok||typeof body.url!=='string')return response({error:'Stripe checkout unavailable'},502);
    const dest=new URL(body.url);if(dest.protocol!=='https:'||dest.hostname!=='checkout.stripe.com')return response({error:'Stripe checkout unavailable'},502);
    return response({url:dest.href});
  }catch{return response({error:'Stripe checkout unavailable'},502);}
}};
