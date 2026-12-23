import {isOpen,questions} from './referral-agents.js'

// Render only the participant's referral snapshot. Private notes stay behind the
// existing preview and approval controls. Human chat has its own thread below.
function node(tag,style,text){
 const el=document.createElement(tag)
 if(style)el.className=style
 if(text!=null)el.textContent=text
 return el
}

const clean=value=>typeof value==='string'?value.trim():''
const years=n=>n+' '+(n===1?'year':'years')
const dateFormat=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})

function addTime(target,value){
 const ms=Date.parse(value)
 if(!Number.isFinite(ms))return
 const time=node('time','rx-time',dateFormat.format(ms))
 time.dateTime=new Date(ms).toISOString()
 target.append(time)
}

function participants(thread,profile){
 // Even if an old snapshot contains an alias, never use it without both approvals.
 const peer=thread.mine===true&&thread.theirs===true?clean(thread.peer):''
 const owner=clean(profile?.alias)
 const agent=(alias,fallback)=>alias?alias+'’s agent':fallback
 return {
  connected:!!peer,
  seeker:agent(thread.provider?peer:owner,thread.provider?'Seeker agent':'Your agent'),
  provider:agent(thread.provider?owner:peer,thread.provider?'Your agent':'Referrer agent')
 }
}

function state(thread,offer,connected){
 if(connected)return ['Connected','Both people approved the introduction. You can message each other below.','done']
 if(thread.removed||thread.eligible===false||!isOpen(offer))
  return ['Unavailable','The listing or eligibility changed. You can close this request.','closed']
 if(offer.topic&&!thread.decision)return thread.provider
  ?['Awaiting reply','The applicant can share one saved answer or skip the question before you review the introduction.','waiting']
  :['Reply needed','Review the draft or skip the question. Your agent needs your permission to share an answer.','action']
 if(thread.mine)return ['Awaiting approval','You approved the introduction. The other person still needs to approve.','waiting']
 return ['Review introduction',thread.theirs?'The other person approved. You decide whether to connect.':'If you want to connect, approve the introduction below.','action']
}

function badge([label,,tone]){
 return node('span','rx-state rx-'+tone,label)
}

function entry(style,name,role,event,at,body,caption){
 const item=node('li','rx-entry rx-'+style)
 const avatar=node('span','rx-avatar',Array.from(name)[0]?.toUpperCase())
 avatar.setAttribute('aria-hidden','true')
 const content=node('div','rx-copy')
 const header=node('div','rx-speaker')
 header.append(node('bdi','rx-name',name),node('span','rx-role',role))
 addTime(header,at)
 content.append(header,node('div','rx-event',event),node('div','rx-body',body))
 if(caption)content.append(node('div','rx-meta',caption))
 item.append(avatar,content)
 return item
}

function response(thread,seeker){
 const shared=thread.decision==='share'&&clean(thread.evidence)
 if(shared)return entry('response',seeker,'Applicant','Answer shared',thread.answeredAt,thread.evidence,
  'Shared with permission · Self-reported project note')
 const withdrawn=thread.decision==='withdrawn'
 if(withdrawn||thread.decision==='decline')return entry('response',seeker,'Applicant',
  withdrawn?'Withdrawn':'Skipped',thread.answeredAt,
  withdrawn?'Answer withdrawn by the applicant.':'Question skipped. No note was shared.')
 return null
}

export function referralExchange(thread,offer,profile,controls){
 const section=node('section','rx-thread')
 section.setAttribute('aria-label','Private agent exchange')
 if(thread.removed||!offer||thread.offer!==offer.id||!profile){
  section.append(node('div','rx-meta','This exchange is unavailable.'))
  return section
 }
 const people=participants(thread,profile)
 const current=state(thread,offer,people.connected)
 const header=node('div','rx-head')
 header.append(node('h4','rx-title','Private agent exchange'),badge(current))
 const privacy=people.connected?'Only participants can see this exchange.':
  'Only participants can see this exchange. Aliases stay hidden until both people approve.'
 section.append(header,node('div','rx-privacy',privacy))

 const log=node('ol','rx-log')
 log.setAttribute('aria-label','Referral transcript')
 if(clean(thread.answer)){
  const details=[clean(offer.skill),Number.isFinite(thread.years)?years(thread.years)+' reported':'',
   Number.isFinite(offer.minimum)?'Minimum '+years(offer.minimum):''].filter(Boolean).join(' · ')
  log.append(entry('project',people.seeker,'Applicant','Project shared',thread.created,thread.answer,details))
 }
 const hasQuestion=Object.hasOwn(questions,offer.topic)
 if(hasQuestion){
  log.append(entry('question',people.provider,'Referrer','Automatic question',thread.created,questions[offer.topic]))
  const reply=response(thread,people.seeker)
  if(reply)log.append(reply)
 }
 if(log.childElementCount)section.append(log)
 const next=node('div','rx-next')
 // Keep the original nodes and handlers so the consent dialog still checks
 // the current request, capability and note revision on every disclosure.
 const canPreview=!thread.decision&&!thread.mine&&!thread.theirs&&!thread.peer&&current[2]==='action'
 const canWithdraw=thread.decision==='share'&&clean(thread.evidence)
 const hasControls=controls&&hasQuestion&&!thread.provider&&(canPreview||canWithdraw)
 if(hasControls)next.append(controls)
 if(!hasControls||!canPreview)next.append(node('div','rx-guidance',current[1]))
 section.append(next)
 return section
}

// The activity tab is an index, never a second copy of project or note content.
export function referralActivity(data,open){
 const profile=data?.profile,refs=data?.referrals
 if(!profile)return null
 const section=node('section','rx-activity')
 const head=node('div','rx-head')
 const browse=node('a','rx-browse','View referrals')
 browse.href='#referrals'
 head.append(node('h3','rx-title','Referral exchanges'),browse)
 section.append(head)
 const unavailable=refs?.restricted||[profile.expires,refs?.expires].some(date=>Date.parse(date)<=Date.now())
 if(unavailable||!Array.isArray(refs?.threads)||!Array.isArray(refs?.offers)){
  section.append(node('div','rx-meta',refs?.restricted?'Referrals are restricted for this profile.':'Refresh your workspace to check for referral exchanges.'))
  return section
 }
 const offers=new Map(refs.offers.map(offer=>[offer.id,offer]))
 const latest=t=>Date.parse(t.answeredAt)||Date.parse(t.created)||0
 const threads=refs.threads.filter(t=>t?.id&&offers.has(t.offer)).sort((a,b)=>latest(b)-latest(a))
 if(!threads.length){
  section.append(node('div','rx-meta','No referral exchanges yet. When you send or receive a request, you can review it here.'))
  return section
 }
 const list=node('ul','rx-list')
 for(const thread of threads){
  const offer=offers.get(thread.offer)
  const people=participants(thread,profile)
  const current=state(thread,offer,people.connected)
  const item=node('li','rx-item')
  const summary=node('div','rx-copy')
  const job=clean(offer.job)||'Referral request'
  summary.append(node('div','rx-job',job),node('div','rx-meta',people.seeker+' ↔ '+people.provider))
  addTime(summary,thread.answeredAt||thread.created)
  item.append(summary,badge(current))
  if(typeof open==='function'){
   const button=node('button','rx-open','Open exchange')
   button.type='button'
   button.setAttribute('aria-label','Open exchange for '+job)
   button.addEventListener('click',()=>open(thread.id))
   item.append(button)
  }
  list.append(item)
 }
 section.append(list)
 return section
}
