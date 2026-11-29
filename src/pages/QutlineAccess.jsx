import {useEffect,useRef,useState} from 'react'
import './QutlineAccess.css'

const TRANSCRIPTION = 'https://qutline-transcription.onrender.com/customer/transcribe'
const MAX_BYTES = 50 * 1024 * 1024
async function request(operation, body) {
  const res = await fetch(`/api/qutline-access?operation=${operation}`,{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify(body)
  })
  const data = await res.json().catch(()=>({}))
  if(!res.ok) throw Object.assign(new Error(data.error || 'Qutline access is temporarily unavailable.'),{status:res.status})
  return data
}

export default function QutlineAccess() {
  const [email,setEmail]=useState('')
  const [code,setCode]=useState('')
  const [challenge,setChallenge]=useState('')
  const [file,setFile]=useState(null)
  const [enhance,setEnhance]=useState(true)
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')
  const [phase,setPhase]=useState('')
  const [result,setResult]=useState(null)
  const [signedIn,setSignedIn]=useState(false)
  const lock=useRef(false)
  const pending=useRef(null)

  useEffect(()=>()=>pending.current?.abort(),[])

  async function perform(label,action) {
    if(lock.current)return
    lock.current=true
    setError('');setNotice('');setPhase(label)
    try{await action()}catch(err){
      if(err.name==='AbortError'||err.name==='TimeoutError')setError('The upload was interrupted. Try again with a shorter clip.')
      else if(err.status===401&&label==='Transcribing'){
        setSignedIn(false);setChallenge('');setCode('')
        setError('Sign in to Qutline again to continue.')
      }
      else if(err instanceof TypeError)setError('The transcription service could not be reached from this browser. Nothing was submitted to checkout.')
      else setError(err.message)
    }finally{lock.current=false;setPhase('')}
  }

  function start(event) {
    event.preventDefault()
    perform('Sending code', async()=>{
      const data=await request('start',{email})
      setChallenge(data.challenge);setNotice(data.message)
    })
  }
  function verify(event) {
    event.preventDefault()
    perform('Verifying code',async()=>{
      await request('verify',{email,challenge,code})
      setCode('');setSignedIn(true)
    })
  }
  function transcribe(event) {
    event.preventDefault()
    if(!file||file.size<1||file.size>MAX_BYTES || !/\.(mp4|mov|webm)$/i.test(file.name)){
      setError('Choose an MP4, MOV or WebM no larger than 50 MiB.')
      return
    }
    perform('Transcribing',async()=>{
      setResult(null)
      const {access_token:accessToken}=await request('token',{})
      if(!accessToken)throw new Error('No upload token was returned.')
      pending.current=new AbortController()
      const res=await fetch(TRANSCRIPTION+`?enhance=${enhance ? 'true' : 'false'}`,{
        method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
        signal:AbortSignal.any([pending.current.signal,AbortSignal.timeout(240_000)]),
        headers:{Authorization:`Bearer ${accessToken}`},body:file
      })
      const data=await res.json().catch(()=>({}))
      if(!res.ok)throw new Error(res.status===413?'The clip exceeds the current file-size or duration limit.':
        res.status===429?'The service is busy. Try again later.':'Transcription could not be completed.')
      if(!Array.isArray(data.words)||!data.words.length)throw new Error('No timestamped speech was returned.')
      setResult(data)
    })
  }
  function download() {
    const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}))
    const a=document.createElement('a')
    a.href=url;a.download='qutline-transcript.json';a.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <section className="qt-access" aria-labelledby="qt-access-title">
    <p className="qt-access__eyebrow">Private testing</p>
    <h1 id="qt-access-title">Qutline transcription</h1>
    <p>Upload a short clip to get a transcript with word-by-word timing. This pilot does not make an edited video.</p>
    {!signedIn&&(challenge?<form onSubmit={verify}>
      <label htmlFor="qt-code">Six-digit code</label>
      <input id="qt-code" required type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value)} />
      <button type="submit" disabled={!!phase}>Verify and continue</button>
      <button type="button" className="qt-access__quiet" disabled={!!phase} onClick={()=>{setChallenge('');setCode('');setNotice('');setError('')}}>Use a different email or request a new code</button>
    </form>:<form onSubmit={start}>
      <label htmlFor="qt-email">Email used to purchase Qutline</label>
      <input id="qt-email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={160} value={email} onChange={e=>setEmail(e.target.value)} />
      <button type="submit" disabled={!!phase}>Send sign-in code</button>
    </form>)}
    {signedIn&&<form onSubmit={transcribe}>
      <label htmlFor="qt-video">Choose a video</label>
      <input id="qt-video" type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" required onChange={e=>setFile(e.target.files?.[0]||null)} />
      <small>Up to 50 MiB and three minutes. Your clip is sent to Qutline’s transcription service.</small>
      <label className="qt-access__checkbox"><input type="checkbox" checked={enhance} onChange={e=>setEnhance(e.target.checked)} /> Enhance the audio before transcribing</label>
      <button type="submit" disabled={!!phase || !file}>Transcribe video</button>
    </form>}
    {(phase||notice)&&<p role="status">{phase ? phase+'…' : notice}</p>}
    {error&&<p role="alert" className="qt-access__error">{error}</p>}
    {result&&<section aria-label="Transcription result">
      <h2>Transcript ready</h2>
      <p>{result.text}</p>
      <button type="button" onClick={download}>Download timestamped transcript</button>
    </section>}
  </section>
}
