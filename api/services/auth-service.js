'use strict';
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { getPool } = require('./database');
const { sendVerificationEmail, sendPasswordResetEmail } = require('./email-service');
const SESSION_COOKIE = 'medorbits_session';
const SESSION_DAYS = 7;
function sha256(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
function randomToken() { return crypto.randomBytes(32).toString('base64url'); }
function normalizeEmail(value) { return String(value || '').trim().toLowerCase(); }
function validateRegistration(body) {
  const name=String(body.name || '').trim(); const email=normalizeEmail(body.email); const password=String(body.password || '');
  const phone=String(body.phone || '').trim() || null;
  const accountType=String(body.accountType || 'student').toLowerCase();
  const allowed=new Set(['student','applicant','parent','candidate','employer']);
  if (name.length<2 || name.length>150) throw Object.assign(new Error('Enter a valid full name.'),{statusCode:422});
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254) throw Object.assign(new Error('Enter a valid email address.'),{statusCode:422});
  if (password.length<12 || password.length>128) throw Object.assign(new Error('Password must contain 12 to 128 characters.'),{statusCode:422});
  if (!allowed.has(accountType)) throw Object.assign(new Error('Choose a valid account type.'),{statusCode:422});
  if (body.confirmPassword !== undefined && body.confirmPassword !== password) throw Object.assign(new Error('Passwords do not match.'),{statusCode:422});
  if (body.termsAccepted !== true) throw Object.assign(new Error('You must accept the terms to register.'),{statusCode:422});
  return {name,email,password,phone,accountType,marketingConsent:body.marketingConsent===true};
}
async function register(body) {
  const input=validateRegistration(body); const db=getPool();
  const passwordHash=await bcrypt.hash(input.password,12); const rawToken=randomToken(); const tokenHash=sha256(rawToken);
  const role=input.accountType==='employer'?'employer':input.accountType==='candidate'?'candidate':input.accountType==='applicant'?'applicant':input.accountType==='parent'?'parent':'student';
  const client=await db.connect(); let user;
  try {
    await client.query('BEGIN');
    const inserted=await client.query(
      `INSERT INTO users(name,email,phone,account_type,role,password_hash,status,marketing_consent)
       VALUES($1,$2,$3,$4,$5,$6,'pending_verification',$7)
       RETURNING id,name,email,account_type,status`,
      [input.name,input.email,input.phone,input.accountType,role,passwordHash,input.marketingConsent]
    );
    user=inserted.rows[0];
    await client.query(`INSERT INTO email_verification_tokens(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '30 minutes')`,[user.id,tokenHash]);
    await client.query('COMMIT');
  } catch(error) { await client.query('ROLLBACK').catch(()=>{}); if(error.code==='23505') throw Object.assign(new Error('An account already exists for this email address.'),{statusCode:409}); throw error; }
  finally { client.release(); }
  const base=(process.env.FRONTEND_URL || process.env.APP_URL || 'http://localhost:3000').replace(/\/$/,'');
  const verificationUrl=`${base}/account/verify-email.html?token=${encodeURIComponent(rawToken)}`;
  try { await sendVerificationEmail({to:user.email,name:user.name,verificationUrl}); }
  catch(error) {
    if(process.env.NODE_ENV==='production') throw Object.assign(new Error('Account created, but verification email delivery is temporarily unavailable. Request a new verification email later.'),{statusCode:503,code:'EMAIL_DELIVERY_UNAVAILABLE'});
    return {user,requiresEmailVerification:true,verificationUrl:process.env.NODE_ENV==='development'?verificationUrl:undefined};
  }
  return {user,requiresEmailVerification:true};
}

async function resendVerification(email) {
  const normalized=normalizeEmail(email); const db=getPool();
  const found=await db.query(`SELECT id,name,email,status,email_verified_at FROM users WHERE lower(email)=lower($1) LIMIT 1`,[normalized]);
  // Keep response shape generic at the route to avoid account enumeration.
  if(!found.rowCount || found.rows[0].email_verified_at || found.rows[0].status!=='pending_verification') return false;
  const user=found.rows[0]; const token=randomToken();
  await db.query(`UPDATE email_verification_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL`,[user.id]);
  await db.query(`INSERT INTO email_verification_tokens(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '30 minutes')`,[user.id,sha256(token)]);
  const base=(process.env.FRONTEND_URL || process.env.APP_URL || 'http://localhost:3000').replace(/\/$/,'');
  const verificationUrl=`${base}/account/verify-email.html?token=${encodeURIComponent(token)}`;
  try { await sendVerificationEmail({to:user.email,name:user.name,verificationUrl}); }
  catch(error) { if(process.env.NODE_ENV==='production') throw Object.assign(new Error('Verification email delivery is temporarily unavailable.'),{statusCode:503,code:'EMAIL_DELIVERY_UNAVAILABLE'}); return process.env.NODE_ENV==='development'?verificationUrl:false; }
  return true;
}

