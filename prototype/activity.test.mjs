import test from 'node:test'
import assert from 'node:assert/strict'
import {telegramURL,telegramLabel} from './assets/agent-connections.js'
import {mergeEvents} from './assets/mission-activity.js'

test('Telegram links only accept HTTPS private starts or managed creation',()=>{
 for(const url of ['https://t.me/manager_bot?start=abc123','https://t.me/newbot/manager_bot/agent_bot?name=My%20Agent']){
  assert.equal(telegramURL(url),url)
 }
 for(const value of ['javascript:alert(1)','http://t.me/manager_bot','https://t.me@other.dev/manager_bot','https://t.me/manager_bot?start=abc&redirect=evil','https://t.me/manager_bot#foo',undefined]){
  assert.equal(telegramURL(value),null)
 }
 assert.equal(telegramLabel({enabled:true,connected:true,active:false}),'Start your bot')
 assert.equal(telegramLabel({enabled:false,connected:true,active:true}),'Unavailable')
})
test('Account events remain ordered, unique and bounded with late receipts and superseded decisions',()=>{
 const event=sequence=>({sequence,session_id:'x',channel:'team',message:'Request',execution_mode:'service',
   requires_approval:true,timestamp:'2026-12-01T00:00:00Z',delivery:'queued'})
 const previous=mergeEvents([], [event(1),event(2)])
 const rows=mergeEvents(previous,[{...event(1),delivery:'delivered'}])
 assert.equal(rows.length,2)
 assert.equal(rows[0].delivery,'delivered')
 assert.equal(rows[0].requires_approval,false)
 assert.equal(rows[1].requires_approval,true)
 assert.throws(()=>mergeEvents(rows,[{...event(3),channel:'browser'}]))
 assert.throws(()=>mergeEvents(rows,[event(-1)]))
 assert.equal(mergeEvents([],Array.from({length:250},(_,i)=>event(i+1)))[0].sequence,51)
})
