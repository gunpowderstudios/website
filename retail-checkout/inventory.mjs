// Opt-in sandbox stock reservations. Never use this store with live Stripe credentials.
export const inventoryMarker='sandbox_reservation_v1';
export const inventoryEnabled=env=>env.RETAIL_INVENTORY_ENABLED==='yes';
export async function reserveInventory(db,stock,params,now=Date.now()){
  const ref=params.get('metadata[order_reference]'),items=params.get('metadata[order_items]');
  // Stripe accepts an expiration 30 minutes to 24 hours after creation. Leave a small margin.
  const expires=Math.floor(now/1000)+32*60;
  params.set('expires_at',String(expires));
  params.set('metadata[inventory_mode]',inventoryMarker);
  params.set('payment_intent_data[metadata][inventory_mode]',inventoryMarker);
  // Insert only missing SKUs, so configuration redeploys never overwrite decremented stock.
  const seed=Object.entries(stock).filter(([id])=>!['book-paper','book-hard'].includes(id))
    .map(([id,n])=>db.prepare('INSERT INTO retail_inventory(sku,available) VALUES (?,?) ON CONFLICT(sku) DO NOTHING').bind(id,n));
  await db.batch([...seed,db.prepare('INSERT INTO retail_reservations(reference,items_json,created_at,expires_at) VALUES (?,?,?,?)').bind(ref,items,now,expires)]);
  return ref;
}
export async function attachSession(db,reference,sessionId){
  await db.prepare('UPDATE retail_reservations SET session_id=? WHERE reference=? AND (session_id IS NULL OR session_id=?)').bind(sessionId,reference,sessionId).run();
  const row=await db.prepare('SELECT session_id FROM retail_reservations WHERE reference=?').bind(reference).first();
  if(row?.session_id!==sessionId)throw new Error('Reservation session mismatch');
}
export async function settleInventory(db,session,state){
  if(!['paid','released'].includes(state))throw new Error('Invalid reservation state');
  const m=session.metadata||{};
  if(session.object!=='checkout.session'||session.livemode!==false||session.mode!=='payment'||
     m.order_channel!=='gunpowder_retail_test_v1'||m.inventory_mode!==inventoryMarker||
     m.order_reference!==session.client_reference_id||!/^GS-T-[A-F0-9]{20}$/.test(m.order_reference||'')||
     !/^cs_test_[A-Za-z0-9]{20,200}$/.test(session.id||''))throw new Error('Invalid reservation session');
  if(state==='paid'&&(session.status!=='complete'||session.payment_status!=='paid'))throw new Error('Unpaid session');
  if(state==='released'&&(session.status!=='expired'||session.payment_status!=='unpaid'))throw new Error('Session not expired');
  const row=await db.prepare('SELECT items_json,session_id,state FROM retail_reservations WHERE reference=?').bind(m.order_reference).first();
  if(!row||row.items_json!==m.order_items||(row.session_id&&row.session_id!==session.id))throw new Error('Reservation mismatch');
  // Conditional atomic transition; a duplicate event is a no-op. Never release paid inventory.
  await db.prepare("UPDATE retail_reservations SET session_id=?,state=? WHERE reference=? AND state='reserved' AND (session_id IS NULL OR session_id=?)").bind(session.id,state,m.order_reference,session.id).run();
  const saved=await db.prepare('SELECT session_id,state FROM retail_reservations WHERE reference=?').bind(m.order_reference).first();
  if(saved?.state!==state||saved.session_id!==session.id)throw new Error('Conflicting reservation state');
}
