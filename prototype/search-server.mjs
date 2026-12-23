// A read-only index over the public routes of the Rust app. No profile, model,
// credential or workspace connections are needed in this process.
import {createServer} from 'node:http'
import {isDeepStrictEqual} from 'node:util'
import {loadExploreData} from './assets/explore-data.js'
import {buildExplorer,validSearch} from './assets/explore-search.js'

const origin='http://127.0.0.1:8746',host='127.0.0.1',port=8749
let current,loading,snapshot,lastRead=0
const ready=()=>!!current&&Date.now()>=lastRead&&Date.now()-lastRead<60000
const refresh=()=>loading??=loadExploreData(origin).then(data=>{
 const {asOf,...catalog}=data
 if(!isDeepStrictEqual(snapshot,catalog)){
  current=buildExplorer(data)
  snapshot=catalog
 }
 lastRead=asOf
 return current
}).finally(()=>{loading=null})

const server=createServer({requestTimeout:6000,headersTimeout:5000,keepAliveTimeout:3000},async(req,res)=>{
 const reply=(code,body)=>{
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
   'Access-Control-Allow-Origin':origin,'X-Content-Type-Options':'nosniff'})
  res.end(JSON.stringify(body))
 }
 if(req.headers.host!==`${host}:${port}`)return reply(403,{error:'Local requests only'})
 if(req.method==='GET'&&req.url==='/healthz')return reply(ready()?200:503,{ready:ready(),records:current?.size,asOf:lastRead,partial:snapshot?.partial})
 if(req.method!=='POST'||req.url!=='/search')return reply(404,{error:'Unknown endpoint'})
 if(req.headers.origin!==origin||!/^text\/plain(?:;|$)/i.test(req.headers['content-type']||''))return reply(403,{error:'Local requests only'})
 const size=Number(req.headers['content-length'])
 if(!Number.isInteger(size)||size<=0||size>4096)return reply(413,{error:'Invalid request size'})
 let query
 try{
  const chunks=[]
  for await(const chunk of req)chunks.push(chunk)
  query=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if(!validSearch(query))throw Error()
 }catch{return reply(400,{error:'Check search filters'})}
 try{
  const tick=performance.now()
  const index=ready()?current:await refresh()
  const result=index.search(query)
  reply(200,{...result,asOf:lastRead,elapsedMs:Math.round((performance.now()-tick)*10)/10})
 }catch{reply(503,{error:'The public index is refreshing'})}
})
server.maxConnections=48
server.on('error',error=>{
 console.error('Discovery index unavailable:',error.code)
 process.exit(1)
})
server.listen(port,host,()=>{
 console.log(`Build4Real discovery index at http://${host}:${port}`)
 refresh().catch(()=>{})
})
// Requests keep using the last complete snapshot while a replacement is built.
const timer=setInterval(()=>refresh().catch(()=>{}),30000)
function stop(){clearInterval(timer);server.close();server.closeAllConnections()}
process.once('SIGINT',stop)
if(process.argv.includes('--managed'))process.stdin.resume().once('end',stop)
