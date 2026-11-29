import {ipAddress,waitUntil} from '@vercel/functions';
import {neon} from '@neondatabase/serverless';
import {buildBridge} from './core.mjs';
import {postgresStore} from './store.mjs';
import {makeHandlers,resendOtp} from './handler.mjs';

let cached;
export function portfolioBridgeHandler(action) {
  if (!['start','verify','token','consume'].includes(action)) throw new Error('Unknown Qutline handler');
  return async (req,res)=>{
    if(process.env.QUTLINE_ENTITLEMENTS_ENABLED!=='true')return res.status(404).json({error:'Not found.'});
    try {
      if(!cached) {
        const preview = process.env.VERCEL_ENV === 'preview';
        const dbUrl = preview ? process.env.QUTLINE_PREVIEW_DATABASE_URL : process.env.QUTLINE_DATABASE_URL;
        if(!dbUrl||preview && dbUrl===process.env.QUTLINE_DATABASE_URL)throw new Error('Dedicated database not configured');
        if ([process.env.QUTLINE_AUTH_SECRET,process.env.QUTLINE_ACCESS_TOKEN_SECRET].includes(process.env.QUTLINE_CONSUME_KEY))throw new Error('Qutline secrets must be separate');
        const sql=neon(dbUrl);
        if(typeof sql.query!=='function')throw new Error('Installed Neon client has no .query');
        const bridge=buildBridge({
          store:postgresStore(sql.query.bind(sql)),
          deliverOtp:resendOtp({apiKey:process.env.RESEND_API_KEY,from:process.env.QUTLINE_FROM}),
          authSecret:process.env.QUTLINE_AUTH_SECRET,
          tokenSecret:process.env.QUTLINE_ACCESS_TOKEN_SECRET,
        });
        cached=makeHandlers({
          bridge, siteOrigin:process.env.QUTLINE_SITE_ORIGIN,
          consumeKey:process.env.QUTLINE_CONSUME_KEY,
          clientIp:req=>ipAddress(new Request(process.env.QUTLINE_SITE_ORIGIN,{headers:new Headers(req.headers)})) || null,
          scheduleDelivery:waitUntil
        });
      }
    } catch {
      res.setHeader('Cache-Control','no-store');
      return res.status(503).json({error:'Qutline access is temporarily unavailable.'});
    }
    return cached[action](req,res);
  };
}

// Mount one serverless function only; the current portfolio is near the Hobby cap.
export default function qutlineAccess(req,res) {
  const action=req.query?.operation;
  if(typeof action!=='string'||!['start','verify','token','consume'].includes(action)){
    return res.status(404).json({error:'Not found.'});
  }
  return portfolioBridgeHandler(action)(req,res);
}
