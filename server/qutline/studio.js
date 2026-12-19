import { renderFile } from '../../src/edit/render.js'
window.renderJob=async (settings)=>{
 const file=document.querySelector('#source').files[0]
 const assets=settings.assets.map(a=>a.data?{...a,url:a.data}:a)
 const result=await renderFile(file,settings.look,settings.cues,assets,settings.trim,()=>{},AbortSignal.timeout(230000))
 const url=URL.createObjectURL(result.blob)
 const link=document.createElement('a');link.href=url;link.download='studio.'+result.extension
 document.body.append(link);link.click()
 setTimeout(()=>URL.revokeObjectURL(url),5000)
}
