import * as sdk from '@hermes/plugin-sdk'
import {createElement as h, useLayoutEffect, useRef, useSyncExternalStore, useState, useId} from 'react'

const defaults={style:'tile',colour:'#16b454',duration:10,speed:'normal',brightness:'normal',after:'steady',clear:true,agents:{}}
const presets={Green:'#16b454',Blue:'#3984ef',Violet:'#9064ee',Amber:'#e58c14',Rose:'#ed4979'}
const hex=v=>typeof v==='string' && /^#[0-9a-f]{6}$/i.test(v)
const choice=(v,list,fallback)=>list.includes(v)?v:fallback
function validate(raw){
  const v=raw && typeof raw==='object'?raw:{}
  const agents={}
  for(const [key,a] of Object.entries(v.agents||{})){
    try{
      const pair=JSON.parse(key)
      if(Array.isArray(pair)&&pair.length===2&&pair.every(x=>typeof x==='string'&&x.trim())&&a){
        agents[key]={enabled:a.enabled!==false,colour:hex(a.colour)?a.colour:null}
      }
    }catch{}
  }
  return {style:choice(v.style,['tile','ring','border'],'tile'),colour:hex(v.colour)?v.colour:defaults.colour,
    duration:choice(v.duration,[0,5,10,15,30],10),speed:choice(v.speed,['slow','normal','fast'],'normal'),
    brightness:choice(v.brightness,['low','normal','high'],'normal'),after:v.after==='stop'?'stop':'steady',clear:v.clear!==false,agents}
}
function storeFor(ctx){
  let value=defaults, keys=[], listeners=new Set(), owners=new Set(), mounted=new Map()
  try{value=validate(ctx.storage.get('preferences',null))}catch{}
  const notify=()=>listeners.forEach(fn=>fn())
  const subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
  const read=()=>value, list=()=>keys
  // Keep the list in memory while Settings replaces a sidebar mount.
  return {
    usePrefs:()=>useSyncExternalStore(subscribe,read),useKeys:()=>useSyncExternalStore(subscribe,list),
    useUnique(key){
      useLayoutEffect(()=>{
        mounted.set(key,(mounted.get(key)||0)+1);notify()
        return ()=>{
          const count=mounted.get(key)-1
          if(count)mounted.set(key,count);else mounted.delete(key)
          notify()
        }
      },[key])
      return useSyncExternalStore(subscribe,()=>mounted.get(key)===1)
    },
    track(key){
      if(!owners.has(key)){owners.add(key);keys=[...owners].sort();notify()}
    },
    save(next){
      try{
        const checked=validate(next)
        ctx.storage.set('preferences',checked)
        if(JSON.stringify(ctx.storage.get('preferences',null))!==JSON.stringify(checked))return false
        value=checked;notify();return true
      }catch{return false}
    }
  }
}
function paint(p,base,pulse,name,paused=''){
  const ring=p.style==='ring', fill=p.style==='tile'
  const strength={low:0.65,normal:1,high:1.25}[p.brightness]
  const period={slow:2,normal:10/7,fast:1}[p.speed]
  const cycles=p.duration?Math.max(1,Math.round(p.duration/period)):'infinite'
  const duration=p.duration?`calc(${p.duration}s / ${cycles})`:`${period}s`
  const tint=n=>`color-mix(in srgb,${p.colour} ${Math.min(100,Math.round(n*strength))}%,transparent)`
  const shade=(n,white)=>`color-mix(in srgb,${tint(n)},white ${white}%)`
  const frame=(a,b,w)=>ring?`outline-color:${shade(b,w)}`:`background-color:${fill?tint(a):'transparent'}; border-color:${shade(b,w)}`
  return `
${base} {
  ${ring?`outline:2px solid ${tint(70)}; outline-offset:1px;`:`content:""; position:absolute; inset:0; z-index:-1; pointer-events:none;
  border-radius:inherit; box-sizing:border-box;
  background-color:${fill?tint(11):'transparent'}; border:2px solid ${tint(60)};`}
}
@media (prefers-reduced-motion: no-preference) {
  ${paused}${pulse} { animation:${name} ${duration} ease-in-out ${cycles} }
}
@keyframes ${name} {
  0%,100% { ${frame(17,85,0)} }
  50% { ${frame(36,100,18)} }
}`
}
const panelCSS=`
.rp-panel{display:grid;gap:14px;max-width:38rem;color:inherit;font-size:14px;min-width:0;grid-template-columns:minmax(0,1fr)}
.rp-panel label,.rp-actions{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.rp-panel select,.rp-panel button,.rp-panel input[type=color]{font:inherit;color:inherit;background:var(--ui-bg-primary,transparent);border:1px solid var(--ui-stroke-secondary,currentColor);border-radius:8px;padding:6px 10px;box-sizing:border-box;max-width:100%;cursor:pointer}
.rp-panel input[type=color]{width:72px;height:34px;padding:3px}
.rp-panel button:hover{background:var(--ui-bg-secondary)}
.rp-panel button:disabled{opacity:.55;cursor:default}
.rp-panel .rp-sample{position:relative;isolation:isolate;border-radius:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:14px;background:var(--ui-bg-secondary)}
.rp-panel .rp-face{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--ui-accent);color:var(--ui-bg-primary)}
.rp-panel .rp-presets{display:flex;gap:6px;flex-wrap:wrap}
.rp-panel small{color:var(--ui-text-secondary)}
`
function Settings({store,previewOnly}){
  const p=store.usePrefs(), known=store.useKeys()
  const [owner,selectOwner]=useState(''),[error,setError]=useState(false),[stage,setStage]=useState('off')
  const keys=[...new Set([...known,...Object.keys(p.agents),...(owner?[owner]:[])])]
  const agent=p.agents[owner]||{enabled:true,colour:null}
  const colour=agent.colour||p.colour
  const save=next=>{setStage('off');setError(!store.save(next))}
  const update=field=>save({...p,...field})
  const override=field=>update({agents:{...p.agents,[owner]:{...agent,...field}}})
  const choose=c=>owner?override({colour:c}):update({colour:c})
  useLayoutEffect(()=>{
    if(stage!=='pulse'||!p.duration)return
    const timer=setTimeout(()=>setStage(p.after==='steady'?'steady':'off'),p.duration*1000)
    return ()=>clearTimeout(timer)
  },[stage,p])
  const btn=(name,fn,props={})=>h('button',{type:'button',onClick:fn,...props},name)
  const select=(label,value,options,change,disabled=false)=>h('label',null,label,
    h('select',{'aria-label':label,value,disabled,onChange:e=>change(e.target.value)},options.map(([k,v])=>h('option',{key:k,value:k},v))))
  const toggle=(label,value,fn,disabled=false)=>h('label',null,label,h('input',{type:'checkbox','aria-label':label,checked:value,disabled,onChange:e=>fn(e.target.checked)}))
  const end=p.style==='ring'?' > .rp-face':'::after'
  const sample=s=>`.rp-panel .rp-sample${s}${end}`
  return h('div',{className:'rp-panel'},
    h('style',null,panelCSS+paint({...p,colour},sample(':not([data-rp-preview="off"])'),sample('[data-rp-preview="pulse"]'),'rp-preview')),
    previewOnly&&h('p',null,'Preview only. Live sidebar highlights are unavailable in this build.'),
    h('div',{className:'rp-sample','data-rp-preview':stage},h('span',{className:'rp-face','aria-hidden':true},'A'),h('strong',null,'Atlas'),h('small',null,'Sample reply')),
    h('div',{className:'rp-actions'},btn(stage==='off'?'Preview':'Stop preview',()=>setStage(stage==='off'?'pulse':'off'),{disabled:!agent.enabled}),btn('Reset',()=>{selectOwner('');save(defaults)})),
    error&&h('div',{role:'alert'},'Could not save. Check local storage and try again.'),
    select('Style',p.style,[['tile','Full tile'],['ring','Avatar ring'],['border','Border only']],style=>update({style})),
    select('Duration',p.duration,[[5,'5 seconds'],[10,'10 seconds'],[15,'15 seconds'],[30,'30 seconds'],[0,'Continuous']],v=>update({duration:Number(v)})),
    select('Speed',p.speed,[['slow','Slow'],['normal','Normal'],['fast','Fast']],speed=>update({speed})),
    select('Brightness',p.brightness,[['low','Low'],['normal','Normal'],['high','High']],brightness=>update({brightness})),
    select('After pulse',p.after,[['steady','Steady'],['stop','Stop']],after=>update({after}),!p.duration),
    toggle('Clear on open',!p.duration||p.clear,clear=>update({clear}),!p.duration),
    h('small',null,p.duration?'Turn off to finish the current pulse after opening.':'Continuous pulses end when read.'),
    select('Agent',owner,[['','All agents'],...keys.map(k=>{const [m,n]=JSON.parse(k);return [k,`${n} (${m})`]})],v=>{selectOwner(v);setStage('off')}),
    !keys.length&&h('small',null,'Expand an agent to customise its colour or turn off its highlight.'),
    owner&&toggle('Enabled',agent.enabled,enabled=>override({enabled})),
    h('label',null,'Colour',h('input',{type:'color','aria-label':'Colour',value:colour,onChange:e=>choose(e.target.value)})),
    h('div',{className:'rp-presets'},Object.entries(presets).map(([name,c])=>btn(name,()=>choose(c),{key:name,'aria-pressed':colour===c,style:{borderBottom:`3px solid ${c}`}}))),
    owner&&btn('Use defaults',()=>{const agents={...p.agents};delete agents[owner];update({agents})}))
}
function registerSettings(ctx,store,previewOnly){
  ctx.registerSettingsPage?.({id:'settings',title:'Reply Pulse',icon:'pulse',render:()=>h(Settings,{store,previewOnly})})
}
const slot = '.portal-agent-header-slot[data-slot="profile-group-header"]'
const group = '[data-slot="agent-group"]'
const chat = 'button.portal-agent-chat[data-slot="row-button"]'
const target = ` > [data-slot="agent-heading"]:has(> span.portal-agent-collapse-hold > button.portal-agent-collapse[aria-expanded="true"]):has(> ${chat} > .portal-agent-avatar[data-slot="agent-orb"]):has(> ${chat} > .portal-agent-text > .portal-agent-name)`
const css=`${slot}:has(> [data-reply-probe]):not(:has(> :not([data-reply-probe]))) { display:none }`
const valid = s => typeof s === 'string' && s.length > 0 && s.trim() === s
// Read only the existing Bot Mode cache entry. No query observer, fetch or chat access.
function resolve(data, route) {
  const machine = route.connectionId === null ? 'local' : route.connectionId
  if (!valid(machine) || !valid(route.profile) || !Array.isArray(data?.profiles)) return null
  // Desktop may build the heading from the local profile or the fleet route.
  // Reject competing claims, even when one claimant is unavailable.
  const rows = data.profiles.filter(r => r &&
    (r.route?.connectionId === machine || r.connectionId === machine))
  const claims = r => [r.name,r.route?.profile,r.route?.targetProfile,r.targetProfile]
  const matches = rows.filter(r => r.name === route.profile || r.route?.profile === route.profile)
  if (matches.length !== 1) return null
  const [r] = matches
  const profile = r.route?.targetProfile ?? r.targetProfile ?? r.name
  if (!valid(r.name) || !valid(profile) || r.ghost || r.retained || r.unserved ||
      r.sourceMissing || r.sourceError || r.sourceReachable === false ||
      (r.connectionId != null && r.connectionId !== machine) ||
      (r.targetProfile != null && r.targetProfile !== profile)) return null
  if (r.route != null) {
    if (r.route.connectionId !== machine || !valid(r.route.profile)) return null
    // A non-exact route is proven only by an explicit target matching the row.
    if (r.route.profile !== r.name && r.route.targetProfile !== r.name) return null
  }
  const names = new Set(claims(r).filter(valid))
  if (rows.some(other => other !== r && claims(other).some(name => names.has(name)))) return null
  if (data.sources != null) {
    if (!Array.isArray(data.sources)) return null
    const sources = data.sources.filter(s => s?.connectionId === machine)
    if (sources.length !== 1 || sources[0].reachable !== true || sources[0].error ||
        (r.installId && sources[0].installId !== r.installId)) return null
  }
  const chat = r.canonical_session
  if (!valid(chat?.id) || (chat.resolved_id != null && !valid(chat.resolved_id))) return null
  return JSON.stringify([machine,profile,chat.id,chat.resolved_id ?? chat.id])
}

