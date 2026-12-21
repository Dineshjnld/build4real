import assert from 'node:assert/strict'
import {advice} from './assets/companion.js'
import {explainJob} from './assets/referral-agents.js'
import {privateDeskCommand,routeDeskQuery} from './assets/referral-agents.js'
for(const input of ['My shared answers','Show my disclosures','My chats','My progress','My job picks','Pending approvals','My alerts','Review questions','My offers','My referrals','My inbox']){
 const command=privateDeskCommand(input)
 assert.ok(command&&routeDeskQuery(command).view,input)
}
for(const input of ['Withdraw my answer','Share this note','delete my shared answers','Tell me about my private notes','my inbox with extra text'])assert.equal(privateDeskCommand(input),false,input)
for(const input of ['Python jobs','Find projects','Online hackathons','Hello',''])assert.equal(privateDeskCommand(input),null,input)
console.log('PASS private read commands, unsupported personal requests and public search separation')
import fs from 'node:fs'
import {performance} from 'node:perf_hooks'
import {roleLookup,guideCounts,jobPicks,createRoleDirectory,indexedRoles,relatedSearches} from './assets/referral-agents.js'

const dictionary=JSON.parse(fs.readFileSync(new URL('./assets/skill-terms.json',import.meta.url)))
const directory=createRoleDirectory()
const clock=Date.parse('2026-01-01T00:00:00Z')
const date=offset=>new Date(clock+offset).toISOString()
const base={city:'Kakinada',role:'Engineer',skills:['Python'],company:'Synthetic',url:'https://example.org',checked:date(0)}
const memory={skill:'Python',years:1,interest:'Engineer',project:'private detail',skills:[
 {skill:'Go',years:4,enabled:true},{skill:'Rust',years:3,enabled:false}]}
