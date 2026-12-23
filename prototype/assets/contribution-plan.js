// A key-free coordinator for a fixed public task. Delegate only along edges
// in the loaded Neuro-SAN graph, through the same browser dispatcher as Ask AI.
import {buildToolTable,dispatchToolCall} from '../runtime/runner.js'

function route(network,action){
 const root=network.findFrontMan()
 for(const agent of network.getAgentSpec(root)?.tools||[]){
  if(typeof agent!=='string'||network.classifyTool(agent).kind!=='agent')continue
  const spec=network.getAgentSpec(agent)
  for(const tool of spec.tools||[]){
   if(typeof tool!=='string')continue
   const entry=network.classifyTool(tool)
   if(entry.kind==='toolbox'&&entry.spec?.toolbox==='website_'+action&&!entry.spec.args?.url)return {root,agent,tool}
  }
 }
 throw Error('No published path for this read.')
}

export async function runContributionPlan(engine,{skill,minutes,signal,notify=()=>{},pause=()=>{}}){
 const {base,network,manifest}=engine.top
 const {actions}=engine
 const ctx={network,manifest,actions,isTop:true,baseOrigin:base,slyData:{}}
 const call=async (action,args,reason)=>{
  signal.throwIfAborted()
  const path=route(network,action)
  const {root,agent,tool}=path
  // Do not discover or contact an external tool even if one is later published.
  const {toolByName}=await buildToolTable(ctx,{tools:[tool]},[],null)
  const entry=toolByName.get(tool)
  const cap=entry?.kind==='website'&&actions.entries.get(entry.ref)
  if(!cap||cap.name!==action||cap.effect!=='read'||cap.slyData.reads.length||cap.slyData.writes.length)throw Error('Expected a public read.')
  signal.throwIfAborted()
  const event={root,agent,tool,action,reason}
  notify({...event,phase:'running'})
  await pause()
  signal.throwIfAborted()
  const start=performance.now()
  const receipt=await dispatchToolCall(ctx,entry,args,null,[])
  signal.throwIfAborted()
  if(receipt?.status!=='succeeded'||!receipt.result?.sample)throw Error('Sample action unavailable.')
  const duration=Math.round(performance.now()-start)
  return {result:receipt.result,report:summary=>notify({...event,phase:'completed',summary,duration})}
 }
 const shortlist=await call('read_open_tasks',{skill,minutes},'Filter open tasks by '+skill+' and a '+minutes+' minute limit.')
 const task=shortlist.result.tasks[0]
 if(!task){
  shortlist.report('No matching task fits. The time limit was kept. No other agent was called.')
  return {outcome:'no-match'}
 }
 shortlist.report('Selected the shortest match, #'+task.id+' · '+task.title+' · '+task.minutes+' min.')
 const check=await call('read_project_brief',{id:task.id},'Check the chosen task and revision with the project lead.')
 const brief=check.result
 if(!brief.available||brief.id!==task.id||brief.revision!==task.revision){
  check.report('The task changed or closed. Start a new search before preparing a referral.')
  return {outcome:'stale'}
 }
 check.report(brief.reviewer+' will review '+brief.project+'. '+brief.done)
 const topic=/\btests?|fixture|assertion/i.test(brief.done)?'testing':/\b(bug|debug|fail|fix|error|missing|reject)/i.test(brief.title+' '+brief.brief)?'debugging':'ownership'
 const why={testing:'The review calls for test evidence.',debugging:'The brief describes a defect.',ownership:'The reviewer needs to know your contribution.'}
 const guide=await call('read_referral_example',{topic},why[topic]+' Prepare a '+topic+' question.')
 guide.report(guide.result.question+' Include '+guide.result.include.join(', ').toLowerCase()+'.')
 return {outcome:'ready',task:task.id,topic}
}
