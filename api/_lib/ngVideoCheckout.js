import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {NG_VIDEO_PATH,getNgVideoPackage} from '../../src/data/ngVideoPackages.js'

const PAYSTACK='https://api.paystack.co'
const PUBLIC_ORIGIN='https://www.qingthecreator.xyz'
const productFor = mode => 'qing-ng-video-'+mode+'-v1'
const sign=(key,product,payload)=>createHmac('sha256',key).update(product+'\0'+payload).digest('hex').slice(0,32)
const newReference=(key,mode,plan)=>{
  const nonce=randomBytes(16).toString('hex')
  const payload=mode==='live'
    ? 'ngvl-'+plan.key+'-'+(plan.amount*100)+'-'+plan.count+'-'+nonce
    : 'ngvideo-'+plan.key+'-'+nonce
  return payload+'-'+sign(key,productFor(mode),payload)
}
function readReference(key,mode,reference){
  if(typeof reference!=='string')return null
  const live=mode==='live'
  const parts=live
    ? /^(ngvl-([a-z]+)-([1-9][0-9]{0,11})-([1-9][0-9]{0,3})-[a-f0-9]{32})-([a-f0-9]{32})$/.exec(reference)
    : /^(ngvideo-([a-z]+)-[a-f0-9]{32})-([a-f0-9]{32})$/.exec(reference)
  if(!parts || !timingSafeEqual(Buffer.from(sign(key,productFor(mode),parts[1]),'hex'),Buffer.from(parts[live?5:3],'hex')))return null
  const plan=getNgVideoPackage(parts[2])
  if(!plan)return null
  return {plan,kobo:live?Number(parts[3]):plan.amount*100,count:live?Number(parts[4]):plan.count}
}
// A provider-added checkout fee isn't an order-price change. Accept only the
// exact signed price, or Paystack's independently verified base plus exact fee.
function reconcileAmount(t,kobo){
  if(!Number.isSafeInteger(t.amount)||t.amount<kobo)return null
  if(t.amount===kobo)return {fee:0}
  if(t.requested_amount!==kobo||!Number.isSafeInteger(t.fees)||t.fees<=0||t.amount-kobo!==t.fees)return null
  return {fee:t.fees}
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
export async function processNgVideoCheckout({method,body,query,headers:reqHeaders,env=process.env,fetchImpl=fetch}){
  const mode=env.VERCEL_ENV==='production'?'live':env.VERCEL_ENV==='preview'?'test':null
  if(!mode)return response(404,{error:'Checkout is not available in this environment.'})
  if(method!=='POST'&&method!=='GET')return response(405,{error:'Method not allowed.'})
  const live=mode==='live'
  const key=live?env.PAYSTACK_LIVE_API_KEY:env.PAYSTACK_TEST_API_KEY
  const origin=live?PUBLIC_ORIGIN:previewOrigin(env)
  if(live && reqHeaders?.host!=='www.qingthecreator.xyz')return response(404,{error:'Live checkout is available on Qing’s main website only.'})
  if(live && method==='POST' && reqHeaders?.origin!==origin)return response(403,{error:'Open the Nigeria video packages page to check out.'})
  if(!origin||typeof key!=='string'||!key.startsWith(live?'sk_live_':'sk_test_'))return response(503,{error:'Paystack checkout is temporarily unavailable.'})
  const product=productFor(mode)
  const headers={Authorization:'Bearer '+key,'Content-Type':'application/json'}
  const call=async(path,props={})=>{
    const upstream=await fetchImpl(PAYSTACK+path,{...props,headers,signal:AbortSignal.timeout(12000),redirect:'error'})
    return {ok:upstream.ok,payload:await upstream.json()}
  }
  try{
    if(method==='POST'){
      const plan=getNgVideoPackage(body?.sku)
      const email=typeof body?.email==='string'?body.email.trim().toLowerCase():''
      if(!plan||email.length>160||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return response(400,{error:'Choose a package and enter a valid email address.'})
      const reference=newReference(key,mode,plan)
      const {ok,payload}=await call('/transaction/initialize',{method:'POST',body:JSON.stringify({
        email,reference,amount:plan.amount*100,currency:'NGN',callback_url:origin+NG_VIDEO_PATH,
        metadata:{
          product,sku:plan.key,
          ...(live?{
            package_name:plan.label,term:plan.term,video_count:plan.count,
            custom_fields:[
              {display_name:'Video package',variable_name:'video_package',value:plan.label},
              {display_name:'Duration and videos',variable_name:'video_duration_and_count',value:plan.term+' · '+plan.count+' videos'}
            ],
          }:{}),
        }
      })})
      const url=canonicalCheckout(payload?.data?.authorization_url)
      if(!ok || payload?.status!==true || payload?.data?.reference!==reference || !url)return response(502,{error:'Could not start checkout. Try again.'})
      return response(200,{authorization_url:url,mode})
    }
    if(method==='GET'){
      const reference=query?.reference
      const order=readReference(key,mode,reference)
      if(!order)return response(400,{error:'This is not a valid video-package payment reference.'})
      const {ok,payload}=await call('/transaction/verify/'+encodeURIComponent(reference))
      const t=payload?.data
      if(!ok||payload?.status!==true||!t)return response(502,{error:'Could not check this payment. Try again.'})
      const {plan,kobo,count}=order
      const paidAmount=reconcileAmount(t,kobo)
      const metadata=typeof t.metadata==='string'?JSON.parse(t.metadata||'{}'):t.metadata
      if(t.reference!==reference||t.currency!=='NGN'||t.domain!==mode||!paidAmount
        ||metadata?.product!==product||metadata?.sku!==plan.key||(live&&metadata.video_count!==count))return response(409,{error:'The payment did not match the selected package.'})
      if(t.status!=='success')return response(200,{paid:false,mode})
      return response(200,{paid:true,mode,reference,sku:plan.key,amount:kobo/100,...(paidAmount.fee?{chargedKobo:t.amount,customerFeeKobo:paidAmount.fee}:{}),...(live?{count}:{})})
    }
  }catch{
    return response(502,{error:'Paystack checkout could not be reached. Try again.'})
  }
}
export default async function ngVideoCheckout(req,res){
  res.setHeader('Cache-Control','private, no-store')
  const result=await processNgVideoCheckout(req)
  return res.status(result.status).json(result.body)
}
