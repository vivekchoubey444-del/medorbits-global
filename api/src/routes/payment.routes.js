'use strict';
const express=require('express');
const router=express.Router();
const payments=require('../services/payment-service');
const {requireSession}=require('../middlerware/session-auth');
const {sensitiveLimiter}=require('../middlerware/rate-limit');
function errorResponse(res,e) { const status=Number(e.statusCode)||500; return res.status(status).json({success:false,error:{code:e.code||'PAYMENT_REQUEST_FAILED',message:status<500?e.message:'The payment service is temporarily unavailable.'}}); }
router.get('/history',requireSession,async(req,res)=>{try{return res.set('Cache-Control','no-store').json({success:true,payments:await payments.paymentHistory(req.user.id)});}catch(e){return errorResponse(res,e);}});
router.get('/services',async(_req,res)=>{try{return res.set('Cache-Control','no-store').json({success:true,services:await payments.listServices()});}catch(e){return errorResponse(res,e);}});
router.post('/orders',requireSession,sensitiveLimiter,async(req,res)=>{try{const code=String(req.body&&req.body.serviceCode||'');const idem=String(req.get('Idempotency-Key')||'').slice(0,128);if(!/^[a-z0-9_-]{2,80}$/i.test(code)) return res.status(422).json({success:false,error:{code:'INVALID_SERVICE',message:'Select a valid service.'}});const order=await payments.createOrder(req.user.id,code,idem||null);return res.status(201).set('Cache-Control','no-store').json({success:true,order});}catch(e){return errorResponse(res,e);}});
router.post('/verify',requireSession,sensitiveLimiter,async(req,res)=>{try{const body=req.body||{};const result=await payments.verifyCheckout({userId:req.user.id,orderId:body.razorpay_order_id,paymentId:body.razorpay_payment_id,signature:body.razorpay_signature});return res.set('Cache-Control','no-store').json({success:true,payment:result});}catch(e){return errorResponse(res,e);}});
router.post('/webhook',express.raw({type:'application/json',limit:'1mb'}),async(req,res)=>{try{if(!Buffer.isBuffer(req.body)) return res.status(400).json({success:false});const result=await payments.processWebhook(req.body,req.get('x-razorpay-signature'),req.get('x-razorpay-event-id'));return res.status(200).json({success:true,...result});}catch(e){return res.status(Number(e.statusCode)||500).json({success:false,error:{code:e.code||'WEBHOOK_FAILED',message:Number(e.statusCode)<500?e.message:'Webhook processing failed.'}});}});
module.exports=router;
