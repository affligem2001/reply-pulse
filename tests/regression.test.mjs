import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {JSDOM} from 'jsdom'
import React,{createElement as h, act, useSyncExternalStore as sync} from 'react'

import {QueryClient} from '@tanstack/react-query'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
const desktop=process.env.HERMES_DESKTOP_ROOT
if(!desktop) throw Error('Set HERMES_DESKTOP_ROOT to a trusted Desktop source checkout')
const ts=createRequire(resolve(desktop,'package.json'))('typescript')
const read=p=>readFileSync(p,'utf8'), src=p=>read(resolve(desktop,'src',p))
const {window}=new JSDOM('<main></main>')
Object.assign(globalThis,{window,document:window.document,MutationObserver:window.MutationObserver,IS_REACT_ACT_ENVIRONMENT:true})
const {createRoot}=await import('react-dom/client')
function atom(value){
 const listeners=new Set(),get=()=>value,listen=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
 return {get,listen,set(v){value=v;listeners.forEach(fn=>fn())},listeners}
}
function useValue(a){return sync(a.listen,a.get)}
function component(file,begin,end,name,deps){
 const source=src(file),start=source.indexOf(begin),stop=end?source.indexOf(end,start):source.length
 assert.ok(start>=0&&stop>start)
 const code=ts.transpileModule(source.slice(start,stop),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 return Function('React','exports',...Object.keys(deps),code+'\nreturn '+name)(React,{},...Object.values(deps))
}
const unread=src('store/session-unread.ts'),marker=Function(stripTypeScriptTypes(unread.slice(unread.indexOf('const OWNER_MARKER ='),unread.indexOf('interface BotChatUnreadOwner {')).replace('export function','function'))+';return ownerUnreadId')()
const markers=atom({}),states=atom({}),empty=atom({}),gateway=atom('open'),connectionId=atom('A'),portal=atom(true)
// Run the real qualified mark / ack paths against memory instead of persistence.
const methods=['setMarkerBucket','writeUnread','markSessionUnreadFinished','ackStoredSessionId','unlistedOwnerProfile'].map(name=>{
 const start=unread.indexOf('function '+name+'(');assert.ok(start>0);return unread.slice(start,unread.indexOf('\n}',start)+2)
}).join('\n')
const {mark,ack}=Function('ownerUnreadId','$unreadFinishedMarkers','$unreadFinishedSessionIds',`
 const liveFinishes=new Map(),MARKERS_CAP=256,markerRecord=m=>({...m}),normalizeProfileKey=p=>p,ackLiveFinish=()=>{};
 ${stripTypeScriptTypes(methods)}
 return {mark:markSessionUnreadFinished,ack:ackStoredSessionId}`)(marker,markers,atom([]))
const SessionStatusDot=component('app/chat/session-status-dot.tsx','const DOT_BASE',null,'SessionStatusDot',{
 useStore:useValue,useStoreSelector:(a,f)=>f(useValue(a)),useStoresSelector:(arr,f)=>{for(const a of arr)useValue(a);return f()},
 $sessionColorById:empty,sessionColorFor:()=>null,$unreadFinishedMarkers:markers,$sessionDotStateById:states,$ownedSessionStatus:empty,
 ownerUnreadId:marker,useI18n:()=>({t:{sidebar:{row:{finishedUnread:'Unread'}}}}),cn:(...a)=>a.filter(Boolean).join(' ')
})
let lastTip
const queryClient=new QueryClient(),area='sidebar.profileGroup.header',sdk={SessionStatusDot:props=>{const o=props.ownerMarker;if(o.connectionId==='A'&&o.profile==='cat')lastTip=props.storedSessionId;return h(SessionStatusDot,props)},queryClient,host:{state:{gateway,connectionId}},SIDEBAR_PROFILE_GROUP_HEADER_AREA:area,usePortalShell:()=>useValue(portal),useValue}
const records={},items=[],handles={},file=process.env.ENTRY||'plugin.js'
const Header=component('app/chat/sidebar/gateway-groups.tsx','export function ProfileGroupHeaderSlot','interface ProfileGroupRowsProps','ProfileGroupHeaderSlot',{
 useContributions:()=>items,SIDEBAR_PROFILE_GROUP_HEADER_AREA:area,ContribBoundary:({children})=>children,ContribRender:({render})=>h(render),useMemo:React.useMemo})
// Desktop loader and SDK shim generation, substituting in-memory URLs for Chromium blobs.
const loader=src('contrib/runtime-loader.ts'),shims=src('sdk/runtime.ts')
const code=shims.slice(shims.indexOf('function pluginNamespaces()'))+'\n'+loader.slice(loader.indexOf('const loaded = new Map'),loader.indexOf('// The on-disk plugin door'))
const settingsPage=component('contrib/settings-pages.ts','export function settingsPageContribution','const isRecord','settingsPageContribution',{SETTINGS_PLUGINS_AREA:'settings.plugins'})
let page,stored,failSave=false
const storage={get:(_,fallback)=>stored??fallback,set:(_,v)=>{if(!failSave)stored=structuredClone(v)}}
const hooks={React,sdk,status:{},jsxRuntime:{},jsxDevRuntime:{},Blob:class{constructor([s]){this.s=s}},URL:{createObjectURL:b=>'data:text/javascript;base64,'+Buffer.from(b.s).toString('base64'),revokeObjectURL(){}},
 $pluginRecords:{get:()=>records},declaredCapabilities:()=>[],trackGatewayEventDisposers:(_,f)=>f(),pluginActive:(_,enabled)=>enabled,
 publishPlugin:(r,v)=>{records[r.id]=r;if(v)handles[r.id]=v},notifyError:e=>{throw e},createPluginContext:(_,onDispose)=>({onDispose,storage,registerSettingsPage(p){page=settingsPage(p);onDispose(()=>{page=null})},register(item){items.push(item);onDispose(()=>items.splice(items.indexOf(item),1))}})}
const {loadRuntimePlugin,unsupportedImports}=Function(...Object.keys(hooks),stripTypeScriptTypes(code.replaceAll('export function','function').replaceAll('export async function','async function'))+';return {loadRuntimePlugin,unsupportedImports}')(...Object.values(hooks))
const key=['hermes-bots','roster','A']
const row=(name,connectionId,id)=>({name,connectionId,route:{profile:name,targetProfile:name,connectionId},canonical_session:{id,resolved_id:'tip-'+id}})
const a=row('cat','A','root'),b=row('cat','B','root'),dog=row('dog','A','root')
const setRows=(profiles=[a,b,dog])=>queryClient.setQueryData(key,{profiles,sources:['A','B'].map(connectionId=>({connectionId,reachable:true}))})
const routes=[a,b,dog]
// Use the host's actual card tree. Tooltip and context-menu triggers use asChild;
// the card chat's Tip has no label and returns its child. No added DOM wrappers.
const side='app/chat/sidebar/', portalDir=side+'portal/', pass=({children})=>children, nothing=()=>null
const cn=(...args)=>args.filter(Boolean).join(' ')
assert.match(src('components/ui/tooltip.tsx'),/<TooltipTrigger asChild>\{children\}/)
assert.match(src(portalDir+'portal-agent-menu.tsx'),/<ContextMenuTrigger asChild>\{children\}/)
const SearchHeldTip=component(portalDir+'portal-agent-collapse-tip.tsx','export function SearchHeldTip',null,'SearchHeldTip',{Tip:pass,useId:React.useId})
const PortalDisclosure=component(portalDir+'portal-disclosure.tsx','const translateNone',null,'PortalDisclosure',{
 useRef:React.useRef,useLayoutEffect:React.useLayoutEffect,useState:React.useState,useReducedMotion:()=>true,DISCLOSURE_ROW_SELECTOR:'.fixture-row'})
const RowButton=component('components/ui/row-button.tsx','function RowButton','export { RowButton','RowButton',{})
const AgentOrb=component('components/ui/agent-orb.tsx','export function AgentOrb',null,'AgentOrb',{
 cn,useStore:nothing,$portalAgentAvatars:null,$portalAgentPhotos:null,$profileColors:null,PORTAL_AVATAR_GRID:8,avatarSheet:'',
 resolvePortalAgentAvatar:()=>({index:0,mask:{id:'blue',token:'blue'}})})
const SimplifiedBotChatRow=component(side+'simplified-bot-chat-row.tsx','export function SimplifiedBotChatRow',null,'SimplifiedBotChatRow',{
 RowButton,AgentOrb,Tip:pass,OverflowTip:pass,useId:React.useId,useStore:nothing,$pendingBotOpen:null,$lastRoster:null,useBotModeLoaded:()=>true,
 hydrateRosterBot:b=>b,botRosterKey:b=>b.name,restingSubtitle:nothing,useStoresSelector:()=>false,$focusedStoredSessionId:null,$sessionTiles:null,$openBotChat:null,botChatAriaProps:()=>({})})
const Button=component('components/ui/button.tsx','function Button(','export { Button','Button',{cn,buttonVariants:()=>''})
const AgentCard=component(portalDir+'portal-agent-groups.tsx','function AgentCard(','function viewedAgentKey(','AgentCard',{
 SearchHeldTip,PortalDisclosure,SimplifiedBotChatRow,ProfileGroupHeaderSlot:Header,PortalAgentContextMenu:pass,PortalAgentMenu:nothing,
 Tip:pass,AgentNewChatButton:nothing,ChevronDown:nothing,Button,
 useI18n:()=>({t:{common:{},sidebar:{row:{}},simplifiedAgents:{}}}),useHiddenAgentCopy:()=>({}),useStoreSelector:()=>false,$focusedStoredSessionId:null,
 useCaretFlip:nothing,useAgentOutline:nothing,useRevealWhenSelected:nothing,useStore:()=>new Set(),$hydratingSecondaryConnections:null,
 useCollapsedLiveSummary:()=>({summary:{}}),formatCollapsedRollupSpoken:nothing,useCondensedChatCount:nothing,useContributions:()=>items,
 SIDEBAR_PROFILE_GROUP_HEADER_AREA:area,qualifiedAgentLabel:x=>x,cn,DROP_TARGET:'',cardBody:x=>x,agentKey:x=>x.profile})
const root=createRoot(document.querySelector('main')),mount=(open=true,forcedOpen=false)=>root.render(routes.map(({name,connectionId},i)=>h(AgentCard,{
 key:i,agent:{profile:name,label:name,connectionId},open,forcedOpen,deviceOpen:true,chats:{value:0},listed:true,pending:null,order:{}})))
const change=async fn=>act(async()=>{fn();await Promise.resolve()})
const rings=()=>Array.from(document.querySelectorAll('[data-slot="agent-group"]'),g=>g.querySelector('[data-reply-ring]')?.dataset.replyRing||'-').join(',')
test('disabled inventory, native slot and canonical marker',async t=>{
 const clock=t.mock.timers;clock.enable({apis:["setTimeout"]})
 t.after(async()=>{await change(()=>root.unmount());queryClient.clear();window.close()})
 assert.deepEqual(unsupportedImports("import './bad.js'"),['./bad.js'])
 const id=await loadRuntimePlugin(read(file),'fixture')
 assert.equal(records[id].status,'disabled');assert.equal(items.length,0)
 setRows();handles[id].activate();assert.equal(items.length,1);assert.equal(items[0].area,area)
 await change(()=>mount());assert.equal(rings(),'-,-,-')
 const reply=()=>markers.set({cat:[marker('root','cat','A')]})
 await change(reply);assert.equal(rings(),'pulse,-,-')

 await t.test('core mark and owner-specific read through the mounted SDK dot',async()=>{
  await change(()=>ack('root','cat','B'));assert.equal(rings(),'pulse,-,-')
  await change(()=>ack('root','cat','A'));assert.equal(rings(),'-,-,-')
  await change(()=>mark('root','cat','A'));assert.equal(rings(),'pulse,-,-')
 })
 const styles=()=>document.querySelector('[data-reply-probe] style')?.textContent||''
 const css=styles()
 const layer=css.split('\n').find(l=>l.includes('[data-reply-ring]') && l.endsWith('::after {'))
 assert.ok(layer,'expected full tile layer')
 const target=()=>styles().split('\n').find(l=>l.includes('[data-reply-ring]') && l.endsWith('::after {'))?.split('::after')[0].trim()
 const pulse=()=>styles().split('\n').find(l=>l.includes('animation:agent-reply-ring'))?.split('::after')[0].trim()
 const pulsing=()=>document.querySelectorAll(pulse()||'.no-such-element').length
 const tiles=()=>[...document.querySelectorAll(target()||'.no-such-element')]
 const avatar=document.querySelector('[data-slot="agent-orb"]')
 const tile=avatar.closest('[data-slot=agent-heading]')
 const toggle='[data-slot=agent-heading] > span.portal-agent-collapse-hold > button.portal-agent-collapse'
 assert.equal(document.querySelectorAll(toggle+'[aria-expanded=true]').length,3)
 assert.equal(document.querySelectorAll('[data-slot=agent-heading] > button.portal-agent-chat[data-slot=row-button] > span.portal-agent-avatar[data-slot=agent-orb]').length,3)
 assert.equal(document.querySelectorAll('[data-slot=agent-group] > .portal-agent-body-clip > .portal-agent-header-slot[data-slot=profile-group-header] > [data-reply-probe]').length,3)
 assert.equal(pulsing(),1,'native pulse selector')
 assert.ok(tiles().length===1 && tiles()[0]===tile,'expected one matching native tile');assert.match(css,/calc\(10s \/ 7\) ease-in-out 7/);assert.match(css,/prefers-reduced-motion: no-preference/)
 await t.test('reduced motion keeps static paint and excludes animation declarations',()=>{
  const rules=[...document.querySelector('[data-reply-probe] style').sheet.cssRules]
  const active=motion=>rules.flatMap(r=>r.conditionText ? (r.conditionText===`(prefers-reduced-motion: ${motion})`?[...r.cssRules]:[]) : [r]).filter(r=>r.selectorText)
  assert.equal(rules.filter(r=>r.conditionText).length,1)
  const reduced=active('reduce')
  assert.ok(reduced.some(r=>r.selectorText.includes('::after') && r.style.getPropertyValue('border') && r.style.getPropertyValue('background-color')))
  assert.ok(reduced.every(r=>!r.style.cssText.includes('animation')))
  assert.equal(active('no-preference').filter(r=>r.style.getPropertyValue('animation')).length,1)
 })
 await t.test('full heading bounds, native focus rule and non-interactive paint',async()=>{
  const native=src(portalDir+'portal-sidebar.css')
  const base=native.split(".portal-sidebar [data-slot='agent-heading'] {")[1].split('}')[0]
  for(const token of ['position: relative','isolation: isolate','overflow: hidden','border-radius:'])assert.ok(base.includes(token))
  assert.ok(native.includes("[data-slot='agent-heading']:has(.portal-agent-chat:focus-visible)"))
  assert.doesNotMatch(native,/agent-heading[^\n]*::after/)
  assert.ok(tile.contains(avatar) && tile.querySelector('.portal-agent-name') && tile.querySelector('.portal-agent-collapse'))
  assert.ok(!tile.contains(document.querySelector('.portal-agent-body-clip')))
  const paint=css.split(layer)[1].split('}')[0]
  for(const token of ['position:absolute','inset:0','z-index:-1','pointer-events:none','border-radius:inherit','border:2px solid','background-color:'])assert.ok(paint.includes(token),token)
  assert.doesNotMatch(css,/outline:|opacity:|transform:|filter:/)
  assert.match(css,/50% \{[^}]*background-color:[^}]*border-color:/)
  const button=tile.querySelector('button.portal-agent-chat')
  document.documentElement.setAttribute('data-renderer-animations-paused','');assert.equal(pulsing(),0);assert.equal(tiles().length,1)
  document.documentElement.removeAttribute('data-renderer-animations-paused');assert.equal(pulsing(),1)
  await change(()=>markers.set({}));assert.equal(tiles().length,0)
  await change(reply);assert.equal(pulsing(),1);assert.ok(tile.querySelector('button.portal-agent-chat')===button)
  const name=tile.querySelector('.portal-agent-name');name.classList.remove('portal-agent-name');assert.equal(tiles().length,0);name.classList.add('portal-agent-name')
 })
 await t.test('pulse at 9999 ms, steady at 10000 ms; duplicates do not restart and read cancels',async()=>{
  await change(()=>clock.tick(5000));await change(reply);await change(()=>setRows())
  await change(()=>clock.tick(4999));assert.equal(rings(),'pulse,-,-')
  await change(()=>clock.tick(1));assert.equal(rings(),'steady,-,-');assert.equal(pulsing(),0);assert.ok(tiles().length===1 && tiles()[0]===tile,'expected one matching native tile')
  await change(()=>markers.set({}));assert.equal(rings(),'-,-,-');assert.equal(tiles().length,0)
  await change(reply);assert.equal(rings(),'pulse,-,-');await change(()=>markers.set({}));await change(()=>clock.tick(10000));assert.equal(rings(),'-,-,-')
 })
 await t.test('working, attention, idle, generic unread, child and wrong owner cannot light ring',async()=>{
  for(const state of ['working','needs-input','idle','unread']){
   await change(()=>states.set({root:state,'tip-root':state}));assert.equal(rings(),'-,-,-')
  }
  for(const m of [marker('child','cat','A'),marker('root','cat','C'),marker('root','rat','A'),'root']){
   await change(()=>markers.set({cat:[m]}));assert.equal(rings(),'-,-,-')
  }
  await change(()=>markers.set({cat:[marker('root','cat','B')]}));assert.equal(rings(),'-,pulse,-')
  await change(()=>markers.set({dog:[marker('root','dog','A')]}));assert.equal(rings(),'-,-,pulse')
  await change(reply);await change(()=>states.set({root:'needs-input'}));assert.equal(rings(),'pulse,-,-')
 })
 await t.test('expanded native tiles only, no fallback on markup drift',async()=>{
  await change(()=>mount(true,true));assert.equal(document.querySelectorAll(toggle+':disabled').length,3);assert.equal(pulsing(),1)
  const body=document.querySelector('.portal-agent-body-clip')
  body.setAttribute('inert','');assert.equal(tiles().length,0);body.removeAttribute('inert')
  await change(()=>mount(false));assert.equal(tiles().length,0);assert.equal(pulsing(),0)
  assert.equal(document.querySelectorAll(toggle+'[aria-expanded=false]').length,3)
  assert.equal(document.querySelectorAll('.portal-agent-body-clip').length,0)
  await change(()=>mount());assert.equal(pulsing(),0);assert.ok(tiles().length===1 && tiles()[0]===tile,'expected one matching native tile');
  avatar.removeAttribute('data-slot');assert.equal(tiles().length,0);avatar.dataset.slot='agent-orb'
  await change(()=>portal.set(false));assert.equal(rings(),'-,-,-');await change(()=>portal.set(true));assert.equal(rings(),'steady,-,-')
 })
 await t.test('ambiguous, unavailable, changed and missing canonical roster clears',async()=>{
  for(const rows of [[a,a],[a,{...dog,route:{...dog.route,targetProfile:'cat'}}],[{...a,canonical_session:null,last_session:{id:'root'}}],[{...a,sourceReachable:false}],[{...a,route:b.route}],[{...a,retained:true}],[row('cat','A','replacement')],[]]){
   await change(()=>setRows(rows));assert.equal(rings(),'-,-,-');await change(()=>setRows());assert.equal(rings(),'steady,-,-')
  }
  await change(()=>connectionId.set('B'));assert.equal(rings(),'-,-,-');await change(()=>connectionId.set('A'));assert.equal(rings(),'steady,-,-')
  await change(()=>gateway.set('closed'));assert.equal(rings(),'-,-,-');await change(()=>gateway.set('open'));assert.equal(rings(),'steady,-,-')
 })
 const segment={...a,canonical_session:{id:'root',resolved_id:'new-tip'}}
 const probe=()=>document.querySelector('[data-reply-probe]')
 // Exercise the host's own exact-or-unique-target mapping, not a guessed row.
 const hostData=src('plugins/hermes-bots/data.ts')
 const start=hostData.indexOf('const exact = routes.find(',hostData.indexOf('const local: RosterSnapshot ='))
 const end=hostData.indexOf('\n    })',start)
 assert.ok(start>0 && end>start)
 const mapOwner=Function('row','routes','activeConnectionId','revision',hostData.slice(start,end))
 const raw={name:'cat',canonical_session:a.canonical_session}
 const route={...a.route,profile:'kitten'}
 const alias=mapOwner(raw,[route,b.route],'A',1)
 assert.equal(alias.route.profile,'kitten');assert.equal(alias.targetProfile,'cat')
 assert.equal(mapOwner(raw,[route,{...route,profile:'another'}],'A',1).route,undefined)
 assert.equal(mapOwner(raw,[route,a.route],'A',1).route.profile,'cat')
 const headings=src(side+'use-simplified-agents.ts')
 assert.ok(headings.includes('profile: agent.profile,') && headings.includes('profile: profile.name,'))
 assert.ok(src(portalDir+'portal-agent-groups.tsx').includes('profile={agent.profile}'))
 const reset=async()=>{routes.splice(0,routes.length,a,b,dog);await change(()=>{markers.set({});setRows();mount()})}
 await t.test('segment rollover at 500ms keeps probe, new stored ID and original deadline',async()=>{
  await reset();await change(reply);const first=probe()
  await change(()=>clock.tick(500));await change(()=>setRows([segment,b,dog]))
  assert.equal(rings(),'pulse,-,-');assert.ok(first===probe());assert.equal(lastTip,'new-tip')
  await change(()=>clock.tick(9499));assert.equal(rings(),'pulse,-,-')
  await change(()=>clock.tick(1));assert.equal(rings(),'steady,-,-')
 })
 await t.test('new unread in same commit as segment rollover pulses',async()=>{
  await reset();await change(()=>{setRows([segment,b,dog]);reply()});assert.equal(rings(),'pulse,-,-')
 })
 await t.test('true root replacement does not inherit pulse or replay existing unread',async()=>{
  await reset();await change(reply);const first=probe()
  await change(()=>{setRows([row('cat','A','next'),b,dog]);markers.set({cat:[marker('next','cat','A')]})})
  assert.equal(rings(),'steady,-,-');assert.ok(first!==probe());await change(()=>markers.set({}));await change(reply);assert.equal(rings(),'-,-,-')
 })
 for(const name of ['cat','kitten'])await t.test('unique alias owner on heading '+name,async()=>{
  await reset();routes[0]={...a,name};await change(()=>{setRows([alias,b,dog]);mount()})
  await change(()=>markers.set({kitten:[marker('root','kitten','A')],cat:[marker('root','cat','C')]}));assert.equal(rings(),'-,-,-')
  await change(reply);assert.equal(rings(),'pulse,-,-');assert.equal(pulsing(),1)
  await change(()=>ack('root','cat','A'));assert.equal(rings(),'-,-,-')
 })
 await t.test('duplicate headings suppress both until unique again',async()=>{
  await reset();routes.push({...a,name:'kitten'});await change(()=>{setRows([alias,b,dog]);mount()});await change(reply)
  assert.equal(rings(),'-,-,-,-');routes.pop();await change(()=>mount());assert.equal(rings(),'steady,-,-')
 })
 await t.test('alias conflict, invalid source and invalidated cache withdraw stale pulse',async()=>{
  await reset();await change(reply)
  for(const rows of [[alias,alias],[alias,row('kitten','A','different')],[alias,{...dog,targetProfile:'cat'}],[{...alias,targetProfile:'dog'}],[{...alias,route:{...alias.route,connectionId:'B'}}],[{...alias,sourceMissing:true}],[{...alias,retained:true}],[{...alias,route:{...alias.route,targetProfile:'dog'},targetProfile:'dog'}]]){
   await change(()=>setRows(rows));assert.equal(rings(),'-,-,-');await change(()=>setRows());assert.equal(rings(),'steady,-,-')
  }
  await change(()=>queryClient.invalidateQueries({queryKey:key,refetchType:'none'}));assert.equal(rings(),'-,-,-')
  await change(()=>setRows());assert.equal(rings(),'steady,-,-')
 })
 await reset();await change(reply)
 await t.test('no query or navigation; unload during a pulse releases resources',async()=>{
  await change(()=>markers.set({}));await change(reply);assert.equal(rings(),'pulse,-,-')
  assert.equal(queryClient.getQueryCache().getAll().length,1);assert.equal(queryClient.getQueryCache().getAll()[0].getObserversCount(),0)
  await change(()=>{handles[id].deactivate();mount()});assert.equal(items.length,0);assert.equal(document.head.querySelector('style'),null)
  for(const a of [markers,states,portal,gateway,connectionId])assert.equal(a.listeners.size,0)
  assert.equal(queryClient.getQueryCache().hasListeners(),false)
  await change(()=>clock.tick(10000));assert.equal(rings(),'-,-,-');assert.equal(document.querySelector('[data-slot="agent-orb"]'),avatar)
 })
})
