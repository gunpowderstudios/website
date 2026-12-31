// Run with Node 24+: node retail-checkout/notification-test.mjs
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const source='const catalogue = '+read('../shop/basket/catalogue.json')+';\n'+read('../shop/basket/delivery.mjs').replaceAll('export ','')+'\n'+read('../shop/retail/delivery.mjs').replaceAll('export ','')+'\n'+read('../shop/retail/terms.mjs').replaceAll('export ','')+'\n'+read('../shop/basket/vat.mjs').replaceAll('export ','')+'\n'+read('./notifications.mjs').replace(/^import .*\n/gm,'').replaceAll('export ','')+'\n'+read('./worker.js').replace(/^import .*\n/gm,'')+'\nexport {handleStripeWebhook};';
const {validateItems,checkoutParameters,verifiedOrder,handleStripeWebhook}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
const engine=new DatabaseSync(':memory:');
engine.exec(readFileSync(new URL('./orders-schema.sql',import.meta.url),'utf8'));
const db={prepare(sql){return{bind(...args){return{run:async()=>engine.prepare(sql).run(...args),first:async()=>engine.prepare(sql).get(...args)}}}}};
const items=validateItems([{id:'bod',quantity:1},{id:'book-paper',quantity:1}]);
const p=checkoutParameters(items);
const metadata=Object.fromEntries([...p].filter(([k])=>k.startsWith('metadata[')).map(([k,v])=>[k.slice(9,-1),v]));
const id='cs_live_'+('X'.repeat(40));
let session={id,object:'checkout.session',livemode:true,mode:'payment',metadata,client_reference_id:metadata.order_reference,status:'complete',payment_status:'paid',currency:'gbp',amount_subtotal:5998,amount_total:5998,payment_intent:'pi_test',customer_details:{email:'buyer@example.com'}};
const secret='whsec_test_example_not_real';
const env={CHECKOUT_ENABLED:'yes',STRIPE_SECRET_KEY:'sk_live_dummy',STRIPE_WEBHOOK_SECRET:secret,LIVE_RETAIL_ORDERS_DB:db,ORDER_EMAILS_ENABLED:'yes',BREVO_API_KEY:'fake',ORDER_EMAIL_FROM:'test@example.com',ORDER_EMAIL_TO:'test@example.com'};
const calls=[];
globalThis.fetch=async(url,init)=>{if(url.startsWith('https://api.stripe.com/'))return Response.json(session);assert.equal(url,'https://api.brevo.com/v3/smtp/email');assert.equal(init.headers['api-key'],'fake');const body=JSON.parse(init.body);calls.push({body,key:body.headers.idempotencyKey});return Response.json({messageId:'email-'+calls.length});};
async function request(event,delta=0,bad=false){
  const raw=JSON.stringify(event),t=Math.floor(Date.now()/1000)+delta,enc=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig=Buffer.from(await crypto.subtle.sign('HMAC',key,enc.encode(t+'.'+raw))).toString('hex');
  return new Request('https://example.com/stripe-webhook',{method:'POST',headers:{'Stripe-Signature':'t='+t+',v1='+(bad?'0'.repeat(64):sig),'Content-Type':'application/json'},body:raw});
}
const event={livemode:true,type:'checkout.session.completed',data:{object:{id,metadata}}};
assert.equal((await handleStripeWebhook(await request(event,0,true),env,verifiedOrder)).status,400);
assert.equal((await handleStripeWebhook(await request(event,-400),env,verifiedOrder)).status,400);
assert.equal((await handleStripeWebhook(await request({...event,livemode:false}),env,verifiedOrder)).status,200);
session.payment_status='unpaid';assert.equal((await handleStripeWebhook(await request(event),env,verifiedOrder)).status,200);assert.equal(calls.length,0);session.payment_status='paid';
assert.equal((await handleStripeWebhook(await request(event),{...env,ORDER_EMAILS_ENABLED:'no'},verifiedOrder)).status,503);
assert.equal(calls.length,0);assert.equal(engine.prepare('SELECT count(*) AS n FROM live_retail_orders').get().n,1);
assert.equal((await handleStripeWebhook(await request(event),env,verifiedOrder)).status,200);
assert.equal(calls.length,2);assert.equal(calls.find(c=>c.body.tags[1]==='customer').body.to[0].email,'buyer@example.com');assert.equal(calls.find(c=>c.body.tags[1]==='staff').body.to[0].email,'test@example.com');assert(!calls.some(c=>c.body.subject.includes('[TEST]')));assert(calls[0].body.textContent.includes('£59.98'));assert(calls[0].body.textContent.includes('£7.50'));const customer=calls.find(c=>c.body.tags[1]==='customer');assert(customer.body.textContent.includes('7–10 working days'));assert(customer.body.textContent.includes('Optional cancellation form'));assert(customer.body.textContent.includes('pay the direct return postage'));assert.notEqual(calls[0].key,calls[1].key);assert.match(calls[0].key,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);assert.equal(calls[0].body.sender.name,'Gunpowder Studios');
assert.equal((await handleStripeWebhook(await request(event),env,verifiedOrder)).status,200);assert.equal(calls.length,2);
assert.equal(engine.prepare('SELECT count(*) AS n FROM live_retail_orders').get().n,1);assert.equal(engine.prepare('SELECT count(*) AS n FROM live_retail_email_delivery WHERE provider_id IS NOT NULL').get().n,2);
// Simulate an ambiguous provider response: same idempotency key on retries, then stop after expiry.
const priorKey=calls[0].key;
const priorKind=calls[0].body.tags[1];
engine.prepare('UPDATE live_retail_email_delivery SET provider_id=NULL WHERE session_id=? AND kind=?').run(id,priorKind);
assert.equal((await handleStripeWebhook(await request(event),env,verifiedOrder)).status,200);
assert.equal(calls.length,3);assert.equal(calls[2].key,priorKey);
engine.prepare('UPDATE live_retail_email_delivery SET provider_id=NULL,first_attempt_at=? WHERE session_id=? AND kind=?').run(Date.now()-15*60*1000,id,priorKind);
assert.equal((await handleStripeWebhook(await request(event),env,verifiedOrder)).status,503);assert.equal(calls.length,3);
console.log('PASS: signed, forged, expired, live, unpaid, disabled email, paid email, duplicate webhook, real SQLite ledger; mocked email provider; live and test email recipient separation');

