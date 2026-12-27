// Progressive-enhancement WebMCP adapter.
// Registers Build4Real's four read-only public site actions with browser-native
// WebMCP hosts (navigator.modelContext / document.modelContext / window.toolManager)
// when available, without affecting Stage 1 Neuro-SAN execution or browsers without WebMCP.
import {readDirectory,shortlist,readReferralExample,readProjectBrief} from '../site-actions.js'

const webMcpTools=[
 {
  name:'build4real_read_directory',
  description:'Find public company career pages, indexed roles or events by city and keyword.',
  inputSchema:{
   type:'object',
   properties:{
    kind:{type:'string',enum:['companies','roles','events']},
    city:{type:'string'},
    keyword:{type:'string'}
   },
   required:['kind','city','keyword'],
   additionalProperties:false
  },
  execute:args=>readDirectory(args)
 },
 {
  name:'build4real_read_open_tasks',
  description:'Read up to three fictional open tasks for one skill and a maximum time in whole minutes.',
  inputSchema:{
   type:'object',
   properties:{
    skill:{type:'string',enum:['Python','React','Rust','Any']},
    minutes:{type:'integer',minimum:1,maximum:10080}
   },
   required:['skill','minutes'],
   additionalProperties:false
  },
  execute:args=>shortlist(args)
 },
 {
  name:'build4real_read_referral_example',
  description:'Read one sample referrer question and checklist for testing, debugging or ownership.',
  inputSchema:{
   type:'object',
   properties:{
    topic:{type:'string',enum:['testing','debugging','ownership']}
   },
   required:['topic'],
   additionalProperties:false
  },
  execute:args=>readReferralExample(args)
 },
 {
  name:'build4real_read_project_brief',
  description:'Read a fictional project brief, reviewer and acceptance check by public task ID.',
  inputSchema:{
   type:'object',
   properties:{
    id:{type:'integer',minimum:1}
   },
   required:['id'],
   additionalProperties:false
  },
  execute:args=>readProjectBrief(args)
 }
]

let mounted=false
export function mountWebMCP(){
 if(mounted)return false
 const host=globalThis.navigator?.modelContext||globalThis.document?.modelContext||globalThis.window?.toolManager
 if(!host)return false
 try{
  if(typeof host.registerTool==='function'){
   for(const tool of webMcpTools){
    host.registerTool({
     name:tool.name,
     description:tool.description,
     inputSchema:tool.inputSchema,
     annotations:{readOnlyHint:true},
     execute:async input=>tool.execute(input)
    })
   }
   mounted=true
   return true
  }
  if(typeof host.provideContext==='function'){
   host.provideContext({
    tools:webMcpTools.map(tool=>({
     name:tool.name,
     description:tool.description,
     inputSchema:tool.inputSchema,
     execute:async input=>tool.execute(input)
    }))
   })
   mounted=true
   return true
  }
 }catch{}
 return false
}
