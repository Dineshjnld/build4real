export function compareFacts(row,skills,years){
 const known=new Set(skills.toLowerCase().split(',').map(s=>s.trim()).filter(Boolean))
 const match=tag=>known.has(tag.trim().toLowerCase())
 const lines=[]
 if(row.kind==='jobs'){
  const [min,max]=row.years||[]
  const value=Number(years)
  if(!Number.isFinite(min)||!years.trim()||!Number.isFinite(value)||value<0||value>100)
   lines.push('Experience unknown · Check the listing and enter your years.')
  else if(value<min)lines.push('Minimum unmet · '+value+' years entered, '+min+' listed.')
  else if(Number.isFinite(max)&&value>max)lines.push('Above listed range · Confirm whether '+max+' years is a strict limit.')
  else lines.push('Listed experience met · '+value+' years entered.')
 }
 const matched=row.tags.filter(match),unknown=row.tags.filter(tag=>!match(tag))
 if(matched.length)lines.push('Matching tags · '+matched.join(', '))
 if(unknown.length)lines.push('Unconfirmed tags · '+unknown.join(', '))
 lines.push('Overall eligibility unknown · Review the full source.')
 return lines.join('\n')
}
