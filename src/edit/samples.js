import { STYLES, SHAPES } from './settings.js'

const base=STYLES.find(s=>s.id==='startup')
const entries=[
 ['scene-warm','Warm Product Editorial','Warm Product Editorial','Cream type, moving product cards, and emphasis in open space.', '#fff0df','#ff986b','#55282a','Arial','Georgia','side','type','right'],
 ['piggy-blue','Cobalt Milestone Editorial','Cobalt Milestone Editorial','Cobalt colour, split headlines and type that rises on key beats.', '#eff8ff','#9ecaff','#203a79','Arial','Impact','centre','rise','left'],
 ['chowdeck-green','Green Founder Editorial','Green Founder Editorial','Glow-accented type below the speaker and side-entering visuals.', '#f2fff7','#baf2a5','#163f2b','Trebuchet MS','Georgia','centre','slide','right'],
 ['shuttlers-green','Route-led Editorial','Route-led Editorial','Stacked headline and side cards for people, product and milestones.', '#f5fff8','#a5e8ae','#123b34','Arial','Courier New','side','rise','left'],
]
export const SAMPLE_LOOKS=Object.freeze(entries.map(([id,name,label,description,ink,accent,surface,font,emphasis,placement,entrance,artSide])=>
 Object.freeze({id,name,label,description,look:Object.freeze({...base,ink,accent,surface,font,emphasis,placement,entrance,artSide,sample:id})})))
export function getSample(id){return typeof id==='string'?SAMPLE_LOOKS.find(s=>s.id===id):undefined}

// A sample's treatment is reusable. Client logos, people, and product footage are not.
export function standardArtwork(cues,duration=90){
 const motifs=[
  [/build|grow|launch|progress|earn|raise|percent|million|revenue|sell/i,'arrow'],
  [/video|edit|design|create|image|caption|tool|camera|clip/i,'spark'],
  [/people|team|community|audience|founder|driver|route|customer/i,'stamp'],
 ]
 const result=[]
 for(const cue of cues){
  const pattern=motifs.find(([re])=>re.test(cue.text))
  if(!pattern||cue.start>=duration-1||result.length>=4||result.some(a=>Math.abs(a.at-cue.start)<5))continue
  const shape=SHAPES.find(x=>x.id===pattern[1])
  result.push({id:shape.id,at:cue.start,symbol:shape.symbol,color:shape.color})
 }
 return result
}
