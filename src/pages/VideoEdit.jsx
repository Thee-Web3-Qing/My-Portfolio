import { useEffect, useRef, useState } from 'react'
import { LIMIT,parseSrt } from '../edit/settings.js'
import { SAMPLE_LOOKS,getSample } from '../edit/samples.js'
import { audioSamples,renderFile } from '../edit/render.js'
import './VideoEdit.css'

export default function VideoEdit(){
 const [sampleId,setSampleId]=useState(SAMPLE_LOOKS[0].id),[samples,setSamples]=useState([]),[custom,setCustom]=useState(''),[file,setFile]=useState(null),[video,setVideo]=useState(''),[duration,setDuration]=useState(0)
 const [cues,setCues]=useState([]),[error,setError]=useState(''),[note,setNote]=useState('')
 const [busy,setBusy]=useState(''),[result,setResult]=useState(null)
 const [deliverables,setDeliverables]=useState(null),[guestDownload,setGuestDownload]=useState(()=>{const m=/^#download=(QEDIT-[a-f0-9]{32}):([a-f0-9]{64})$/.exec(location.hash);return m?{reference:m[1],claim:m[2]}:null})
 const [offer,setOffer]=useState(null),[email,setEmail]=useState(''),[order,setOrder]=useState(()=>{try{return JSON.parse(localStorage.getItem('qutline-paid-order-v1'))}catch{return null}}),[paid,setPaid]=useState(null)
 const localDemo=offer?.localDemo===true
 const selected=localDemo?getSample(sampleId):(getSample(paid?.sampleId)||getSample(order?.sampleId)||getSample(sampleId)), look=selected.look
 const watchable=samples.some(s=>s.id===selected.id&&s.url)
 const job=useRef(null), clip=useRef(null), urls=useRef(new Set())
 const makeUrl=(item)=>{const u=URL.createObjectURL(item);urls.current.add(u);return u}
 const forget=(u)=>{if(u?.startsWith('blob:')){URL.revokeObjectURL(u);urls.current.delete(u)}}
 useEffect(()=>{
  const controller=new AbortController()
  fetch('/api/edit-order',{signal:controller.signal}).then(r=>r.ok?r.json():null).then(j=>setOffer(j)).catch(()=>{})
  fetch('/api/edit-samples',{signal:controller.signal}).then(r=>r.ok?r.json():null).then(j=>setSamples(j?.samples||[])).catch(()=>{})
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
  if(!file||!offer?.available||!watchable)return
  setBusy('order');setError('');setNote('Preparing your one-video checkout…')
  const controller=new AbortController();job.current=()=>controller.abort()
  try{
   const fileSha=await digest(file)
   const next=await callOrder({action:'start',email,fileSha,sampleId},controller.signal)
   saveOrder({...next,sampleId});setNote('Checkout is ready. Pay in the new tab, then return here and verify your payment.')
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
 async function renderLocalDemo(){
  if(!localDemo||!file||!duration||!cues.length||busy)return
  setError('');setNote('Rendering locally…');setBusy('render');clip.current?.pause()
  const controller=new AbortController()
  job.current=()=>controller.abort()
  try{
   const {blob,extension}=await renderFile(file,look,cues,[],false,p=>setNote('Rendering locally '+Math.round(p*100)+'%'),controller.signal)
   if(controller.signal.aborted)return
   forget(result?.url)
   setResult({url:makeUrl(blob),filename:'qutline-local-preview.'+extension})
   setNote('Local preview ready. No payment or upload was made.')
  }catch(err){if(err.name!=='AbortError'){setError(err.message);setNote('')}}
  finally{setBusy('');job.current=null}
 }
 async function exportVideo(){
  if(!paid||!file||!order)return
  setError('');setNote('Checking your clip…');setBusy('render');clip.current?.pause()
  const controller=new AbortController(), signal=controller.signal
  job.current=()=>controller.abort()
  try{
   if(await digest(file)!==paid.fileSha)throw Error('Choose the same video you began this paid order with.')
   const settings=JSON.stringify({cues})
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
   <div><p className="qe-kicker"><span/> QUTLINE STUDIO / BY QING</p><h1>Your footage.<br/><em>Your finish.</em></h1><p>Watch a recent edit, choose that look, then bring your own footage. One video, one price. No account needed.</p></div>
   <aside><span>PROJECT 01</span><strong>Talking head</strong><span>9:16 SHORT FORM <b>●</b></span></aside>
  </header>
  <div className="qe-workspace">
   <div className="qe-tools">
    <section className="qe-panel">
     <h2><span>01</span> Pick a recent edit</h2>
     <p className="qe-help">One editorial style, four real examples. The format you pick sets the typography, placement and motion. Your own footage replaces the sample footage.</p>
     <div className="qe-samples">{SAMPLE_LOOKS.map((s,index)=>{
       const number=String(index+1).padStart(2,'0')
      const link=samples.find(x=>x.id===s.id)?.url
      return <article className="qe-sample" key={s.id} data-selected={selected.id===s.id}>
       <div className="qe-sample-art" style={{background:s.look.surface,color:s.look.accent}}><span>QUTLINE / SAMPLE</span><em>Sample {number}</em><i aria-hidden="true">✦</i></div>
       <div className="qe-sample-info"><strong>{s.label}</strong><p>{s.description}</p>
       {link?<a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Watch sample ${number}: ${s.name}`}>Watch sample ↗</a>:<small>Sample not available to watch</small>}
       <button type="button" aria-pressed={selected.id===s.id} onClick={()=>{setSampleId(s.id);setNote('')}} disabled={!!busy||(!localDemo&&!!order)}>{selected.id===s.id?'Selected':'Use this look'}<span className="sr-only">: {s.name}</span></button></div>
      </article>
     })}</div>
    </section>
    <section className="qe-panel">
     <h2><span>02</span> Your footage</h2>
     <label className="qe-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();loadFile(e.dataTransfer.files[0])}}>
      <input type="file" aria-label="Upload video" accept="video/mp4,video/quicktime,video/webm,.mov,.m4v" disabled={!!busy} onChange={e=>{loadFile(e.target.files[0]);e.target.value=''}}/>
      <i aria-hidden="true">↑</i><strong>{file?.name||'Choose your video'}</strong><small>{duration?`${duration.toFixed(1)}s · Click to replace`:'Drop a clip or browse · 90 sec max · 100 MB'}</small>
     </label>
     <p className="qe-help">Auto-captions run on this device. {localDemo?'Local demo: the clip stays on your device.':'The clip goes to the private renderer only when you start a paid edit.'}</p>
    </section>
    <section className="qe-panel"><h2><span>03</span> Check the words</h2>
     <div className="qe-actions"><button onClick={caption} disabled={!duration||!!busy}>Auto-caption</button><label className="qe-file">Import SRT / VTT <input type="file" aria-label="Import captions" accept=".srt,.vtt" disabled={!!busy} onChange={e=>{importCaptions(e.target.files[0]);e.target.value=''}}/></label></div>
     <p className="qe-help">The standard edit keeps your delivery. Review the captions before ordering.</p>
     {!!cues.length&&<details className="qe-cues"><summary>Review captions ({cues.length})</summary>
      {cues.map((cue,i)=><label key={i}>{cue.start.toFixed(1)}s <input aria-label={'Caption '+(i+1)} value={cue.text} maxLength={240} disabled={!!busy} onChange={e=>setCues(prev=>prev.map((c,k)=>k===i?{...c,text:e.target.value}:c))}/></label>)}
     </details>}
    </section>
    <section className="qe-panel qe-custom"><h2><span>+</span> Want it custom?</h2>
     <p className="qe-help">Your own fonts, brand palette, bespoke illustrations or custom text placement aren’t included in the sample price. Get a separate quote first.</p>
     <label>What would you change?<textarea rows="3" maxLength="800" value={custom} onChange={e=>setCustom(e.target.value)} placeholder="E.g. use my brand fonts and add illustrated cutaways for the product demo."/></label>
     <a href={'mailto:qinglidah@gmail.com?subject='+encodeURIComponent('Custom Qutline edit quote · '+selected.name)+'&body='+encodeURIComponent('Sample: '+selected.name+'\nCustom changes: '+custom.trim())}>Request a custom quote ↗</a>
    </section>
   </div>
   <aside className="qe-monitor">
    <div className="qe-monitorhead"><span>{selected.name.toUpperCase()}</span><span>{result?'EXPORT':'9:16'}</span></div>
    <div className="qe-screen" style={{'--preview-bg':look.surface,'--preview-ink':look.ink,'--preview-accent':look.accent,'--caption-font':look.font,'--accent-font':look.emphasis}}>
     {result?<video key={result.url} src={result.url} controls playsInline/>:<>
      {video?<video ref={clip} src={video} controls playsInline onLoadedMetadata={e=>{const len=e.currentTarget.duration;if(Number.isFinite(len)&&len<=LIMIT+.1&&len>0)setDuration(len);else setError('Choose a video under 90 seconds.')}} onError={()=>{setDuration(0);setError('This browser can’t open the clip. Try an H.264 MP4.')}}/>:<div className="qe-poster" aria-hidden="true"><div/><i>✳</i><b>Q</b></div>}
      <div className="qe-preview-type" aria-hidden="true"><span>{cues[0]?.text?.split(/\s+/).slice(0,6).join(' ')||'MAKE IT'}</span><em>{cues.length?'Styled captions':'yours.'}</em></div>
     </>}
    </div>
    <p className="qe-help">{result?'Rendered edit':video?'Original footage with a type preview. Export to see timed captions and motion.':'Style preview · your clip replaces this artwork'}</p>
    {note&&<p role="status" className="qe-status">{note}</p>}
    {error&&<p role="alert" className="qe-error">{error}</p>}
    {fromCheckout&&<p className="qe-help">Return to your original editor tab to verify payment and keep your selected sample.</p>}
    {busy?<button onClick={()=>job.current?.()} className="qe-main">Stop {busy==='render'?'waiting':busy==='art'?'artwork':busy==='order'?'check':'transcription'}</button>:result?<><a className="qe-main" href={result.url} download={result.filename}>Download {result.filename?.endsWith('.webm')?'WebM':'MP4'} ↓</a>{deliverables?.items.map((item,i)=><button key={item} className="qe-again" onClick={()=>getDeliverable(i)}>Download artwork {i+1} ↓</button>)}<button className="qe-again" onClick={()=>{forget(result.url);setResult(null);if(!localDemo){setPaid(null);saveOrder(null);setDeliverables(null)}setNote('')}}>{localDemo?'Render another demo':'Start a new paid edit'}</button></>:localDemo?<><button className="qe-main" onClick={renderLocalDemo} disabled={!duration||!cues.length}>Test local render ↗</button><p className="qe-help">Private technical preview only. No payment, hosted renderer, or permanent file delivery. Use your own test footage and captions. MP4 or WebM depends on your browser.</p></>:guestDownload?<button className="qe-main" onClick={openDelivery}>Open private download ↓</button>:order?<>
     {!paid&&order.checkout&&<a href={order.checkout} target="_blank" rel="noopener noreferrer" className="qe-main">Open Paystack checkout ↗</a>}
     {paid?.status==='paid'&&<button className="qe-main" onClick={exportVideo} disabled={!duration}>Render this paid video ↗</button>}
     <button className="qe-again" onClick={verifyOrder}>{paid?'Check order':'Verify my payment'} ↗</button>
     <p className="qe-help">Order: {order.reference}. Keep this tab open to preserve your clip, sample and captions.</p>
    </>:offer?.available?<form onSubmit={e=>{e.preventDefault();startOrder()}} className="qe-checkout">
     <label>Receipt email<input type="email" required maxLength={150} value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
     <button className="qe-main" type="submit" disabled={!duration||!watchable||!cues.length}>Continue to payment · {price} ↗</button>
     <p className="qe-help">One payment covers one video. Any provider processing fee is shown at checkout.</p>
    </form>:<p className="qe-help">{price||'₦30,000'} per video. Checkout isn’t open yet; you can compare the samples.</p>}
    <p className="qe-help">{localDemo?'Up to 90 seconds · 720 × 1280 MP4 or WebM · keep this tab open while rendering.':'Up to 90 seconds · 720 × 1280 MP4. Download promptly; files are temporary.'}</p>
   </aside>
  </div>
 </section>
}
