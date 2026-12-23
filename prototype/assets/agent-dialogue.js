// Intent selection is local and read-only. A question can never grant permission to send.
export function intentFor(text,lastSearch=''){
 const q=text.normalize('NFKC').trim().replace(/\s+/g,' ').replace(/[.?!]+$/,'').toLowerCase()
 if(!q||/^(hi|hey|hello|thanks?|thank you|help|what can you do|who are you)$/.test(q))return {type:'help'}
 if(/\b(send|submit|approve|apply|share|withdraw|request an? introduction|delete|post|contact|email|message them|accept|decline|upload|forward|disclose|reveal)\b/.test(q))return {type:'review',project:/project|team/.test(q)}
 if(/\b(why|explain|requirements|what skills|how much experience|qualified|qualify|eligib\w*|salary|pay range)\b/.test(q)&&lastSearch)return {type:'explain',index:Math.max(0,Number(q.match(/\d+/)?.[0]||1)-1),pay:/salary|pay/.test(q)}
 if(/\b(logs?|history|activity|traces?|what did you do)\b/.test(q))return {type:'log'}
 if(/\b(alerts?|schedules?|automatic|monitor|watch|daily|weekly|every day)\b/.test(q))return {type:'schedule'}
 if(/\b(refer\w*|introduction\w*|approvals?|screening|evidence|requests?|questions?|pending|inbox|who asked|who needs a reply|replies|answers?)\b/.test(q))return {type:'referrals'}
 if(/\b(projects?|teams?|teammates?|collaborat\w*|tasks?|reviewers?|builders?|ship|build|discussion\w*)\b/.test(q))return {type:'projects'}
 if(/\b(messages?|conversations?|chats?|exchanges?)\b/.test(q))return {type:'exchanges'}
 const personal=/^(?:(?:show|find|search|suggest|recommend|match|check|give|list|what|which)\s+)?(?:are\s+)?(?:me\s+)?(?:my\s+)?(?:best |matched |recommended |suitable )?(?:jobs?|roles?|openings?|job picks|job matches)(?: for me| match my skills| match my profile| fit me| for my skills| match me)?$/.test(q)
 if(personal)return {type:'jobs',personal:true,query:''}
 if(/\b(my profile|my name|your name|who am i|my skills|my preferences|privacy|my data)\b/.test(q))return {type:'profile'}
 if(/^(?:show )?(?:more|more jobs|next|next page|next jobs)$/.test(q))return {type:'more'}
 if(lastSearch&&/^(?:only |just |how about |what about |in )?(remote|hybrid|on[- ]?site|entry[- ]?level)(?: ones| roles| jobs)?$/.test(q)){
  return {type:'jobs',query:(lastSearch.replace(/\b(remote|hybrid|on[- ]?site|entry[- ]?level)\b/gi,'')+' '+q.match(/remote|hybrid|on[- ]?site|entry[- ]?level/)[0]).trim().slice(0,160)}
 }
 if(/\b(who|how|when|why|what|where)\b/.test(q)&&!/\b(jobs?|roles?|openings?|developers?|vacanc\w*|hiring|remote)\b/.test(q))return {type:'help'}
 return {type:'jobs',query:q.replace(/\b(what|hiring|are there|suitable|suggest|recommend|recommended|please|can you|could you|job listings|job openings)\b/g,' ').replace(/\s+/g,' ').trim().slice(0,160)}
}
export function activeTeams(data){
 if(!data.profile||!(Date.parse(data.profile.expires)>Date.now()))return []
 return (data.projects||[]).filter(p=>['active','review','shipped'].includes(p.stage)&&
  (p.mine||p.requests?.length===1)&&p.requests?.some(r=>r.state==='accepted'))
}
export const agentActions=Object.freeze({
 routeMatch:['Network','Matched a sample task'],routeBrief:['Network','Checked the sample brief'],routeGuide:['Network','Selected a practice question'],
 networkDirectory:['Network','Called the directory scout'],networkMatch:['Network','Called the task matcher'],
 networkReferral:['Network','Called the referral guide'],networkBrief:['Network','Called the project lead'],
 planDraft:['Demo','Prepared a sample team plan'],planShare:['Demo','Approved a sample team plan'],planSkip:['Demo','Discarded a sample team plan'],
 demoDraft:['Demo','Prepared a sample answer'],demoShare:['Demo','Simulated an approved reply'],demoSkip:['Demo','Skipped a sample question'],
 search:['Jobs','Searched job listings'],personal:['Jobs','Checked job fit'],explain:['Jobs','Reviewed a job match'],
 team:['Projects','Checked team tasks'],teamPreview:['Projects','Prepared a team reply'],teamSend:['Projects','Sent a team update'],
 referral:['Referrals','Checked referral requests'],request_referral:['Referrals','Requested an introduction'],
 offer_referral:['Referrals','Opened a referral offer'],respond_screening:['Referrals','Responded to a question'],
 revoke_answer:['Referrals','Withdrew an answer'],approve_referral:['Referrals','Approved an introduction'],
 referral_note:['Referrals','Sent a message'],agent_memory:['Settings','Saved agent preferences'],
 edit_profile:['Settings','Updated preferences'],save_schedule:['Settings','Saved a schedule'],
 review:['Permissions','Requested owner review'],schedule:['Jobs','Checked scheduled searches']
})
const outcomes=['Completed','Failed','Needs review','Paused']
// The storage allowlist excludes aliases, user IDs, questions, recipients and private text.
export function safeEvent(key,status='Completed',count,duration=0,at=Date.now()){
 if(typeof key!=='string'||!Object.hasOwn(agentActions,key)||!outcomes.includes(status)||!Number.isFinite(at)||at<0||at>8640000000000000)return null
 return {key,status,count:Number.isSafeInteger(count)&&count>=0?count:null,at,
  duration:Number.isFinite(duration)?Math.round(Math.max(0,duration)):0}
}
