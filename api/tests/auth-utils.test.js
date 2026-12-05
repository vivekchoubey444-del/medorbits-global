'use strict';
const test=require('node:test'); const assert=require('node:assert/strict');
const auth=require('../services/auth-service');
test('normalizes email addresses',()=>assert.equal(auth.normalizeEmail('  USER@Example.COM '),'user@example.com'));
test('rejects short passwords at registration validation',()=>assert.throws(()=>auth.validateRegistration({name:'Test User',email:'test@example.com',password:'short',accountType:'student',termsAccepted:true}),/Password must contain/));
test('rejects client-selected admin role/account type',()=>assert.throws(()=>auth.validateRegistration({name:'Test User',email:'test@example.com',password:'A-very-long-password-123',accountType:'admin',termsAccepted:true}),/valid account type/));
test('requires explicit terms acceptance',()=>assert.throws(()=>auth.validateRegistration({name:'Test User',email:'test@example.com',password:'A-very-long-password-123',accountType:'student'}),/accept the terms/));
test('cookie parser extracts session cookie',()=>assert.equal(auth.parseCookies('a=b; medorbits_session=abc123').medorbits_session,'abc123'));
test('password reset rejects malformed one-time tokens before database access',async()=>{
  await assert.rejects(auth.resetPassword({token:'bad',newPassword:'A-very-long-password-123'}),error=>error.code==='INVALID_TOKEN');
});
test('password reset enforces the server-side minimum length',async()=>{
  await assert.rejects(auth.resetPassword({token:'x'.repeat(40),newPassword:'short'}),error=>error.code==='WEAK_PASSWORD');
});
test('password reset rejects mismatched confirmation values',async()=>{
  await assert.rejects(auth.resetPassword({token:'x'.repeat(40),newPassword:'A-very-long-password-123',confirmPassword:'not-the-same'}),error=>error.code==='PASSWORD_MISMATCH');
});
