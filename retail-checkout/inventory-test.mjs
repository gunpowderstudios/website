// Node 24+, real SQLite and mocked Stripe network, no live services.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const source='const catalogue = '+read('../shop/basket/catalogue.json')+';\n'+['../shop/basket/delivery.mjs','../shop/basket/vat.mjs','./inventory.mjs','./notifications.mjs'].map(p=>read(p).replace(/^import .*\n/gm,'').replaceAll('export ','')).join('\n')+'\n'+read('./worker.js').replace(/^import .*\n/gm,'')+'\nexport {settleInventory};';
const {default:worker,settleInventory}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const sql=new DatabaseSync(':memory:');
sql.exec(read('./orders-schema.sql'));sql.exec(read('./inventory-schema.sql'));
const db={prepare(query){return{bind(...args){return{run:async()=>sql.prepare(query).run(...args),first:async()=>sql.prepare(query).get(...args),execute:()=>sql.prepare(query).run(...args)}}}},async batch(statements){sql.exec('BEGIN');try{const values=statements.map(s=>s.execute());sql.exec('COMMIT');return values;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const counts={bod:1,bod2:2,legends:1,legends2:1,'7moons':1,rabbito:1,cheese:1,kastles:1};
const secret='whsec_inventory_test_fake',env={CHECKOUT_ENABLED:'yes',RETAIL_INVENTORY_ENABLED:'yes',RETAIL_ORDERS_DB:db,RETAIL_STOCK_JSON:JSON.stringify({asOf:'2026-11-30',counts}),STRIPE_SECRET_KEY:'sk_test_dummy',STRIPE_WEBHOOK_SECRET:secret};
const sessions=new Map();let seq=0,fail=false;
globalThis.fetch=async(url,init)=>{
  if(url==='https://api.stripe.com/v1/checkout/sessions'){
    if(fail)throw new Error('ambiguous timeout');
    const params=init.body,metadata=Object.fromEntries([...params].filter(([k])=>k.startsWith('metadata[')).map(([k,v])=>[k.slice(9,-1),v]));
    assert.equal(init.headers['Idempotency-Key'],metadata.order_reference);
    assert.equal(metadata.inventory_mode,'sandbox_reservation_v1');
    const id='cs_test_'+String(++seq).padStart(30,'0');
    const items=JSON.parse(metadata.order_items);
    const session={id,object:'checkout.session',mode:'payment',livemode:false,metadata,client_reference_id:metadata.order_reference,currency:'gbp',status:'open',payment_status:'unpaid',amount_subtotal:items.reduce((n,[,qty,price])=>n+qty*price,0),amount_total:Number(metadata.order_total_gbp_pence),url:'https://checkout.stripe.com/c/pay/'+id};
    sessions.set(id,session);return Response.json(session);
  }
  const id=url.split('/').at(-1);return Response.json(sessions.get(id)||{},{status:sessions.has(id)?200:404});
};
const checkout=(items,settings=env)=>worker.fetch(new Request('https://test.example/checkout',{method:'POST',headers:{Origin:'https://www.gunpowderstudios.co.uk','Content-Type':'application/json'},body:JSON.stringify({items})}),settings);
const available=id=>sql.prepare('SELECT available FROM retail_inventory WHERE sku=?').get(id)?.available;
const state=ref=>sql.prepare('SELECT state FROM retail_reservations WHERE reference=?').get(ref)?.state;
async function webhook(session,type){
 const event={livemode:false,type,data:{object:{id:session.id,metadata:session.metadata}}};
 const body=JSON.stringify(event),t=Math.floor(Date.now()/1000),enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=Buffer.from(await crypto.subtle.sign('HMAC',key,enc.encode(t+'.'+body))).toString('hex');
 return worker.fetch(new Request('https://test.example/stripe-webhook',{method:'POST',headers:{'Stripe-Signature':'t='+t+',v1='+sig},body}),env);
}
const item=(id,quantity=1)=>({id,quantity});
const responses=await Promise.all([checkout([item('bod')]),checkout([item('bod')])]);
assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
assert.equal(available('bod'),0);
const one=sessions.get((await responses.find(r=>r.status===200).json()).sessionId);
assert.equal(state(one.metadata.order_reference),'reserved');
// Mixed basket failure must not deduct the other in-stock game.
assert.equal((await checkout([item('bod'),item('bod2')])).status,409);assert.equal(available('bod2'),2);
// An open session cannot release stock. A verified expired session returns stock only once.
assert.equal((await webhook(one,'checkout.session.expired')).status,503);assert.equal(available('bod'),0);
one.status='expired';
assert.equal((await webhook(one,'checkout.session.expired')).status,200);
assert.equal((await webhook(one,'checkout.session.expired')).status,200);
assert.equal(available('bod'),1);
const paid=sessions.get((await (await checkout([item('bod'),item('book-paper',20)])).json()).sessionId);
paid.status='complete';paid.payment_status='paid';paid.payment_intent='pi_test';
assert.equal((await webhook(paid,'checkout.session.completed')).status,200);
assert.equal((await webhook(paid,'checkout.session.completed')).status,200);
assert.equal(available('bod'),0);assert.equal(state(paid.metadata.order_reference),'paid');assert.equal(available('book-paper'),undefined);
assert.equal(sql.prepare('SELECT count(*) AS n FROM retail_orders').get().n,1);
// Paid inventory cannot be released, even with a forged contradictory fetched session.
await assert.rejects(()=>settleInventory(db,{...paid,status:'expired',payment_status:'unpaid'},'released'));
assert.equal(available('bod'),0);
// A fresh configuration snapshot must not reset existing balances.
assert.equal((await checkout([item('bod')],{...env,RETAIL_STOCK_JSON:JSON.stringify({asOf:'2026-12-30',counts:{...counts,bod:100}})})).status,409);
// Books alone remain unlimited, capped only per checkout.
assert.equal((await checkout([item('book-hard',20)])).status,200);
assert.equal((await checkout([item('book-hard',20)])).status,200);
// Ambiguous Stripe create leaves the reservation held, rather than overselling.
fail=true;
assert.equal((await checkout([item('rabbito')])).status,502);assert.equal(available('rabbito'),0);
assert.equal((await checkout([item('rabbito')])).status,409);
console.log('PASS: concurrent last copy, atomic mixed basket, verified expiration, replay, paid deduction, POD, snapshot persistence, ambiguous Stripe failure');
