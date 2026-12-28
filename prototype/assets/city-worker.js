self.onmessage=({data,ports:[peer]})=>{
 if(data.jobs){
  const result={count:data.jobs.length,employers:new Set(data.jobs.filter(Boolean)).size}
  self.postMessage(result)
  peer.postMessage(result)
 }else{
  peer.onmessage=({data:roles})=>self.postMessage({...roles,events:data.events.length})
 }
}
