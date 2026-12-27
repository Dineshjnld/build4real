// Only carry public role labels and timing metadata into Mission control.
// A parent span links an actual call. Run order alone does not imply a handoff.
// Both inspectors use this allowlist. Unknown tools never supply their own labels.
export const networkNodes=new Map([
 ['navigator',{title:'Navigator',description:'Routes your question to a specialist.'}],
 ['directory_scout',{title:'Directory scout',description:'Finds companies, roles and upcoming events by city.'}],
 ['website_read_directory',{title:'Directory search',description:'Reads public employer, job and event indexes.'}],
 ['hackathon_board',{title:'Deadline Desk peer',description:'Federated HTTPS partner agent for live hackathon and prize contest deadlines (zero PII).'}],
 ['matcher',{title:'Task matcher',description:'Filters sample tasks by skill and available time.'}],
 ['website_read_open_tasks',{title:'Read tasks',description:'Reads open tasks from the fictional project board.'}],
 ['referral_guide',{title:'Referral guide',description:'Finds a practice question about testing, debugging or ownership.'}],
 ['website_read_referral_example',{title:'Sample question',description:'Reads a fictional referral question by topic. It cannot access candidate notes or messages.'}],
 ['project_lead',{title:'Project lead',description:'Looks up a sample project by ID and explains what the reviewer expects.'}],
 ['website_read_project_brief',{title:'Project brief',description:'Reads the first task and review criteria for a fictional project. It cannot join a team or post updates.'}],
 ['website_confirm_sample_commitment',{title:'Confirm sample commitment',description:'Records a fictional sample commitment locally after explicit visitor confirmation. Never contacts real people or submits an application.'}]
])
export const networkName=id=>networkNodes.get(id)?.title
// Follow the published links rather than relying on the order of tool definitions.
export function networkBranches(tools){
 const specs=new Map((Array.isArray(tools)?tools:[]).filter(t=>networkNodes.has(t?.name)).map(t=>[t.name,t]))
 const children=id=>{
  const links=specs.get(id)?.tools
  return Array.isArray(links)?[...new Set(links)].filter(name=>specs.has(name)||networkNodes.has(name)):[]
 }
 return children('navigator').filter(id=>id!=='navigator'&&!id.startsWith('website_'))
  .map(id=>[id,children(id).filter(name=>name.startsWith('website_')||!specs.has(name))])
}
const labels=new Map([
 ['run','Ask AI'],['agent','Agent'],['model_call','Model'],['remote_call','Partner agent'],
 ['tool','Tool'],['tool_call','Tool'],['rest_call','Service']
])
const channels=new Map([
 ['agent','Delegation'],['model_call','Model call'],['remote_call','Partner call'],
 ['tool','Tool call'],['tool_call','Tool call'],['rest_call','Service call']
])
const label=span=>networkName(span.agent)||networkName(span.tool)||labels.get(span.kind)
function rootId(span,spans){
 for(let i=0;i<32&&spans.has(span.parent);i++)span=spans.get(span.parent)
 return span.id
}
export function practiceRun(span,spans){
 if(span.mock)return true
 if(!(spans instanceof Map))return false
 const id=rootId(span,spans)
 for(const s of spans.values())if(s.mock&&rootId(s,spans)===id)return true
 return false
}
export function traceCalls(trace){
 const spans=trace?.spans
 if(!(spans instanceof Map))return []
 // The runner wraps a specialist or sandbox invocation in a tool span.
 // Count one call for the actual invocation, retaining standalone tool calls.
 const wrappers=new Set(),scripted=new Set()
 for(const span of spans.values()){
  if(channels.has(span.kind)&&spans.get(span.parent)?.kind==='tool')wrappers.add(span.parent)
  if(span.mock)scripted.add(rootId(span,spans))
 }
 const calls=[]
 for(const span of spans.values()){
  if(!channels.has(span.kind)||wrappers.has(span.id))continue
  let source=spans.get(span.parent)
  if(source?.kind==='tool'&&wrappers.has(source.id))source=spans.get(source.parent)
  if(!source||!label(source))continue
  const demo=scripted.has(rootId(span,spans))
  const status=span.interrupted?'Stopped':span.status==='running'?'Running':span.status==='ok'?'Completed':'Failed'
  const wall=performance.timeOrigin+span.startedAt
  const elapsed=span.durationMs
  calls.push({from:label(source),to:label(span),channel:channels.get(span.kind),
   status,demo,at:Number.isFinite(wall)?wall:null,
   duration:Number.isFinite(elapsed)&&elapsed>=0?elapsed:null})
 }
 return calls.reverse()
}

const localPlan=event=>event.detail==='Network'&&event.name.startsWith('Personal agent · ')&&/\b(sample|practice)\b/i.test(event.name)
export const isDemo=event=>localPlan(event)||/^(Demo|Practice) · /.test(event.name)||/^Scripted /.test(event.detail)||
 (event.detail==='AG-UI · Referral agent'&&['Match profiles','Screen candidates'].includes(event.name))

export function recordedSteps(runs){
 // Studio and referral emitters expose step boundaries, not parent span IDs.
 return runs.flatMap(run=>{
  const demo=isDemo(run)
  const channel=localPlan(run)?'Local plan':run.name.startsWith('Personal agent · ')?'Personal agent':
   /^(?:Demo · )?Team skill match$/.test(run.name)?'Skill matching':
   run.detail==='AG-UI · Referral agent'?'Referral agent':
   /^\d+ listings$/.test(run.detail)?'Studio':demo&&/sample team plan$/.test(run.name)?'Project demo':demo&&/^(Demo|Practice) · /.test(run.name)?'Referral demo':''
  return channel?[{name:run.name,channel,demo,status:run.status,at:Date.parse(run.at),duration:run.duration}]:[]
 })
}
