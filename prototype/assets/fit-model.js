// Browser-only multinomial naive Bayes. Learn affinity from tagged job
// titles. Never treat a prediction as an eligibility or permission check.
const words=text=>[...new Set(text.toLowerCase().match(/[\p{L}\d+#]+/gu)||[])]
 .filter(w=>w.length>1&&!['the','for','with','and','job','india','role'].includes(w))
export function infer(rows,skills,titles){
 const buckets=[new Map(),new Map()],total=[0,0],vocab=new Set()
 const enabled=new Set(skills.map(s=>s.toLowerCase()))
 for(const row of rows){
  if(!row.skills.length)continue
  const k=Number(row.skills.some(s=>enabled.has(s.toLowerCase())))
  for(const t of words(row.role)){
   buckets[k].set(t,(buckets[k].get(t)||0)+1)
   total[k]++;vocab.add(t)
  }
 }
 return titles.map(title=>{
  if(Math.min(...total)<5)return 0
  let score=0
  for(const t of words(title)){
   if(!vocab.has(t))continue
   const count=k=>buckets[k].get(t)||0
   if(count(0)+count(1)<2)continue
   const prob=k=>(count(k)+1)/(total[k]+vocab.size)
   score+=Math.log(prob(1)/prob(0))
  }
  return score
 })
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=({data})=>self.postMessage(infer(data.rows,data.skills,data.titles))
}
