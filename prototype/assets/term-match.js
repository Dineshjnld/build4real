// User input is literal, including punctuation in C++, C# and Node.js.
export function termMatcher(term){
 const escaped=term.trim().replace(/[.*+?^$()|[\]\\]/g,'\\$&')
 return new RegExp('(?<![\\p{L}\\p{N}_])'+escaped+'(?![\\p{L}\\p{N}_])','iu')
}
export function filterWithEvidence(rows,query){
 const terms=query.split(',').map(s=>s.trim()).filter(Boolean).map(termMatcher)
 if(!terms.length)return rows
 const hits=[]
 for(const row of rows){
  const evidence=new Set(row.evidence)
  let matched=false
  for(const [field,value] of Object.entries(row.fields||{Title:row.title,Tags:row.tags})){
   for(const re of terms){
    const hit=re.exec(value||'')
    if(hit){matched=true;evidence.add(field+' · '+hit[0])}
   }
  }
  if(matched)hits.push({...row,evidence:[...evidence]})
 }
 return hits
}
