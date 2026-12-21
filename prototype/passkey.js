'use strict'
const parentOrigin=location.protocol==='https:'?location.origin:'http://127.0.0.1:'+location.port
const primary=document.getElementById('continue')
const statusLine=document.querySelector('p')
const parentWindow=window.opener
let request
const send=message=>parentWindow.postMessage(message,parentOrigin)
document.getElementById('cancel').onclick=()=>window.close()
if(!parentWindow){
 statusLine.textContent='Open Account in your Build4Real workspace to start.'
}else{
 window.addEventListener('message',event=>{
  if(request||event.source!==parentWindow||event.origin!==parentOrigin||event.data?.type!=='b4r.passkey.start')return
  request=event.data
  const register=request.op==='register'
  document.querySelector('h1').textContent=register?'Create a passkey':request.op==='login'?'Sign in with a passkey':'Verify your passkey'
  statusLine.textContent=register?'Your device will save a passkey for this demo. You can remove it later in your password manager.':'Choose your Build4Real passkey for this site. Your device will ask you to verify it.'
  if(typeof window.PublicKeyCredential?.parseCreationOptionsFromJSON!=='function'||typeof window.PublicKeyCredential?.parseRequestOptionsFromJSON!=='function'){
   statusLine.textContent='This browser needs an update to use passkeys with Build4Real.'
   return
  }
  primary.disabled=false
  primary.onclick=async()=>{
   primary.disabled=true
   try{
    const key=register?
     await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(request.publicKey)}):
     await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(request.publicKey)})
    statusLine.textContent='Checking your passkey…'
    send({type:'b4r.passkey.finish',credential:key.toJSON()})
   }catch(error){
    send({type:'b4r.passkey.cancel',reason:error.name})
   }
  }
 })
 send({type:'b4r.passkey.ready'})
}
