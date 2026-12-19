import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { createHash,createHmac,randomUUID,timingSafeEqual } from 'node:crypto'
import { createReadStream,statSync } from 'node:fs'
import { access,mkdir,readdir,readFile,rm,writeFile,rename } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { neon } from '@neondatabase/serverless'
import { chromium } from 'playwright'
import { sanitizeStandardOrder } from './validate.mjs'

const execute=promisify(execFile), cap=108*1024*1024
const db=neon(process.env.DATABASE_URL)
const mode=process.env.QUTLINE_WORKER_MODE
if(!['test','live'].includes(mode)||!process.env.QUTLINE_JOB_DIR)throw Error('Worker requires a mode and private job directory.')
const secret=process.env.QUTLINE_DELIVERY_SECRET
const mailKey=process.env.QUTLINE_RESEND_KEY
const publicOrigin=process.env.QUTLINE_PUBLIC_ORIGIN||'https://www.qingthecreator.xyz'
const origins=new Set((process.env.QUTLINE_ALLOWED_ORIGINS||'https://www.qingthecreator.xyz').split(','))
const base=resolve(process.env.QUTLINE_JOB_DIR), dist=fileURLToPath(new URL('./dist/',import.meta.url))
const formats={'.html':'text/html','.js':'text/javascript','.css':'text/css'}
await mkdir(base,{recursive:true,mode:0o700})
await access(base,2)
const dash=createServer(async(req,res)=>{
 try{
  const p=new URL(req.url,'http://127.0.0.1').pathname
  if(!/^\/(studio\.html|assets\/[A-Za-z0-9_.-]+)$/.test(p))return res.writeHead(404).end()
  const full=resolve(dist,p.slice(1))
  const bytes=await readFile(full)
  res.writeHead(200,{'Content-Type':formats[extname(p)]||'application/octet-stream','Content-Security-Policy':"default-src 'self'; media-src blob:; img-src data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'"}).end(bytes)
 }catch{res.writeHead(404).end()}
})
await new Promise(ok=>dash.listen(0,'127.0.0.1',ok))
const studioOrigin='http://127.0.0.1:'+dash.address().port
let occupied=false
const folderFor=ref=>resolve(base,ref)
const hash=value=>createHash('sha256').update(value).digest('hex')
const delivery=(reference)=>createHmac('sha256',secret).update('qutline-download-v1:'+reference).digest('hex')
async function sendReady(reference,email){
 if(mode!=='live'||!secret||!mailKey)return
 const url=publicOrigin+'/edit#download='+reference+':'+delivery(reference)
 const result=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
  headers:{Authorization:'Bearer '+mailKey,'Content-Type':'application/json','Idempotency-Key':'qutline-ready-'+reference},
  body:JSON.stringify({from:process.env.QUTLINE_EMAIL_FROM||'Qing The Creator <classroom@qingthecreator.xyz>',to:[email],subject:'Your Qutline edit is ready',
   text:'Your paid Qutline edit and its artwork are ready. Open your private link within 24 hours. No account needed.\n\n'+url+'\n\nOrder reference: '+reference})})
 if(!result.ok)throw Error('Could not send ready email')
}
const json=(res,code,obj)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(obj))
const refresh=async(ref,attempt)=>db`UPDATE qutline_edit_orders SET status='paid',processing_at=NULL,attempt_id=NULL
 WHERE reference=${ref} AND attempt_id=${attempt} AND status='processing'`