for(const skills of [['Rust'],['Python'],['Go'],['Python','Go'],[]]){
 for(const years of [null,[1,1],[2,null],[1,3],[5,8]]){
  const role={...base,skills,years}
  const report=explainJob(role,memory)
  assert.equal(report.matched,jobPicks([role],memory).length===1)
  assert.ok(!JSON.stringify(report).includes('private detail'))
  assert.ok(!JSON.stringify(report).includes('Rust'))
 }
}
assert.equal(explainJob(base,{...memory,paused:true}),null)
assert.equal(explainJob(base,{...memory,tools:{jobs:false}}),null)
assert.match(explainJob({...base,years:[3,6]},memory).notes[0],/below minimum/)
assert.match(explainJob({...base,skills:['Go'],years:[1,3]},memory).notes[0],/above maximum/)
console.log('PASS 25 job explanations agree with picks, paused tools and private notes excluded')
const rows=[
 {...base,id:'1',deadline:date(1000)},{...base,id:'2',checked:date(500),board:true},
 {...base,id:'3',checked:'invalid'},{...base,id:'4',deadline:'invalid'},
 {...base,id:'curated-1'},{...base,id:'5',url:'http://example.org'},{...base,id:'6'}
]
const at=offset=>directory(rows,dictionary,clock+offset)
const ids=snapshot=>snapshot.lookup(['py']).map(row=>row.id)
const first=at(0)
assert.equal(at(499),first)
const employer={name:base.company,city:base.city,careers:true}
assert.deepEqual(first.companyJobs(employer).map(r=>r.id),['curated-1','1','6'])
assert.deepEqual(first.companyJobs({...employer,reviewed:true}),[])
assert.deepEqual(first.companyJobs({...employer,city:'Other'}),[])
assert.deepEqual(at(1000).companyJobs({...employer,careers:false}).map(r=>r.id),['curated-1','6'])
assert.deepEqual(at(1000).companyJobs(employer).map(r=>r.id),['curated-1','2','6'])
console.log('PASS company, city, source and expiry isolation')
assert.deepEqual(ids(first),['1','6'])
assert.deepEqual(ids(at(500)),['1','2','6'])
assert.deepEqual(ids(at(1000)),['2','6'])
assert.deepEqual(ids(at(86400500)),['6'])
assert.deepEqual(ids(at(7*86400000)),[])
assert.deepEqual(ids(at(-1)),[])
assert.deepEqual(ids(at(1)),['1','6'])
assert.deepEqual(directory(rows,{},clock+2).lookup(['py']),[])
assert.deepEqual(directory([],dictionary,clock+3).counts('Kakinada').marketSize,0)
assert.deepEqual(at(20).index,indexedRoles(rows,clock+20))
at(20).counts('Kakinada').places.push('Other')
assert.deepEqual(at(20).counts('Kakinada').places,['Kakinada'])
const emptyCity=at(20).counts('London')
assert.equal(emptyCity.chosen,'London')
assert.equal(emptyCity.marketSize,0)
assert.equal(emptyCity.companyCount,0)
assert.equal(at(20).counts('').marketSize,2)
for(const kind of ['discover','startups']){
 const [reason,...actions]=advice(kind,emptyCity)
 assert.match(reason,/No indexed roles in London/)
 assert.ok(actions.every(([,draft])=>!/^Watch|London/.test(draft)))
 assert.equal(advice(kind,{...emptyCity,places:['A','B']})[1][1],'Compare A and B')
}
console.log('PASS empty city stays scoped and offers only available alternatives')
assert.throws(()=>at(25).index.reverse())
const publicRoles=roleLookup([{...base,skills:['Django']},{...base,skills:['Python']},{...base,skills:['FastAPI']}],dictionary)
assert.deepEqual(relatedSearches(['py'],dictionary,publicRoles).map(o=>o.target),['Django','FastAPI'])
assert.equal(publicRoles(['py']).length,1)
assert.deepEqual(relatedSearches(['python','kakinada'],dictionary,publicRoles),[])
assert.deepEqual(relatedSearches(['__proto__'],dictionary,publicRoles),[])
assert.equal(relatedSearches(['django'],dictionary,publicRoles)[0].reason,'Django uses Python')
assert.equal(jobPicks(publicRoles(['django']),{skill:'Python',years:1,interest:'engineer'}).length,0)
console.log('PASS related skill searches remain optional and preserve eligibility boundaries')
console.log('PASS feed replacement, clock rollback, future checks, role deadlines, board age, vocabulary replacement and count isolation')
if(process.argv.includes('--freshness'))process.exit(0)
const roles=Array.from({length:12000},(_,id)=>({
 id:String(id),role:'Cloud Engineer',city:'Region '+id%60,company:'Company '+id%41,
 skills:[['Java','JavaScript','Python','React','TypeScript'][id%5]],checked:'2026-12-20T00:00:00Z'
}))
const start=performance.now(),lookup=roleLookup(roles,dictionary),build=performance.now()-start
const terms=Array.from({length:60},(_,i)=>['region',String(i)])
function searchOld(row,terms){
 const fields=[row.company,row.role,row.city,...row.skills].map(s=>s.toLowerCase().trim().replace(/[?!.,]+$/g,''))
 return terms.every(t=>fields.some(f=>f===t||f.split(/[\s/–-]+/).includes(t)))
}
const lookupAt=performance.now()
const indexed=terms.map(lookup)
const query=performance.now()-lookupAt
const oldAt=performance.now()
const scanned=terms.map(t=>roles.filter(row=>searchOld(row,t)))
const previous=performance.now()-oldAt
assert.deepEqual(indexed,scanned)
assert.deepEqual(lookup(['py']),lookup(['python']))
assert.deepEqual(lookup(['reactjs','region']),lookup(['react']))
assert.deepEqual(lookup(['ts']),lookup(['typescript']))
assert.equal(lookup(['java','javascript']).length,0)
assert.equal(lookup(['java']).length,2400)
assert.equal(jobPicks(roles,{skill:'py',interest:'Engineer',years:1}).length,0)
assert.equal(jobPicks(roles,{skill:'Python',interest:'Engineer',years:1}).length,2400)
const summary=guideCounts(roles,'Region 13')
assert.equal(summary.marketSize,200)
assert.equal(summary.companyCount,41)
assert(!JSON.stringify(summary).includes('Company'))
assert.equal(summary.places.length,2)
assert.equal(guideCounts([],null).marketSize,0)
const evidence={fixture:'12000 synthetic roles, 60 city lookups, Node.js '+process.version,ms:{scanned:previous,indexBuild:build,indexedQueries:query},guideBytes:Buffer.byteLength(JSON.stringify(summary))}
console.log('PASS query equivalence, public aliases, exact matching, bounded guide summary',evidence)
fs.writeFileSync(new URL('../research/guide-lookup.json',import.meta.url),JSON.stringify(evidence,null,2))
