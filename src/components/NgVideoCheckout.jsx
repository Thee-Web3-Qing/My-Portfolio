import {useEffect,useRef,useState} from 'react'
import {NG_VIDEO_API,NG_VIDEO_WHATSAPP,formatNaira,getNgVideoPackage} from '../data/ngVideoPackages.js'

export default function NgVideoCheckout({reference}){
  const [state,setState]=useState({status:'checking'})
  const [attempt,retry]=useState(0)
  const [copied,setCopied]=useState(false)
  const [copyError,setCopyError]=useState(false)

  useEffect(()=>{
    if(!reference)return undefined
    let active=true
    const controller=new AbortController()
    setState({status:'checking'})
    fetch(NG_VIDEO_API+'?reference='+encodeURIComponent(reference),{signal:controller.signal,cache:'no-store'})
      .then(async (r)=>{
        const data=await r.json()
        if(!active)return
        if(!r.ok){setState({status:'error',error:data.error||'Could not verify test payment.'});return}
        if(!data.paid){setState({status:'pending'});return}
        const plan=getNgVideoPackage(data.sku)
        if(data.mode!=='test'||data.reference!==reference||!plan||plan.amount!==data.amount){
          setState({status:'error',error:'This test payment does not match a package.'});return
        }
        setState({status:'confirmed',plan,reference:data.reference})
      }).catch(()=>{if(active)setState({status:'error',error:'Could not check payment. Please try again.'})})
    return ()=>{active=false;controller.abort()}
  },[reference,attempt])

  if(!reference)return null
  const recorded=state.status==='confirmed'
  const message=recorded
    ? `TEST ONLY — no real payment. I tested the ${state.plan.term} ${state.plan.key==='ai'?'AI video + editing':'editing'} package (${state.plan.count} videos), ${formatNaira(state.plan.amount)}. Paystack test reference: ${state.reference}.`
    : ''
  async function copy(){
    try{await navigator.clipboard.writeText(message);setCopied(true);setCopyError(false)}
    catch{setCopied(false);setCopyError(true)}
  }
  return <section className="jan-video-options" id="ng-video-confirmation" aria-labelledby="ng-video-confirmation-title">
    <div className="jan-video-section-label"><h2 id="ng-video-confirmation-title">{recorded?'Test payment confirmed':'Check your test payment'}</h2></div>
    <article className="jan-video-plan">
      <div aria-live="polite">
        {state.status==='checking'&&<p>Checking Paystack test mode…</p>}
        {state.status==='error'&&<p>{state.error}</p>}
        {state.status==='pending'&&<p>The test payment isn’t confirmed yet.</p>}
      </div>
      {recorded&&<>
        <p><strong>{state.plan.label} · {state.plan.term} · {formatNaira(state.plan.amount)}</strong></p>
        <p>Preview only. No money was collected. Copy the test details to see how the WhatsApp handoff works; no message is sent automatically.</p>
        <label htmlFor="ng-video-test-details">Test details to copy</label>
        <textarea id="ng-video-test-details" readOnly value={message} rows={4} style={{display:'block',width:'100%',marginBlock:'8px'}}/>
        <div className="hire-service-actions">
          <button type="button" className="hire-action" onClick={copy}>{copied?'Copied':'Copy test details'}</button>
          <a className="hire-text-action" href={NG_VIDEO_WHATSAPP} target="_blank" rel="noopener noreferrer">Open business WhatsApp</a>
        </div>
        {copyError&&<p role="status">Copy the message from the text box, then open WhatsApp.</p>}
      </>}
      {(state.status==='error'||state.status==='pending')&&<button type="button" className="hire-action" onClick={()=>retry(n=>n+1)}>Check again</button>}
    </article>
  </section>
}

export function NgVideoBuy({plan}){
  const [open,setOpen]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const emailRef=useRef(null)
  useEffect(()=>{if(open)emailRef.current?.focus()},[open])
  async function pay(e){
    e.preventDefault()
    if(busy)return
    setBusy(true)
    setError('')
    try{
      const r=await fetch(NG_VIDEO_API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sku:plan.key,email:emailRef.current.value})})
      const data=await r.json()
      if(!r.ok)throw new Error(data.error||'Could not start test checkout.')
      const checkout=new URL(data.authorization_url)
      if(data.mode!=='test'||checkout.origin!=='https://checkout.paystack.com')throw new Error('This is not Paystack test checkout.')
      window.location.assign(checkout.href)
    }catch(e){setError(e.message||'Try again.');setBusy(false)}
  }
  return <div className="ng-video-buy">
    {!open?<button type="button" className="hire-action" onClick={()=>setOpen(true)}>Test checkout</button>:(
      <form onSubmit={pay}>
        <label htmlFor={'ng-checkout-'+plan.key}>Email for this test checkout</label>
        <input ref={emailRef} id={'ng-checkout-'+plan.key} type="email" required maxLength={160} autoComplete="off"
          placeholder="test@example.com" style={{display:'block',width:'100%',marginBlock:'8px'}}/>
        <button type="submit" className="hire-action" disabled={busy}>{busy?'Opening Paystack…':'Continue to Paystack test'}</button>
        {error&&<p role="alert">{error}</p>}
      </form>
    )}
  </div>
}
