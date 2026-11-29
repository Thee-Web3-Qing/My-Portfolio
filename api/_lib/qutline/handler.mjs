import { AccessError,same } from './core.mjs';

const noStore = (res) => {
  res.setHeader('Cache-Control','no-store, private');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
};
const cookieName='__Host-qutline';
const sessionCookie=(req)=>{
  const raw=req.headers.cookie??'';
  return raw.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
};
const input=(req)=>{
  const body=req.body;
  if(!body||typeof body!=='object'||Array.isArray(body)||Buffer.isBuffer(body))throw new AccessError(400,'Invalid JSON body.');
  return body;
};
export function makeHandlers({bridge,siteOrigin,consumeKey,clientIp,scheduleDelivery}) {
  const site=new URL(siteOrigin);
  if(site.origin!==siteOrigin||site.protocol!=='https:')throw new Error('An exact HTTPS origin is required');
  if(typeof consumeKey!=='string'||Buffer.byteLength(consumeKey)<32)throw new Error('QUTLINE_CONSUME_KEY is missing or too short');
  const serve=(logic,sameOrigin=true)=>async(req,res)=>{
    noStore(res);
    try{
      if(req.method!=='POST'){res.setHeader('Allow','POST');throw new AccessError(405,'Method not allowed.');}
      if(sameOrigin && req.headers.origin!==siteOrigin)throw new AccessError(403,'This origin is not allowed.');
      if(!/^application\/json(\s*;|$)/i.test(req.headers['content-type']??''))throw new AccessError(415,'Use application/json.');
      if(Number(req.headers['content-length'])>2048)throw new AccessError(413,'Request too large.');
      const result=await logic(req,res);
      return res.status(200).json(result);
    }catch(error){
      const known=error instanceof AccessError;
      return res.status(known?error.status:503).json({error:known?error.message:'Qutline access is temporarily unavailable.'});
    }
  };
  return {
    start:serve((req)=>bridge.start({email:input(req).email,ip:clientIp(req),scheduleDelivery})),
    verify:serve(async(req,res)=>{
      const {session,maxAge}=await bridge.verify(input(req));
      res.setHeader('Set-Cookie',`${cookieName}=${session}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`);
      return {ok:true};
    }),
    token:serve((req)=>bridge.issue(sessionCookie(req))),
    consume:serve((req)=>{
      if(!same(req.headers.authorization,'Bearer '+consumeKey))throw new AccessError(401,'Unauthorized.');
      return bridge.consume(input(req));
    },false)
  };
}

export function resendOtp({apiKey,from,fetcher=fetch}) {
  if(!apiKey||!from)throw new Error('Verified sender and Resend key are required');
  return async({email,code,id})=>{
    const res=await fetcher('https://api.resend.com/emails',{
      method:'POST',signal:AbortSignal.timeout(10_000),
      headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':'qutline-signin-'+id},
      body:JSON.stringify({from,to:[email],subject:'Your Qutline sign-in code',
        text:`Your Qutline sign-in code is ${code}. It expires in 10 minutes. If you didn’t request it, ignore this message.`})
    });
    if(!res.ok)throw new Error('OTP email delivery failed');
  };
}
