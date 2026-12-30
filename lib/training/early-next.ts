import { nextUrl } from './api-types'
import { sessionKey } from './session-store'

export const INTRO_KEY = 'chessics_train_intro_seen'

interface EarlyNext {
  url: string
  read: Promise<Response>
}
declare global {
  interface Window {
    __chessicsNext?: EarlyNext | null
  }
}

export function earlyNextScript(id: string, report: string | null = null): string {
  const url = nextUrl('live', 'SID', 0)
  if (url !== '/api/training/next?session_id=SID&started=0') throw new Error('early-next: nextUrl changed')
  return `(function(){try{
if(window.__chessicsNext!==undefined||document.readyState==='complete')return;
if(localStorage.getItem(${JSON.stringify(INTRO_KEY)})!=='1')return;
var k=${JSON.stringify(sessionKey(report))},s=null;
try{s=JSON.parse(sessionStorage.getItem(k)||'null')}catch(e){}
if(!s||typeof s.id!=='string'||!s.id||typeof s.startedAt!=='number'){s={id:${JSON.stringify(id)},startedAt:Date.now(),answered:false};sessionStorage.setItem(k,JSON.stringify(s))}
var u='/api/training/next?session_id='+encodeURIComponent(s.id)+'&started='+s.startedAt${report ? `+${JSON.stringify(`&report=${encodeURIComponent(report)}`)}` : ''};
var r=fetch(u,{cache:'no-store'});r.catch(function(){});
window.__chessicsNext={url:u,read:r}
}catch(e){}})()`
}

export function earlyNextSrc(id: string, report: string | null = null): string {
  return `data:text/javascript,${encodeURIComponent(earlyNextScript(id, report))}`
}

export function takeEarlyNext(url: string): Promise<Response> | null {
  if (typeof window === 'undefined') return null
  const early = window.__chessicsNext
  window.__chessicsNext = null
  return early?.url === url ? early.read : null
}
