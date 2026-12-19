import { useEffect, useRef, useState } from 'react'
import { FONTS,LIMIT,PALETTES,SHAPES,STYLES,parseSrt } from '../edit/settings.js'
import { audioSamples } from '../edit/render.js'
import './VideoEdit.css'

export default function VideoEdit(){
 const [look,setLook]=useState(STYLES[0]),[file,setFile]=useState(null),[video,setVideo]=useState(''),[duration,setDuration]=useState(0)
 const [cues,setCues]=useState([]),[assets,setAssets]=useState([]),[trim,setTrim]=useState(true),[error,setError]=useState(''),[note,setNote]=useState('')
 const [busy,setBusy]=useState(''),[result,setResult]=useState(null)
 const [brief,setBrief]=useState(''),[invite,setInvite]=useState(''),[artAvailable,setArtAvailable]=useState(false)
 const [deliverables,setDeliverables]=useState(null),[guestDownload,setGuestDownload]=useState(()=>{const m=/^#download=(QEDIT-[a-f0-9]{32}):([a-f0-9]{64})$/.exec(location.hash);return m?{reference:m[1],claim:m[2]}:null})
 const [offer,setOffer]=useState(null),[email,setEmail]=useState(''),[order,setOrder]=useState(()=>{try{return JSON.parse(localStorage.getItem('qutline-paid-order-v1'))}catch{return null}}),[paid,setPaid]=useState(null)
 const job=useRef(null), clip=useRef(null), urls=useRef(new Set())
 const makeUrl=(item)=>{const u=URL.createObjectURL(item);urls.current.add(u);return u}
 const forget=(u)=>{if(u?.startsWith('blob:')){URL.revokeObjectURL(u);urls.current.delete(u)}}
 useEffect(()=>{
  const controller=new AbortController()
  fetch('/api/edit-order',{signal:controller.signal}).then(r=>r.ok?r.json():null).then(j=>setOffer(j)).catch(()=>{})
  fetch('/api/edit-artwork',{signal:controller.signal}).then(r=>r.ok?r.json():null).then(j=>setArtAvailable(Boolean(j?.available))).catch(()=>{})
  return ()=>{controller.abort();job.current?.();urls.current.forEach(URL.revokeObjectURL)}
 },[])
 function loadFile(f){
  if(!f||busy)return
  setError('');setNote('')
  if(f.size>100*1024*1024)return setError('Choose a file smaller than 100 MB.')
  if(!/\.(mp4|mov|webm|m4v)$/i.test(f.name))return setError('Choose an MP4, MOV, M4V or WebM video.')
  forget(video);forget(result?.url)
  setResult(null);setCues([]);setDuration(0);setFile(f);setVideo(makeUrl(f))
 }
 async function caption(){
  setError('');setBusy('caption');setNote('Preparing audio…')
  let worker, timer
  let cancelled=false
  job.current=()=>{cancelled=true;clearTimeout(timer);worker?.terminate();setBusy('');setNote('')}
  try{
   const audio=await audioSamples(file);if(cancelled)return
   worker=new Worker(new URL('../edit/transcribe.worker.js',import.meta.url),{type:'module'})
   const ended=()=>{clearTimeout(timer);worker.terminate();if(!cancelled){setBusy('');job.current=null}}
   timer=setTimeout(()=>{setError('The speech model is taking too long to load. Import captions or try again on a faster connection.');setNote('');ended()},115000)
   worker.onmessage=({data})=>{
    if(cancelled)return
    if(data.note){setNote(data.note);return}
    if(data.error){setError(data.error);setNote('')}
    else{setCues(data.cues);setNote(data.cues.length?`${data.cues.length} caption groups ready. Review them before exporting.`:'No speech was detected. Import captions if you need them.')}
    ended()
   }
   worker.onerror=()=>{if(!cancelled){setError('Auto-captions failed. Try another browser or import an SRT.');setNote('')}ended()}
   worker.postMessage({audio,duration},[audio.buffer])
  }catch(err){if(!cancelled){setError(err.message||'Could not read the sound track.');setBusy('');setNote('');job.current=null}}
 }
 async function importCaptions(f){
  if(!f)return
  if(f.size>300000)return setError('Subtitle file is too large.')
  const parsed=parseSrt(await f.text());if(!parsed.length)return setError('No timed captions were found. Choose an SRT or VTT file.')
  setError('');setCues(parsed);setNote(`${parsed.length} caption groups imported.`)
 }
 function addAsset(asset){
  setAssets(prev=>[...prev,{...asset,key:crypto.randomUUID(),at:cues[prev.length]?.start??Math.min(Math.max(0,duration-1),prev.length*3)}])
 }
 async function importImage(f){
  if(!f)return
  if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>8e6)return setError('Choose a PNG, JPG or WebP under 8 MB.')
  const u=makeUrl(f)
  try{const img=new Image();img.src=u;await img.decode();if(img.naturalWidth*img.naturalHeight>20_000_000)throw Error();addAsset({name:f.name,url:u,kind:'Uploaded',extension:f.type.split('/')[1]});setError('')}
  catch{forget(u);setError('This image could not be opened or exceeds 20 megapixels.')}
 }
 async function generate(){
  setBusy('art');setError('');setNote('Generating a private illustration…')
  const controller=new AbortController()
  job.current=()=>controller.abort()
  try{
   const r=await fetch('/api/edit-artwork',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({brief:brief.trim(),preset:look.id,invite}),signal:controller.signal})
   if(!r.ok){const info=await r.json().catch(()=>null);throw Error(info?.error||'Image generation failed. Try again later.')}
   const blob=await r.blob()
   addAsset({name:brief.trim().slice(0,64),url:makeUrl(blob),kind:'Generated for this edit',extension:'webp'});setBrief('');setNote('Illustration added to your asset tray.')
  }catch(e){if(e.name!=='AbortError')setError(e.message);setNote('')}
  finally{setBusy('');job.current=null}
 }
 const fromCheckout=new URLSearchParams(location.search).get('payment')==='return'
 const digest=async f=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('')
 const callOrder=async(input,signal)=>{
  const r=await fetch('/api/edit-order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal})
  const j=await r.json().catch(()=>null)
  if(!r.ok)throw Error(j?.error||'Checkout could not be reached.')
  return j
 }
 function saveOrder(next){
  setOrder(next)
  try{if(next)localStorage.setItem('qutline-paid-order-v1',JSON.stringify(next));else localStorage.removeItem('qutline-paid-order-v1')}catch{}
 }
 async function startOrder(){
  if(!file||!offer?.available)return
  setBusy('order');setError('');setNote('Preparing your one-video checkout…')
  const controller=new AbortController();job.current=()=>controller.abort()
  try{
   const fileSha=await digest(file)
   const next=await callOrder({action:'start',email,fileSha},controller.signal)
   saveOrder(next);setNote('Checkout is ready. Pay in the new tab, then return here and verify your payment.')
  }catch(err){if(err.name!=='AbortError')setError(err.message);setNote('')}
  finally{setBusy('');job.current=null}
 }
 async function downloadFrom(worker,record,signal){
  const r=await fetch(worker+'/v1/jobs/'+encodeURIComponent(record.reference)+'/download',{headers:{Authorization:'Bearer '+record.claim},signal})
  if(!r.ok){const info=await r.json().catch(()=>null);throw Error(info?.error||'The private download is temporarily unavailable.')}
  forget(result?.url)
  setResult({url:makeUrl(await r.blob()),filename:'qutline-edit.mp4'})
  const art=await fetch(worker+'/v1/jobs/'+encodeURIComponent(record.reference)+'/artwork',{headers:{Authorization:'Bearer '+record.claim},signal}).catch(()=>null)
  if(art?.ok){const j=await art.json();setDeliverables({worker,record,items:j.items||[]})}
  else setDeliverables(null)
  setNote('Your paid edit is ready to preview and download.')
 }
 async function openDelivery(){
  if(!guestDownload)return
  setBusy('order');setError('')
  const controller=new AbortController();job.current=()=>controller.abort()
  try{
   const status=await callOrder({action:'delivery'},controller.signal)
   await downloadFrom(status.worker,guestDownload,controller.signal)
   setGuestDownload(null)
   history.replaceState(null,'','/edit')
  }catch(err){if(err.name!=='AbortError')setError(err.message)}
  finally{setBusy('');job.current=null}
 }
 async function getDeliverable(index){
  if(!deliverables)return
  try{
   const {worker,record,items}=deliverables
   const r=await fetch(worker+'/v1/jobs/'+encodeURIComponent(record.reference)+'/artwork/'+index,{headers:{Authorization:'Bearer '+record.claim}})
   if(!r.ok)throw Error('This artwork could not be downloaded.')
   const u=makeUrl(await r.blob()),a=document.createElement('a');a.href=u;a.download=items[index];a.click();setTimeout(()=>forget(u),10000)
  }catch(err){setError(err.message)}
 }
 async function verifyOrder(){
  if(!order)return
  setBusy('order');setError('');setNote('Checking payment with Paystack…')
  const controller=new AbortController();job.current=()=>controller.abort()
  try{
   const result=await callOrder({action:'verify',reference:order.reference,claim:order.claim},controller.signal)
   if(!result.paid){setNote('Payment is not confirmed yet. If you paid, verify again instead of starting another order.');return}
   setPaid(result)
   if(result.status==='ready')await downloadFrom(result.worker,order,controller.signal)
   else setNote(result.status==='processing'?'This video is rendering. Check again in a moment.':'Payment confirmed. Start the render for this video.')
  }catch(err){if(err.name!=='AbortError')setError(err.message);setNote('')}
  finally{setBusy('');job.current=null}
 }
 const imageData=async (url)=>{const b=await (await fetch(url)).blob();return await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(b)})}
 async function exportVideo(){
  if(!paid||!file||!order)return
  setError('');setNote('Checking your clip…');setBusy('render');clip.current?.pause()
  const controller=new AbortController(), signal=controller.signal
  job.current=()=>controller.abort()
  try{
   if(await digest(file)!==paid.fileSha)throw Error('Choose the same video you began this paid order with.')
   const payload=[]
   for(const a of assets)payload.push({id:a.id,at:a.at,...(a.url?{data:await imageData(a.url)}:{})})
   const settings=JSON.stringify({look,cues,trim,assets:payload})
   if(settings.length>10_500_000||payload.some(a=>a.data?.length>=3_000_000))throw Error('Choose smaller artwork for the paid render (up to about 2 MB per image).')
   const form=new FormData();form.append('video',file);form.append('settings',settings)
   const target=paid.worker+'/v1/jobs/'+encodeURIComponent(order.reference), headers={Authorization:'Bearer '+order.claim}
   setNote('Sending your clip to the private render worker…')
   let r=await fetch(target,{method:'POST',headers,body:form,signal})
   if(!r.ok){const j=await r.json().catch(()=>null);throw Error(j?.error||'The render could not start. Verify this same order to retry.')}
   setPaid({...paid,status:'processing'})
   setNote('Your video is rendering. You can return to this order on the same device.')
   for(let i=0;i<75;i++){
    await new Promise(ok=>setTimeout(ok,4000));if(signal.aborted)return
    r=await fetch(target,{headers,signal})
    const j=await r.json().catch(()=>null)
    if(!r.ok)throw Error(j?.error||'Could not check your render. Verify this same order to retry.')
    if(j.status==='ready'){setPaid({...paid,status:'ready'});await downloadFrom(paid.worker,order,signal);return}
    if(j.status==='paid'){setPaid({...paid,status:'paid'});throw Error('The render couldn’t finish. Retry with the same payment.')}
   }
   setNote('Your video is still rendering. Use Check order to retrieve it.')
  }catch(err){if(err.name!=='AbortError'){setError(err.message);setNote('')}}
  finally{setBusy('');job.current=null}
 }
 const price=offer?.amountMinor?new Intl.NumberFormat('en',{style:'currency',currency:offer.currency}).format(offer.amountMinor/100):''
 return <section className="qe" aria-label="Qutline editor">
  <header className="qe-hero">
   <div><p className="qe-kicker"><span/> QUTLINE STUDIO / BY QING</p><h1>Your footage.<br/><em>Your finish.</em></h1><p>Turn a talking-head clip into a short-form edit. Pick a style, make it yours, and download the cut.</p></div>
   <aside><span>PROJECT 01</span><strong>Talking head</strong><span>9:16 SHORT FORM <b>●</b></span></aside>
  </header>
  <div className="qe-workspace">
   <div className="qe-tools">
    <section className="qe-panel">
     <h2><span>01</span> Footage</h2>
     <label className="qe-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();loadFile(e.dataTransfer.files[0])}}>
      <input type="file" aria-label="Upload video" accept="video/mp4,video/quicktime,video/webm,.mov,.m4v" disabled={!!busy} onChange={e=>{loadFile(e.target.files[0]);e.target.value=''}}/>
      <i aria-hidden="true">↑</i><strong>{file?.name||'Choose your video'}</strong><small>{duration?`${duration.toFixed(1)}s · Click to replace`:'Drop a clip or browse · 90 sec max · 100 MB'}</small>
     </label>
     <p className="qe-help">Auto-captions run on this device. The clip goes to the private renderer only when you start a paid edit.</p>
    </section>
    <section className="qe-panel"><h2><span>02</span> Editing style</h2>
     <div className="qe-styles">{STYLES.map(s=><button type="button" key={s.id} className="qe-style" aria-pressed={look.id===s.id} disabled={!!busy} onClick={()=>setLook(s)}>
      <i style={{background:s.surface,color:s.accent}}>{s.icon}</i><strong>{s.name}</strong><small>{s.note}</small>
     </button>)}</div>
     <div className="qe-type">
      <label>Caption font<select aria-label="Caption font" value={look.font} disabled={!!busy} onChange={e=>setLook({...look,font:e.target.value})}>{FONTS.map(([v,name])=><option key={v} value={v}>{name}</option>)}</select></label>
      <label>Emphasis font<select aria-label="Emphasis font" value={look.emphasis} disabled={!!busy} onChange={e=>setLook({...look,emphasis:e.target.value})}>{FONTS.map(([v,name])=><option key={v} value={v}>{name}</option>)}</select></label>
      {[['ink','Caption colour'],['accent','Emphasis colour'],['surface','Graphic background']].map(([key,name])=><label className="qe-colour" key={key}>{name}<input type="color" value={look[key]} disabled={!!busy} onChange={e=>setLook({...look,[key]:e.target.value})}/><small>{look[key].toUpperCase()}</small></label>)}
     </div>
     <div className="qe-palettes" aria-label="Colour combinations">{PALETTES.map(([name,ink,accent,surface])=><button type="button" key={name} disabled={!!busy} aria-pressed={look.ink===ink&&look.accent===accent&&look.surface===surface} onClick={()=>setLook({...look,ink,accent,surface})}><i style={{background:accent}}/>{name}</button>)}</div>
    </section>
    <section className="qe-panel"><h2><span>03</span> Captions &amp; pacing</h2>
     <div className="qe-actions"><button onClick={caption} disabled={!duration||!!busy}>Auto-caption</button><label className="qe-file">Import SRT / VTT <input type="file" aria-label="Import captions" accept=".srt,.vtt" disabled={!!busy} onChange={e=>{importCaptions(e.target.files[0]);e.target.value=''}}/></label></div>
     <label className="qe-check"><input type="checkbox" checked={look.id!=='startup'&&trim} disabled={!!busy||look.id==='startup'} onChange={e=>setTrim(e.target.checked)}/> {look.id==='startup'?'Keep original dialogue (Startup style)':'Trim long gaps between caption groups'}</label>
     {!!cues.length&&<details className="qe-cues"><summary>Review captions ({cues.length})</summary>
      {cues.map((cue,i)=><label key={i}>{cue.start.toFixed(1)}s <input aria-label={'Caption '+(i+1)} value={cue.text} maxLength={240} disabled={!!busy} onChange={e=>setCues(prev=>prev.map((c,k)=>k===i?{...c,text:e.target.value}:c))}/></label>)}
     </details>}
    </section>
    <section className="qe-panel"><h2><span>04</span> Visual assets</h2>
     <p className="qe-help">Choose reusable design elements or bring your own artwork. Only items in the tray are placed in the video.</p>
     <div className="qe-actions">{SHAPES.map(a=><button key={a.id} type="button" disabled={!!busy||assets.length>=12} onClick={()=>addAsset({...a,kind:'Studio library'})}>{a.symbol} {a.name}</button>)}
      <label className="qe-file">+ Add image<input aria-label="Add image" type="file" accept="image/png,image/jpeg,image/webp" disabled={!!busy||assets.length>=12} onChange={e=>{importImage(e.target.files[0]);e.target.value=''}}/></label></div>
     <details className="qe-gen"><summary>Generate an illustration</summary>
      {artAvailable?<><p className="qe-help">Invite beta. Only your artwork brief goes to the image generator, not your footage.</p><label>What should the artwork show?<textarea rows="2" maxLength="400" value={brief} onChange={e=>setBrief(e.target.value)} placeholder="A paper-cut city rising from an open sketchbook"/></label>{cues.length>0&&<button type="button" disabled={!!busy} onClick={()=>setBrief(cues[assets.length % cues.length].text)}>Use a line from the captions</button>}<label>Invite code<input type="password" autoComplete="off" value={invite} onChange={e=>setInvite(e.target.value)}/></label><button onClick={generate} disabled={!!busy||brief.trim().length<5||!invite||assets.length>=12}>Generate artwork</button></>:<p className="qe-help">AI illustration isn’t enabled here yet. Add your own images or use the studio library.</p>}
     </details>
     <div className="qe-tray"><h3>This edit’s asset tray <span>{assets.length}/12</span></h3>
      {assets.length===0?<p>No assets added yet.</p>:assets.map(a=><div key={a.key} className="qe-asset">
       {a.url?<img src={a.url} alt=""/>:<i style={{background:a.color}}>{a.symbol}</i>}<div><strong>{a.name}</strong><small>{a.kind}</small></div>
       <label><input aria-label={a.name+' start time'} type="number" min="0" max={duration||LIMIT} step=".1" disabled={!!busy} value={a.at} onChange={e=>setAssets(prev=>prev.map(x=>x.key===a.key?{...x,at:Math.min(duration||LIMIT,Math.max(0,+e.target.value||0))}:x))}/> s</label>
       {a.url&&<a href={a.url} download={`qutline-artwork.${a.extension}`} aria-label={'Download '+a.name}>↓</a>}
       <button disabled={!!busy} aria-label={'Remove '+a.name} onClick={()=>{forget(a.url);setAssets(prev=>prev.filter(x=>x.key!==a.key))}}>×</button>
      </div>)}
     </div>
    </section>
   </div>
   <aside className="qe-monitor">
    <div className="qe-monitorhead"><span>VIEWFINDER</span><span>{result?'EXPORT':'9:16'}</span></div>
    <div className="qe-screen" style={{'--preview-bg':look.surface,'--preview-ink':look.ink,'--preview-accent':look.accent,'--caption-font':look.font,'--accent-font':look.emphasis}}>
     {result?<video key={result.url} src={result.url} controls playsInline/>:<>
      {video?<video ref={clip} src={video} controls playsInline onLoadedMetadata={e=>{const len=e.currentTarget.duration;if(Number.isFinite(len)&&len<=LIMIT+.1&&len>0)setDuration(len);else setError('Choose a video under 90 seconds.')}} onError={()=>{setDuration(0);setError('This browser can’t open the clip. Try an H.264 MP4.')}}/>:<div className="qe-poster" aria-hidden="true"><div/><i>✳</i><b>Q</b></div>}
      <div className="qe-preview-type" aria-hidden="true"><span>{cues[0]?.text?.split(/\s+/).slice(0,6).join(' ')||'MAKE IT'}</span><em>{cues.length?'Styled captions':'yours.'}</em></div>
     </>}
    </div>
    <p className="qe-help">{result?'Rendered edit':video?'Original footage with a type preview. Export to see timed captions and motion.':'Style preview · your clip replaces this artwork'}</p>
    {note&&<p role="status" className="qe-status">{note}</p>}
    {error&&<p role="alert" className="qe-error">{error}</p>}
    {fromCheckout&&<p className="qe-help">Return to your original editor tab to verify payment and keep your selected assets.</p>}
    {busy?<button onClick={()=>job.current?.()} className="qe-main">Stop {busy==='render'?'waiting':busy==='art'?'artwork':busy==='order'?'check':'transcription'}</button>:result?<><a className="qe-main" href={result.url} download={result.filename}>Download your MP4 ↓</a>{deliverables?.items.map((item,i)=><button key={item} className="qe-again" onClick={()=>getDeliverable(i)}>Download artwork {i+1} ↓</button>)}<button className="qe-again" onClick={()=>{forget(result.url);setResult(null);setPaid(null);saveOrder(null);setDeliverables(null);setNote('')}}>Start a new paid edit</button></>:guestDownload?<button className="qe-main" onClick={openDelivery}>Open private download ↓</button>:order?<>
     {!paid&&order.checkout&&<a href={order.checkout} target="_blank" rel="noopener noreferrer" className="qe-main">Open Paystack checkout ↗</a>}
     {paid?.status==='paid'&&<button className="qe-main" onClick={exportVideo} disabled={!duration}>Render this paid video ↗</button>}
     <button className="qe-again" onClick={verifyOrder}>{paid?'Check order':'Verify my payment'} ↗</button>
     <p className="qe-help">Order: {order.reference}. Keep this tab open to preserve your style and assets.</p>
    </>:offer?.available?<form onSubmit={e=>{e.preventDefault();startOrder()}} className="qe-checkout">
     <label>Receipt email<input type="email" required maxLength={150} value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
     <button className="qe-main" type="submit" disabled={!duration}>Continue to payment · {price} ↗</button>
     <p className="qe-help">One payment covers one video. Any provider processing fee is shown at checkout.</p>
    </form>:<p className="qe-help">{price||'₦30,000'} per video. Checkout isn’t open yet; you can try the styling controls.</p>}
    <p className="qe-help">Up to 90 seconds · 720 × 1280 MP4. Download your video and artwork promptly; files are temporary.</p>
   </aside>
  </div>
 </section>
}
