import { roles, cap, rates } from './company.js'

const encoder = new TextEncoder()
async function fingerprint(item) {
  const digest=await globalThis.crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify(item)))
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
}

export function totals(events) {
  const members=Object.fromEntries(roles.map(m=>[m.id,{input:0,output:0,micros:0}]))
  const teams=Object.fromEntries(roles.map(m=>[m.team,0]))
  for(const e of events) {
    if(!e.usage)continue
    for(const k of ['input','output','micros']) members[e.actor][k]+=e.usage[k]
    teams[e.team]+=e.usage.micros
  }
  return {members,teams}
}

export async function exportLog(history) {
  const events=history.slice()
  const summary={format:'House Lights 1', show:'The Moon Ferry', clock:'show milliseconds',
    actors:roles.map(({id,name,team})=>({id,name,team})),
    costs:'simulated USD microdollars', capPerActor:cap, ratesPerMillion:rates, ...totals(events)}
  const logged=[]
  const protectedLog=!!globalThis.crypto?.subtle
  let previous=protectedLog ? await fingerprint(summary) : null
  for(const event of events) {
    const hash=protectedLog ? await fingerprint({previous,event}) : null
    logged.push({event,hash})
    previous=hash
  }
  return {summary,events:logged,algorithm:protectedLog?'SHA-256':'none',head:previous}
}

export async function checkLog(log) {
  if(log.algorithm!=='SHA-256'||!log.events.length)return false
  let previous=await fingerprint(log.summary)
  let seq=1,at=0
  for(const {event,hash} of log.events) {
    if(event.seq!==seq++ || event.at<at)return false
    at=event.at
    if(hash!==await fingerprint({previous,event}))return false
    previous=hash
  }
  const {members,teams}=totals(log.events.map(row=>row.event))
  return previous===log.head && JSON.stringify(log.summary.members)===JSON.stringify(members)
    && JSON.stringify(log.summary.teams)===JSON.stringify(teams)
}
