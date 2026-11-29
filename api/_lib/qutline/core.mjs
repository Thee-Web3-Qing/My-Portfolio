import {createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual} from 'node:crypto';

const LIMITS = Object.freeze({ otpWindowMs: 900_000, otpMillis: 600_000, otpAttempts: 5, sessionsMillis: 86_400_000, accessMillis: 300_000, requestsPerEmail: 3, requestsPerIp: 12, dailyJobs: 8 });
export class AccessError extends Error {
  constructor(status, message) { super(message); this.status=status; }
}
const box=(value)=>Buffer.from(JSON.stringify(value)).toString('base64url');
const mac=(key,value)=>createHmac('sha256',key).update(value).digest('base64url');
export function same(a,b) {
  if(typeof a!=='string'||typeof b!=='string')return false;
  const aa=Buffer.from(a),bb=Buffer.from(b);
  return aa.length===bb.length&&timingSafeEqual(aa,bb);
}
export const identityEmail=(input)=>{
  const email=String(input??'').trim().toLowerCase();
  if(email.length>160||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split('@').length!==2)throw new AccessError(400,'Enter a valid purchase email.');
  return email;
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const opaque=/^[A-Za-z0-9_-]{43}$/;
const caps={iss:'qutline-portfolio',aud:'qutline-transcription',scope:'qutline:transcribe'};
function checkKey(key,name) {
  if(typeof key!=='string'||Buffer.byteLength(key)<32)throw new Error(name+' missing or too short');
}
export function buildBridge({store,deliverOtp,authSecret,tokenSecret,now=()=>Date.now(),limits={}}) {
  checkKey(authSecret,'QUTLINE_AUTH_SECRET');
  checkKey(tokenSecret,'QUTLINE_ACCESS_TOKEN_SECRET');
  if(same(authSecret,tokenSecret))throw new Error('Qutline secrets must be separate');
  const limit={...LIMITS,...limits};
  const digest=(purpose,value)=>mac(authSecret,purpose+'\0'+value);
  const sign=(claims)=>{
    const body=box({alg:'HS256',typ:'JWT'})+'.'+box(claims);
    return body+'.'+mac(tokenSecret,body);
  };
  const authenticate=async(session)=>{
    if(typeof session!=='string'||!opaque.test(session))throw new AccessError(401,'Sign in to Qutline.');
    const row=await store.session(digest('session',session),new Date(now()));
    if(!row)throw new AccessError(401,'Sign in to Qutline.');
    return row;
  };
  return {
    async start({email:input,ip,scheduleDelivery}) {
      const email=identityEmail(input);
      if(typeof ip!=='string'||!ip||ip.length>128)throw new AccessError(503,'Sign-in is temporarily unavailable.');
      const id=randomUUID(), identity=digest('identity',email), ts=now();
      const windowId=Math.floor(ts/limit.otpWindowMs);
      const allowed=await store.rate(digest('ip',ip),windowId,limit.requestsPerIp);
      if(!allowed)throw new AccessError(429,'Try again in 15 minutes.');
      const perEmail=await store.rate(digest('email bucket',email),windowId,limit.requestsPerEmail);
      const order=perEmail&&await store.order(email);
      if(order) {
        const code=String(randomInt(1_000_000)).padStart(6,'0');
        await store.putChallenge({id,identity,digest:digest('otp',id+':'+code),expires:new Date(ts+limit.otpMillis)});
        const send=async()=>{try{await deliverOtp({email,code,id});}catch{/* Do not reveal order status or log email. */}};
        if(scheduleDelivery) scheduleDelivery(send());
        else await send();
      }
      return {challenge:id,message:'If an eligible purchase matches this email, a sign-in code will arrive shortly.'};
    },
    async verify({challenge,email:input,code}) {
      const email=identityEmail(input);
      if(typeof challenge!=='string'||!uuid.test(challenge)||typeof code!=='string'||!/^\d{6}$/.test(code))throw new AccessError(400,'Enter the six-digit code.');
      const ts=now();
      const ok=await store.useChallenge({id:challenge,identity:digest('identity',email),digest:digest('otp',challenge+':'+code),now:new Date(ts),maxAttempts:limit.otpAttempts});
      if(!ok||!await store.order(email))throw new AccessError(401,'Invalid or expired sign-in code.');
      const rawSession=randomBytes(32).toString('base64url');
      const buyer=digest('buyer id',email);
      await store.putSession({digest:digest('session',rawSession),buyer,email,expires:new Date(ts+limit.sessionsMillis)});
      return {session:rawSession,maxAge:limit.sessionsMillis/1000};
    },
    async issue(session) {
      const account=await authenticate(session), ts=Math.floor(now()/1000), jti=randomUUID();
      const exp=ts+Math.floor(limit.accessMillis/1000);
      const reserved=await store.reserve({email:account.email,buyer:account.buyer_id,jti,issued:new Date(ts*1000),expires:new Date(exp*1000),max:limit.dailyJobs});
      if(reserved==='not-entitled')throw new AccessError(403,'No active Qutline license was found.');
      if(reserved!=='reserved')throw new AccessError(429,'Daily Qutline upload limit reached.');
      return {access_token:sign({...caps,sub:account.buyer_id,jti,iat:ts,nbf:ts,exp}),token_type:'Bearer',expires_in:exp-ts};
    },
    async consume({sub,jti}) {
      if(typeof sub!=='string'||!opaque.test(sub)||typeof jti!=='string'||!uuid.test(jti))throw new AccessError(400,'Invalid reservation.');
      if(!await store.consume({sub,jti,now:new Date(now())}))throw new AccessError(403,'Reservation expired, used or revoked.');
      return {ok:true};
    }
  };
}