async function render(ref,attempt,source,path,settings){
 let browser
 const rendered=resolve(path,attempt+'.capture'), final=resolve(path,attempt+'.mp4')
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.QUTLINE_CHROME_PATH||undefined,args:['--autoplay-policy=no-user-gesture-required'],chromiumSandbox:process.env.QUTLINE_UNSANDBOXED_DEV!=='1'})
  const context=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'})
  await context.route('**/*',route=>{
   const url=route.request().url()
   return url.startsWith(studioOrigin+'/')||url.startsWith('blob:')||url.startsWith('data:')?route.continue():route.abort()
  })
  const page=await context.newPage()
  await page.goto(studioOrigin+'/studio.html',{timeout:20000})
  await page.locator('#source').setInputFiles(source)
  const downloadPromise=page.waitForEvent('download',{timeout:245000})
  downloadPromise.catch(()=>{})
  await page.evaluate(x=>window.renderJob(x),settings)
  const download=await downloadPromise
  await download.saveAs(rendered)
  await execute('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file,pipe','-y','-i',rendered,'-map','0:v:0','-map','0:a:0?','-c:v','libx264','-threads','2','-preset','veryfast','-pix_fmt','yuv420p','-crf','21','-c:a','aac','-b:a','128k','-movflags','+faststart',final],{timeout:90000,maxBuffer:65536})
  const deliverables=[]
  for(const art of settings.assets.filter(obj=>obj.data)){
   const [header,encoded]=art.data.split(',')
   const type=header.split(';')[0].slice(5)
   const extension=type==='image/jpeg'?'jpg':type.split('/')[1]
   const name='artwork-'+(deliverables.length+1)+'.'+extension
   const bytes=Buffer.from(encoded,'base64')
   await writeFile(resolve(path,name),bytes,{mode:0o600})
   deliverables.push({name,type})
  }
  await writeFile(resolve(path,'artwork.json'),JSON.stringify(deliverables),{mode:0o600})
  await rename(final,resolve(path,'edit.mp4'))
  const rows=await db`UPDATE qutline_edit_orders SET status='ready',ready_at=now() WHERE reference=${ref} AND attempt_id=${attempt} AND status='processing' RETURNING reference,email`
  if(!rows.length)throw Error('Order lease was lost')
  await sendReady(ref,rows[0].email).catch(()=>{})
 }catch(e){
  // Do not log user content, purchase references, request secrets or file names.
  console.error('Qutline render failed:',e.name)
  await refresh(ref,attempt).catch(()=>{})
 }finally{
  await browser?.close().catch(()=>{})
  await Promise.all([source,rendered,final].map(f=>rm(f,{force:true}).catch(()=>{})))
  occupied=false
 }
}
async function cleanup(){
 for(const name of await readdir(base)){
  if(!/^QEDIT-[a-f0-9]{32}$/.test(name))continue
  const dir=folderFor(name)
  try{if(Date.now()-statSync(dir).mtimeMs>24*60*60*1000)await rm(dir,{force:true,recursive:true})}catch{}
 }
}
setInterval(()=>cleanup().catch(()=>{}),60*60*1000).unref()
await cleanup()
const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 try{
  const p=new URL(req.url,'https://worker.invalid').pathname
  if(p==='/healthz'){
   if(mode==='live'&&(!secret||secret.length<32||!mailKey))return json(res,503,{ok:false})
   await db`SELECT reference FROM qutline_edit_orders LIMIT 0`
   return json(res,200,{ok:true})
  }
  const origin=req.headers.origin
  if(!origins.has(origin))return json(res,403,{error:'Use the portfolio editor.'})
  res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Vary','Origin')
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type')
  res.setHeader('Access-Control-Allow-Methods','POST, GET, OPTIONS')
  if(req.method==='OPTIONS')return res.writeHead(204).end()
  const m=/^\/v1\/jobs\/(QEDIT-[a-f0-9]{32})(\/download|\/artwork(?:\/[0-9]{1,2})?)?$/.exec(p)
  const claim=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1]
  if(!m||!claim)return json(res,403,{error:'This order could not be opened.'})
  const [,ref,resource]=m
  const [order]=await db`SELECT claim_hash,file_sha,status,processing_at,ready_at,sample_id FROM qutline_edit_orders WHERE reference=${ref} AND environment=${mode}`
  const owner=order&&/^[a-f0-9]{64}$/.test(order.claim_hash)&&timingSafeEqual(Buffer.from(hash(claim),'hex'),Buffer.from(order.claim_hash,'hex'))
  const viaEmail=order&&secret&&req.method==='GET'&&resource&&order.status==='ready'&&
   Date.now()-new Date(order.ready_at).getTime()<24*60*60*1000&&timingSafeEqual(Buffer.from(delivery(ref),'hex'),Buffer.from(claim,'hex'))
  if(!owner&&!viaEmail)return json(res,403,{error:'This order link is invalid or has expired.'})
  if(order.status==='pending')return json(res,402,{error:'Verify your payment before editing.'})
  const path=folderFor(ref)
  if(req.method==='GET'){
   if(resource){
    if(order.status!=='ready')return json(res,409,{error:'The edit is not ready.'})
    if(Date.now()-new Date(order.ready_at).getTime()>24*60*60*1000)return json(res,410,{error:'This download has expired. Contact Qing with your order reference.'})
    let name='edit.mp4',type='video/mp4'
    if(resource.startsWith('/artwork')){
     const items=JSON.parse(await readFile(resolve(path,'artwork.json'),'utf8').catch(()=>'[]'))
     if(resource==='/artwork')return json(res,200,{items:items.map(({name})=>name)})
     const item=items[Number(resource.split('/').at(-1))]
     if(!item||!/^artwork-[0-9]{1,2}\.(jpg|png|webp)$/.test(item.name))return json(res,404,{error:'Artwork not found.'})
     name=item.name;type=item.type
    }
    const output=resolve(path,name)
    try{await access(output)}catch{return json(res,410,{error:'This download has expired. Contact Qing with your order reference.'})}
    res.writeHead(200,{'Content-Type':type,'Content-Disposition':'attachment; filename="qutline-'+name+'"','Content-Length':statSync(output).size})
    return createReadStream(output).on('error',()=>res.destroy()).pipe(res)
   }
   // Allow the same paid footage to be retried if a previous worker died.
   const status=order.status==='processing'&&Date.now()-new Date(order.processing_at).getTime()>15*60*1000?'paid':order.status
   return json(res,200,{status})
  }
  if(req.method!=='POST'||resource)return json(res,405,{error:'Method not allowed.'})
  if(order.status==='ready')return json(res,409,{error:'This order already has an edited video. Download it instead.'})
  if(occupied)return json(res,503,{error:'The editor is busy. Retry with the same payment in a moment.'})
  const len=Number(req.headers['content-length'])
  if(!Number.isSafeInteger(len)||len<=0||len>cap||!String(req.headers['content-type']).startsWith('multipart/form-data;'))return json(res,413,{error:'Choose a supported clip and smaller artwork.'})
  const attempt=randomUUID()
  occupied=true
  let handedOff=false, source
  try{
   const payload=await new Response(Readable.toWeb(req),{headers:{'content-type':req.headers['content-type']}}).formData()
   const video=payload.get('video'), cfg=payload.get('settings')
   if(!(video instanceof Blob)||video.size>100*1024*1024||typeof cfg!=='string'||cfg.length>10_500_000)return json(res,400,{error:'Attach your video and editing settings.'})
   const sourceBytes=Buffer.from(await video.arrayBuffer())
   if(hash(sourceBytes)!==order.file_sha)return json(res,409,{error:'Choose the same video you started this order with.'})
   const iso=sourceBytes.toString('ascii',4,8)==='ftyp', webm=sourceBytes.subarray(0,4).equals(Buffer.from([26,69,223,163]))
   if(!iso&&!webm)return json(res,415,{error:'Use a compatible MP4, MOV, or WebM clip.'})
   const settings=sanitizeStandardOrder(JSON.parse(cfg),order.sample_id)
   const rows=await db`UPDATE qutline_edit_orders SET status='processing',attempt_id=${attempt},processing_at=now()
    WHERE reference=${ref} AND environment=${mode} AND (status='paid' OR (status='processing' AND processing_at<now()-interval '15 minutes')) RETURNING reference`
   if(!rows.length)return json(res,409,{error:'This order already has a render in progress or ready.'})
   await mkdir(path,{recursive:true,mode:0o700})
   source=resolve(path,attempt+(iso?'.mp4':'.webm'))
   await writeFile(source,sourceBytes,{mode:0o600})
   const probe=await execute('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-show_entries','format=duration:stream=codec_type,width,height','-of','json',source],{timeout:9000,maxBuffer:16384})
   const media=JSON.parse(probe.stdout),seconds=Number(media.format?.duration),picture=media.streams?.find(s=>s.codec_type==='video')
   if(!(seconds>0&&seconds<=90.1&&picture&&picture.width>0&&picture.height>0&&picture.width*picture.height<=9_000_000))throw Error('Invalid media')
   handedOff=true
   void render(ref,attempt,source,path,settings)
   return json(res,202,{status:'processing'})
  }catch{
   if(source)await rm(source,{force:true}).catch(()=>{})
   await refresh(ref,attempt).catch(()=>{})
   return json(res,400,{error:'This clip could not be prepared. Try the same paid clip in a supported format or contact Qing.'})
  }finally{if(!handedOff)occupied=false}
 }catch{return json(res,503,{error:'The edit service is temporarily unavailable.'})}
})
server.requestTimeout=180000
server.listen(Number(process.env.PORT||8090),'0.0.0.0')
