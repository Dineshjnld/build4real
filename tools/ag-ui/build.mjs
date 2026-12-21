import {build} from 'esbuild'
import {readFile,writeFile} from 'node:fs/promises'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(dirname(fileURLToPath(import.meta.url)))
const out='../../prototype/assets/'
const result=await build({absWorkingDir:process.cwd(),entryPoints:['adapter.mjs'],outfile:out+'ag-ui.js',format:'esm',platform:'browser',target:'es2022',bundle:true,minify:true,metafile:true,legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'}})
const packages=new Set(Object.keys(result.metafile.inputs).map(path=>path.match(/^node_modules\/(?:@[^/]+\/)?[^/]+/)?.[0]).filter(Boolean))
const notices=[]
for(const dir of [...packages].sort()){
 const meta=JSON.parse(await readFile(resolve(dir,'package.json'),'utf8'))
 let license
 for(const file of ['LICENSE','LICENSE.md','LICENSE.txt','LICENSE-MIT','LICENSE-MIT.txt','License.txt']){
  try{license=await readFile(resolve(dir,file),'utf8');break}catch{}
 }
 if(meta.name==='@bufbuild/protobuf')license='Copyright 2021-2026 Buf Technologies, Inc.\n'+await readFile('protobuf-license.txt','utf8')+'\n'+await readFile('protobuf-bsd.txt','utf8')
 if(!license)throw Error('Missing license '+dir)
 notices.push(meta.name+' '+meta.version+'\n'+license)
}
await writeFile(out+'ag-ui-licenses.txt',notices.join('\n\n').replace(/[ \t]+$/gm,'').trimEnd()+'\n')
