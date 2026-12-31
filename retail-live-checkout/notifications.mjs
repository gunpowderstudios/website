import {RETAIL_TERMS_VERSION,RETAIL_TERMS_TEXT} from '../shop/retail/terms.mjs';
// Live-only webhook and private order ledger. Independent from the sandbox.
const MAX_WEBHOOK_BYTES=256000;
// Brevo retains idempotency keys for 15 minutes; leave time for network latency.
const EMAIL_RETRY_WINDOW=14*60*1000;
const sessionPattern=/^cs_live_[A-Za-z0-9]{20,200}$/;
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export const validEmail=email=>typeof email==='string'&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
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
  if(kind==='customer')return{subject:'Gunpowder Studios order '+order.reference,text:['Thank you for your order!','Your payment has been confirmed. We will prepare your order for dispatch.','',...summary,'','This is your order confirmation, not a VAT invoice. For help, contact info@gunpowderstudios.co.uk.','Gunpowder Studios Ltd',...(order.termsVersion===RETAIL_TERMS_VERSION?['','Your retail sales terms and cancellation information:',RETAIL_TERMS_TEXT]:[])].join('\n')};
  if(kind==='staff')return{subject:'New Gunpowder Studios retail order '+order.reference,text:['A retail payment has been verified. Check the delivery address in Stripe, arrange dispatch and update stock manually.','',...summary,'','View securely in Stripe:','https://dashboard.stripe.com/payments','','Search Stripe for the order reference above. Customer and delivery details remain in Stripe.'].join('\n')};
  throw new Error('Unknown email');
}
async function recordPaidOrder(db,session,order){
  await db.prepare('INSERT INTO live_retail_orders (session_id,order_reference,payment_intent,order_json,recorded_at) VALUES (?,?,?,?,?) ON CONFLICT(session_id) DO NOTHING').bind(session.id,order.reference,typeof session.payment_intent==='string'?session.payment_intent:null,JSON.stringify(order),Date.now()).run();
  const saved=await db.prepare('SELECT order_reference,order_json FROM live_retail_orders WHERE session_id=?').bind(session.id).first();
  if(!saved||saved.order_reference!==order.reference)throw new Error('Order conflict');
  return JSON.parse(saved.order_json);
}
async function brevoIdempotencyKey(sessionId,kind){
  // Stable, random-looking UUID per message (not regenerated on retries).
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('gs-retail-brevo-live/'+sessionId+'/'+kind))).slice(0,16);
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
async function deliverEmail(env,db,order,kind,sessionId,customerEmail){
  const at=Date.now();
  await db.prepare('INSERT INTO live_retail_email_delivery (session_id,kind,first_attempt_at) VALUES (?,?,?) ON CONFLICT(session_id,kind) DO NOTHING').bind(sessionId,kind,at).run();
  const row=await db.prepare('SELECT first_attempt_at,provider_id FROM live_retail_email_delivery WHERE session_id=? AND kind=?').bind(sessionId,kind).first();
  if(!row)throw new Error('Missing delivery record');
  if(row.provider_id)return;
  // Don't resend once Brevo's 15-minute deduplication window is close to expiry.
  if(at-Number(row.first_attempt_at)>EMAIL_RETRY_WINDOW)throw new Error('Manual delivery reconciliation required');
  // The buyer address comes only from the retrieved, paid Stripe session; staff is fixed.
  const recipient=kind==='customer'?customerEmail:env.ORDER_EMAIL_TO;
  if(!validEmail(recipient))throw new Error('Missing recipient');
  const email=orderEmail(order,kind,sessionId);
  const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':env.BREVO_API_KEY,'Accept':'application/json','Content-Type':'application/json'},body:JSON.stringify({sender:{email:env.ORDER_EMAIL_FROM,name:'Gunpowder Studios'},to:[{email:recipient}],subject:email.subject,textContent:email.text,headers:{idempotencyKey:await brevoIdempotencyKey(sessionId,kind)},tags:['retail-live',kind]}),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new Error('Email provider error');
  const payload=await r.json();if(typeof payload.messageId!=='string'||!payload.messageId)throw new Error('Email provider response unavailable');
  await db.prepare('UPDATE live_retail_email_delivery SET provider_id=?,accepted_at=? WHERE session_id=? AND kind=?').bind(payload.messageId,Date.now(),sessionId,kind).run();
}

export async function handleStripeWebhook(request,env,verifiedOrder){
  if(request.method!=='POST')return reply({error:'Not found'},404);
  if(!(/^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY||''))||!env.STRIPE_WEBHOOK_SECRET||!env.LIVE_RETAIL_ORDERS_DB)return reply({error:'Live webhook not configured'},503);
  let raw,event;try{
    raw=await readWebhook(request);
    if(!await verifyStripeSignature(raw,request.headers.get('Stripe-Signature'),env.STRIPE_WEBHOOK_SECRET))return reply({error:'Invalid signature'},400);
    event=JSON.parse(raw);
  }catch{return reply({error:'Invalid webhook'},400);}
  if(event.livemode!==true||!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type))return reply({ignored:true});
  const object=event.data?.object;
  if(object?.metadata?.order_channel!=='gunpowder_retail_live_v1'||!sessionPattern.test(object.id||''))return reply({ignored:true});
  try{
    const res=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(object.id),{headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY},signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw new Error('Stripe session unavailable');
    const session=await res.json();if(session.id!==object.id)throw new Error('Stripe session mismatch');
    const order=verifiedOrder(session);
    if(order.status!=='paid')return reply({ignored:true});
    const saved=await recordPaidOrder(env.LIVE_RETAIL_ORDERS_DB,session,order);
    // Disabled by default; recorded orders can be replayed from Stripe after setup.
    if(env.ORDER_EMAILS_ENABLED!=='yes')return reply({recorded:true,emails:'disabled'},503);
    if(!env.BREVO_API_KEY||!validEmail(env.ORDER_EMAIL_FROM)||!validEmail(env.ORDER_EMAIL_TO))return reply({error:'Email settings incomplete'},503);
    const customerEmail=session.customer_details?.email;
    const deliveries=await Promise.allSettled(['customer','staff'].map(kind=>deliverEmail(env,env.LIVE_RETAIL_ORDERS_DB,saved,kind,session.id,customerEmail)));
    if(deliveries.some(d=>d.status==='rejected'))throw new Error('Email delivery incomplete');
    return reply({recorded:true,emails:'accepted'});
  }catch{return reply({error:'Order processing must be retried or reviewed'},503);}
}

