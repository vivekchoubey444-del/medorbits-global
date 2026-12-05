'use strict';
const {getSessionUser,parseCookies,SESSION_COOKIE}=require('../services/auth-service');
async function requireSession(req,res,next) {
  try {
    const cookies=parseCookies(req.headers.cookie||'');
    const user=await getSessionUser(cookies[SESSION_COOKIE]);
    if(!user) return res.status(401).json({success:false,error:{code:'AUTHENTICATION_REQUIRED',message:'Please sign in to continue.'}});
    req.user=user; req.sessionToken=cookies[SESSION_COOKIE]; next();
  } catch(error) { next(error); }
}
module.exports={requireSession};
