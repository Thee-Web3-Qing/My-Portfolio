export const LIMIT = 90
export const FONTS = [
 ['Arial','Clean Sans'], ['Georgia','Editorial Serif'], ['Impact','Condensed Display'],
 ['Courier New','Mono'], ['Trebuchet MS','Humanist Sans'],
]
export const STYLES = [
 { id:'editorial', name:'Red Editorial', note:'Cinematic type, tight pacing', ink:'#fff6e9', accent:'#ff947e', surface:'#451b20', font:'Arial', emphasis:'Georgia', icon:'Aa' },
 { id:'collage', name:'Creative Collage', note:'Paper cuts and playful motion', ink:'#fff6e8', accent:'#ffcc67', surface:'#4f3c6d', font:'Trebuchet MS', emphasis:'Georgia', icon:'✦' },
 { id:'startup', name:'Startup Editorial', note:'Founder-story titles and milestones', ink:'#ffffff', accent:'#b9ec93', surface:'#234034', font:'Arial', emphasis:'Courier New', icon:'↗' },
]
export const PALETTES = [
 ['Terracotta','#fff0df','#ff986b','#55282a'], ['Cobalt','#f2f7ff','#a6ccff','#223261'],
 ['Matcha','#edfadd','#c1f08f','#293d32'], ['Grape','#fff5ff','#efb7ff','#472a60'],
]
export function parseSrt(input) {
 return input.replace(/^\uFEFF/,'').replaceAll('\r','').split(/\n\s*\n/).flatMap(block=>{
  const lines=block.split('\n'), i=lines.findIndex(x=>x.includes('-->'))
  if(i<0)return []
  const seconds=s=>{
   const m=s.match(/(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{3})/)
   return m?Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number(m[4])/1000:NaN
  }
  const [start,end]=lines[i].split('-->').map(seconds), text=lines.slice(i+1).join(' ').replace(/<[^>]*>/g,'').trim()
  return text&&Number.isFinite(start)&&end>start?[{start,end,text:text.slice(0,240)}]:[]
 }).sort((a,b)=>a.start-b.start).slice(0,300)
}
export function cutPlan(cues,duration,trim) {
 if(!trim||!cues.length)return [[0,duration]]
 const plan=[]
 for(const cue of [...cues].sort((a,b)=>a.start-b.start)){
  const start=Math.max(0,cue.start-.20), end=Math.min(duration,cue.end+.22), prev=plan.at(-1)
  if(end<=start)continue
  if(prev&&start-prev[1]<.55)prev[1]=Math.max(end,prev[1])
  else plan.push([start,end])
 }
 return plan.length?plan:[[0,duration]]
}
export const SHAPES=[
 {id:'spark',name:'Spark',symbol:'✦',color:'#f7ba68'},
 {id:'arrow',name:'Growth Arrow',symbol:'↗',color:'#b8e8ba'},
 {id:'stamp',name:'Focus Rings',symbol:'◎',color:'#ecadbc'},
]
