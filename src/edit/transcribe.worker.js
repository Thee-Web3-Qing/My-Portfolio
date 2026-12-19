import { env, pipeline } from '@huggingface/transformers'
env.allowLocalModels=false
env.backends.onnx.wasm.numThreads=1
let model
self.onmessage=async ({data})=>{
 try{
  self.postMessage({note:'Loading the on-device speech model…'})
  model ||= pipeline('automatic-speech-recognition','onnx-community/whisper-tiny',{device:'wasm',dtype:'q8',revision:'ff4177021cc41f7db950912b73ea4fdf7d01d8e7'})
  let run
  try{run=await model}catch(error){model=null;throw error}
  self.postMessage({note:'Transcribing your clip on this device…'})
  const result=await run(data.audio,{return_timestamps:true,chunk_length_s:20,stride_length_s:4})
  const cues=(result.chunks||[]).map(({timestamp:[start,end],text})=>({start,end:end??data.duration,text:text.trim()}))
    .filter(c=>c.text&&Number.isFinite(c.start)&&c.end>c.start)
  self.postMessage({cues})
 }catch{self.postMessage({error:'Auto-captions did not load on this device. You can import an SRT or try a desktop browser.'})}
}
