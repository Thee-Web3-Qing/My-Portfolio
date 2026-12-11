import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {NG_VIDEO_PATH,getNgVideoPackage} from '../../src/data/ngVideoPackages.js'

const PAYSTACK='https://api.paystack.co'
const PRODUCT='qing-ng-video-test-v1'
const sign=(key,payload)=>createHmac('sha256',key).update(PRODUCT+'\0'+payload).digest('hex').slice(0,32)
const newReference=(key,sku)=>{
  const payload='ngvideo-'+sku+'-'+randomBytes(16).toString('hex')
  return payload+'-'+sign(key,payload)
}
function readReference(key,reference){
  if(typeof reference!=='string')return null
  const parts=/^(ngvideo-([a-z]+)-[a-f0-9]{32})-([a-f0-9]{32})$/.exec(reference)
  if(!parts || !timingSafeEqual(Buffer.from(sign(key,parts[1]),'hex'),Buffer.from(parts[3],'hex')))return null
  return getNgVideoPackage(parts[2])||null
}
function previewOrigin(env){
  const host=env.VERCEL_URL||env.VERCEL_BRANCH_URL
  return typeof host==='string' && /^[a-z0-9][a-z0-9-]*\.vercel\.app$/i.test(host) ? 'https://'+host : null
}
const response=(status,body)=>({status,body})
function canonicalCheckout(url){
  try{
    const parsed=new URL(url)
    return parsed.origin==='https://checkout.paystack.com' && !parsed.username && !parsed.password ? parsed.href : null
  }catch{return null}
}
export async function processNgVideoCheckout({method,body,query,env=process.env,fetchImpl=fetch}){
  if(env.VERCEL_ENV!=='preview')return response(404,{error:'Checkout is only available in the test preview.'})
  const key=env.PAYSTACK_TEST_API_KEY
  const origin=previewOrigin(env)
  if(!origin||typeof key!=='string'||!key.startsWith('sk_test_'))return response(503,{error:'Paystack test checkout is not configured for this preview.'})
  const headers={Authorization:'Bearer '+key,'Content-Type':'application/json'}
  const call=async(path,props={})=>{
    const upstream=await fetchImpl(PAYSTACK+path,{...props,headers,signal:AbortSignal.timeout(12000),redirect:'error'})
    return {ok:upstream.ok,payload:await upstream.json()}
  }
  try{
    if(method==='POST'){
      const plan=getNgVideoPackage(body?.sku)
      const email=typeof body?.email==='string'?body.email.trim().toLowerCase():''
      if(!plan||email.length>160||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return response(400,{error:'Choose a package and enter a valid test email address.'})
      const reference=newReference(key,plan.key)
      const {ok,payload}=await call('/transaction/initialize',{method:'POST',body:JSON.stringify({
        email,reference,amount:plan.amount*100,currency:'NGN',callback_url:origin+NG_VIDEO_PATH,
        metadata:{product:PRODUCT,sku:plan.key}
      })})
      const url=canonicalCheckout(payload?.data?.authorization_url)
      if(!ok || payload?.status!==true || payload?.data?.reference!==reference || !url)return response(502,{error:'Could not start test checkout. Try again.'})
      return response(200,{authorization_url:url,mode:'test'})
    }
    if(method==='GET'){
      const reference=query?.reference
      const plan=readReference(key,reference)
      if(!plan)return response(400,{error:'This is not a valid video-package test payment reference.'})
      const {ok,payload}=await call('/transaction/verify/'+encodeURIComponent(reference))
      const t=payload?.data
      if(!ok||payload?.status!==true||!t)return response(502,{error:'Could not check this test payment. Try again.'})
      const metadata=typeof t.metadata==='string'?JSON.parse(t.metadata||'{}'):t.metadata
      if(t.reference!==reference||t.currency!=='NGN'||t.domain!=='test'||t.amount!==plan.amount*100
        ||metadata?.product!==PRODUCT||metadata?.sku!==plan.key)return response(409,{error:'The test payment did not match the selected package.'})
      if(t.status!=='success')return response(200,{paid:false,mode:'test'})
      return response(200,{paid:true,mode:'test',reference,sku:plan.key,amount:plan.amount})
    }
    return response(405,{error:'Method not allowed.'})
  }catch{
    return response(502,{error:'Paystack test checkout could not be reached. Try again.'})
  }
}
export default async function ngVideoCheckout(req,res){
  res.setHeader('Cache-Control','private, no-store')
  const qa = process.env.VERCEL_ENV === 'preview' && req.method === 'GET' && req.query?.sandbox_probe === '4c4ff4031c2277e5e048d8a3f69bec9e7a99'
  if (qa && typeof req.query.reference === 'string' && readReference(process.env.PAYSTACK_TEST_API_KEY,req.query.reference) && process.env.PAYSTACK_TEST_API_KEY?.startsWith('sk_test_')){
    const response=await fetch(PAYSTACK+'/transaction/verify/'+encodeURIComponent(req.query.reference),{headers:{Authorization:'Bearer '+process.env.PAYSTACK_TEST_API_KEY},redirect:'error'})
    const v=await response.json(), d=v?.data
    return res.status(response.status).json({status:d?.status,domain:d?.domain,amount:d?.amount,requested_amount:d?.requested_amount,fees:d?.fees,planMetadata:d?.metadata?.sku,currency:d?.currency,reference:d?.reference})
  }
  const result = await processNgVideoCheckout(qa ? {method:'POST',body:{sku:'edit',email:'ng-qa@example.com'}} : req)
  return res.status(result.status).json(result.body)
}
