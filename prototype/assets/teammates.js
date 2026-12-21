const aliases=new Map(Object.entries({
 js:'javascript',ts:'typescript','react.js':'react',reactjs:'react',
 nodejs:'node.js','node js':'node.js',postgres:'postgresql',golang:'go',
 py:'python',ml:'machine learning',ai:'artificial intelligence'
}))
function normalize(s){
 const term=s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')
 return aliases.get(term)||term
}
export function skills(text){
 return [...new Set(text.split(/[,;|\n]+/).map(normalize).filter(Boolean))]
}
export function matchBuilders(builders,query,availability){
 const requested=skills(query)
 const when=normalize(availability)
 return builders.flatMap(builder=>{
  const tags=skills(builder.skills)
  const matched=requested.filter(term=>tags.includes(term))
  if(requested.length&&!matched.length)return []
  if(when&&!builder.availability.normalize('NFKC').toLowerCase().includes(when))return []
  return [{builder,matched}]
 }).sort((a,b)=>b.matched.length-a.matched.length||a.builder.alias.localeCompare(b.builder.alias))
}
export function matchProjects(profile,projects){
 const tags=skills(profile.skills)
 return projects.filter(p=>!p.mine&&p.stage==='open'&&!p.requests.length&&tags.includes(normalize(p.skill)))
  .sort((a,b)=>a.minutes-b.minutes||a.name.localeCompare(b.name))
}
