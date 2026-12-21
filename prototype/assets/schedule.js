// Earliest finish first maximizes the number of non-overlapping intervals.
export function schedule(rows,from,to,breakMinutes,now=Date.now()){
 const candidates=[],skipped={unknown:0,outside:0,conflict:0}
 for(const e of rows){
  const start=Date.parse(e.starts)
  if(!Number.isFinite(start)||!Number.isInteger(e.duration)||e.duration<=0||e.duration>1440){
   skipped.unknown++;continue
  }
  const end=start+e.duration*60000
  const day=new Date(start)
  const minute=day.getHours()*60+day.getMinutes()
  if(from>to&&minute<to)day.setDate(day.getDate()-1)
  const boundary=m=>new Date(day.getFullYear(),day.getMonth(),day.getDate(),0,m).getTime()
  if(start<=now||(from!==to&&(start<boundary(from)||end>boundary(to+(from>to?1440:0))))){
   skipped.outside++;continue
  }
  candidates.push({e,start,end})
 }
 const chosen=[]
 let free=now
 for(const item of candidates.sort((a,b)=>a.end-b.end||a.start-b.start)){
  if(item.start<free){skipped.conflict++;continue}
  chosen.push(item)
  free=item.end+breakMinutes*60000
 }
 return {chosen,skipped}
}
const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
const escapeText=text=>String(text).replace(/[\x00-\x1f\x7f]/g,' ').replace(/[\\,;]/g,'\\$&')
function fold(line){
 const encoder=new TextEncoder()
 let result='',size=0
 for(const ch of line){
  const bytes=encoder.encode(ch).length
  if(size+bytes>75){result+='\r\n ';size=1}
  result+=ch;size+=bytes
 }
 return result
}
export function calendar(chosen){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Build4Real//Contest planner//EN']
 for(const {e,start,end} of chosen){
  lines.push('BEGIN:VEVENT','UID:'+escapeText(e.url)+'-'+start+'@build4real.local',
   'DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(start),'DTEND:'+stamp(end),
   'SUMMARY:'+escapeText(e.name),'LOCATION:'+escapeText(e.city),
   'DESCRIPTION:'+escapeText(e.organizer+' · '+e.url),'END:VEVENT')
 }
 return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n')
}
