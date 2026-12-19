import { cutPlan } from './settings.js'
const W=720,H=1280
const event=(el,name,timeout=9000)=>new Promise((res,rej)=>{
 const end=setTimeout(()=>{el.removeEventListener(name,done);rej(Error('The clip stopped responding. Try an MP4 or a shorter clip.'))},timeout)
 function done(){clearTimeout(end);res()}
 el.addEventListener(name,done,{once:true})
})
export async function audioSamples(file) {
 const ctx=new AudioContext()
 try{
  const source=await ctx.decodeAudioData(await file.arrayBuffer())
  if(source.duration>90.1)throw Error('Choose a clip under 90 seconds.')
  const off=new OfflineAudioContext(1,Math.ceil(source.duration*16000),16000)
  const player=off.createBufferSource()
  player.buffer=source;player.connect(off.destination);player.start()
  return (await off.startRendering()).getChannelData(0)
 }finally{await ctx.close()}
}
function cover(ctx,media,x,y,w,h){
 const mw=media.videoWidth||media.naturalWidth,mh=media.videoHeight||media.naturalHeight
 if(!mw||!mh)return
 const scale=Math.max(w/mw,h/mh)
 const sw=w/scale,sh=h/scale
 ctx.drawImage(media,(mw-sw)/2,(mh-sh)/2,sw,sh,x,y,w,h)
}
export function drawLook(ctx,v,t,look,cues,art){
 ctx.fillStyle=look.surface;ctx.fillRect(0,0,W,H)
 if(v?.readyState>=2){
  const zoom=1+(look.id==='editorial'?.035:0)*(.5+.5*Math.sin(t*.55))
  const vw=v.videoWidth,vh=v.videoHeight
  if(vw/vh>.76){
   cover(ctx,v,0,0,W,H)
   ctx.fillStyle='#120c16c9';ctx.fillRect(0,0,W,H)
   const h=Math.min(H,W*vh/vw)
   ctx.drawImage(v,0,(H-h)/2,W,h)
  }else cover(ctx,v,-W*(zoom-1)/2,-H*(zoom-1)/2,W*zoom,H*zoom)
 }
 const gradient=ctx.createLinearGradient(0,H*.51,0,H)
 gradient.addColorStop(0,'transparent');gradient.addColorStop(1,look.surface+'ed')
 ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H)
 const cue=cues.find(c=>t>=c.start&&t<c.end), index=cues.indexOf(cue)
 const visible=art.find(a=>t>=a.at&&t<a.at+2.75)
 if(visible){
  const side=look.artSide==='left'?(index%2?'right':'left'):(index%2?'left':'right')
  const x=side==='right'?510:62,y=look.sample==='shuttlers-green'?250:168
  ctx.save();ctx.translate(x+70,y+70);ctx.rotate(look.id==='collage'?-.08:0)
  ctx.scale(Math.min(1,.84+(t-visible.at)*.8),Math.min(1,.84+(t-visible.at)*.8))
  ctx.fillStyle=visible.color||look.accent
  ctx.beginPath();ctx.roundRect(-70,-70,140,140,look.id==='collage'?9:27);ctx.fill()
  if(visible.img){ctx.save();ctx.beginPath();ctx.roundRect(-64,-64,128,128,17);ctx.clip();cover(ctx,visible.img,-64,-64,128,128);ctx.restore()}
  else{ctx.font='900 92px Arial';ctx.fillStyle=look.surface;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(visible.symbol,0,4)}
  ctx.restore()
 }
 if(!cue)return
 const words=cue.text.split(/\s+/), groupSize=7, pages=Math.ceil(words.length/groupSize)
 const page=Math.min(pages-1,Math.floor((t-cue.start)/Math.max(.1,cue.end-cue.start)*pages))
 const group=words.slice(page*groupSize,(page+1)*groupSize), end=group.pop()||''
 const lead=group.join(' '), y=look.sample==='scene-warm'?925:look.sample==='shuttlers-green'?985:look.id==='startup'?1010:970
 ctx.save()
 const reveal=Math.min(1,(t-cue.start)/.18)
 ctx.globalAlpha=.2+.8*reveal
 const side=look.placement==='side', left=!side||index%2===0
 ctx.translate(look.id==='collage'||look.entrance==='slide'?(1-reveal)*-65:0,(1-reveal)*(look.entrance==='rise'?88:26))
 ctx.textAlign=side?(left?'left':'right'):'center';ctx.textBaseline='middle'
 ctx.lineJoin='round';ctx.lineWidth=9;ctx.strokeStyle='#100b17dd'
 if(look.id!=='editorial'&&!look.sample){
  ctx.fillStyle=look.surface+'ef'
  ctx.beginPath();ctx.roundRect(44,y-55,632,160,look.id==='collage'?9:29);ctx.fill()
 }
 const tx=side?(left?73:647):W/2
 const shown=look.entrance==='type'?end.slice(0,Math.max(1,Math.ceil(end.length*Math.min(1,(t-cue.start)/.4)))):end
 if(look.sample){ctx.shadowColor='#100b17';ctx.shadowBlur=16}
 if(lead){ctx.font='700 52px "'+look.font+'"';ctx.strokeText(lead,tx,y,side?480:600);ctx.fillStyle=look.ink;ctx.fillText(lead,tx,y,side?480:600)}
 ctx.font=(look.id==='editorial'?'italic ':'')+'800 75px "'+look.emphasis+'"'
 ctx.strokeText(shown,tx,lead?y+63:y,side?510:600);ctx.fillStyle=look.accent;ctx.fillText(shown,tx,lead?y+63:y,side?510:600)
 ctx.restore()
}
export async function renderFile(file,look,cues,art,trim,progress,signal) {
 if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream||!window.AudioContext)throw Error('This browser cannot export edits. Try desktop Chrome or Edge.')
 const url=URL.createObjectURL(file), v=document.createElement('video')
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H
 const ctx=canvas.getContext('2d'), audio=new AudioContext()
 let stream, rec, frame, interval
 const cancel=()=>{v.pause();if(rec&&rec.state!=='inactive')rec.stop()}
 signal?.addEventListener('abort',cancel,{once:true})
 const check=()=>{ if(signal?.aborted)throw new DOMException('Export cancelled','AbortError') }
 try{
  const wake=audio.resume()
  v.playsInline=true;v.preload='auto';const loaded=event(v,'loadedmetadata')
  v.src=url
  await loaded;await wake;check()
  if(!Number.isFinite(v.duration)||v.duration>90.1)throw Error('Choose a video under 90 seconds.')
  const dest=audio.createMediaStreamDestination()
  audio.createMediaElementSource(v).connect(dest)
  stream=canvas.captureStream(30)
  dest.stream.getAudioTracks().forEach(track=>stream.addTrack(track))
  const formats=['video/mp4;codecs=avc1.42001E,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm','video/mp4']
  const type=formats.find(x=>MediaRecorder.isTypeSupported(x))
  if(!type)throw Error('No compatible export format was found in this browser.')
  const selected=await Promise.all(art.map(async a=>{if(!a.url)return a;const img=new Image();img.src=a.url;try{await img.decode();return {...a,img}}catch{return null}}))
  check()
  const valid=selected.filter(Boolean)
  rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:3700000,audioBitsPerSecond:128000})
  const parts=[], done=new Promise((res,rej)=>{rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};rec.onstop=()=>res(new Blob(parts,{type:rec.mimeType}));rec.onerror=()=>rej(Error('Could not encode the video.'))})
  done.catch(()=>{})
  const plan=cutPlan(cues,v.duration,trim), runtime=plan.reduce((sum,[a,b])=>sum+b-a,0)
  let completed=0
  const paint=()=>{drawLook(ctx,v,v.currentTime,look,cues,valid);frame=requestAnimationFrame(paint)}
  for(let i=0;i<plan.length;i++){
   const [a,b]=plan[i]
   check()
   if(Math.abs(v.currentTime-a)>.025){const seek=event(v,'seeked');v.currentTime=a;await seek}
   if(v.readyState<2)await event(v,'loadeddata')
   check()
   if(i===0){paint();rec.start(500)}else rec.resume()
   await v.play()
   await new Promise((res,rej)=>{
    const began=performance.now()
    interval=setInterval(()=>{
     if(signal?.aborted||v.currentTime>=b-.018||v.ended){clearInterval(interval);res()}
     else if(performance.now()-began>(b-a)*2000+8000){clearInterval(interval);rej(Error('Video playback stalled while exporting.'))}
     else progress(Math.min(.99,(completed+v.currentTime-a)/runtime))
    },28)
   })
   check()
   v.pause();completed+=b-a
   if(i<plan.length-1)rec.pause()
  }
  rec.stop()
  const blob=await done
  if(!blob.size)throw Error('Export was empty. Try a shorter clip.')
  progress(1);return {blob,extension:type.includes('mp4')?'mp4':'webm'}
 }finally{
  signal?.removeEventListener('abort',cancel)
  clearInterval(interval);cancelAnimationFrame(frame);cancel()
  stream?.getTracks().forEach(x=>x.stop())
  v.removeAttribute('src');v.load();URL.revokeObjectURL(url);await audio.close()
 }
}
