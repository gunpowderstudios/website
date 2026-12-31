// Mocked live-mode integration tests: no real Stripe or Brevo calls.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const source='const catalogue = '+read('../shop/basket/catalogue.json')+';\n'+['../shop/basket/delivery.mjs','../shop/retail/delivery.mjs','../shop/retail/terms.mjs','../shop/basket/vat.mjs','./notifications.mjs'].map(p=>read(p).replace(/^import .*\n/gm,'').replaceAll('export ','')).join('\n')+'\n'+read('./worker.js').replace(/^import .*\n/gm,'');
const {default:worker,validateItems,checkoutParameters,verifiedOrder}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const sql=new DatabaseSync(':memory:');sql.exec(read('./orders-schema.sql'));
const db={prepare(query){return{first:async()=>sql.prepare(query).get()}}};
const counts={bod:2,bod2:0,legends:5,legends2:5,'7moons':5,rabbito:5,cheese:5,kastles:5};
const env={CHECKOUT_ENABLED:'yes',LIVE_LAUNCH_APPROVED:'yes',ORDER_EMAILS_ENABLED:'yes',BREVO_API_KEY:'dummy',STRIPE_WEBHOOK_SECRET:'whsec_dummy',STRIPE_SECRET_KEY:'rk_live_dummy',LIVE_RETAIL_ORDERS_DB:db,ORDER_EMAIL_FROM:'info@example.com',ORDER_EMAIL_TO:'info@example.com',RETAIL_RATE_LIMITER:{limit:async()=>({success:true})},RETAIL_STOCK_JSON:JSON.stringify({asOf:'2026-12-30',counts})};
let calls=[],session;
globalThis.fetch=async(url,init)=>{
  calls.push({url,init});
  if(url.endsWith('/checkout/sessions')){
    const p=init.body;
    const metadata=Object.fromEntries([...p].filter(([k])=>k.startsWith('metadata[')).map(([k,v])=>[k.slice(9,-1),v]));
    assert.equal(metadata.order_channel,'gunpowder_retail_live_v1');
    assert.equal(init.headers['Idempotency-Key'],metadata.order_reference);
    assert.equal(p.get('line_items[0][price_data][unit_amount]'),'4499');
    assert.equal(p.get('shipping_address_collection[allowed_countries][0]'),'GB');
    assert.equal(p.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'),'0');
    assert.equal(p.get('shipping_options[0][shipping_rate_data][display_name]'),'Free UK delivery');
    assert.equal(metadata.delivery_policy,'uk_free_v1');assert.equal(metadata.retail_terms_version,'uk_retail_2026_12_31_v2');
    assert.equal(p.get('success_url').split('?')[0],'https://www.gunpowderstudios.co.uk/shop/retail/');
    const id='cs_live_'+('X'.repeat(40));
    session={id,object:'checkout.session',mode:'payment',livemode:true,metadata,client_reference_id:metadata.order_reference,currency:'gbp',status:'complete',payment_status:'paid',amount_subtotal:4499,amount_total:4499,customer_details:{email:'buyer@example.com',name:'Sensitive name'}};
    return Response.json({id,url:'https://checkout.stripe.com/pay/testfixture'});
  }
  return Response.json(session);
};
const id='c0ffee01-1234-4f00-a123-123456789abc';
const request=(settings=env,body={requestId:id,items:[{id:'bod',quantity:1,price:1}]},path='/checkout',headers={})=>worker.fetch(new Request('https://test.example'+path,{method:'POST',headers:{Origin:'https://www.gunpowderstudios.co.uk','CF-Connecting-IP':'192.0.2.1','Content-Type':'application/json',...headers},body:JSON.stringify(body)}),settings);
for(const bad of [{CHECKOUT_ENABLED:'no'},{LIVE_LAUNCH_APPROVED:'no'},{ORDER_EMAILS_ENABLED:'no'},{STRIPE_SECRET_KEY:'sk_test_dummy'},{LIVE_RETAIL_ORDERS_DB:null},{RETAIL_RATE_LIMITER:null},{RETAIL_STOCK_JSON:null},{BREVO_API_KEY:null}]){
 assert.equal((await request({...env,...bad})).status,503);
}
assert.equal((await request({...env,RETAIL_RATE_LIMITER:{limit:async()=>({success:false})}})).status,429);
assert.equal((await request(env,undefined,'/checkout',{Origin:'https://example.net'})).status,403);
assert.equal((await request(env,{requestId:id,items:[{id:'bod2',quantity:1}]})).status,409);
assert.equal((await request(env,{requestId:'not-uuid',items:[{id:'bod',quantity:1}]})).status,400);
assert.equal((await request(env,{requestId:id,items:[{id:'bod',quantity:21}]})).status,400);
assert.equal(calls.length,0);
const first=await request();assert.equal(first.status,200);assert.equal((await first.json()).sessionId,session.id);
const second=await request();assert.equal(second.status,200);assert.equal(calls[0].init.headers['Idempotency-Key'],calls[1].init.headers['Idempotency-Key']);
const result=await request({...env,CHECKOUT_ENABLED:'no'},{sessionId:session.id},'/order-status');
assert.equal(result.status,200);const order=await result.json();assert.equal(order.total,4499);assert.equal(order.shipping,0);assert.equal(order.vat,750);assert(!JSON.stringify(order).includes('buyer@example.com'));assert(!JSON.stringify(order).includes('Sensitive name'));
// Below and above the old £50 threshold, including books, shipping stays free.
for(const lines of [[{id:'book-paper',quantity:1}],[{id:'bod',quantity:2}],[{id:'bod',quantity:1},{id:'book-hard',quantity:1}]]){
  const params=checkoutParameters(validateItems(lines));
  assert.equal(params.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'),'0');
  assert.equal(params.get('metadata[delivery_policy]'),'uk_free_v1');
}
const earlierTerms=structuredClone(session);earlierTerms.metadata.retail_terms_version="uk_retail_2026_12_31";assert.equal(verifiedOrder(earlierTerms).termsVersion,"uk_retail_2026_12_31");
const legacy=structuredClone(session);
delete legacy.metadata.delivery_policy;
Object.assign(legacy.metadata,{vat_20_delivery_gross_pence:'399',vat_delivery_pence:'67',vat_included_pence:'817',order_total_gbp_pence:'4898',net_gbp_pence:'4081'});
legacy.amount_total=4898;
assert.equal(verifiedOrder(legacy).shipping,399);
assert.equal(verifiedOrder(legacy).total,4898);
legacy.metadata.delivery_policy='uk_free_v1';
assert.throws(()=>verifiedOrder(legacy));
session.livemode=false;assert.equal((await request(env,{sessionId:session.id},'/order-status')).status,502);session.livemode=true;
session.metadata.vat_included_pence='0';assert.equal((await request(env,{sessionId:session.id},'/order-status')).status,502);
console.log('PASS: live opt-in gates, manual stock, rate limiting, server pricing, retry key, live-only verification, privacy, VAT metadata, confirmation while paused');
