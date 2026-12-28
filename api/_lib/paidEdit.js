import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { db, configuredKey, safeMetadata } from './payments.js'
import { getEditSamples } from './editSamples.js'
const DIGEST=/^[a-f0-9]{64}$/
const REF=/^QEDIT-[a-f0-9]{32}$/
const TOKEN=/^[a-f0-9]{64}$/
export const QUTLINE_PRICE_MINOR=3_000_000
const LIVE='https://www.qingthecreator.xyz'
const PROVIDER='https://api.paystack.co'
export const hashText=value=>createHash('sha256').update(value).digest('hex')
export function matchesPayment(t,order){
 if(t?.status!=='success'||t.reference!==order.reference||t.domain!==order.environment||t.currency!==order.currency||safeMetadata(t.metadata)?.product!=='qutline-single-edit'||t.customer?.email?.trim().toLowerCase()!==order.email)return false
 const amount=Number(order.amount_kobo)
 return t.amount===amount||(t.requested_amount===amount&&Number.isSafeInteger(t.fees)&&t.fees>0&&t.amount===amount+t.fees)
}
function options(env,headers){
 const mode=env.VERCEL_ENV==='production'?'live':env.VERCEL_ENV==='preview'?'test':null
 const host=[env.VERCEL_URL,env.VERCEL_BRANCH_URL].find(x=>x&&x===headers?.host)
 const origin=mode==='live'?LIVE:typeof host==='string'&&/^[a-z0-9-]+\.vercel\.app$/i.test(host)?'https://'+host:''
 const key=mode?configuredKey(mode):null
 const amount=mode==='live'?QUTLINE_PRICE_MINOR:Number(env.QUTLINE_TEST_PRICE_MINOR)
 const currency='NGN'
 let worker
 try{worker=new URL(env.QUTLINE_RENDER_ORIGIN)}catch{}
 const enabled=Boolean(origin&&headers?.host===new URL(origin).host&&key&&env.DATABASE_URL&&
  Number.isSafeInteger(amount)&&amount>0&&amount<=1e8&&['NGN','USD'].includes(currency)&&
  (mode!=='live'||env.QUTLINE_LIVE_CHECKOUT==='1')&&worker?.protocol==='https:'&&worker.pathname==='/'&&!worker.search&&!worker.hash&&!worker.username&&!worker.password)
 return {enabled,mode,origin,key,amount,currency,worker:worker?.origin}
}
export default async function paidEdit(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 // Private preview experiment: never initialize Paystack or touch orders in this branch.
 if(process.env.VERCEL_GIT_COMMIT_REF==='qutline-browser-proof'){
  if(req.method==='GET')return res.status(200).json({available:false,amountMinor:QUTLINE_PRICE_MINOR,currency:'NGN',...(process.env.VERCEL_ENV==='preview'?{localDemo:true}:{})})
  return res.status(503).json({error:'Payments are disabled in the local-render preview.'})
 }
 const cfg=options(process.env,req.headers)
 if(req.method==='GET')return res.status(200).json(cfg.enabled?{available:true,amountMinor:cfg.amount,currency:cfg.currency}:{available:false,amountMinor:QUTLINE_PRICE_MINOR,currency:'NGN'})
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed.'})
 if(!cfg.enabled)return res.status(503).json({error:'Per-video checkout isn’t open yet.'})
 if(req.headers?.origin!==cfg.origin)return res.status(403).json({error:'Return to the editor to continue.'})
 const sql=db(), request=async(path,opts={})=>{
  const r=await fetch(PROVIDER+path,{...opts,headers:{Authorization:'Bearer '+cfg.key,'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),redirect:'error'})
  const j=await r.json()
  if(!r.ok||j.status!==true||!j.data)throw Error('Payment provider unavailable.')
  return j.data
 }
 const b=req.body&&typeof req.body==='object'?req.body:{}
 try{
  if(b.action==='delivery')return res.status(200).json({worker:cfg.worker})
  if(b.action==='start'){
   const sample=getEditSamples().find(s=>s.id===b.sampleId&&s.url)
   if(!sample)return res.status(400).json({error:'Choose a watchable sample before ordering.'})
   const email=typeof b.email==='string'?b.email.trim().toLowerCase():''
   if(email.length>150||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof b.fileSha!=='string'||!DIGEST.test(b.fileSha))return res.status(400).json({error:'Choose your footage and enter a valid email.'})
   // If the render service isn't ready, don't charge for an unavailable product.
   const health=await fetch(cfg.worker+'/healthz',{signal:AbortSignal.timeout(4500),redirect:'error'})
   if(!health.ok)return res.status(503).json({error:'The editor is temporarily offline. You haven’t been charged.'})
   const reference='QEDIT-'+randomBytes(16).toString('hex'), claim=randomBytes(32).toString('hex')
   await sql`INSERT INTO qutline_edit_orders(reference,claim_hash,environment,email,amount_kobo,currency,file_sha,sample_id)
     VALUES(${reference},${hashText(claim)},${cfg.mode},${email},${cfg.amount},${cfg.currency},${b.fileSha},${sample.id})`
   const t=await request('/transaction/initialize',{method:'POST',body:JSON.stringify({reference,email,currency:cfg.currency,amount:cfg.amount,
    callback_url:cfg.origin+'/edit?payment=return',metadata:{product:'qutline-single-edit'}})})
   const url=new URL(t.authorization_url)
   if(t.reference!==reference||url.origin!=='https://checkout.paystack.com'||url.username||url.password)throw Error('Invalid checkout response')
   return res.status(200).json({reference,claim,checkout:url.href})
  }
  if(b.action==='verify'){
   if(typeof b.reference!=='string'||typeof b.claim!=='string'||!REF.test(b.reference)||!TOKEN.test(b.claim))return res.status(403).json({error:'This order could not be opened.'})
   const [order]=await sql`SELECT * FROM qutline_edit_orders WHERE reference=${b.reference} AND environment=${cfg.mode}`
   if(!order||!DIGEST.test(order.claim_hash)||!timingSafeEqual(Buffer.from(hashText(b.claim),'hex'),Buffer.from(order.claim_hash,'hex')))return res.status(403).json({error:'This order could not be opened.'})
   if(order.status==='pending'){
    const t=await request('/transaction/verify/'+encodeURIComponent(b.reference))
    if(t.status!=='success')return res.status(200).json({paid:false})
    if(!matchesPayment(t,order))return res.status(409).json({error:'This payment did not match the order. Contact Qing before paying again.'})
    await sql`UPDATE qutline_edit_orders SET status='paid',paid_at=now() WHERE reference=${b.reference} AND status='pending'`
   }
   return res.status(200).json({paid:true,worker:cfg.worker,status:order.status==='pending'?'paid':order.status,fileSha:order.file_sha,sampleId:order.sample_id})
  }
  return res.status(400).json({error:'Unknown checkout action.'})
 }catch{return res.status(502).json({error:'Checkout could not be reached. If you already paid, don’t pay again. Retry verification.'})}
}
