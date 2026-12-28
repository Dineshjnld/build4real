import test from 'node:test'
import assert from 'node:assert/strict'
import {buildExplorer} from './assets/explore-search.js'

const now=Date.UTC(2026,11,21,8)
const rows=[
 {kind:'jobs',title:'Software engineer',company:'Rain',city:'Bengaluru',tags:['JavaScript','SQL'],mode:'Remote'},
 {kind:'jobs',title:'Java engineer',company:'River',city:'Bengaluru',tags:['Java','SQL'],mode:'On-site'},
 {kind:'jobs',title:'Data analyst',company:'Field',city:'Hyderabad',tags:['Python','SQL'],years:[0,2],mode:'Remote',until:now+500},
 {kind:'jobs',title:'C++ developer',company:'North',city:'Toronto',tags:['C++','SQL']},
 {kind:'companies',title:'Field',company:'Field',city:'Hyderabad',tags:['Agriculture']},
 {kind:'events',title:'Field Day',company:'Field',city:'Online',tags:['Hackathon'],at:'2026-12-24',until:Date.UTC(2026,11,25)},
 {kind:'projects',title:'Garden API',company:'Rain',city:'Online',tags:['Python'],minutes:90}
]
const {search}=buildExplorer({rows,terms:{js:'JavaScript',py:'Python'},asOf:now})
const find=q=>search({q},now)

test('aliases, word boundaries and city constraints are combined before ranking',()=>{
 assert.deepEqual(find('Show me Java jobs near Bangalore').items.map(r=>r.company),['River'])
 assert.equal(find('C++ jobs').items[0].title,'C++ developer')
 assert.equal(find('C jobs').items.length,0)
 assert.equal(find('Remote JS roles in BLR').items[0].company,'Rain')
 assert.equal(find('SQL jobs in India').items.length,3)
 const result=find('Python and SQL roles in Hyderabad or Bengaluru')
 assert.equal(result.items.length,1)
 assert.deepEqual(result.items[0].why.sort(),['Location: Hyderabad','Skill or topic: Python','Skill or topic: sql'])
})
test('requests respect explicit experience, filters and exclusions, including missing data',()=>{
 assert.equal(find('SQL jobs for 1 year experience').items.length,1)
 assert.equal(find('SQL jobs for 4 years').items.length,0)
 assert.equal(find('SQL jobs not remote').items.length,1)
 assert.equal(find('Remote Java or Python jobs').items[0].company,'Field')
 assert.equal(find('Java jobs in Hyderabad').items.length,0)
 assert.equal(search({q:'Java jobs in Bangalore',city:'Hyderabad'},now).items.length,1)
 assert.equal(search({q:'Java jobs',city:'Hyderabad'},now).items.length,0)
 assert.equal(find('pythn jobs').suggestion,'Python jobs')
 assert.equal(find('pyt').suggestion,'Python')
})
test('a stale job cannot make a company appear to be hiring, even between index refreshes',()=>{
 assert.equal(find('companies hiring in Hyderabad').items.length,1)
 assert.equal(search({q:'companies hiring in Hyderabad'},now+500).items.length,0)
 assert.equal(search({q:'Python jobs'},now+500).items.length,0)
 assert.equal(find('online hackathons this week').items.length,1)
 assert.equal(find('projects up to 2 hours').items.length,1)
 assert.equal(find('projects up to 60 minutes').items.length,0)
})
test('grouped skills and hiring searches keep the same role, company, and location',()=>{
 assert.equal(find('Java or Python engineer jobs').items.length,1)
 assert.equal(find('Which companies are hiring Python analysts in hyd?').items[0].title,'Field')
 assert.equal(find('companies hiring Python and Java').items.length,0)
 assert.equal(find('projects under 90 minutes').items.length,0)
 assert.equal(find('projects up to 90 minutes').items.length,1)
 const data=buildExplorer({rows:[...rows,{...rows[2],tags:['Java']},{...rows[4],careers:'different'}]})
 assert.equal(data.search({q:'companies hiring Python and Java'},now).items.length,0)
 assert.equal(data.search({q:'companies hiring Python or Java'},now).items[0].jobs,2)
 const q='companies hiring Python analysts in Hyderabad'
 assert.deepEqual(search({q,kind:'jobs'},now).counts,find(q).counts)
 assert.deepEqual(search({q,kind:'events'},now).counts,find(q).counts)
})
test('results are paged, bounded and deterministic for a given snapshot',()=>{
 const data=buildExplorer({rows:Array.from({length:32},(_,i)=>({...rows[0],id:i,company:'Team '+(i%3)}))})
 const query={q:'SQL jobs'},first=data.search(query,now)
 assert.equal(first.items.length,12)
 const second=data.search({...query,offset:first.next},now)
 assert.equal(new Set([...first.items,...second.items].map(r=>r.id)).size,24)
 for(const bad of [{q:'a'.repeat(241)},{sort:'random'},{offset:-1},{kind:'invalid'},{omit:[false]},{unexpected:true}]){
  assert.throws(()=>search(bad),TypeError)
 }
})
test('unfiltered job browse ranks India jobs above out-of-region listings while keeping them searchable',()=>{
 const mixed=buildExplorer({rows:[
  {kind:'jobs',title:'Billing Specialist',company:'GlobalCo',city:'Cape Town',tags:['Excel'],years:[1,3],mode:'On-site'},
  {kind:'jobs',title:'Backend Engineer',company:'LocalCo',city:'Hyderabad',tags:[]}
 ],asOf:now})
 const unfiltered=mixed.search({kind:'jobs'},now)
 assert.equal(unfiltered.items[0].city,'Hyderabad')
 assert.equal(unfiltered.items[1].city,'Cape Town')
 const explicit=mixed.search({q:'Cape Town jobs'},now)
 assert.equal(explicit.items.length,1)
 assert.equal(explicit.items[0].city,'Cape Town')
})
import {compareFacts} from './assets/compare-facts.js'
import {test as compareTest} from 'node:test'
import strictAssert from 'node:assert/strict'
compareTest('comparison preserves missing facts and distinguishes zero experience',()=>{
 const row={kind:'jobs',years:[1,3],tags:['Rust','SQL']}
 strictAssert.match(compareFacts(row,' rust ',''),/Experience unknown.*Matching tags · Rust.*Unconfirmed tags · SQL/s)
 strictAssert.match(compareFacts(row,'','0'),/Minimum unmet/)
 strictAssert.match(compareFacts(row,'','1'),/experience met/)
 strictAssert.match(compareFacts(row,'','4'),/Confirm whether/)
 strictAssert.match(compareFacts({...row,years:null},'','2'),/Experience unknown/)
})
