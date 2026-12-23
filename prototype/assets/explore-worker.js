import {loadExploreData} from './explore-data.js'
import {buildExplorer} from './explore-search.js'

let index,loading
onmessage=async({data:{id,request,demo}})=>{
 try{
  if(!index||Date.now()-index.asOf>60000){
   loading??=loadExploreData(location.origin,demo).then(buildExplorer).finally(()=>{loading=null})
   index=await loading
  }
  postMessage({id,result:index.search(request)})
 }catch{postMessage({id,error:true})}
}
