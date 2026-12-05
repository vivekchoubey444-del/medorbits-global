'use strict';
const express=require('express');
const router=express.Router();
const auth=require('../services/auth-service');
const {authLimiter}=require('../middlerware/rate-limit');
const {requireSession}=require('../middlerware/session-auth');
function safeError(res,error) { const status=Number(error.statusCode)||500; return res.status(status).json({success:false,error:{code:error.code||'AUTH_REQUEST_FAILED',message:status<500?error.message:'The authentication service is temporarily unavailable.'}}); }
router.post('/register',authLimiter,async(req,res)=>{try{const result=await auth.register(req.body||{});res.set('Cache-Control','no-store');return res.status(201).json({success:true,message:'Your account has been created. Check your email to verify it.',requiresEmailVerification:true, ...(result.verificationUrl?{verificationUrl:result.verificationUrl}:{}),redirectUrl:'/account/verify-email.html'});}catch(e){return safeError(res,e);}});
router.post('/resend-verification',authLimiter,async(req,res)=>{try{const result=await auth.resendVerification(req.body&&req.body.email);return res.set('Cache-Control','no-store').json({success:true,message:'If the account needs verification, instructions will be sent to its registered email address.',...(typeof result==='string'?{verificationUrl:result}:{})});}catch(e){return safeError(res,e);}});
router.post('/verify-email',authLimiter,async(req,res)=>{try{await auth.verifyEmail(req.body&&req.body.token);return res.set('Cache-Control','no-store').json({success:true,message:'Your email address is verified. You can now sign in.'});}catch(e){return safeError(res,e);}});
router.post('/forgot-password',authLimiter,async(req,res)=>{try{const result=await auth.requestPasswordReset(req.body&&req.body.email);res.set('Cache-Control','no-store');return res.json({success:true,message:'If an account matches that email address, password-reset instructions will be sent.',...(result.resetUrl?{resetUrl:result.resetUrl}:{})});}catch(e){return safeError(res,e);}});
router.post('/reset-password',authLimiter,async(req,res)=>{try{await auth.resetPassword(req.body||{});return res.set('Cache-Control','no-store').json({success:true,message:'Your password has been reset. You can now sign in.'});}catch(e){return safeError(res,e);}});
router.post('/login',authLimiter,async(req,res)=>{try{const result=await auth.login(req.body||{});res.cookie(auth.SESSION_COOKIE,result.token,auth.cookieOptions(result.expiresInDays*86400000));return res.set('Cache-Control','no-store').json({success:true,message:'Signed in successfully.',redirect:'/account/dashboard.html',user:result.user});}catch(e){return safeError(res,e);}});
router.get('/me',requireSession,(req,res)=>res.set('Cache-Control','no-store').json({success:true,user:req.user}));
router.post('/logout',async(req,res)=>{try{const token=auth.parseCookies(req.headers.cookie||'')[auth.SESSION_COOKIE];await auth.revokeSession(token);res.clearCookie(auth.SESSION_COOKIE,{...auth.cookieOptions(0),expires:new Date(0)});return res.set('Cache-Control','no-store').json({success:true,message:'Signed out.'});}catch(e){return safeError(res,e);}});
module.exports=router;
