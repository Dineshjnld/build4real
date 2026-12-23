import assert from 'node:assert/strict'
import {filterWithEvidence} from '../prototype/assets/term-match.js'
import {jobPicks,explainJob} from '../prototype/assets/referral-agents.js'
const fields=[
 {Role:'Frontend engineer',Skill:'Tailwind',Company:'Rainstack',City:'Mumbai'},
 {Role:'AI/ML engineer',Skill:'Python'},
 {Role:'Data analyst',Skill:'python'},
 {Role:'Embedded',Skill:'C++'}
].map(fields=>({fields}))
const hits=filterWithEvidence(fields,'Python, AI')
assert.deepEqual(hits.map(h=>h.evidence),[['Role · AI','Skill · Python'],['Skill · python']])
assert.equal(filterWithEvidence(fields,'C++').length,1)
assert.equal(filterWithEvidence(fields,'[').length,0)
const memory={interest:'AI',skill:'SQL',years:0}
for(const [role,years,ok] of [['Senior Data Analyst',null,false],['Sr. Data Analyst',[0,5],false],['Data Analyst',null,false],['Analyst',[0,1],true],['Analyst',[2,null],false]]){
 const r={role,skills:['SQL'],years,company:'Rainstack',city:'Mumbai'}
 const picks=jobPicks([r],memory)
 assert.equal(explainJob(r,memory).matched,ok)
 assert.equal(!!picks.length,ok)
 assert.ok(!picks[0]?.reasons.includes('Keyword matches'))
}
console.log('PASS literal evidence, punctuation, seniority, zero years, unknown and explicit ranges')