async function verifyEmail(rawToken) {
  if(typeof rawToken!=='string' || rawToken.length<32 || rawToken.length>128) throw Object.assign(new Error('Verification link is invalid or expired.'),{statusCode:400});
  const db=getPool(); const client=await db.connect();
  try {
    await client.query('BEGIN');
    const found=await client.query(`SELECT id,user_id FROM email_verification_tokens WHERE token_hash=$1 AND consumed_at IS NULL AND expires_at>now() FOR UPDATE`,[sha256(rawToken)]);
    if(!found.rowCount) throw Object.assign(new Error('Verification link is invalid or expired.'),{statusCode:400});
    await client.query(`UPDATE email_verification_tokens SET consumed_at=now() WHERE id=$1`,[found.rows[0].id]);
    await client.query(`UPDATE users SET status='active',email_verified_at=now(),updated_at=now() WHERE id=$1`,[found.rows[0].user_id]);
    await client.query('COMMIT'); return true;
  } catch(error) { await client.query('ROLLBACK').catch(()=>{}); throw error; }
  finally { client.release(); }
}
async function login({email,password,rememberMe}) {
  const normalized=normalizeEmail(email); const db=getPool();
  const result=await db.query(`SELECT id,name,email,role,account_type,status,email_verified_at,password_hash FROM users WHERE lower(email)=lower($1) LIMIT 1`,[normalized]);
  const user=result.rows[0];
  const valid=user ? await bcrypt.compare(String(password||''),user.password_hash) : await bcrypt.compare(String(password||''),'$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy');
  if(!user || !valid) throw Object.assign(new Error('Email or password is incorrect.'),{statusCode:401});
  if(user.status!=='active' || !user.email_verified_at) throw Object.assign(new Error('Please verify your email address before signing in.'),{statusCode:403,code:'EMAIL_VERIFICATION_REQUIRED'});
  const token=randomToken(); const days=rememberMe?30:SESSION_DAYS;
  await db.query(`INSERT INTO user_sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+($3 || ' days')::interval)`,[user.id,sha256(token),String(days)]);
  await db.query('UPDATE users SET last_login_at=now(),updated_at=now() WHERE id=$1',[user.id]);
  return {token,expiresInDays:days,user:{id:user.id,name:user.name,email:user.email,role:user.role,accountType:user.account_type}};
}

async function requestPasswordReset(email) {
  const normalized = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) || normalized.length > 254) return { accepted: true };
  const db = getPool();
  const found = await db.query(`SELECT id,name,email FROM users WHERE lower(email)=lower($1) AND status='active' AND email_verified_at IS NOT NULL LIMIT 1`, [normalized]);
  if (!found.rowCount) return { accepted: true };
  const user = found.rows[0];
  const rawToken = randomToken();
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(`UPDATE password_reset_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL`, [user.id]);
    await client.query(`INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '20 minutes')`, [user.id, sha256(rawToken)]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  const base = (process.env.FRONTEND_URL || process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  const resetUrl = `${base}/account/reset-password.html?token=${encodeURIComponent(rawToken)}`;
  try {
    await sendPasswordResetEmail({ to: user.email, name: user.name, resetUrl });
  } catch (error) {
    // Do not disclose account existence or reset tokens. Log only a fixed event.
    console.error(JSON.stringify({ level: 'error', event: 'password_reset_email_failed' }));
    if (process.env.NODE_ENV === 'development') return { accepted: true, resetUrl };
  }
  return { accepted: true };
}

async function resetPassword({ token, newPassword, password, confirmPassword }) {
  const rawToken = String(token || '');
  const nextPassword = String(newPassword || password || '');
  if (rawToken.length < 32 || rawToken.length > 128) {
    throw Object.assign(new Error('This password-reset link is invalid or expired.'), { statusCode: 400, code: 'INVALID_TOKEN' });
  }
  if (nextPassword.length < 12 || nextPassword.length > 128) {
    throw Object.assign(new Error('Password must contain 12 to 128 characters.'), { statusCode: 422, code: 'WEAK_PASSWORD' });
  }
  if (confirmPassword !== undefined && String(confirmPassword) !== nextPassword) {
    throw Object.assign(new Error('Passwords do not match.'), { statusCode: 422, code: 'PASSWORD_MISMATCH' });
  }
  const passwordHash = await bcrypt.hash(nextPassword, 12);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const found = await client.query(`SELECT id,user_id FROM password_reset_tokens WHERE token_hash=$1 AND consumed_at IS NULL AND expires_at>now() FOR UPDATE`, [sha256(rawToken)]);
    if (!found.rowCount) throw Object.assign(new Error('This password-reset link is invalid or expired.'), { statusCode: 400, code: 'INVALID_TOKEN' });
    const tokenRow = found.rows[0];
    await client.query(`UPDATE users SET password_hash=$1,updated_at=now() WHERE id=$2`, [passwordHash, tokenRow.user_id]);
    await client.query(`UPDATE password_reset_tokens SET consumed_at=now() WHERE id=$1`, [tokenRow.id]);
    await client.query(`UPDATE user_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL`, [tokenRow.user_id]);
    await client.query('COMMIT');
    return { success: true };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function parseCookies(header='') { const out={}; for(const part of String(header).split(';')) { const i=part.indexOf('='); if(i>0) { const k=part.slice(0,i).trim(); const v=part.slice(i+1).trim(); if(k && v) out[k]=decodeURIComponent(v); } } return out; }
async function getSessionUser(token) {
  if(!token) return null;
  const result=await getPool().query(`SELECT u.id,u.name,u.email,u.role,u.account_type AS "accountType" FROM user_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now() AND u.status='active' AND u.email_verified_at IS NOT NULL LIMIT 1`,[sha256(token)]);
  return result.rows[0] || null;
}
async function revokeSession(token) { if(token) await getPool().query(`UPDATE user_sessions SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL`,[sha256(token)]); }
function cookieOptions(maxAge) { return {httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/api',maxAge}; }
module.exports={register,resendVerification,verifyEmail,requestPasswordReset,resetPassword,login,getSessionUser,revokeSession,parseCookies,cookieOptions,SESSION_COOKIE,validateRegistration,normalizeEmail};
