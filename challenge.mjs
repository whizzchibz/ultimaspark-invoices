// A short transcription exercise, never a proof of identity or authorization.
async function key(secret){
 return crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
}
export async function issue(secret){
 const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
 const expires=Date.now()+300000
 const sig=await crypto.subtle.sign('HMAC',await key(secret),new TextEncoder().encode(code+'.'+expires))
 return {code,expires,signature:btoa(String.fromCharCode(...new Uint8Array(sig)))}
}
export async function valid(secret,{code,expires,signature}={}){
 if(!secret||!/^\d{6}$/.test(code)||!Number.isSafeInteger(expires)||expires<Date.now()||typeof signature!=='string'||signature.length!==44)return false
 try{return await crypto.subtle.verify('HMAC',await key(secret),Uint8Array.from(atob(signature),c=>c.charCodeAt(0)),new TextEncoder().encode(code+'.'+expires))}catch{return false}
}
