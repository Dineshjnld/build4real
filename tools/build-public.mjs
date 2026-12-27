// Export only browser assets. Never copy a developer's database, tools, or environment.
import {copyFile, mkdir, readFile, readdir, writeFile} from 'node:fs/promises'
import {extname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const src=join(root,'prototype'), out=join(root,'dist')
await mkdir(out,{recursive:true})
const files=[
 'bridge/action-bridge.html','bridge/agent-manifest.json','bridge/bridge-actions.js','agent-mcp.json',
 '.well-known/nsdeploy-agent.json','.well-known/nsdeploy.json',
 '.well-known/agent-card.json','.well-known/agent.json',
 '.well-known/mcp/server-card.json','.well-known/ai-catalog.json',
 'llms.txt',
 'links.json','build4real.network.json','COGNIZANT-LICENSE.txt','runtime/README.md','app.js','atlas.js','board.js',
 'fit.js','fit.wasm','site-actions.js','station.js','style.css','workspace.js','workspace.css'
]
const types=new Set(['.css','.js','.mjs','.geojson','.json','.svg','.webp','.txt','.woff2','.wasm'])
async function collect(folder){
 for(const entry of await readdir(join(src,folder),{withFileTypes:true})){
  if(entry.name.startsWith('.')||entry.isSymbolicLink())continue
  const path=join(folder,entry.name)
  if(entry.isDirectory())await collect(path)
  else if(entry.isFile()&&(types.has(extname(entry.name))||entry.name==='LICENSE'||entry.name==='start.html'))files.push(path)
 }
}
await collect('assets')
await collect('runtime')
for(const name of files){
 await mkdir(join(out,name,'..'),{recursive:true})
 await copyFile(join(src,name),join(out,name))
}
const manifest=JSON.parse(await readFile(join(src,'agent-manifest.json'),'utf8'))
manifest.allowed_peers=(manifest.allowed_peers||[]).filter(u=>typeof u==='string'&&u.startsWith('https://'))
await writeFile(join(out,'agent-manifest.json'),JSON.stringify(manifest,null,2))
const html=await readFile(join(src,'index.html'),'utf8')
if(!html.includes('<html lang="en"><head>'))throw Error('Expected the Build4Real HTML root')
// Use one list of approved origins for both hosts. Frame ancestors are HTTP-only.
const config=JSON.parse(await readFile(join(root,'vercel.json'),'utf8'))
const policy=config.headers.find(rule=>rule.headers.some(h=>h.key==='Content-Security-Policy')).headers
 .find(header=>header.key==='Content-Security-Policy').value.replace("frame-ancestors 'none'; ",'')
const head='<html lang="en" data-public-demo><head><meta name="referrer" content="no-referrer">'+
 '<meta http-equiv="Content-Security-Policy" content="'+policy+'">'
await writeFile(join(out,'index.html'),html.replace('<html lang="en"><head>',head))
console.log('Built the public browser demo in dist')
