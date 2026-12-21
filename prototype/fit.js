const codes = new Map([['Python',1],['React',2],['Rust',4]])
export function pack(task){
 const skill=codes.get(task.skill)
 return task.open===true && skill && Number.isInteger(task.minutes) && task.minutes>0 && task.minutes<=10080 ? (skill<<16)|task.minutes : 0
}
export function encode(rows){
 const words=new Uint32Array(rows.length)
 for(let i=0;i<rows.length;i++)words[i]=pack(rows[i])
 return words
}
export function mask(skills){
 if(!Array.isArray(skills)||skills.some(s=>!codes.has(s)))return 0
 return skills.length ? skills.reduce((sum,s)=>sum|codes.get(s),0) : 7
}
export function valid(skills,limit){
 return Number.isInteger(skills)&&skills>0&&skills<=7&&Number.isInteger(limit)&&limit>0&&limit<=10080
}
export function jsFit(words,skills,limit){
 const result=new Uint32Array(words.length)
 if(!valid(skills,limit))return result
 for(let i=0;i<words.length;i++){
  const skill=words[i]>>>16,min=words[i]&65535
  result[i]=Number((skill===1||skill===2||skill===4)&&!!(skill&skills)&&min>0&&min<=limit)
 }
 return result
}
export async function loadFit(bytes){
 const {instance:{exports:e}}=await WebAssembly.instantiate(bytes,{})
 const buf=new Uint32Array(e.memory.buffer,e.block(),4096)
 return (words,skills,limit)=>{
  const out=new Uint32Array(words.length)
  if(!valid(skills,limit))return out
  for(let i=0;i<words.length;i+=buf.length){
   const chunk=words.subarray(i,i+buf.length)
   buf.set(chunk)
   if(e.filter(chunk.length,skills,limit)<0)throw Error('Invalid batch')
   out.set(buf.subarray(0,chunk.length),i)
  }
  return out
 }
}
