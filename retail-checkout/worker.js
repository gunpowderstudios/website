// Standalone Stripe Checkout test-mode Worker. No Box Packer or live payment credentials.
import catalogue from '../shop/basket/catalogue.json';
const origins=new Set(['https://www.gunpowderstudios.co.uk','https://gunpowderstudios.co.uk']);
const returnPage='https://www.gunpowderstudios.co.uk/shop/basket/';
const maxQuantity=20;
export function validateItems(items,products=catalogue){
  if(!Array.isArray(items)||!items.length||items.length>products.length)throw new Error('Choose at least one game');
  const ids=new Set();
  return items.map(i=>{
    const p=products.find(p=>i&&p.id===i.id);
    if(!p||ids.has(i.id)||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>maxQuantity)throw new Error('Invalid basket');
    ids.add(i.id);return{...p,quantity:i.quantity};
  });
}
export function checkoutParameters(items,shippingPence){
  if(!Number.isSafeInteger(shippingPence)||shippingPence<0||shippingPence>100000)throw new Error('Set test shipping price');
  const p=new URLSearchParams({mode:'payment',success_url:returnPage+'?checkout=returned',cancel_url:returnPage+'?checkout=cancelled','shipping_address_collection[allowed_countries][0]':'GB','shipping_options[0][shipping_rate_data][type]':'fixed_amount','shipping_options[0][shipping_rate_data][display_name]':'UK delivery (test)','shipping_options[0][shipping_rate_data][fixed_amount][amount]':String(shippingPence),'shipping_options[0][shipping_rate_data][fixed_amount][currency]':'gbp','payment_method_types[0]':'card'});
  items.forEach((i,n)=>{
    const prefix='line_items['+n+']';
    p.set(prefix+'[quantity]',String(i.quantity));
    p.set(prefix+'[price_data][currency]','gbp');
    p.set(prefix+'[price_data][unit_amount]',String(i.price));
    p.set(prefix+'[price_data][product_data][name]',i.name);
    p.set(prefix+'[price_data][product_data][metadata][sku]',i.id);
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
  if(env.CHECKOUT_ENABLED!=='yes'||!(/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY||''))||!/^\d+$/.test(env.UK_TEST_SHIPPING_PENCE||''))return response({error:'Test checkout not enabled'},503);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return response({error:'Invalid request'},400);
  let items;try{
    const raw=await request.text();if(raw.length>4000)return response({error:'Request too large'},413);
    items=validateItems(JSON.parse(raw).items);
  }catch{return response({error:'Invalid basket'},400);}
  try{
    const params=checkoutParameters(items,Number(env.UK_TEST_SHIPPING_PENCE));
    const res=await fetch('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY,'Content-Type':'application/x-www-form-urlencoded'},body:params,signal:AbortSignal.timeout(12000)});
    const body=await res.json();if(!res.ok||typeof body.url!=='string')return response({error:'Stripe checkout unavailable'},502);
    const dest=new URL(body.url);if(dest.protocol!=='https:'||dest.hostname!=='checkout.stripe.com')return response({error:'Stripe checkout unavailable'},502);
    return response({url:dest.href});
  }catch{return response({error:'Stripe checkout unavailable'},502);}
}};
