import { getSample, standardArtwork } from '../../src/edit/samples.js'
import { STYLES, FONTS, SHAPES } from '../../src/edit/settings.js'
const cleanColor=x=>typeof x==='string'&&/^#[\da-f]{6}$/i.test(x)
const time=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=90.25
const fonts=new Set(FONTS.map(([name])=>name))
const styles=new Map(STYLES.map(s=>[s.id,s]))
const images=/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/
export function sanitizeSettings(value){
 const selected=styles.get(value?.look?.id)
 if(!selected)throw Error('Select a valid editing style.')
 const look={...selected}
 for(const k of ['font','emphasis'])if(fonts.has(value.look[k]))look[k]=value.look[k]
 for(const k of ['ink','accent','surface'])if(cleanColor(value.look[k]))look[k]=value.look[k]
 const cues=Array.isArray(value.cues)?value.cues.slice(0,300).filter(x=>x&&time(x.start)&&time(x.end)&&x.end>x.start&&typeof x.text==='string').map(({start,end,text})=>({start,end,text:text.slice(0,240)})).sort((a,b)=>a.start-b.start):[]
 let budget=10_000_000
 const assets=Array.isArray(value.assets)?value.assets.slice(0,12).filter(a=>a&&time(a.at)).flatMap(a=>{
  if(typeof a.data==='string'&&a.data.length<3_000_000&&a.data.length<=budget&&images.test(a.data)){
   budget-=a.data.length
   return [{at:a.at,data:a.data}]
  }
  const shape=SHAPES.find(x=>x.id===a.id)
  return shape?[{at:a.at,symbol:shape.symbol,color:shape.color}]:[]
 }):[]
 return {look,cues,assets,trim:selected.id!=='startup'&&value.trim===true}
}

export function sanitizeStandardOrder(raw,sampleId){
 const sample=getSample(sampleId)
 if(!sample)throw Error('This order has no valid sample.')
 const normalized=sanitizeSettings({look:sample.look,cues:raw?.cues})
 return {look:{...sample.look},cues:normalized.cues,assets:standardArtwork(normalized.cues),trim:false}
}
