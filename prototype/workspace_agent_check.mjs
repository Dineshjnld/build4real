import assert from 'node:assert/strict'
import {relatedSkills,excerpts} from './assets/skill-library.js'
import {challenge,draftReply,routeDeskQuery,shortlistReferrals,jobPicks,indexedRoles,searchRoles} from './assets/referral-agents.js'

const now=Date.parse('2026-12-20T12:00Z')
const current={id:'1',role:'Trainee',company:'Example',city:'Hyderabad',skills:['Python'],years:[0,1],checked:new Date(now).toISOString(),board:'example',url:'https://example.org'}
const related={...current,id:'2',role:'Associate',years:null}
const other={...current,id:'3',skills:['Java']}
const memory={skill:'Python',interest:'Trainee',years:1}
const index=indexedRoles([
 related,other,current,{...current,id:'4',years:[2,3]},
 {...current,id:'curated-1'},
 {...current,id:'5',checked:new Date(now-86400000).toISOString()},
 {...current,id:'6',checked:new Date(now+1).toISOString()},
 {...current,id:'7',deadline:new Date(now).toISOString()}
],now)
assert.equal(index.length,4)
const picks=jobPicks(index,memory)
const multiple={...memory,skills:[{skill:'Java',years:1,enabled:true},{skill:'Ruby',years:4,enabled:false}]}
const oneJob={...current,skills:['Python','Java','Java','Go','Ruby']}
const multiPicks=jobPicks([oneJob,{...oneJob,years:[2,3]},{...oneJob,skills:['Ruby']}],multiple)
assert.equal(multiPicks.length,1)
assert.deepEqual(multiPicks[0].skills,['Python','Java'])
assert.deepEqual(relatedSkills(multiPicks,'Python'),[['Go',1],['Java',1],['Ruby',1]])
assert.deepEqual(excerpts('I built a CLI in Java.\nEmail someone@example.org\nTel +1234567890123\nI built a CLI in Java.'),['I built a CLI in Java.'])
assert.deepEqual(excerpts('This is binary\0material.'),[])
assert.deepEqual(picks.map(p=>p.r.id),['1','2'])
assert.ok(picks[1].reasons.includes('Verify experience'))
assert.deepEqual(jobPicks(index,{...memory,paused:true}),[])
const query=routeDeskQuery('Find Python roles in Hyderabad')
assert.deepEqual(searchRoles(index,query.terms).map(r=>r.id),['2','1','4'])
assert.equal(routeDeskQuery('My job picks').filter,'picks')
assert.deepEqual(routeDeskQuery('Show my alerts'),{view:'Matches',filter:'alerts'})
assert.equal(routeDeskQuery('Mark my alerts read'),null)
assert.deepEqual(routeDeskQuery('Watch jobs in Kakinada'),{map:'roles',watch:{tool:'jobs',city:'kakinada'}})
assert.deepEqual(routeDeskQuery('Monitor referrals in New York.'),{map:'roles',watch:{tool:'referrals',city:'new york'}})
assert.equal(routeDeskQuery('Watch jobs in Kakinada and send messages'),null)
assert.equal(routeDeskQuery('Monitor my inbox'),null)
assert.deepEqual(routeDeskQuery('Compare Kakinada vs. Nellore'),{map:'roles',watch:{cities:['kakinada','nellore']}})
assert.deepEqual(routeDeskQuery('Monitor referrals in London, Cape Town and Toronto'),{map:'roles',watch:{tool:'referrals',cities:['london','cape town','toronto']}})
assert.deepEqual(routeDeskQuery('Watch jobs in Kakinada and Nellore'),{map:'roles',watch:{tool:'jobs',cities:['kakinada','nellore']}})
for(const q of ['Compare London','Compare London, London','Watch jobs in A,B,C,D,E,F','Compare Pune and Hyderabad and apply','Watch jobs in A,,B'])assert.equal(routeDeskQuery(q),null)
assert.deepEqual(routeDeskQuery('Map my referrals'),{map:'referrals'})
assert.deepEqual(routeDeskQuery('Show my job picks on the map'),{map:'picks'})
assert.deepEqual(routeDeskQuery('Map Python roles in Hyderabad'),{map:'roles',terms:['python','hyderabad']})
assert.equal(routeDeskQuery('Pending approvals').filter,'pending')
assert.equal(routeDeskQuery('Review questions').filter,'questions')
assert.equal(routeDeskQuery('My chats').filter,'connected')
assert.deepEqual(routeDeskQuery('Show my interviews'),{view:'Inbox',filter:'outcomes',stage:'Interviewing'})
assert.equal(routeDeskQuery('My outcomes').filter,'outcomes')
assert.equal(routeDeskQuery('My offer received').stage,'Offer received')
assert.equal(routeDeskQuery('Explain matches').filter,'explain')
for(const input of ['Send my notes','Approve all requests','Share testing notes','Delete my profile','Block member','Report member','Mark hired','Update outcome','Close request']){
 assert.equal(routeDeskQuery(input),null)
}
const offer={id:'o',job:'Trainee',topic:'testing',minimum:1,skill:'Python'}
const thread={id:'t',offer:'o',provider:false}
assert.equal(shortlistReferrals([offer],[],memory).length,1)
const noJobs={...memory,tools:{jobs:false,referrals:true}}
const noOffers={...memory,tools:{jobs:true,referrals:false}}
assert.deepEqual(jobPicks(index,noJobs),[])
assert.deepEqual(jobPicks(index,noOffers),picks)
assert.equal(shortlistReferrals([offer],[],noJobs).length,1)
assert.deepEqual(shortlistReferrals([offer],[],noOffers),[])
assert.deepEqual(shortlistReferrals([offer],[thread],memory),[])
assert.deepEqual(shortlistReferrals([offer],[],{...memory,paused:true}),[])
assert.deepEqual(shortlistReferrals([{...offer,available:false}],[],memory),[])
assert.deepEqual(shortlistReferrals([{...offer,maximum:0}],[],memory),[])
assert.deepEqual(shortlistReferrals([{...offer,source:current.url,until:'2000-01-01T00:00:00Z'}],[],memory),[])
for(const topic of ['constructor','__proto__','private','']){
 assert.equal(challenge({...offer,topic},thread),null)
}
const task=challenge(offer,thread)
assert.equal(await draftReply(task,'v',async()=>({debugging:'Different topic'})),null)
const result=await draftReply(task,'v',async (rev,topic)=>{
 assert.equal(topic,'testing')
 assert.equal(rev,'v')
 return {testing:'<b>Untrusted note</b>',debugging:'Private'}
})
assert.equal(result.answer,'<b>Untrusted note</b>')
assert.deepEqual(result.grant,{id:'t',op:'respond_screening',revision:'v',topic:'testing',decision:'share'})
console.log('PASS read-only intents, source freshness, eligibility, ranking, narrow evidence and abstention')
