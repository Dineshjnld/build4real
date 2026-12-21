import {loadFit,jsFit} from './fit.js'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const bytes=await readFile(new URL('./fit.wasm',import.meta.url))
const wasm=await loadFit(bytes)
let seed=77
const rand=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0
console.log(process.version,process.arch,bytes.length,'bytes')
const ms=(fn,a,n)=>{
 let z=0;const samples=[]
 for(let k=0;k<15;k++){
  const t=performance.now()
  for(let i=0;i<n;i++)z+=fn(a,3,120)[i%a.length]
  if(k>=4)samples.push((performance.now()-t)/n)
 }
 assert(z>=0)
 return samples.sort((x,y)=>x-y)[5].toFixed(6)
}
for(const n of [6,4095,4096,4097,100000]){
 const a=Uint32Array.from({length:n},()=>((1<<(rand()%3))<<16)|(rand()%300))
 for(const mask of [0,1,2,3,4,7,8])for(const t of [-1,0,60,120,180,10081]){
  const expected=a.map(w=>Number(mask>0&&mask<=7&&t<=10080&&(w%65536)>0&&(w%65536)<=t&&!!((w>>>16)&mask)))
  for(const fn of [jsFit,wasm])assert.deepEqual(fn(a,mask,t),expected)
 }
 const reps=Math.max(5,Math.ceil(30000/n))
 console.log(n,'JS ms',ms(jsFit,a,reps),'Wasm ms',ms(wasm,a,reps))
}
for(const fn of [jsFit,wasm])assert.deepEqual([...fn(new Uint32Array([0,65536,65537,196609,4294967295]),7,1)],[0,0,1,0,0])
console.log('Parity passed')
