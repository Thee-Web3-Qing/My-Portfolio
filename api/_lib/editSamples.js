import { SAMPLE_LOOKS } from '../../src/edit/samples.js'
const publicHosts=new Set(['www.youtube.com','youtube.com','youtu.be','vimeo.com','www.instagram.com','www.tiktok.com'])
function validateUrl(value,privatePreview){
 try{
  const u=new URL(value)
  if(u.protocol!=='https:'||u.username||u.password)return null
  if(publicHosts.has(u.hostname))return u.href
  if(privatePreview&&u.hostname==='drive.google.com'&&/^\/file\/d\/[\w-]+\/view$/.test(u.pathname))return u.origin+u.pathname
 }catch{}
 return null
}
export function getEditSamples(env=process.env){
 const privatePreview=env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF==='qutline-edit-studio'
 let links={}
 try{links=JSON.parse((privatePreview?env.QUTLINE_PREVIEW_REELS:env.QUTLINE_PUBLIC_REELS)||'{}')}catch{}
 return SAMPLE_LOOKS.map(({id,name,label,description})=>({
  id,name,label,description,url:validateUrl(links?.[id],privatePreview)
 }))
}
export default function editSamples(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed.'})
 return res.status(200).json({samples:getEditSamples()})
}
