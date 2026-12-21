import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {directoryMatcher} from './site-actions.js'
const terms=JSON.parse(readFileSync(new URL('./assets/skill-terms.json',import.meta.url)))
for(const [query,bad,good] of [
 ['Go','MongoDB','Go'],['SQL','PostgreSQL','SQL'],['Java','JavaScript','Java'],
 ['React','React Native','React'],['git','GitHub','Git'],['AI','Retail','AI'],
 ['js','TypeScript','JavaScript'],['mongo db','Go','MongoDB'],['C++','C','C++'],
 ['nodejs','NodeXjs','Node.js'],['React Native','React','React Native']
]){
 const fits=directoryMatcher(query,terms)
 assert(!fits([], [bad]),query)
 assert(fits([], [good]),query)
 assert(fits([good+' developer']),query)
}
assert(!directoryMatcher('Java',terms)(['JavaScript Developer']))
assert(!directoryMatcher('Go',terms)(['MongoDB Engineer']))
assert(directoryMatcher('Nellore mongo db remote',terms)(['Nellore','Remote'],['MongoDB']))
assert(!directoryMatcher('Nellore mongo db remote',terms)(['Nellore','Hybrid'],['MongoDB']))
console.log('PASS skill boundaries, aliases and combined filters')
