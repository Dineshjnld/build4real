import assert from 'node:assert/strict'
import {shortlist,registerActions} from './site-actions.js'
import {tasks,update,review,match} from './board.js'
import {removalConfirmation} from './assets/removal-confirmations.js'
const query={skill:'Python',minutes:120}
const actions=new Map()
registerActions({register:x=>actions.set(x.name,x)})
const tool=actions.get('read_open_tasks')
assert.equal(tool.effect,'read')
assert.equal(tool.execute(query).tasks.length,2)
assert.equal(shortlist({...query,minutes:119}).tasks.length,1)
assert.equal(shortlist({...query,minutes:89}).tasks.length,0)
assert.equal(shortlist({...query,skill:'Any',minutes:180}).tasks.length,3)
for(const invalid of [null,{},[],{...query,extra:true},{...query,skill:'Go'},{...query,minutes:-1},{...query,minutes:'120'},{...query,minutes:0.5},{...query,minutes:Infinity},{...query,minutes:2**32+1}])assert.throws(()=>shortlist(invalid))
tasks[0].secret='private'
assert.deepEqual(Object.keys(shortlist(query).tasks[0]),['id','project','title','skill','minutes','revision','done'])
assert(!JSON.stringify(shortlist(query)).includes('private'))
update(1,false)
assert.equal(shortlist(query).tasks[0].id,3)
update(1,true)
assert.equal(review(1,1),null)
assert.equal(review(1,3).id,1)
assert.equal(match([],120,[{open:true,skill:'Rust',minutes:0},{open:1,skill:'Python',minutes:90}]).length,0)
assert.match(removalConfirmation('Forget preferences','forget_memory'),/Your referral offers and requests made to those offers remain/)
assert.match(removalConfirmation('Stop offering','stop_offer'),/permanently deletes its requests, messages and outcomes for both members/)
assert.doesNotMatch(removalConfirmation('Close request','close_referral'),/saved skills|schedules|offers remain/)
console.log('PASS: action contract, field minimization, budget, stale revisions, malformed input')
