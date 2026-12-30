// Stripe webhook and private test order ledger. Never handles live payments.
import {inventoryMarker,settleInventory} from "./inventory.mjs";
const MAX_WEBHOOK_BYTES=256000;
// Brevo retains idempotency keys for 15 minutes; leave time for network latency.
const EMAIL_RETRY_WINDOW=14*60*1000;
const sessionPattern=/^cs_test_[A-Za-z0-9]{20,200}$/;
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const gbp=p=>'£'+(p/100).toFixed(2);

export async function verifyStripeSignature(raw,header,secret,now=Date.now()){
  if(typeof header!=='string'||header.length>4096||typeof secret!=='string'||!secret.startsWith('whsec_'))return false;
  const fields=header.split(',').map(x=>x.trim().split('='));
  const ts=fields.filter(([k])=>k==='t');if(ts.length!==1||!/^\d{1,12}$/.test(ts[0][1]||''))return false;
  const time=Number(ts[0][1]);if(Math.abs(now/1000-time)>300)return false;
  const signatures=fields.filter(([k,v])=>k==='v1'&&/^[a-fA-F0-9]{64}$/.test(v||'')).slice(0,8);
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const signed=encoder.encode(ts[0][1]+'.'+raw);
  for(const [,hex] of signatures){
    const bytes=Uint8Array.from(hex.match(/../g),part=>parseInt(part,16));
    if(await crypto.subtle.verify('HMAC',key,bytes,signed))return true;
  }
  return false;
}
async function readWebhook(request){
  if(Number(request.headers.get('Content-Length'))>MAX_WEBHOOK_BYTES)throw new Error('Large request');
  const reader=request.body?.getReader();if(!reader)throw new Error('No body');
  const chunks=[];let length=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>MAX_WEBHOOK_BYTES){await reader.cancel();throw new Error('Large request');}chunks.push(value);}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(length);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
}
export function orderEmail(order,kind,sessionId){
  const lines=order.items.map(i=>i.quantity+' × '+i.name+' — '+gbp(i.price*i.quantity));
  const summary=['Order reference: '+order.reference,'',...lines,'','Items: '+gbp(order.subtotal),'UK delivery: '+gbp(order.shipping),'Total: '+gbp(order.total),'Of which VAT (included): '+gbp(order.vat)];
  if(kind==='customer')return{subject:'[TEST] Gunpowder Studios order '+order.reference,text:['Thank you for your test order!','Stripe has confirmed the test payment. No real money has been taken and no games will be dispatched.','',...summary,'','This is a sandbox confirmation, not a VAT invoice.','Gunpowder Studios Ltd'].join('\n')};
  if(kind==='staff')return{subject:'[TEST] New Gunpowder Studios retail order '+order.reference,text:['A retail sandbox payment has been verified. Do not dispatch or change real stock.','',...summary,'','View securely in Stripe test mode:','https://dashboard.stripe.com/test/payments','','Search Stripe for the order reference above. Customer and delivery details remain in Stripe.'].join('\n')};
  throw new Error('Unknown email');
}
async function recordPaidOrder(db,session,order){
  await db.prepare('INSERT INTO retail_orders (session_id,order_reference,payment_intent,order_json,recorded_at) VALUES (?,?,?,?,?) ON CONFLICT(session_id) DO NOTHING').bind(session.id,order.reference,typeof session.payment_intent==='string'?session.payment_intent:null,JSON.stringify(order),Date.now()).run();
  const saved=await db.prepare('SELECT order_reference,order_json FROM retail_orders WHERE session_id=?').bind(session.id).first();
  if(!saved||saved.order_reference!==order.reference)throw new Error('Order conflict');
  return JSON.parse(saved.order_json);
}
async function brevoIdempotencyKey(sessionId,kind){
  // Stable, random-looking UUID per message (not regenerated on retries).
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('gs-retail-brevo-test/'+sessionId+'/'+kind))).slice(0,16);
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
async function deliverEmail(env,db,order,kind,sessionId){
  const at=Date.now();
  await db.prepare('INSERT INTO retail_email_delivery (session_id,kind,first_attempt_at) VALUES (?,?,?) ON CONFLICT(session_id,kind) DO NOTHING').bind(sessionId,kind,at).run();
  const row=await db.prepare('SELECT first_attempt_at,provider_id FROM retail_email_delivery WHERE session_id=? AND kind=?').bind(sessionId,kind).first();
  if(!row)throw new Error('Missing delivery record');
  if(row.provider_id)return;
  // Don't resend once Brevo's 15-minute deduplication window is close to expiry.
  if(at-Number(row.first_attempt_at)>EMAIL_RETRY_WINDOW)throw new Error('Manual delivery reconciliation required');
  // Deliberately redirect BOTH sandbox messages to the confirmed staff test inbox.
  const email=orderEmail(order,kind,sessionId);
  const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':env.BREVO_API_KEY,'Accept':'application/json','Content-Type':'application/json'},body:JSON.stringify({sender:{email:env.ORDER_EMAIL_FROM,name:'Gunpowder Studios'},to:[{email:env.ORDER_EMAIL_TO}],subject:email.subject,textContent:email.text,headers:{idempotencyKey:await brevoIdempotencyKey(sessionId,kind)},tags:['retail-sandbox',kind]}),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new Error('Email provider error');
  const payload=await r.json();if(typeof payload.messageId!=='string'||!payload.messageId)throw new Error('Email provider response unavailable');
  await db.prepare('UPDATE retail_email_delivery SET provider_id=?,accepted_at=? WHERE session_id=? AND kind=?').bind(payload.messageId,Date.now(),sessionId,kind).run();
}

