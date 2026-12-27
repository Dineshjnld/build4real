import {loadExploreData} from './explore-data.js'
import {buildExplorer} from './explore-search.js'

const TTL=300000
let index,fullReady=false,fastLoading,fullLoading
function hydrateFull(demo){
 fullLoading??=loadExploreData(location.origin,demo,{includeDirectory:true})
  .then(data=>{index=buildExplorer(data);fullReady=true;return index})
  .finally(()=>{fullLoading=null})
 return fullLoading
}
onmessage=async({data:{id,request,demo}})=>{
 try{
  const stale=!index||Date.now()-index.asOf>TTL
  if(stale){
   fullReady=false
   if(request?.kind==='companies'){
    index=await hydrateFull(demo)
   }else{
    fastLoading??=loadExploreData(location.origin,demo,{includeDirectory:false})
     .then(buildExplorer)
     .finally(()=>{fastLoading=null})
    index=await fastLoading
    void hydrateFull(demo).catch(()=>{})
   }
  }else if(!fullReady&&request?.kind==='companies'){
   index=await hydrateFull(demo)
  }
  postMessage({id,result:index.search(request)})
 }catch{postMessage({id,error:true})}
}
