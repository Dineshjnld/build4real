export function verified(offer,now=Date.now()){
 return !!offer?.source&&offer.available===true&&Date.parse(offer.verifiedUntil)>now&&Date.parse(offer.until)>now
}
export function affiliation(offer){
 return verified(offer)?'Affiliation reviewed · Valid through '+offer.verifiedUntil.slice(0,10):'Employer affiliation unverified'
}
// Transparent weighted utility after the hard eligibility gates. An
// unverified provider never receives the trust bonus.
export function decision(row,offer,affinity=0){
 const factors=[
  ['Skills and experience',45],
  ['Interest',row.rank%2===1?20:0],
  ['Exact referral',offer?10:0],
  ['Reviewed provider',verified(offer)?15:0],
  ['Local title model',Math.round(10*Math.tanh(Math.max(0,affinity)))]
 ]
 return {score:factors.reduce((n,[,x])=>n+x,0),why:factors.filter(([,x])=>x).map(([key,x])=>key+' +'+x).join(' · ')}
}