export async function handleStripeWebhook(request,env,verifiedOrder){
  if(request.method!=='POST')return reply({error:'Not found'},404);
  if(env.CHECKOUT_ENABLED!=='yes'||!(/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY||''))||!env.STRIPE_WEBHOOK_SECRET||!env.RETAIL_ORDERS_DB)return reply({error:'Sandbox webhook not configured'},503);
  let raw,event;try{
    raw=await readWebhook(request);
    if(!await verifyStripeSignature(raw,request.headers.get('Stripe-Signature'),env.STRIPE_WEBHOOK_SECRET))return reply({error:'Invalid signature'},400);
    event=JSON.parse(raw);
  }catch{return reply({error:'Invalid webhook'},400);}
  if(event.livemode!==false||!['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.expired'].includes(event.type))return reply({ignored:true});
  const object=event.data?.object;
  if(object?.metadata?.order_channel!=='gunpowder_retail_test_v1'||!sessionPattern.test(object.id||''))return reply({ignored:true});
  try{
    const res=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(object.id),{headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY},signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw new Error('Stripe session unavailable');
    const session=await res.json();if(session.id!==object.id)throw new Error('Stripe session mismatch');
    const reserved=session.metadata?.inventory_mode===inventoryMarker;
    if(event.type==='checkout.session.expired'){
      if(!reserved)return reply({ignored:true});
      await settleInventory(env.RETAIL_ORDERS_DB,session,'released');
      return reply({released:true});
    }
    const order=verifiedOrder(session);
    if(order.status!=='paid')return reply({ignored:true});
    if(reserved)await settleInventory(env.RETAIL_ORDERS_DB,session,'paid');
    const saved=await recordPaidOrder(env.RETAIL_ORDERS_DB,session,order);
    // Disabled by default; recorded orders can be replayed from Stripe after setup.
    if(env.ORDER_EMAILS_ENABLED!=='yes')return reply({recorded:true,emails:'disabled'});
    if(!env.BREVO_API_KEY||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.ORDER_EMAIL_FROM||'')||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.ORDER_EMAIL_TO||''))return reply({error:'Email settings incomplete'},503);
    await Promise.all(['customer','staff'].map(kind=>deliverEmail(env,env.RETAIL_ORDERS_DB,saved,kind,session.id)));
    return reply({recorded:true,emails:'accepted'});
  }catch{return reply({error:'Order processing must be retried or reviewed'},503);}
}