function Probe({identity,store}) {
  const ref=useRef(null)
  const token='rp'+Array.from(useId(),c=>c.codePointAt(0).toString(16)).join('-')
  const [connectionId,profile,id,storedSessionId]=JSON.parse(identity)
  const owner=JSON.stringify([connectionId,profile])
  useLayoutEffect(()=>store.track(owner),[store,owner])
  const p=store.usePrefs(), agent=p.agents[owner]
  const enabled=store.useUnique(owner) && agent?.enabled!==false
  const end=p.style==='ring'?` > ${chat} > .portal-agent-avatar[data-slot="agent-orb"]`:'::after'
  const tile=state=>`${group}:has(> .portal-agent-body-clip:not([inert]) > ${slot} > [data-reply-probe="${token}"]${state})${target}${end}`
  const rules=paint({...p,colour:agent?.colour||p.colour},tile('[data-reply-ring]'),tile('[data-reply-ring="pulse"]'),`agent-reply-ring-${token}`,':root:not([data-renderer-animations-paused]) ')
  useLayoutEffect(()=>{
    const node=ref.current
    if(!enabled)return
    const unread=()=>!!node.querySelector(':scope > span > span[role="status"]:only-child')?.classList.contains('bg-(--ui-success)')
    let last=unread(),timer
    const settle=()=>{
      timer=undefined
      if(last&&(p.after==='steady'||!p.duration))node.dataset.replyRing='steady'
      else delete node.dataset.replyRing
    }
    if(last)settle()
    const watch=new MutationObserver(()=>{
      const next=unread()
      if(next===last)return
      last=next
      if(!next&&!p.clear&&timer!==undefined)return
      clearTimeout(timer)
      if(!next)settle()
      else{
        node.dataset.replyRing='pulse'
        if(p.duration)timer=setTimeout(settle,p.duration*1000)
      }
    })
    watch.observe(node,{subtree:true,childList:true,attributes:true,attributeFilter:['class','role']})
    return ()=>{watch.disconnect();clearTimeout(timer);delete node.dataset.replyRing}
  },[enabled,p.after,p.duration,p.clear])
  return h('span',{ref,hidden:true,'aria-hidden':true,'data-reply-probe':token},
    h(sdk.SessionStatusDot,{ownerMarker:{connectionId,profile,id},logicalSessionId:id,storedSessionId,remoteStatus:'idle'}),
    h('style',null,rules))
}
export default {
  id:'agent-reply-ring', name:'Reply Pulse', defaultEnabled:false,
  register(ctx) {
    const store=storeFor(ctx)
    registerSettings(ctx,store,false)
    const {queryClient,host,SIDEBAR_PROFILE_GROUP_HEADER_AREA:area} = sdk
    const cache = queryClient?.getQueryCache?.()
    if (!area || !cache?.subscribe || !queryClient.getQueryState || !sdk.SessionStatusDot ||
        !sdk.usePortalShell || !sdk.useValue || !host?.state?.connectionId || !host.state.gateway ||
        typeof MutationObserver !== 'function') return
    const style = document.createElement('style')
    style.textContent = css
    document.head.append(style)
    ctx.onDispose(() => style.remove())
    const subscribe = notify => cache.subscribe(({query}) => {
      const k = query?.queryKey
      if (k?.[0] === 'hermes-bots' && k[1] === 'roster') notify()
    })
    function Header({route}) {
      const portal = sdk.usePortalShell()
      const active = sdk.useValue(host.state.connectionId)
      const open = sdk.useValue(host.state.gateway) === 'open'
      const identity = useSyncExternalStore(subscribe,() => {
        if (!portal || !open || (active !== null && !valid(active))) return null
        const state = queryClient.getQueryState(['hermes-bots','roster',active])
        return state?.status === 'success' && !state.isInvalidated ? resolve(state.data,route) : null
      })
      // The resolved segment feeds the dot but does not own the pulse timer.
      const key = identity && JSON.stringify(JSON.parse(identity).slice(0,3))
      return identity ? h(Probe,{identity,store,key}) : h('span',{hidden:true,'data-reply-probe':''})
    }
    ctx.register({id:'reply',area,data:{render:route => h(Header,{route})}})
  }
}
