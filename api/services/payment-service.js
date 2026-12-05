'use strict';
const crypto=require('node:crypto');
const Razorpay=require('razorpay');
const {getPool}=require('./database');
let client;
function getProvider() {
  if(!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) { const e=new Error('Payment provider is not configured.');e.statusCode=503;e.code='PAYMENTS_NOT_CONFIGURED';throw e; }
  if(!client) client=new Razorpay({key_id:process.env.RAZORPAY_KEY_ID,key_secret:process.env.RAZORPAY_KEY_SECRET});
  return client;
}
function safeEqual(a,b) { const x=Buffer.from(String(a||'')); const y=Buffer.from(String(b||'')); return x.length===y.length && crypto.timingSafeEqual(x,y); }
async function listServices() { const r=await getPool().query(`SELECT code,title,description,amount_paise AS "amountPaise",currency FROM service_catalog WHERE active=true ORDER BY title`); return r.rows; }
async function createOrder(userId,serviceCode,idempotencyKey) {
  const db=getPool();
  if(idempotencyKey) { const prior=await db.query(`SELECT p.provider_order_id,p.amount_paise,p.currency,p.status,s.title FROM payments p JOIN service_catalog s ON s.code=p.service_code WHERE p.user_id=$1 AND p.idempotency_key=$2 LIMIT 1`,[userId,idempotencyKey]); if(prior.rowCount) return {orderId:prior.rows[0].provider_order_id,amount:prior.rows[0].amount_paise,currency:prior.rows[0].currency,status:prior.rows[0].status,keyId:process.env.RAZORPAY_KEY_ID,serviceTitle:prior.rows[0].title}; }
  const found=await db.query(`SELECT code,title,amount_paise,currency FROM service_catalog WHERE code=$1 AND active=true`,[serviceCode]);
  if(!found.rowCount) throw Object.assign(new Error('This service is not currently available for payment.'),{statusCode:404});
  const item=found.rows[0]; const provider=getProvider();
  const order=await provider.orders.create({amount:item.amount_paise,currency:item.currency,receipt:`mo_${crypto.randomUUID().replace(/-/g,'').slice(0,24)}`,notes:{user_id:userId,service_code:item.code}});
  await db.query(`INSERT INTO payments(user_id,service_code,provider_order_id,amount_paise,currency,idempotency_key,status) VALUES($1,$2,$3,$4,$5,$6,'created')`,[userId,item.code,order.id,item.amount_paise,item.currency,idempotencyKey||null]);
  return {orderId:order.id,amount:item.amount_paise,currency:item.currency,status:'created',keyId:process.env.RAZORPAY_KEY_ID,serviceTitle:item.title};
}
async function verifyCheckout({userId,orderId,paymentId,signature}) {
  if (![orderId,paymentId,signature].every(value => typeof value === 'string' && value.length > 0 && value.length <= 200)) {
    throw Object.assign(new Error('Payment verification details are invalid.'), { statusCode: 400 });
  }
  const provider = getProvider();
  const expected=crypto.createHmac('sha256',process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
  if(!safeEqual(expected,signature)) throw Object.assign(new Error('Payment signature verification failed.'),{statusCode:400});
  const pending = await getPool().query(`SELECT id,amount_paise,currency FROM payments WHERE provider_order_id=$1 AND user_id=$2 LIMIT 1`, [orderId,userId]);
  if (!pending.rowCount) throw Object.assign(new Error('Payment order was not found for this account.'), { statusCode: 404 });
  // Verify the provider-side payment resource as well as the browser signature.
  const providerPayment = await provider.payments.fetch(paymentId);
  if (providerPayment.order_id !== orderId || Number(providerPayment.amount) !== Number(pending.rows[0].amount_paise) || providerPayment.currency !== pending.rows[0].currency || providerPayment.status !== 'captured') {
    throw Object.assign(new Error('The payment has not been captured for the expected order and amount.'), { statusCode: 409, code: 'PAYMENT_NOT_CAPTURED' });
  }
  const client=await getPool().connect();
  try {
    await client.query('BEGIN');
    const result=await client.query(`UPDATE payments SET provider_payment_id=$1,status='paid',paid_at=COALESCE(paid_at,now()),updated_at=now() WHERE provider_order_id=$2 AND user_id=$3 AND amount_paise=$4 AND currency=$5 AND status IN ('created','authorized','paid') RETURNING id,user_id,service_code,status,amount_paise AS "amountPaise",currency`,[paymentId,orderId,userId,pending.rows[0].amount_paise,pending.rows[0].currency]);
    if(!result.rowCount) throw Object.assign(new Error('Payment order could not be confirmed.'),{statusCode:409});
    const p=result.rows[0];
    await client.query(`INSERT INTO service_entitlements(user_id,payment_id,service_code) VALUES($1,$2,$3) ON CONFLICT(payment_id) DO NOTHING`,[p.user_id,p.id,p.service_code]);
    await client.query('COMMIT');
    return {id:p.id,status:p.status,amountPaise:p.amountPaise,currency:p.currency};
  } catch(error) { await client.query('ROLLBACK').catch(()=>{}); throw error; }
  finally { client.release(); }
}
async function processWebhook(rawBody,signature,eventId) {
  if(!process.env.RAZORPAY_WEBHOOK_SECRET) throw Object.assign(new Error('Webhook verification is not configured.'),{statusCode:503});
  const expected=crypto.createHmac('sha256',process.env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
  if(!safeEqual(expected,signature)) throw Object.assign(new Error('Invalid webhook signature.'),{statusCode:400});
  const payload=JSON.parse(rawBody.toString('utf8')); const eventType=String(payload.event||'unknown');
  const db=getPool(); const client=await db.connect();
  try {
    await client.query('BEGIN');
    const inserted=await client.query(`INSERT INTO payment_webhook_events(provider_event_id,event_type,payload) VALUES($1,$2,$3::jsonb) ON CONFLICT(provider_event_id) DO NOTHING RETURNING id`,[eventId||crypto.createHash('sha256').update(rawBody).digest('hex'),eventType,JSON.stringify(payload)]);
    if(!inserted.rowCount) { await client.query('COMMIT'); return {duplicate:true}; }
    const payment=payload.payload&&payload.payload.payment&&payload.payload.payment.entity;
    const order=payload.payload&&payload.payload.order&&payload.payload.order.entity;
    const orderId=(payment&&payment.order_id)||(order&&order.id);
    if(orderId && ['payment.captured','order.paid'].includes(eventType)) {
      const stored = await client.query(`SELECT id,user_id,service_code,amount_paise,currency FROM payments WHERE provider_order_id=$1 FOR UPDATE`, [orderId]);
      if (stored.rowCount) {
        const providerAmount = payment && payment.amount != null ? payment.amount : (order && (order.amount_paid != null ? order.amount_paid : order.amount));
        const providerCurrency = (payment && payment.currency) || (order && order.currency);
        if (providerAmount != null && Number(providerAmount) !== Number(stored.rows[0].amount_paise)) {
          throw Object.assign(new Error('Webhook payment amount does not match the order.'), { statusCode: 400, code: 'WEBHOOK_AMOUNT_MISMATCH' });
        }
        if (providerCurrency && providerCurrency !== stored.rows[0].currency) {
          throw Object.assign(new Error('Webhook payment currency does not match the order.'), { statusCode: 400, code: 'WEBHOOK_CURRENCY_MISMATCH' });
        }
        const paid=await client.query(`UPDATE payments SET status='paid',provider_payment_id=COALESCE($2,provider_payment_id),paid_at=COALESCE(paid_at,now()),updated_at=now() WHERE id=$1 AND amount_paise=$3 AND currency=$4 RETURNING id,user_id,service_code`,[stored.rows[0].id,payment&&payment.id||null,stored.rows[0].amount_paise,stored.rows[0].currency]);
        if(paid.rowCount) await client.query(`INSERT INTO service_entitlements(user_id,payment_id,service_code) VALUES($1,$2,$3) ON CONFLICT(payment_id) DO NOTHING`,[paid.rows[0].user_id,paid.rows[0].id,paid.rows[0].service_code]);
      }
    }
    else if(orderId && eventType==='payment.failed') await client.query(`UPDATE payments SET status='failed',provider_payment_id=COALESCE($2,provider_payment_id),updated_at=now() WHERE provider_order_id=$1 AND status<>'paid'`,[orderId,payment&&payment.id||null]);
    await client.query(`UPDATE payment_webhook_events SET processed_at=now() WHERE id=$1`,[inserted.rows[0].id]);
    await client.query('COMMIT'); return {duplicate:false};
  } catch(e) { await client.query('ROLLBACK').catch(()=>{}); throw e; } finally {client.release();}
}
async function paymentHistory(userId) { const r=await getPool().query(`SELECT p.id,p.service_code AS \"serviceCode\",s.title AS \"serviceTitle\",p.amount_paise AS \"amountPaise\",p.currency,p.status,p.created_at AS \"createdAt\",p.paid_at AS \"paidAt\" FROM payments p JOIN service_catalog s ON s.code=p.service_code WHERE p.user_id=$1 ORDER BY p.created_at DESC LIMIT 100`,[userId]); return r.rows; }
module.exports={listServices,createOrder,verifyCheckout,processWebhook,paymentHistory};
