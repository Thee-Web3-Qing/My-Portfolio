import { timingSafeEqual } from 'node:crypto'
import { db } from './payments.js'

const directions={
 editorial:'A cinematic cutout with editorial photography and a restrained palette',
 collage:'A playful paper-cut collage with tactile edges and simple silhouettes',
 startup:'A clean editorial explainer graphic with geometric shapes and strong contrast',
}
export default async function editArtwork(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 const secret=process.env.QUTLINE_ART_INVITE
 const key=process.env.QUTLINE_OPENAI_API_KEY
 const available=Boolean(secret?.length>=24&&key&&process.env.DATABASE_URL)
 if(req.method==='GET')return res.status(200).json({available})
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed.'})
 if(!available)return res.status(503).json({error:'AI artwork is not enabled.'})
 const {invite,brief,preset}=req.body&&typeof req.body==='object'?req.body:{}
 const candidate=typeof invite==='string'&&invite.length<=150?Buffer.from(invite):Buffer.alloc(0)
 const expected=Buffer.from(secret)
 if(candidate.length!==expected.length||!timingSafeEqual(candidate,expected))return res.status(403).json({error:'This invite code is not valid.'})
 if(typeof brief!=='string'||brief.trim().length<5||brief.length>400||!Object.hasOwn(directions,preset))return res.status(400).json({error:'Enter a short illustration brief and choose a style.'})
 try{
  const sql=db()
  const used=await sql`INSERT INTO qutline_art_usage(day,attempts) VALUES ((now() AT TIME ZONE 'UTC')::date,1)
    ON CONFLICT(day) DO UPDATE SET attempts=qutline_art_usage.attempts+1
    WHERE qutline_art_usage.attempts<4 RETURNING attempts`
  if(!used.length)return res.status(429).json({error:'Today’s four-image beta limit has been reached.'})
  const r=await fetch('https://api.openai.com/v1/images/generations',{
   method:'POST',signal:AbortSignal.timeout(95000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:JSON.stringify({model:'gpt-image-1',prompt:directions[preset]+'. One centered asset for a short video. No typography, logos or marks. Artwork brief: '+brief.trim(),size:'1024x1024',output_format:'webp',output_compression:80,quality:'low',n:1})
  })
  if(!r.ok)return res.status(502).json({error:'The image provider could not generate this illustration.'})
  const payload=(await r.json())?.data?.[0]?.b64_json
  if(typeof payload!=='string'||payload.length>4e6)return res.status(502).json({error:'No usable illustration was returned.'})
  const img=Buffer.from(payload,'base64')
  if(img.length<16||img.toString('ascii',0,4)!=='RIFF'||img.toString('ascii',8,12)!=='WEBP')return res.status(502).json({error:'The illustration returned in an unexpected format.'})
  res.setHeader('Content-Type','image/webp')
  return res.status(200).end(img)
 }catch{return res.status(502).json({error:'Illustration generation is temporarily unavailable.'})}
}
