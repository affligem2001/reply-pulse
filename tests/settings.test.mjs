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
const queryClient=new QueryClient(),area='sidebar.profileGroup.header',sdk={SessionStatusDot,queryClient,host:{state:{gateway,connectionId}},SIDEBAR_PROFILE_GROUP_HEADER_AREA:area,usePortalShell:()=>useValue(portal),useValue}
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
const settingsRoot=createRoot(document.body.appendChild(document.createElement('section')))
const control=name=>document.querySelector(`[aria-label="${name}"]`)
const set=(name,v)=>change(()=>{const el=control(name);assert.ok(el,name);el.value=v;el.dispatchEvent(new window.Event('change',{bubbles:true}))})
const click=name=>change(()=>{const el=[...document.querySelectorAll('section button')].find(b=>b.textContent===name);assert.ok(el,name);el.click()})
test('Reply Pulse settings, storage and preview',async t=>{
 const clock=t.mock.timers;clock.enable({apis:['setTimeout']})
 const id=await loadRuntimePlugin(read(file),'fixture');assert.equal(records[id].status,'disabled')
 t.after(async()=>{await change(()=>{settingsRoot.unmount();root.unmount();handles[id].deactivate()});queryClient.clear();window.close()})
 handles[id].activate();assert.equal(page?.title,'Reply Pulse');assert.equal(page.area,'settings.plugins');assert.equal(id,'agent-reply-ring')
 assert.equal(items.length,1);setRows();await change(()=>mount())
 await change(()=>settingsRoot.render(page.render()))
 assert.equal(control('Style').value,'tile');assert.equal(control('Duration').value,'10');assert.equal(control('Colour').value,'#16b454')
 await change(()=>{const field=control('Colour');Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(field,'#cf4012');field.dispatchEvent(new window.Event('input',{bubbles:true}));field.dispatchEvent(new window.Event('change',{bubbles:true}))});assert.equal(stored.colour,'#cf4012')
 await set('Style','ring');await click('Blue');await set('Speed','fast');await set('Brightness','low');await set('Duration','5');await set('After pulse','stop');assert.equal(stored.style,'ring');assert.equal(stored.colour,'#3984ef')
 assert.match(document.querySelector('.rp-panel style').textContent,/outline:2px solid/)
 {
  await change(()=>markers.set({cat:[marker('root','cat','A')]}))
  const styles=()=>document.querySelector('[data-reply-probe] style').textContent
  const match=()=>document.querySelector(styles().split('\n').find(l=>l.includes('[data-reply-ring]')).split(' {')[0].split('::after')[0])
  assert.ok(match()?.matches('[data-slot=agent-orb]'));await set('Style','border');assert.ok(match()?.matches('[data-slot=agent-heading]'));assert.match(styles(),/background-color:transparent/)
  await change(()=>clock.tick(5000));assert.equal(rings(),'-,-,-');await change(()=>markers.set({}));await set('Style','ring')
 }
 await click('Preview');const preview=()=>document.querySelector('[data-rp-preview]').dataset.rpPreview
 assert.equal(preview(),'pulse');await change(()=>clock.tick(5000));assert.equal(preview(),'off')
 failSave=true;await set('Style','border');assert.equal(control('Style').value,'ring');assert.ok(document.querySelector('[role=alert]'));failSave=false
 await change(()=>settingsRoot.render(null));await change(()=>settingsRoot.render(page.render()));assert.equal(control('Style').value,'ring')
 await set('Style','border');await set('Duration','0');await click('Preview');await change(()=>clock.tick(60000));assert.equal(preview(),'pulse');await click('Stop preview');assert.equal(preview(),'off')
 await click('Reset');assert.equal(stored.duration,10);assert.equal(control('Style').value,'tile')
 await change(()=>mount(false));assert.equal(document.querySelectorAll('[data-reply-probe]').length,0)
 await set('Agent',JSON.stringify(['A','cat']));assert.equal(control('Agent').value,JSON.stringify(['A','cat']));await change(()=>mount());await click('Blue');await change(()=>markers.set({cat:[marker('root','cat','A'),marker('root','cat','B')]}));assert.equal(rings(),'pulse,pulse,-')
 assert.ok(document.querySelector('[data-reply-probe]').querySelector('style').textContent.includes('#3984ef'))
 assert.ok(!document.querySelectorAll('[data-reply-probe]')[1].querySelector('style').textContent.includes('#3984ef'))
 await change(()=>control('Enabled').click());assert.equal(rings(),'-,pulse,-');await click('Reset');await change(()=>markers.set({}))
 for(const n of [5,10,15,30,0]){
  await set('Duration',String(n));await change(()=>markers.set({cat:[marker('root','cat','A')]}));assert.equal(rings(),'pulse,-,-')
  await change(()=>clock.tick(n?n*1000-1:60000));assert.equal(rings(),'pulse,-,-');await change(()=>clock.tick(1));assert.equal(rings(),n?'steady,-,-':'pulse,-,-');await change(()=>markers.set({}));assert.equal(rings(),'-,-,-')
 }
 await set('Duration','5');await set('After pulse','stop');await change(()=>control('Clear on open').click())
 await change(()=>markers.set({cat:[marker('root','cat','A')]}));await change(()=>markers.set({}));assert.equal(rings(),'pulse,-,-');await change(()=>clock.tick(5000));assert.equal(rings(),'-,-,-')
})
