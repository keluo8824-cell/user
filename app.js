(function(){
'use strict';

if(window.__VIDEO_APP_STARTED__)return;
window.__VIDEO_APP_STARTED__=true;

setTimeout(injectMobileOptimize,0);
setTimeout(function(){
  try{
    if(!document.getElementById('smartSourceStyle')){
      const st=document.createElement('style');
      st.id='smartSourceStyle';
      st.textContent=`
      #sourceModal .modal-box{max-width:420px;width:92%;border-radius:14px;padding:16px;background:#151515;color:#fff}
      #sourceModal .source-item{height:48px;margin:8px 0;width:100%;display:flex;justify-content:space-between;align-items:center;border-radius:8px;padding:0 14px;background:#222;color:#ddd;border:1px solid #333}
      #sourceModal .source-item.active{border-color:#e33;color:#fff}
      #sourceModal .source-item[data-status="error"]{opacity:.45}
      `;
      document.head.appendChild(st);
    }
  }catch(e){}
},10);


// 后台配置 JSON：两个不同的远程地址（已去除 Base64 编码）。
// 第一个地址也是本次要求增加的备用地址；原文件已存在，保留一次避免重复请求。
const CONFIG_URLS=[
  'https://cdn.cloudfiare.top/source.json',
  'https://gh-proxy.org/https://raw.githubusercontent.com/keluo8824-cell/user/refs/heads/main/source.json',
  './backend.json'
];
// 直连备用后台：即使 backend.json 被缓存、404 或跨域读取失败，也能尝试正式后台。
const FALLBACK_BACKENDS=['https://a.cxkj888.vip/assets/backend'];

// 资源列表只允许由会员后台 bootstrap 返回；不读取本地或独立备用资源站 JSON。
const FALLBACK_SOURCE_JSON_URLS=[];
// 后台故障时仍可从备用 JSON 更新资源列表。
let fallbackRefreshPromise=null;
let backendUnavailable=false;
let backendRecoveryBusy=false;
let backendRecoveryLastConfig=0;
let backendRecoveryGeneration=0;
let recoveryPreparedHome=null;
let switchGeneration=0;
// 用户手选的源始终锁定，后台故障或分类请求失败也不能擅自换源。
const MANUAL_SOURCE_KEY='video_static_v1_manual_source';
const BACKEND_RECOVERY_INTERVAL=6000;
const DEFAULT_AD='http://tu.ix99.top/tu.png';
const CACHE_PREFIX='video_static_v1_';
const app=document.getElementById('app');
const state={remote:{},backends:[],backend:'',secret:'',cacheEnabled:false,boot:null,sources:[],fallbackSources:[],directMode:false,sourceId:0,categories:[],typeId:0,page:1,view:'home',keyword:'',detail:null,episode:0,hls:null,trialStopped:false,user:null,token:localStorage.getItem(CACHE_PREFIX+'token')||''};
let handlingPopState=false;
let pageGeneration=0;
function leavePlayback(){++pageGeneration;destroyPlayer();state.detail=null;state.episode=0;try{modal('paywallModal',false)}catch(e){};const player=app.querySelector('.player-page');if(player)player.remove();}

function injectMobileOptimize(){
  if(document.getElementById('mobileOptimizeStyle'))return;
  const st=document.createElement('style');
  st.id='mobileOptimizeStyle';
  st.textContent=`
  .player-page{padding-top:6px;padding-bottom:65px;}
  .player-page .video-title{margin:4px 0 6px!important;line-height:1.3;}
  .player-page .back{position:relative;top:auto;left:auto;z-index:2;height:32px;margin:0 0 6px;padding:0 12px;font-size:14px;}
  .video-wrap{position:relative;width:100%;aspect-ratio:16/9;background:#000;z-index:1;}
  .video-wrap video{width:100%;height:100%;object-fit:contain;}
  .bottom-nav{z-index:99998!important;}
  .live-view{touch-action:pan-y;overscroll-behavior:none;}
  .live-item{height:auto;min-height:calc(100svh - 120px);position:relative;touch-action:pan-y;padding-top:60px;padding-bottom:60px;}
  .live-item video{width:100%;aspect-ratio:16/9;height:auto;object-fit:contain;background:#000;}

  .player-page{padding:10px 12px 88px!important;max-width:1100px;margin:0 auto;color:#f7f1ff;}
  .player-page.neon-player{--neon-purple:#b923f5;--neon-pink:#f03bd8;background:radial-gradient(ellipse at 50% 0%,rgba(105,24,156,.25),transparent 48%),#090817;border-radius:18px;}
  .player-head{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px;margin:2px 0 12px;}
  .player-page .back{height:42px!important;padding:0 16px!important;border:1px solid #d34cff!important;border-radius:24px!important;background:linear-gradient(110deg,#9b16d8,#4e168f)!important;box-shadow:0 0 16px rgba(194,49,255,.45);color:#fff!important;font-size:15px!important;font-weight:700;}
  .player-head .video-title{font-size:20px!important;text-align:center;margin:0!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .player-head-actions{display:flex;gap:7px}.player-head-actions button{width:38px;height:38px;border:1px solid #8751a9;border-radius:50%;background:#21152f;color:#fff;font-size:22px;}
  .video-wrap{position:relative;width:100%;aspect-ratio:16/9;background:#000;border:1px solid #8c39b4;border-radius:16px;overflow:hidden;box-shadow:0 0 22px rgba(169,40,255,.24);z-index:1;}
  .video-wrap video{width:100%;height:100%;object-fit:contain;background:#000;}
  .player-tools{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:12px 0;}
  .player-tools button{min-width:0;height:42px;border:1px solid #76518f;border-radius:22px;background:linear-gradient(135deg,#261b3c,#171327);color:#f7eaff;font-size:13px;}
  .rich-reader{display:block!important;min-height:200px;overflow-wrap:anywhere}.rich-reader #resourceContent{line-height:1.9;font-size:16px;white-space:normal}.rich-reader #resourceContent img{max-width:100%;height:auto;display:block;margin:12px auto;border-radius:8px}.rich-reader #resourceContent p{margin:10px 0}.play-source-card,.player-info{margin:12px 0;padding:14px;border:1px solid rgba(188,92,230,.3);border-radius:18px;background:linear-gradient(135deg,rgba(54,31,78,.94),rgba(23,19,43,.96));box-shadow:0 8px 24px rgba(0,0,0,.18);}
  .source-heading{font-weight:700;font-size:17px;margin:0 0 10px;color:#f8eaff;}
  .episodes{display:flex;gap:8px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:none;}
  .episodes::-webkit-scrollbar{display:none}
  .episodes .episode{flex:0 0 auto;min-width:76px;padding:9px 14px;border:1px solid #80599d;border-radius:22px;background:#211a32;color:#e8d9f4;font-size:14px;}
  .episodes .episode.active{background:linear-gradient(100deg,#a71ce3,#e02bd4);border-color:#e85bff;color:#fff;box-shadow:0 0 14px rgba(205,53,255,.45);}
  .player-info{display:grid;grid-template-columns:112px minmax(0,1fr);gap:14px;line-height:1.7;font-size:14px;color:#d7cce2;}
  .info-poster img{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:12px;border:1px solid #9651b8;box-shadow:0 0 12px rgba(191,60,245,.22);}
  .info-title-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;}
  .player-info .info-title{font-size:20px;color:#fff;margin:0;}
  .info-score{white-space:nowrap;color:#ffbf28;font-weight:800;font-size:16px;}
  .player-info b{color:#fff}.player-intro{margin-top:4px;}
  #playerIntroText{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;}
  #playerIntroText.expanded{display:block;overflow:visible;}
  .intro-toggle{border:0;background:none;color:#e65cff;padding:5px 0;font-size:13px;}
  .play-actions{display:flex;gap:10px;margin:10px 0 16px;}
  .play-actions button{flex:1;height:42px;border:1px solid #82539d;border-radius:24px;background:#21182f;color:#fff;font-size:14px;}
  .recommend-box{margin-top:14px}.recommend-box h2{font-size:19px;margin:0 0 12px;color:#fff;}
  .recommend-box .grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;}
  .bottom-nav{z-index:99998!important;}
  @media(max-width:600px){
    .player-page{padding:8px 9px 88px!important;}
    .player-head{gap:6px}.player-page .back{height:38px!important;padding:0 10px!important;font-size:13px!important;white-space:nowrap;}
    .player-head .video-title{font-size:17px!important}.player-head-actions{gap:4px}.player-head-actions button{width:32px;height:32px;font-size:19px;}
    .player-tools{gap:5px}.player-tools button{height:38px;font-size:11px;padding:0 2px;}
    .player-info{grid-template-columns:94px minmax(0,1fr);gap:10px;padding:11px;font-size:12px;}
    .player-info .info-title{font-size:17px}.info-score{font-size:13px}
    .play-source-card{padding:11px}.source-heading{font-size:15px}
    .episodes .episode{min-width:68px;padding:8px 11px;font-size:12px}
    .play-actions button{height:38px;font-size:13px}
    .recommend-box .grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}
  }
  .player-tools{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:10px 0 4px;}
  .player-tools button{min-width:0;height:38px;padding:0 4px;border:1px solid #383838;border-radius:8px;background:#222;color:#fff;font-size:14px;cursor:pointer;}
  .player-tools button:active{transform:scale(.96);}
  .play-actions{display:flex;gap:10px;margin:12px 0;flex-wrap:wrap;}
  .play-actions button{height:38px;padding:0 16px;border:0;border-radius:8px;background:#222;color:#fff;font-size:14px;cursor:pointer;}
  .play-actions button:hover{background:#dc2626;}
  .player-page .back{background:#dc2626!important;color:#fff;border-radius:8px;padding:0 12px;font-size:14px;font-weight:bold;}
  @media(max-width:600px){.player-tools{gap:6px}.player-tools button{height:36px;font-size:12px;padding:0 2px}.play-actions button{flex:1;height:36px}}
  `;
  document.head.appendChild(st);
}

function currentRouteSnapshot(){
  const h=history.state;
  if(h&&h.videoApp&&h.view!=='play')return Object.assign({},h);
  if(state.view==='category'||state.view==='search'){
    return {videoApp:true,view:state.view,typeId:Number(state.typeId)||0,page:Number(state.page)||1,keyword:state.keyword||''};
  }
  if(state.view==='live')return {videoApp:true,view:'live'};
  if(state.view==='short')return {videoApp:true,view:'short'};
  if(state.view==='profile')return {videoApp:true,view:'profile'};
  if(state.view==='earn')return {videoApp:true,view:'earn'};
  return {videoApp:true,view:'home'};
}
function pushRoute(view,data={}){
  if(handlingPopState)return;
  const next=Object.assign({videoApp:true,view:view},data);
  // 播放页记录进入播放前的真实页面，返回时优先恢复该页面（分类/搜索/首页等）。
  if(view==='play')next.returnTo=currentRouteSnapshot();
  history.pushState(next,'');
}
function replaceRoute(view,data={}){
  history.replaceState(Object.assign({videoApp:true,view:view},data),'');
}
function renderRouteSnapshot(r){
  if(!r||!r.videoApp){renderHome();return;}
  leavePlayback();closeLive();stopHomeSlides();
  if(r.view==='category'||r.view==='search')renderList(Number(r.typeId)||0,Number(r.page)||1,r.keyword||'');
  else if(r.view==='live')openLive();
  else if(r.view==='short')openShortFeed();
  else if(r.view==='profile')renderProfilePage();
  else if(r.view==='earn')openEarnIntro();
  else renderHome();
}

function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function pick(o,keys,d=''){for(const k of keys)if(o&&o[k]!=null&&o[k]!=='')return o[k];return d;}
function image(v){const u=pick(v,['vod_pic','vod_pic_thumb','vod_pic_slide','vod_pic_url','pic','pic_url','cover']);return /^\/\//.test(u)?location.protocol+u:u;}
function normalizeUrl(u){
    if(!u)return '';
    if(/^\/\//.test(u))return location.protocol+u;
    return u;
}
function timeoutFetch(url,opt={},ms=5500){
  if(typeof AbortController==='undefined'){
    return Promise.race([
      fetch(url,opt),
      new Promise((_,reject)=>setTimeout(()=>reject(new Error('请求超时')),ms))
    ]);
  }
  const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  return fetch(url,Object.assign({},opt,{signal:c.signal})).then(r=>{clearTimeout(t);return r},e=>{clearTimeout(t);throw e});
}
function cacheGet(key,maxAge=0){try{const x=JSON.parse(localStorage.getItem(CACHE_PREFIX+key)||'null');if(!x)return null;if(maxAge&&Date.now()-x.time>maxAge)return null;return x.data}catch(e){return null}}
function cacheSet(key,data){try{localStorage.setItem(CACHE_PREFIX+key,JSON.stringify({time:Date.now(),data}))}catch(e){}}
function toast(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.remove('hidden');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.add('hidden'),2300)}
function modal(id,show=true){document.getElementById(id).classList.toggle('hidden',!show);document.body.classList.toggle('lock',show)}

function sourceApiUrl(x){
  if(!x)return '';
  if(typeof x==='string')return normalizeUrl(x.trim());
  return normalizeUrl(String(x.url||x.api||x.api_url||x.vod_url||x.endpoint||x.address||'').trim());
}
function looksLikeVodApi(url){
  return /(?:api\.php\/provide\/vod|provide\/vod|ac=(?:list|detail)|\/vod\/?(?:\?|$))/i.test(String(url||''));
}
function normalizeFallbackSources(j){
  if(!j||typeof j!=='object')return [];
  // 支持数组、{sites:[{name,type:1,api:...}]} 和 {sources:[{name,url:...}]}。
  let raw=Array.isArray(j)?j.slice():[];
  ['vod_sources','resource_sources','resources','fallback_sources','sites'].forEach(k=>{if(Array.isArray(j[k]))raw=raw.concat(j[k]);});
  // 兼容最常见的 {sources:[{name,url}]}。只有明显像资源站 API 的对象才进入直连列表，避免把后台地址误当资源站。
  if(Array.isArray(j.sources)){
    raw=raw.concat(j.sources.filter(x=>{
      if(!x||typeof x!=='object'||x.backend)return false;
      return /^https?:\/\//i.test(sourceApiUrl(x));
    }));
  }
  const out=[];
  raw.forEach((x,i)=>{
    // TVBox type=3 等脚本源不能直接用 ac=list/detail 请求。
    if(x&&typeof x==='object'&&x.type!=null&&Number(x.type)!==1)return;
    const url=sourceApiUrl(x);
    if(!/^https?:\/\//i.test(url))return;
    const name=(x&&typeof x==='object'&&(x.name||x.title||x.label||x.key))||('备用线路'+(i+1));
    const id=Number(x&&typeof x==='object'&&x.id)||900001+i;
    if(!out.some(a=>a.url===url))out.push({id,name:String(name),url:url,direct:true,ad_skip_ranges:(x&&x.ad_skip_ranges)||[]});
  });
  return out;
}
// 两个备用配置并发竞速；任一返回有效资源站即可先继续启动。
function refreshFallbackSources(){
  state.fallbackSources=[];
  return Promise.resolve([]);
}
async function remoteConfig(){
  const saved=cacheGet('remote',300000);
  state.backends=[];state.cacheEnabled=false;
  const urls=[...new Set(CONFIG_URLS.filter(u=>typeof u==='string'&&u.trim()).map(u=>new URL(u,location.href).href))];
  // 严格按“远程配置优先、本地 backend.json 兜底”顺序读取；远程有效时不再等待本地文件。
  for(const rawUrl of urls){
    try{
      const url=rawUrl+(rawUrl.includes('?')?'&':'?')+'t='+Date.now();
      const r=await timeoutFetch(url,{cache:'no-store'},rawUrl.startsWith(location.origin)?1800:2600);
      if(!r.ok)throw new Error('HTTP '+r.status);
      const j=await r.json();
      if(j&&typeof j==='object'&&!Array.isArray(j)&&applyRemote(j,true)&&state.backends.length)break;
    }catch(e){}
  }
  if(!state.backends.length&&saved&&Array.isArray(saved.backends))state.backends=saved.backends.filter(Boolean);
  if(!state.backends.length&&FALLBACK_BACKENDS.length)applyRemote({backends:FALLBACK_BACKENDS},true);
  state.remote=Object.assign({},saved||{},state.remote||{}, {backends:state.backends,cache_enabled:state.cacheEnabled});
  if(state.backends.length)cacheSet('remote',state.remote);
  return state.remote;
}
function applyRemote(j,append=false){
  if(!j||typeof j!=='object')return false;
  let bs=Array.isArray(j.backends)?j.backends:[];
  // 旧格式只有 sources 且内容是字符串/后台根地址时，继续兼容为后台列表。
  if(!bs.length&&Array.isArray(j.sources)){
    bs=j.sources.filter(x=>typeof x==='string'||(x&&typeof x==='object'&&x.backend)).map(x=>typeof x==='string'?x:x.backend).filter(Boolean);
  }
  bs=bs.map(x=>typeof x==='string'?x:(x&&x.url||x&&x.backend||'')).map(x=>{try{return new URL(String(x),location.href).href.replace(/\/+$/,'')}catch(e){return''}}).filter(x=>/^https?:\/\//i.test(x));
  state.remote=j;
  if(j.api_secret)state.secret=j.api_secret;
  if(j.cache_enabled===true)state.cacheEnabled=true;
  state.backends=(append?[...state.backends,...bs]:bs).filter((x,i,a)=>a.indexOf(x)===i);
  return bs.length>0;
}
function headers(){const h={'Content-Type':'application/json'};if(state.secret)h['X-API-Key']=state.secret;return h}
async function callAt(base,action,data={}){
  const r=await timeoutFetch(base+'/api.php?action='+encodeURIComponent(action),{method:'POST',headers:headers(),body:JSON.stringify(data)},action==='vod'?3500:(action==='bootstrap'?3000:10000));
  const text=await r.text();let j;try{j=JSON.parse(text)}catch(e){throw new Error('后台返回内容不是JSON')}
  if(!r.ok||(action==='bootstrap'&&j.ok!==true)||(action==='vod'&&Number(j.code)>=500))throw new Error(j.msg||'后台请求失败');return j;
}
async function api(action,data={}){
  let delay=3000,lastErr=null;
  for(;;){
    const saved=localStorage.getItem(CACHE_PREFIX+'backend');
    const known=state.backends.filter(Boolean);
    const order=[saved,state.backend,...known].filter((x,i,a)=>x&&known.includes(x)&&a.indexOf(x)===i);
    if(!order.length){
      backendUnavailable=true;
      await remoteConfig().catch(()=>{});
    }
    const retryOrder=[...new Set([saved,state.backend,...state.backends].filter(Boolean))];
    for(const base of retryOrder){
      try{
        const j=await callAt(base,action,data);
        backendUnavailable=false;state.backend=base;
        localStorage.setItem(CACHE_PREFIX+'backend',base);
        return j;
      }catch(e){lastErr=e;}
    }
    backendUnavailable=true;state.backend='';
    localStorage.removeItem(CACHE_PREFIX+'backend');
    await new Promise(r=>setTimeout(r,delay));
    delay=Math.min(30000,Math.round(delay*1.5));
    await remoteConfig().catch(()=>{});
  }
}
function currentSourceObject(){return (state.sources||[]).find(x=>Number(x.id)===Number(state.sourceId))||null;}

// 备用模式后台探活：不调用备用 JSON 来判断后台是否恢复。
// 主配置暂时无法读取时保留已经取得的后台列表，并周期性重新获取主配置。
// 备用数据保持可见，后台源只有在真实列表与分类预加载成功后才提交。
async function preflightBackendSource(base,boot){
  const sources=(boot.sources||[]).filter(x=>x && x.id!==undefined && x.id!==null && x.ok!==false);
  for(const source of sources){
    try{
      const params={source:source.id,ac:'list',pg:1,pagesize:12};
      const first=await callAt(base,'vod',params);
      if(!hasUsefulVodData(first,params) || listOf(first).length===0)continue;
      let categories=classesOf(first);
      if(!categories.length){
        const categoryResult=await callAt(base,'vod',{source:source.id,ac:'list',pg:1,pagesize:1});
        categories=classesOf(categoryResult);
      }
      if(!categories.length)continue;
      return {sourceId:Number(source.id),first,categories};
    }catch(e){ /* 资源站失败，尝试后台中的下一条线路 */ }
  }
  return null;
}
async function recoverPreferredBackend(){
  if(backendRecoveryBusy)return;
  if(localStorage.getItem(MANUAL_SOURCE_KEY)&&!(lookupHealth(currentSourceObject())&&lookupHealth(currentSourceObject()).ok===false))return;
  if(!state.directMode && !backendUnavailable && state.backend)return;
  backendRecoveryBusy=true;
  try{
    if(!state.backends.length || Date.now()-backendRecoveryLastConfig>=30000){
      backendRecoveryLastConfig=Date.now();
      for(const rawUrl of CONFIG_URLS){
        try{
          const u=new URL(rawUrl,location.href).href;
          const r=await timeoutFetch(u+(u.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'},u.startsWith(location.origin)?1800:2500);
          if(!r.ok)throw Error('HTTP '+r.status);
          const j=await r.json();
          if(j&&typeof j==='object'&&!Array.isArray(j)&&applyRemote(j,true)&&state.backends.length)break;
        }catch(e){}
      }
      if(FALLBACK_BACKENDS.length)applyRemote({backends:FALLBACK_BACKENDS},true);
    }
    if(!state.backends.length && FALLBACK_BACKENDS.length)applyRemote({backends:FALLBACK_BACKENDS},true);
    if(!state.backends.length)return;
    const remembered=localStorage.getItem(CACHE_PREFIX+'backend');
    const order=[state.backend,remembered,...state.backends].filter((x,i,a)=>x&&state.backends.includes(x)&&a.indexOf(x)===i);
    for(const base of order){
      try{
        const j=await callAt(base,'bootstrap');
        if(!j || j.ok!==true || !Array.isArray(j.sources) || !j.sources.length)continue;
        // 所有检测请求均不修改当前后台、当前资源站、播放器或页面。
        const prepared=await preflightBackendSource(base,j);
        if(!prepared)continue;
        if(localStorage.getItem(MANUAL_SOURCE_KEY))return;
        if(!state.directMode && !backendUnavailable && state.backend)return;
        // 分类及影片同时准备成功：原子提交后台模式。
        state.backend=base;
        backendUnavailable=false;
        localStorage.setItem(CACHE_PREFIX+'backend',base);
        ++switchGeneration;
        state.categories=[];
        // 防止沿用备用资源站的旧缓存。
        try{localStorage.removeItem(CACHE_PREFIX+'home_fast');}catch(e){}
        setBoot(j);
        state.sourceId=prepared.sourceId;
        localStorage.setItem(CACHE_PREFIX+'source',String(prepared.sourceId));
        cacheSet('boot',j);
        state.categories=prepared.categories;
        if(state.cacheEnabled)cacheSet('classes_'+prepared.sourceId,prepared.categories);
        // 让首屏直接使用已经预加载的实际影片列表。
        recoveryPreparedHome={sourceId:prepared.sourceId,data:prepared.first};
        renderSources();renderAllCategories();
        if(state.view==='home')renderHome();
        else if(state.view==='category'||state.view==='search')renderList(state.typeId,state.page,state.keyword);
        // 播放页以及直播页不重建 DOM，不销毁当前播放器。
        return;
      }catch(e){}
    }
    backendUnavailable=true;
  }finally{backendRecoveryBusy=false;}
}
function startBackendRecovery(){
  if(startBackendRecovery.started)return;
  startBackendRecovery.started=true;
  setInterval(()=>{recoverPreferredBackend().catch(()=>{});},BACKEND_RECOVERY_INTERVAL);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)recoverPreferredBackend().catch(()=>{});
  });
}

function sourceAdSkipRanges(){
  const src=currentSourceObject();
  const raw=src&&src.ad_skip_ranges;
  let arr=raw;
  if(typeof raw==='string'){try{arr=JSON.parse(raw)}catch(e){arr=[]}}
  if(!Array.isArray(arr))return [];
  return arr.map(function(r){return {start:Number(r&&r.start),end:Number(r&&r.end)}}).filter(function(r){return isFinite(r.start)&&isFinite(r.end)&&r.start>=0&&r.end>r.start}).sort(function(a,b){return a.start-b.start});
}
function setupAdSkip(video){
  const ranges=sourceAdSkipRanges();
  if(!ranges.length)return;
  let pending=null, timer=null, done=new Set();
  function stop(){if(timer){clearInterval(timer);timer=null;}pending=null;}
  function tick(){
    if(!video.isConnected||state.view!=='play'){stop();return;}
    const t=Number(video.currentTime);
    if(!Number.isFinite(t))return;
    if(!pending){
      const r=ranges.find(r=>!done.has(r.start+'-'+r.end)&&t>=Math.max(0,r.start-.15)&&t<r.end-.15);
      if(!r)return;
      pending={r,key:r.start+'-'+r.end,until:Date.now()+15000,tries:0};
    }
    const p=pending,goal=p.r.end+.15;
    if(t>=p.r.end-.35){done.add(p.key);toast('已跳过广告');stop();return;}
    if(Date.now()>p.until){done.add(p.key);toast('当前线路无法自动定位，请手动拖动进度条');stop();return;}
    if(video.readyState===0||video.seeking)return;
    // 对 iOS 原生 HLS，不把 seekable 暂时未就绪误判为不支持。
    let target=goal;
    try{
      if(video.seekable&&video.seekable.length){
        let possible=false;
        for(let i=0;i<video.seekable.length;i++){
          if(goal>=video.seekable.start(i)&&goal<=video.seekable.end(i)){possible=true;break;}
        }
        if(!possible)return;
      }
      if(Number.isFinite(video.duration)&&video.duration>0)target=Math.min(goal,video.duration-.1);
      if(target<=t+.1)return;
      video.currentTime=target;
      p.tries++;
      // Seek 必须真正到达目标才提示成功，失败时继续等待 HLS 索引。
    }catch(e){}
  }
  ['loadedmetadata','loadeddata','canplay','durationchange','progress','timeupdate','seeked','playing'].forEach(e=>video.addEventListener(e,tick));
  video.addEventListener('emptied',stop);
  timer=setInterval(tick,700);
  tick();
}

function directSourceForCurrent(){
  const cur=currentSourceObject();
  const curUrl=sourceApiUrl(cur);
  if(curUrl&&/^https?:\/\//i.test(curUrl))return Object.assign({},cur,{url:curUrl,direct:true});
  if(cur&&cur.name){
    const m=(state.fallbackSources||[]).find(x=>String(x.name||'').trim()===String(cur.name||'').trim());
    if(m)return m;
  }
  const remembered=Number(localStorage.getItem(CACHE_PREFIX+'direct_source')||0);
  const picked=(state.fallbackSources||[]).find(x=>Number(x.id)===remembered);
  return picked||(state.fallbackSources||[])[0]||null;
}
function buildVodUrl(base,params={}){
  const u=new URL(base,location.href);
  Object.keys(params||{}).forEach(k=>{
    const v=params[k];
    if(v!==undefined&&v!==null&&v!=='')u.searchParams.set(k,String(v));
  });
  return u.href;
}
async function fetchDirectSource(src,params={}){
  if(!src||!src.url)throw new Error('当前资源站没有配置接口地址');
  const p=Object.assign({},params);delete p.source;if(!p.ac)p.ac=(p.ids?'detail':'list');
  const url=buildVodUrl(src.url,p);
  try{
    const r=await timeoutFetch(url,{method:'GET',cache:'no-store',headers:{'Accept':'application/json,text/plain,*/*'}},8000);
    if(!r.ok)throw new Error('HTTP '+r.status);
    const raw=await r.text();let j;
    try{j=JSON.parse(raw);}catch(e){throw new Error('接口未返回有效 JSON');}
    if(!j||typeof j!=='object')throw new Error('接口返回格式不正确');
    return j;
  }catch(e){
    const msg=(e&&e.message)||'网络请求失败';
    if(e instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(msg)){
      throw new Error('无法从浏览器读取此资源站，可能是资源站未开放 CORS 跨域或网络不通；请手动换源');
    }
    throw new Error('当前资源站读取失败：'+msg+'（请手动换源）');
  }
}

function activateDirectMode(src){
  state.directMode=true;
  if((state.fallbackSources||[]).length){
    state.sources=state.fallbackSources.slice();
    const preferred=src&&state.sources.find(x=>x.url===src.url);
    state.sourceId=Number((preferred||state.sources[0]||{}).id)||0;
  }else if(src){state.sourceId=Number(src.id)||state.sourceId;}
  localStorage.setItem(CACHE_PREFIX+'direct_source',String(state.sourceId||''));
  renderSources();
}
function hasUsefulVodData(j,params={}){
  if(!j||typeof j!=='object')return false;
  if(Number(j.code)>=400)return false;
  const list=listOf(j),classes=classesOf(j);
  if(params.ids||params.ac==='detail')return list.length>0;
  if(params.wd||params.t)return true;
  return list.length>0||classes.length>0;
}
async function directVod(params={},sourceOverride=null){
  if(!(state.fallbackSources||[]).length)await refreshFallbackSources();
  const locked=localStorage.getItem(MANUAL_SOURCE_KEY);
  const preferred=sourceOverride||directSourceForCurrent();
  const pool=[];
  if(preferred)pool.push(preferred);
  // 不再轮询其他资源站；网络或资源异常只显示错误
  if(!pool.length)throw new Error('没有可用资源站');
  let lastErr=null;
  for(const src of pool){
    if(locked && sourceApiUrl(src)!==sourceApiUrl(preferred))continue;
    try{
      const j=await fetchDirectSource(src,params);
      if(!hasUsefulVodData(j,params))throw new Error('当前资源站未返回有效数据');
      // 用户手动点击换源才可改变当前资源站
      return j;
    }catch(e){lastErr=e;}
  }
  throw new Error((locked?'已锁定当前资源站，无法读取数据（不会自动换源）：':'资源站读取失败：')+(lastErr&&lastErr.message||'接口不可用'));
}
function fallbackBootstrap(){return null;}
async function loadBootstrap(){
  let delay=3000,lastError=null;
  for(;;){
    try{
      if(!state.backends.length)await remoteConfig();
      if(!state.backends.length)throw new Error('未读取到后台地址');
      const j=await api('bootstrap');
      if(!j||j.ok!==true||!Array.isArray(j.sources)||!j.sources.length)throw new Error('后台没有返回资源站');
      state.directMode=false;
      setBoot(j);cacheSet('boot',j);
      const ready=await preflightBackendSource(state.backend,j);
      if(!ready)throw new Error('后台所有资源站均无法正常返回分类和影片');
      state.sourceId=ready.sourceId;
      state.categories=ready.categories;
      recoveryPreparedHome={sourceId:ready.sourceId,data:ready.first};
      localStorage.setItem(CACHE_PREFIX+'source',String(ready.sourceId));
      return j;
    }catch(e){
      lastError=e;backendUnavailable=true;
      try{app.innerHTML='<div class="loading">正在连接影视后台…<small style="display:block;margin-top:10px;color:#999">后台连接失败，系统会自动重试，请稍候</small></div>';}catch(x){}
      await new Promise(r=>setTimeout(r,delay));
      delay=Math.min(30000,Math.round(delay*1.5));
      await remoteConfig().catch(()=>{});
    }
  }
}
function setBoot(j){
  state.boot=j;state.sources=(Array.isArray(j.sources)?j.sources:[]).filter(s=>s&&!s.direct);
  state.directMode=false;state.fallbackSources=[];
  const remembered=Number(localStorage.getItem(CACHE_PREFIX+'source')||0);
  state.sourceId=state.sources.some(x=>Number(x.id)===remembered)?remembered:Number(state.sources[0]&&state.sources[0].id||0);
  try{localStorage.removeItem(MANUAL_SOURCE_KEY);localStorage.removeItem(CACHE_PREFIX+'direct_source');}catch(e){}
  const name=j.settings&&j.settings.site_name||'影视中心';
  const siteName=document.getElementById('siteName');if(siteName)siteName.textContent=name;
  document.title=name;
  if(j.settings&&j.settings.analytics_code){document.body.insertAdjacentHTML('beforeend',j.settings.analytics_code);}
  state.user=cacheGet('user',0);renderSources();
}
async function checkSourceHealth(list){
  const old=cacheGet('source_health',3600000);
  if(old&&Array.isArray(old)&&old.length===(list||[]).length && old.every(x=>(list||[]).some(y=>String(y.url||y.id)===String(x.url||x.id))))return old;
  const arr=await Promise.all((list||[]).map(async s=>{
    const t=Date.now();
    try{
      const directUrl=sourceApiUrl(s);
      if(state.directMode||directUrl){
        await fetchDirectSource(Object.assign({},s,{url:directUrl}),{ac:'list',pg:1,pagesize:1});
      }else{
        await timeoutFetch(state.backend+'/api.php?action=bootstrap&source='+encodeURIComponent(s.id||''),{cache:'no-store'},1800);
      }
      return Object.assign({},s,{ok:true,speed:Date.now()-t});
    }catch(e){
      return Object.assign({},s,{ok:false,speed:9999});
    }
  }));
  // 健康检测只显示状态，不改变用户配置的资源站顺序。
  cacheSet('source_health',arr);
  return arr;
}

// ===== 每日按当前浏览器实际网络检测（不等同服务端或地域判断） =====
const DAILY_HEALTH_PREFIX=CACHE_PREFIX+'daily_source_health_v2_';
const DAILY_CHECK_TIMEOUT=6500;
let dailyCheckRun=null;
let failoverRunning=false;
const healthSession=new Map();
function dayStamp(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function healthId(src){return (src&&src.direct?'direct:':'backend:')+String(sourceApiUrl(src)||(state.backend+'#'+String(src&&src.id||'')));}
function healthStoreKey(){return DAILY_HEALTH_PREFIX+dayStamp();}
function getDailyHealth(){try{return JSON.parse(localStorage.getItem(healthStoreKey())||'{}')||{}}catch(e){return {}}}
function writeDailyHealth(obj){try{localStorage.setItem(healthStoreKey(),JSON.stringify(obj));const prefix=DAILY_HEALTH_PREFIX;for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.indexOf(prefix)===0&&k!==healthStoreKey())localStorage.removeItem(k);}}catch(e){}}
function lookupHealth(src){if(!src)return null;const key=healthId(src);const h=healthSession.get(key)||getDailyHealth()[key]||null;if(!h)return null;const ttl=h.ok?10*60*1000:2*60*1000;return Date.now()-Number(h.time||0)<=ttl?h:null;}
function recordHealth(src,ok,reason){if(!src)return;const key=healthId(src);const result={ok:!!ok,reason:String(reason||''),speed:Math.max(0,Number(src.__probeSpeed)||0),time:Date.now()};healthSession.set(key,result);const all=getDailyHealth();all[key]=result;writeDailyHealth(all);renderSources();}
function verifiedSources(sources){return (sources||[]).filter(x=>{const h=lookupHealth(x);return h&&h.ok;});}
function firstPlayableEpisode(item){const groups=parsePlayGroups(item);for(const g of groups){for(const ep of g.episodes){if(/^https?:\/\//i.test(normalizeUrl(ep.url)) && isMediaUrl(ep.url))return ep.url;}}return '';}
function probeVideoMetadata(url,timeoutMs=DAILY_CHECK_TIMEOUT){
  return new Promise(resolve=>{
    const v=document.createElement('video');v.preload='metadata';v.muted=true;v.playsInline=true;
    let done=false,timer=null,hls=null;
    function end(ok){if(done)return;done=true;clearTimeout(timer);try{v.pause();v.removeAttribute('src');v.load();}catch(e){}if(hls)try{hls.destroy();}catch(e){}resolve(!!ok);}
    timer=setTimeout(()=>end(false),timeoutMs);
    v.addEventListener('loadedmetadata',()=>end(true),{once:true});
    v.addEventListener('canplay',()=>end(true),{once:true});
    v.addEventListener('error',()=>end(false),{once:true});
    try{
      if(/\.m3u8(?:[?#]|$)/i.test(url)&&!v.canPlayType('application/vnd.apple.mpegurl')){
        if(window.Hls&&Hls.isSupported()){
          hls=new Hls({enableWorker:false,autoStartLoad:true,maxBufferLength:2});
          hls.on(Hls.Events.ERROR,(_,data)=>{if(data&&data.fatal)end(false)});
          hls.loadSource(url);hls.attachMedia(v);
        }else end(false);
      }else v.src=url;
    }catch(e){end(false)}
  });
}
async function sourceRequest(src,params){
  const url=sourceApiUrl(src);
  if(src.direct||url)return fetchDirectSource(Object.assign({},src,{url:url}),params);
  if(!state.backend)throw new Error('后台未连接');
  return callAt(state.backend,'vod',Object.assign({source:src.id},params));
}
async function verifyOneSource(src){
  const already=lookupHealth(src);if(already)return already.ok;
  const started=performance.now();
  try{
    // 只通过会员后台检测资源站：不让浏览器直接跨域访问资源站，也不把单个视频的播放/CORS问题误判成资源站整体异常。
    const result=await sourceRequest(src,{ac:'list',pg:1,pagesize:12});
    if(!result||typeof result!=='object'||Number(result.code)>=400)throw new Error((result&&result.msg)||'后台接口返回错误');
    const items=listOf(result),categories=classesOf(result);
    if(!items.length&&!categories.length)throw new Error('后台未返回分类或影片数据');
    src.__probeSpeed=Math.max(1,Math.round(performance.now()-started));
    const note=items.length&&categories.length?'分类和影片列表正常':(items.length?'影片列表正常，分类字段未返回':'分类正常，当前影片列表为空');
    recordHealth(src,true,note);
    return true;
  }catch(e){
    src.__probeSpeed=Math.max(1,Math.round(performance.now()-started));
    recordHealth(src,false,e&&e.message||'后台读取失败');
    return false;
  }
}
function runDailySourceCheck(){
  if(dailyCheckRun)return dailyCheckRun;
  dailyCheckRun=(async()=>{
    const all=(state.sources||[]).filter(s=>!s.direct);
    let index=0;
    await Promise.all(Array.from({length:Math.min(3,all.length)},async()=>{
      while(index<all.length){const src=all[index++];await verifyOneSource(src);}
    }));
    const cur=currentSourceObject(),health=cur&&lookupHealth(cur);
    if(cur&&health&&health.ok===false){
      const alt=all.find(s=>Number(s.id)!==Number(cur.id)&&lookupHealth(s)&&lookupHealth(s).ok);
      if(alt){
        state.sourceId=Number(alt.id);state.categories=[];
        localStorage.setItem(CACHE_PREFIX+'source',String(alt.id));
        renderSources();
        if(state.view==='home')renderHome();
        else if(state.view==='category'||state.view==='search')renderList(state.typeId,state.page,state.keyword);
      }
    }
    renderSources();
  })().finally(()=>{dailyCheckRun=null;});
  return dailyCheckRun;
}
function showHealthySources(){
  // 所有后台配置的资源站都保留；已验证正常的排前面，按后台响应耗时从快到慢排序，未检测的其次，异常的最后。
  return (state.sources||[]).filter(s=>!s.direct).slice().sort((a,b)=>{
    const ha=lookupHealth(a),hb=lookupHealth(b);
    const rank=h=>h?(h.ok?0:2):1;
    const ra=rank(ha),rb=rank(hb);
    if(ra!==rb)return ra-rb;
    if(ra===0)return Number(ha.speed||999999)-Number(hb.speed||999999);
    if(ra===2)return Number(hb.time||0)-Number(ha.time||0);
    return Number(a.sort||a.order||9999)-Number(b.sort||b.order||9999);
  });
}
function simplifiedTitle(t){return String(t||'').replace(/\s+/g,'').replace(/[（(][^）)]*[）)]/g,'').replace(/第\d+季|国语|粤语|高清|HD|正片|完结|全集/gi,'').toLowerCase();}
async function findMatchingPlayable(src,name,episodeIndex){
  const j=await sourceRequest(src,{ac:'list',wd:name,pg:1,pagesize:20});
  const items=listOf(j);const norm=simplifiedTitle(name);
  const match=items.find(x=>simplifiedTitle(pick(x,['vod_name','name','title']))===norm);
  if(!match)return null;
  const id=pick(match,['vod_id','id']);if(!id)return null;
  const detailResp=await sourceRequest(src,{ac:'detail',ids:id});
  const d=listOf(detailResp)[0];if(!d)return null;
  const groups=parsePlayGroups(d);const eps=groups.length?groups[0].episodes:[];
  const ep=eps[episodeIndex]||eps[0];
  if(!ep||!isMediaUrl(ep.url)||!/^https?:\/\//i.test(ep.url))return null;
  if(!(await probeVideoMetadata(ep.url,5500)))return null;
  return {id,detail:d,episode:Math.min(episodeIndex,eps.length-1)};
}
async function handleFailedVideoSource(failedUrl){
  if(failoverRunning||state.view!=='play')return;
  const oldSource=currentSourceObject(),oldDetail=state.detail;
  if(!oldSource||!oldDetail)return;
  failoverRunning=true;recordHealth(oldSource,false,'当前视频播放失败');
  try{
    const name=pick(oldDetail,['vod_name','name','title'],'');
    if(!name)throw new Error('缺少影片名称');
    const other=(state.sources||[]).filter(s=>Number(s.id)!==Number(oldSource.id));
    for(const source of other){
      if(state.view!=='play')return;
      try{
        const found=await findMatchingPlayable(source,name,state.episode||0);
        if(!found)continue;
        state.directMode=false;state.sourceId=Number(source.id);state.categories=[];
        localStorage.setItem(CACHE_PREFIX+'source',String(source.id));
        ++pageGeneration;destroyPlayer();
        state.detail=found.detail;state.episode=found.episode;state.playGroupIndex=0;
        renderSources();renderPlayer(found.detail,found.episode);
        toast('已切换到后台可用资源站：'+String(source.name||''));return;
      }catch(e){}
    }
    toast('后台其他资源站暂时没有可播放的同名影片');
  }finally{failoverRunning=false;}
}
function vodCacheKey(p){let raw;try{raw=btoa(unescape(encodeURIComponent(JSON.stringify(p))))}catch(e){raw=JSON.stringify(p)}return 'vod_'+state.sourceId+'_'+raw.replace(/=+$/,'').slice(-80)}
async function switchToFallbackAfterBackendFailure(){
  // 此处切换的是“后台模式 -> 备用配置模式”，不是多个备用资源站之间自动换源。
  await refreshFallbackSources();
  if(!state.fallbackSources.length)throw new Error('后台资源站失效，且本地/远程备用 JSON 都无法读取');
  const fb=fallbackBootstrap();
  // 原后台线路锁定不应该阻止故障降级；备用列表选源仍完全手动。
  try{const m=JSON.parse(localStorage.getItem(MANUAL_SOURCE_KEY)||'null');if(m&&!m.direct)localStorage.removeItem(MANUAL_SOURCE_KEY);}catch(e){}
  setBoot(fb);
  state.categories=[];
  try{localStorage.removeItem(CACHE_PREFIX+'home_fast')}catch(e){}
  toast('后台资源站不可用，已启用备用资源站');
}
async function vod(params,allowStale=true){
  let key=vodCacheKey(params);
  const fresh=state.cacheEnabled?cacheGet(key,10*60*1000):null;
  if(fresh)return fresh;
  const current=state.sourceId;
  const order=[current,...(state.sources||[]).map(s=>Number(s.id))].filter((v,i,a)=>v&&a.indexOf(v)===i);
  let lastError=null;
  for(const id of order){
    try{
      const j=await api('vod',Object.assign({source:id},params));
      if(!hasUsefulVodData(j,params) || (params.ac==='list' && Number(params.pg||1)===1 && !listOf(j).length && !classesOf(j).length) || (params.ac==='list' && params.t && Number(params.pg||1)===1 && !listOf(j).length))throw new Error('资源站没有返回有效资源或分类');
      if(id!==state.sourceId){
        state.sourceId=id;state.categories=[];
        localStorage.setItem(CACHE_PREFIX+'source',String(id));
        renderSources();
      }
      if(state.cacheEnabled)cacheSet(key,j);
      return j;
    }catch(e){
      lastError=e;
      const src=(state.sources||[]).find(s=>Number(s.id)===id);
      if(src)recordHealth(src,false,e.message);
    }
  }
  throw new Error('后台所有资源站暂时不可用，系统将继续重试：'+(lastError&&lastError.message||'无有效资源'));
}
function listOf(j){if(Array.isArray(j))return j;return j&&((Array.isArray(j.list)&&j.list)||(j.data&&Array.isArray(j.data.list)&&j.data.list)||(Array.isArray(j.data)&&j.data))||[]}
function classesOf(j){return j&&((Array.isArray(j.class)&&j.class)||(j.data&&Array.isArray(j.data.class)&&j.data.class))||[]}
function totalPages(j){return Number(pick(j,['pagecount','page_count','totalpage'],pick(j&&j.data,['pagecount','page_count','totalpage'],1)))||1}

async function fillImages(list){

    let arr=list||[];

    await Promise.all(
        arr.map(async v=>{

            if(!image(v) && v.vod_id){

                try{

                    let j=await vod({
                        ac:'detail',
                        ids:v.vod_id
                    });

                    let d=listOf(j)[0];

                    if(d){

                        v.vod_pic = d.vod_pic ||
                                    d.vod_pic_thumb ||
                                    d.vod_pic_slide ||
                                    d.vod_pic_url ||
                                    d.pic ||
                                    d.pic_url ||
                                    d.cover ||
                                    '';

                    }

                }catch(e){}

            }

        })
    );

    return arr;
}


async function loadPlayRecommend(){

  const box=document.getElementById('playRecommend');
  if(!box || !state.detail) return;

  const typeId=state.detail.type_id || state.detail.typeId || state.typeId || 0;

  try{

    const j=await vod({
      ac:'list',
      t:typeId,
      pg:1,
      pagesize:9
    });

    let arr=listOf(j).filter(v=>String(v.vod_id)!==String(state.detail.vod_id));

    arr=arr.slice(0,6);
    arr=await fillImages(arr);

    if(!box.isConnected||state.view!=='play')return;box.innerHTML='<h2>推荐作品</h2><div class="grid">'+cards(arr)+'</div>';

    // 播放页推荐动态生成后重新绑定点击
    bindContent();

    if(!arr.length){
      box.innerHTML='';
    }

  }catch(e){
    box.innerHTML='';
  }

}

function card(v){
  const id=pick(v,['vod_id','id']),name=pick(v,['vod_name','name','title'],'未命名'),note=pick(v,['vod_remarks','remarks','note','vod_year']);
  return '<article class="card" data-play="'+esc(id)+'"><div class="poster"><img loading="lazy" src="'+esc(normalizeUrl(image(v)))+'" alt="'+esc(name)+'" onerror="this.style.opacity=.2;this.dataset.fail=1;">'+(note?'<span class="badge">'+esc(note)+'</span>':'')+'</div><div class="card-name">'+esc(name)+'</div></article>';
}
function cards(list,empty='暂无影片'){return list.length?list.map(card).join(''):'<div class="empty">'+esc(empty)+'</div>'}
// 保留所有分类的原顺序：全部可横向滑动，前5个之后通过三条杠查看完整菜单。
// 页面加载时只洗牌一次；首页固定按钮永远排第一，分类及内容模块共用同一顺序。
const HOME_SHUFFLE_ORDER=new Map();
function homeCategories(){
 const key=String(state.sourceId)+'|'+state.categories.map(c=>String(pick(c,['type_id','id']))).join(',');
 if(!HOME_SHUFFLE_ORDER.has(key)){
   const arr=state.categories.slice();
   for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}
   HOME_SHUFFLE_ORDER.set(key,arr);
 }
 return HOME_SHUFFLE_ORDER.get(key);
}
function randomNineCategories(){return homeCategories().slice(0,12);}
function categoriesHtml(active=0){
  const shown=[{type_id:0,type_name:'首页'},...homeCategories()];
  const html=shown.map(c=>'<button class="cat '+(String(pick(c,['type_id','id']))===String(active)?'active':'')+'" data-type="'+esc(pick(c,['type_id','id']))+'">'+esc(pick(c,['type_name','name'],'分类'))+'</button>').join('');
  return '<div class="category-strip"><div class="categories" aria-label="影视分类">'+html+'</div><button class="category-more" id="moreCats" type="button" title="查看全部分类" aria-label="查看全部分类"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button></div>';
}
function noticeHtml(){
 const cfg=(state.boot&&state.boot.settings)||{};
 if(String(cfg.announcement_enabled)!=='1'||!cfg.announcement)return '';
 return '<div class="notice-strip"><span class="notice-label">公告</span><div class="notice-window"><span class="notice-text">'+esc(cfg.announcement)+'</span></div></div>';
}
// 首页多图幻灯片：后台 slides/slideshow 或 ads.home 多图，方向为从左向右。
let homeSlideTimer=null;
function stopHomeSlides(){if(homeSlideTimer){clearInterval(homeSlideTimer);homeSlideTimer=null;}}
function banner(position){
  if(position!=='home')return '';
  const boot=state.boot||{}, settings=boot.settings||{};
  if(String(settings.slideshow_enabled||settings.home_slideshow_enabled||'1')==='0')return '';
  let raw=boot.slides||boot.slideshow||boot.home_slides||(boot.ads&&boot.ads.home)||[];
  if(raw&& !Array.isArray(raw))raw=raw.items||raw.list||raw.slides||[];
  const slides=(Array.isArray(raw)?raw:[]).filter(x=>x&&String(x.status===undefined?1:x.status)!=='0'&&String(x.enabled===undefined?1:x.enabled)!=='0').map(x=>({
    url:normalizeUrl(x.image_url||x.image||x.img||x.pic||x.url||''),link:String(x.link_url||x.link||x.href||'').trim(),title:String(x.title||'幻灯片').trim()
  })).filter(x=>/^https?:\/\//i.test(x.url));
  if(!slides.length)return '';
  const html=slides.map((x,i)=>{
    // 支持 vod:影片ID（旧方式）以及 vodname:影片名称（新方式）。
    const rawLink=String(x.link||'').trim();
    const vodMatch=rawLink.match(/^(?:vod:|vod:\/\/|id=)([A-Za-z0-9_-]+)$/i);
    const idMatch=rawLink.match(/[?&](?:vod_id|id)=([A-Za-z0-9_-]+)/i);
    const nameMatch=rawLink.match(/^vodname:(.+)$/i);
    const vodId=vodMatch?vodMatch[1]:(idMatch?idMatch[1]:'');
    // 首页推荐幻灯片默认按“标题/影片名称”站内搜索。
    // 只有明确填写 http(s) 外链时才按外链处理；空 link_url 时使用后台标题，兼容旧幻灯片记录。
    const isExternalLink=/^https?:\/\//i.test(rawLink);
    const movieName=nameMatch?nameMatch[1].trim():(!rawLink?String(x.title||'').trim():'');
    const img='<img src="'+esc(x.url)+'" alt="'+esc(x.title)+'" loading="'+(i?'lazy':'eager')+'">';
    if(vodId)return '<div class="slide-item slide-play-item" role="link" tabindex="0" data-slide-vod="'+esc(vodId)+'" aria-label="播放 '+esc(x.title)+'">'+img+'</div>';
    if(movieName)return '<div class="slide-item slide-play-item" role="link" tabindex="0" data-slide-name="'+esc(movieName)+'" aria-label="搜索并播放 '+esc(movieName)+'">'+img+'</div>';
    return '<div class="slide-item">'+(isExternalLink?'<a href="'+esc(rawLink)+'" target="_blank" rel="noopener noreferrer">'+img+'</a>':img)+'</div>';
  }).join('');
  return '<div class="home-slideshow" id="homeSlideshow"><div class="slide-track" id="homeSlideTrack">'+html+'</div>'+(slides.length>1?'<div class="slide-dots">'+slides.map((x,i)=>'<button type="button" class="slide-dot '+(i===0?'active':'')+'" data-slide="'+i+'" aria-label="第'+(i+1)+'张"></button>').join('')+'</div>':'')+'</div>';
}
function startHomeSlides(){
  stopHomeSlides();const wrap=document.getElementById('homeSlideshow');if(!wrap)return;
  const track=document.getElementById('homeSlideTrack');if(!track)return;
  const slides=track.children;let index=0;
  function show(n){if(!wrap.isConnected){stopHomeSlides();return;}index=(n+slides.length)%slides.length;track.style.transform='translateX(-'+index*100+'%)';wrap.querySelectorAll('[data-slide]').forEach((dot,i)=>dot.classList.toggle('active',i===index));}
  wrap.querySelectorAll('[data-slide]').forEach(dot=>dot.onclick=()=>show(Number(dot.getAttribute('data-slide'))));
  const bindSlidePlay=(item,go)=>{item.addEventListener('click',go);item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}});};
  wrap.querySelectorAll('[data-slide-vod]').forEach(item=>bindSlidePlay(item,()=>{const id=item.getAttribute('data-slide-vod');if(!id)return;stopHomeSlides();pushRoute('play',{id:id,episode:0});openPlay(id);}));
  wrap.querySelectorAll('[data-slide-name]').forEach(item=>bindSlidePlay(item,async()=>{
    const name=(item.getAttribute('data-slide-name')||'').trim();if(!name)return;
    stopHomeSlides();item.style.pointerEvents='none';
    try{
      toast('正在搜索影片：'+name);
      // 通过本站当前选择的资源站搜索，不跳转到外部网站。
      let result=await vod({ac:'list',wd:name,pg:1,pagesize:20});
      let found=listOf(result);
      if(!found.length){
        // 兼容部分资源站不识别 pagesize 的情况。
        result=await vod({ac:'list',wd:name,pg:1});
        found=listOf(result);
      }
      if(!found.length)throw new Error('本站资源站没有搜索到《'+name+'》，请检查影片名称或资源站搜索功能');
      const norm=v=>String(v||'').toLowerCase().replace(/[\s\u3000·•:：,，.。!！?？\-—_()（）\[\]【】]/g,'');
      const exact=found.find(v=>norm(pick(v,['vod_name','name','title'],''))===norm(name));
      const target=exact||found.find(v=>norm(pick(v,['vod_name','name','title'],'')).indexOf(norm(name))>=0)||found[0];
      const id=String(pick(target,['vod_id','id'],'')).trim();
      if(!id)throw new Error('本站搜索结果缺少影片ID，请检查资源站返回字段');
      pushRoute('play',{id:id,episode:0});await openPlay(id);
    }catch(err){toast(err.message||'搜索影片失败');startHomeSlides();}
    finally{item.style.pointerEvents='';}
  }));
  if(slides.length<2)return;
  // 索引倒序轮播，视觉上图片从左侧滑入右侧。
  const settings=(state.boot&&state.boot.settings)||{};
  const sec=Number(settings.slideshow_interval||settings.slide_interval||5);
  const duration=Math.max(2,Math.min(30,isFinite(sec)?sec:5))*1000;
  homeSlideTimer=setInterval(()=>show(index-1),duration);
}

function section(title,list,typeId){return '<section class="section"><div class="section-head"><h2>'+esc(title)+'</h2>'+(typeId?'<button class="more-link" data-type="'+esc(typeId)+'">查看更多 ›</button>':'')+'</div><div class="grid">'+cards(list)+'</div></section>'}

async function ensureCategories(seed){
  let cs=classesOf(seed);
  if(!cs.length&&state.categories&&state.categories.length)cs=state.categories.slice();
  if(!cs.length&&state.cacheEnabled)cs=cacheGet('classes_'+state.sourceId,0)||[];
  if(!cs.length){
    try{
      const j=await vod({ac:'list',pg:1,pagesize:12});
      cs=classesOf(j);
    }catch(e){}
  }
  if(!cs.length){
    for(const source of (state.sources||[])){
      if(Number(source.id)===Number(state.sourceId))continue;
      try{
        const j=await api('vod',{source:source.id,ac:'list',pg:1,pagesize:12});
        const candidate=classesOf(j);
        if(candidate.length&&listOf(j).length){
          state.sourceId=Number(source.id);localStorage.setItem(CACHE_PREFIX+'source',String(source.id));
          cs=candidate;break;
        }
      }catch(e){}
    }
  }
  state.categories=cs;
  if(state.cacheEnabled&&cs.length)cacheSet('classes_'+state.sourceId,cs);
  renderAllCategories();
}
function homeCacheGet(){
  try{
    const x=JSON.parse(localStorage.getItem(CACHE_PREFIX+'home_fast')||'null');
    if(x&&x.data&&Number(x.sourceId)===Number(state.sourceId))return x;
  }catch(e){}
  return null;
}
function homeCacheSet(data){
  try{
    localStorage.setItem(CACHE_PREFIX+'home_fast',JSON.stringify({
      time:Date.now(),
      data:data
    }));
  }catch(e){}
}

function homeShortcutsHtml(){
 return '<div class="home-shortcuts" aria-label="快捷功能">'+
 '<button class="home-shortcut" type="button" data-home-action="vip"><span class="shortcut-icon">♛</span><span>会员专区</span></button>'+
 '<button class="home-shortcut" type="button" data-home-action="hot"><span class="shortcut-icon">🔥</span><span>热播排行</span></button>'+
 '<button class="home-shortcut" type="button" data-home-action="signin"><span class="shortcut-icon">▣</span><span>每日签到</span></button>'+
 '<button class="home-shortcut" type="button" data-home-action="exchange"><span class="shortcut-icon">🪙</span><span>金币兑换</span></button>'+
 '<button class="home-shortcut" type="button" data-home-action="earn"><span class="shortcut-icon">📣</span><span>推广赚钱</span></button>'+
 '</div>';
}
function bindHomeShortcuts(){
 app.querySelectorAll('[data-home-action]').forEach(btn=>btn.onclick=async()=>{
  const action=btn.dataset.homeAction;
  if(action==='vip'){renderProfilePage();return;}
  if(action==='hot'){const h=app.querySelector('.section');if(h)h.scrollIntoView({behavior:'smooth',block:'start'});return;}
  if(action==='earn'){openEarnIntro();return;}
  if(action==='signin'||action==='exchange'){
   if(!state.token||!state.user){renderMember();modal('memberModal',true);toast('请先登录后使用');return;}
   await openEarnIntro();
   setTimeout(()=>{const target=document.getElementById(action==='signin'?'dailySign':'exchangeVip');if(target){target.scrollIntoView({behavior:'smooth',block:'center'});target.click();}},350);
  }
 });
}

async function renderHome(){
  leavePlayback();stopHomeSlides();const requestGeneration=pageGeneration;
  state.view='home';state.typeId=0;setNav('home');
  const oldHome=null; // 每次新访问随机显示分类，不沿用旧首页 HTML
  if(oldHome&&oldHome.data&&!oldHome.data.includes('player-page')&&!oldHome.data.includes('id="video"')){
    try{
      app.innerHTML=oldHome.data;
      bindContent();
    }catch(e){}
  }else{
    app.innerHTML=categoriesHtml(0)+noticeHtml()+'<div class="loading">正在加载热门推荐…</div>';
  }
  try{
    const prepared=recoveryPreparedHome;recoveryPreparedHome=null;const top=prepared&&prepared.sourceId===state.sourceId?prepared.data:await vod({ac:'list',pg:1,pagesize:12});if(requestGeneration!==pageGeneration)return;await ensureCategories(top);if(requestGeneration!==pageGeneration)return;
    const readyCards=await fillImages(listOf(top));if(requestGeneration!==pageGeneration)return;app.innerHTML=categoriesHtml(0)+noticeHtml()+banner('home')+homeShortcutsHtml()+section('热门推荐',readyCards.slice(0,12),0)+'<div id="categorySections"></div>';bindContent();bindHomeShortcuts();startHomeSlides();
    const target=document.getElementById('categorySections');
    for(const c of homeCategories().slice(0,8)){
      if(requestGeneration!==pageGeneration||!target.isConnected)return;
      const id=pick(c,['type_id','id']),name=pick(c,['type_name','name'],'分类');
      try{const j=await vod({ac:'list',t:id,pg:1,pagesize:12});if(requestGeneration!==pageGeneration||!target.isConnected)return;target.insertAdjacentHTML('beforeend',section(name,await fillImages(listOf(j).slice(0,12)),id))}catch(e){if(requestGeneration!==pageGeneration||!target.isConnected)return;target.insertAdjacentHTML('beforeend',section(name,[],id))}
    }
    if(requestGeneration!==pageGeneration)return;bindContent();
    if(!state.directMode)homeCacheSet(app.innerHTML);
  }catch(e){if(requestGeneration!==pageGeneration)return;app.innerHTML=categoriesHtml(0)+'<div class="loading">当前资源站暂不可用，正在自动切换后台其他资源站并重试…</div>';setTimeout(()=>{if(state.view==='home'&&requestGeneration===pageGeneration)renderHome()},5000);bindContent()}
}
async function renderList(typeId,page=1,keyword=''){
  stopHomeSlides();leavePlayback();const requestGeneration=pageGeneration;
  state.view=keyword?'search':'category';state.typeId=Number(typeId)||0;state.page=page;state.keyword=keyword;setNav('home');
  app.innerHTML=categoriesHtml(state.typeId)+'<div class="loading">正在加载影片…</div>';bindContent();
  const size=matchMedia('(max-width:600px)').matches?9:24;const p={ac:'list',pg:page,pagesize:size};if(typeId)p.t=typeId;if(keyword)p.wd=keyword;
  try{const j=await vod(p);if(requestGeneration!==pageGeneration)return;await ensureCategories(j);if(requestGeneration!==pageGeneration)return;const found=state.categories.find(c=>String(pick(c,['type_id','id']))===String(typeId))||{};const label=keyword?'搜索：'+keyword:pick(found,['type_name','name'],'全部影片');const images=await fillImages(listOf(j));if(requestGeneration!==pageGeneration)return;app.innerHTML=categoriesHtml(state.typeId)+section(label,images,0)+pagination(page,totalPages(j));bindContent();scrollTo({top:0,behavior:'smooth'})}catch(e){if(requestGeneration!==pageGeneration)return;app.innerHTML=categoriesHtml(state.typeId)+'<div class="empty">'+esc(e.message||'加载失败')+'</div>';bindContent()}
}
function pagination(page,total){if(total<=1)return'';let start=Math.max(1,page-2),end=Math.min(total,start+4);start=Math.max(1,end-4);let h='<div class="pagination">';for(let i=start;i<=end;i++)h+='<button data-page="'+i+'" class="'+(i===page?'active':'')+'">'+i+'</button>';if(page<total)h+='<button data-page="'+(page+1)+'">下一页</button>';return h+'</div>'}
function bindContent(){
  app.querySelectorAll('[data-play]').forEach(x=>x.onclick=()=>{pushRoute('play',{id:x.dataset.play,episode:0});openPlay(x.dataset.play)});
  app.querySelectorAll('[data-type]').forEach(x=>x.onclick=()=>{if(Number(x.dataset.type)){pushRoute('category',{typeId:Number(x.dataset.type),page:1,keyword:''});renderList(x.dataset.type,1,'')}else{pushRoute('home');renderHome()}});
  app.querySelectorAll('[data-page]').forEach(x=>x.onclick=()=>{const pg=Number(x.dataset.page);pushRoute(state.keyword?'search':'category',{typeId:state.typeId,page:pg,keyword:state.keyword});renderList(state.typeId,pg,state.keyword)});
  const more=document.getElementById('moreCats');if(more)more.onclick=()=>{renderAllCategories();modal('categoryModal',true)};
}
function renderAllCategories(){document.getElementById('allCategories').innerHTML=[{type_id:0,type_name:'首页'},...homeCategories()].map(c=>'<button class="cat" data-all-type="'+esc(pick(c,['type_id','id']))+'">'+esc(pick(c,['type_name','name']))+'</button>').join('');document.querySelectorAll('[data-all-type]').forEach(x=>x.onclick=()=>{modal('categoryModal',false);if(Number(x.dataset.allType)){pushRoute('category',{typeId:Number(x.dataset.allType),page:1,keyword:''});renderList(x.dataset.allType)}else{pushRoute('home');renderHome()}})}
function renderSources(){
  const list=showHealthySources().slice();
  const box=document.getElementById('sourceList');
  if(!box)return;
  box.innerHTML=list.length?list.map((s,i)=>{
    const h=lookupHealth(s),bad=h&&h.ok===false,ms=Number(h&&h.speed||s.speed||0);
    const text=bad?'✕ 暂不可用':(h&&h.ok?'✓ 正常 '+ms+'ms':'检测中');
    return '<button class="source-item '+(Number(s.id)===state.sourceId?'active':'')+'" '+(bad?'data-status="error"':'')+' data-source="'+esc(s.id)+'"><span>'+esc(s.name||('线路'+(i+1)))+'</span><span>'+text+'</span></button>';
  }).join(''):'<div class="empty">后台暂未配置资源站</div>';
  box.querySelectorAll('[data-source]').forEach(x=>x.onclick=async()=>{
    const id=Number(x.dataset.source),chosen=(state.sources||[]).find(s=>Number(s.id)===id);
    if(!chosen)return;
    state.sourceId=id;state.directMode=false;
    localStorage.removeItem(MANUAL_SOURCE_KEY);
    localStorage.setItem(CACHE_PREFIX+'source',String(id));
    ++pageGeneration;state.categories=[];
    modal('sourceModal',false);
    if(state.view==='play'){leavePlayback();pushRoute('home');renderHome();}
    else if(state.view==='home')renderHome();
    else if(state.view==='category'||state.view==='search')renderList(state.typeId,state.page,state.keyword);
  });
}
function parsePlayGroups(detail){
  const raw=String(pick(detail,['vod_play_url','play_url','url'],''));
  if(!raw)return [];
  const names=String(pick(detail,['vod_play_from','play_from'],'')).split('$$$');
  return raw.split('$$$').map((part,idx)=>({
    name:names[idx]||('线路'+(idx+1)),
    episodes:part.split('#').map((item,i)=>{
      const pos=item.indexOf('$');
      const name=pos<0?'第'+(i+1)+'章':item.slice(0,pos)||'第'+(i+1)+'章';
      const url=(pos<0?item:item.slice(pos+1)).trim();
      return {name,url};
    }).filter(x=>x.url && !/^(javascript|data|vbscript):/i.test(x.url))
  })).filter(x=>x.episodes.length);
}
function parseEpisodes(detail){const groups=parsePlayGroups(detail);return groups.length?groups[0].episodes:[];}
function isMediaUrl(url){return /\.(mp4|m3u8|m4v|webm|mov|mpd|flv|ts)(?:[?#]|$)/i.test(url)||/\/(?:play|video|stream)\b/i.test(url);}
function safeContentHtml(input){
  const root=document.createElement('div');root.innerHTML=String(input||'');
  const allowed=new Set(['P','BR','DIV','SPAN','B','STRONG','I','EM','U','H2','H3','H4','UL','OL','LI','BLOCKQUOTE','IMG']);
  function clean(node){
    if(node.nodeType===3)return document.createTextNode(node.textContent);
    if(node.nodeType!==1)return document.createDocumentFragment();
    const tag=node.tagName;
    if(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','SVG','MATH'].includes(tag))return document.createDocumentFragment();
    const el=allowed.has(tag)?document.createElement(tag.toLowerCase()):document.createDocumentFragment();
    if(tag==='IMG' && el.nodeType===1){
      const url=node.getAttribute('src')||node.getAttribute('data-src')||'';
      if(/^(https?:\/\/|\/\/|\/[^/])/i.test(url)){
        el.setAttribute('src',normalizeUrl(url));el.setAttribute('loading','lazy');el.setAttribute('referrerpolicy','no-referrer');el.setAttribute('alt',node.getAttribute('alt')||'配图');
      }else return document.createDocumentFragment();
    }
    Array.from(node.childNodes).forEach(child=>el.appendChild(clean(child)));
    return el;
  }
  const output=document.createElement('div');Array.from(root.childNodes).forEach(x=>output.appendChild(clean(x)));
  // 纯文本正文保留换行；不允许任何原站脚本或事件属性。
  if(!/<[a-z][\s\S]*?>/i.test(String(input||'')))output.style.whiteSpace='pre-wrap';
  return output;
}
function richText(detail){return String(pick(detail,['vod_content','vod_text','vod_article','vod_body','article_content','book_content','chapter_content','text','content','vod_blurb'],''));}
function bindRichContent(detail,groups,ep){
  const box=document.getElementById('resourceContent');if(!box)return;
  const raw=richText(detail);
  if(raw){box.appendChild(safeContentHtml(raw));}
  if(!raw && !groups.length)box.textContent='本站资源站没有提供正文或章节内容';
  document.querySelectorAll('[data-chapter]').forEach(btn=>btn.onclick=()=>{
    const url=btn.dataset.chapter;
    if(/^https?:\/\//i.test(url)){window.open(url,'_blank','noopener,noreferrer');}
    else toast('资源站未提供可直接阅读的章节正文');
  });
}
async function openPlay(id,episode=0){
  destroyPlayer();const requestGeneration=++pageGeneration;state.view='play';setNav('home');app.innerHTML='<div class="player-page"><button class="back" id="backHome">‹ 返回上页</button><div class="loading">正在读取影片…</div></div>';document.getElementById('backHome').onclick=historyBack;
  try{const j=await vod({ac:'detail',ids:id});if(requestGeneration!==pageGeneration||state.view!=='play')return;const d=listOf(j)[0]||(j.data&&j.data[0]);if(!d)throw new Error('没有找到影片详情');state.detail=d;state.episode=episode;state.playGroupIndex=0;renderPlayer(d,episode)}catch(e){if(requestGeneration!==pageGeneration)return;app.innerHTML='<div class="empty">'+esc(e.message||'影片加载失败')+'<br><button class="primary" id="backHome">返回首页</button></div>';document.getElementById('backHome').onclick=()=>{pushRoute('home');renderHome()}}
}
function historyBack(){
  const current=history.state&&history.state.videoApp?history.state:null;
  const target=current&&current.view==='play'&&current.returnTo?current.returnTo:null;
  // 浏览器上一条记录确实是目标页面时，使用原生返回；否则直接恢复记录的分类/搜索页面。
  if(target){
    const previous=history.length>1?history.state:null;
    history.replaceState(Object.assign({},current,{returnTo:target}),'');
    history.back();
    // 某些内嵌浏览器会丢失自定义 state，短暂兜底，避免错误落回首页。
    setTimeout(()=>{
      const s=history.state;
      if(!s||!s.videoApp||s.view==='play'){
        replaceRoute(target.view,target);
        renderRouteSnapshot(target);
      }
    },350);
    return;
  }
  if(history.length>1&&current&&current.view==='play'){history.back();return;}
  const fallback={videoApp:true,view:'home'};
  replaceRoute('home');renderRouteSnapshot(fallback);
}
function sharePage(){
  const url=location.href;
  const title=(state.detail&&pick(state.detail,['vod_name','name','title'],'精彩影片'))||'精彩影片';
  if(navigator.share){
    navigator.share({title:title,text:'推荐观看：'+title,url:url}).catch(()=>{});
  }else{
    try{
      navigator.clipboard.writeText(url);
      toast('分享链接已复制');
    }catch(e){
      prompt('复制分享链接：',url);
    }
  }
}
window.favoritePage=favoritePage;
window.sharePage=sharePage;

function favoritePage(){
  const url=location.href;
  const title=(state.detail&&pick(state.detail,['vod_name','name','title'],'影片'))||'影片';
  try{
    let arr=JSON.parse(localStorage.getItem('video_favorite')||'[]');
    if(!arr.some(x=>x.url===url)){
      arr.unshift({title:title,url:url,time:Date.now()});
      localStorage.setItem('video_favorite',JSON.stringify(arr.slice(0,50)));
      toast('已收藏本页');
    }else{
      toast('已经收藏');
    }
  }catch(e){toast('收藏失败');}
}

function renderPlayer(d,ep){
  stopHomeSlides();
  const groups=parsePlayGroups(d); const groupIndex=Math.min(Math.max(0,Number(state.playGroupIndex)||0),Math.max(0,groups.length-1));const eps=groups[groupIndex]?groups[groupIndex].episodes:[],current=eps[ep]||eps[0],name=pick(d,['vod_name','name','title'],'作品');
  const isReading=/小说|图文|文章|漫画|资讯|电子书|阅读/i.test(String(pick(d,['type_name','vod_class','type','category'],'')))||(!eps.some(x=>isMediaUrl(x.url))&&!!richText(d));
  const poster=image(d)||'';
  const intro=String(pick(d,['vod_content','vod_blurb','content'],'暂无简介')).replace(/<[^>]*>/g,'');
  app.innerHTML='<div class="player-page neon-player">'+
    '<div class="player-head"><button class="back" id="backHome">‹ <span>返回上页</span></button><h1 class="video-title">'+esc(name)+'</h1><div class="player-head-actions"><button id="favBtn" aria-label="收藏">☆</button><button id="shareBtn" aria-label="分享">↗</button></div></div>'+
    (isReading?'':'<div class="video-wrap"><video id="video" controls playsinline webkit-playsinline x5-video-player-type="h5" preload="auto" poster="'+esc(poster)+'"></video><div class="trial-tip hidden" id="trialTip"></div></div>')+
    (isReading?'':'<div class="player-tools"><button id="rewindBtn">↶ 后退10秒</button><button id="forwardBtn">↷ 快进10秒</button><button class="custom-cast" id="castBtn">▣ 投屏</button><button class="custom-fullscreen" id="fullScreenBtn">⛶ 全屏</button></div>')+
    '<section class="play-source-card"><div class="source-heading">'+(isReading?'📖 阅读章节':'▶ 手动选择播放线路 / 选集')+'</div><div class="episodes">'+groups.map((g,i)=>'<button class="episode '+(i===groupIndex?'active':'')+'" data-play-group="'+i+'">'+esc(g.name)+'</button>').join('')+'</div><div class="episodes">'+eps.map((x,i)=>'<button class="episode '+(i===ep?'active':'')+'" '+(isReading?'data-chapter="'+esc(x.url)+'"':'data-episode="'+i+'"')+'>'+esc(x.name)+'</button>').join('')+'</div></section>'+(isReading?'<section class="player-info rich-reader"><h2>正文 / 图文详情</h2><div id="resourceContent"></div></section>':'')+
    '<section class="info player-info"><div class="info-poster">'+(poster?'<img src="'+esc(poster)+'" alt="'+esc(name)+'">':'')+'</div><div class="info-content"><div class="info-title-row"><h2 class="info-title">'+esc(name)+'</h2><span class="info-score">★ '+esc(pick(d,['vod_score','score'],'高清'))+'</span></div><div><b>类型：</b>'+esc(pick(d,['vod_class','type_name'],'未知'))+'</div><div><b>年份：</b>'+esc(pick(d,['vod_year','year'],'未知'))+'</div><div><b>主演：</b>'+esc(pick(d,['vod_actor','actor'],'未知'))+'</div><div class="player-intro"><b>简介：</b><span id="playerIntroText">'+esc(intro)+'</span></div><button class="intro-toggle" id="introToggle">展开简介⌄</button></div></section>'+
    '<div class="play-actions"><button id="favActionBtn">☆ 收藏</button><button id="shareActionBtn">↗ 分享</button></div>'+
    '<div class="recommend-box" id="playRecommend"><h2>推荐作品</h2></div></div>';
  document.getElementById('backHome').onclick=historyBack;
  const favBtn=document.getElementById('favBtn'); if(favBtn)favBtn.onclick=favoritePage;
  const shareBtn=document.getElementById('shareBtn'); if(shareBtn)shareBtn.onclick=sharePage;
  const favAction=document.getElementById('favActionBtn');if(favAction)favAction.onclick=favoritePage;
  const shareAction=document.getElementById('shareActionBtn');if(shareAction)shareAction.onclick=sharePage;
  const introToggle=document.getElementById('introToggle');
  if(introToggle)introToggle.onclick=()=>{const box=document.getElementById('playerIntroText');box.classList.toggle('expanded');introToggle.textContent=box.classList.contains('expanded')?'收起简介⌃':'展开简介⌄';};
  document.querySelectorAll('[data-play-group]').forEach(x=>x.onclick=()=>{state.playGroupIndex=Number(x.dataset.playGroup);destroyPlayer();renderPlayer(d,0)});
  document.querySelectorAll('[data-episode]').forEach(x=>x.onclick=()=>{destroyPlayer();state.episode=Number(x.dataset.episode);renderPlayer(d,state.episode)});
  if(isReading){bindRichContent(d,groups,ep);loadPlayRecommend();return;}
  if(!current){toast('该资源没有视频播放地址，可尝试在详情中阅读内容');loadPlayRecommend();return;}
  if(!/^https?:\/\//i.test(normalizeUrl(current.url))){toast('当前线路不是可直接播放的视频地址，请手动选择其他线路');loadPlayRecommend();return;}
  startVideo(normalizeUrl(current.url));loadPlayRecommend();
}

async function requestVideoFullscreen(video){
  if(!video||!video.isConnected)return;
  try{
    if(document.fullscreenElement||document.webkitFullscreenElement){
      if(document.exitFullscreen)await document.exitFullscreen();
      else if(document.webkitExitFullscreen)document.webkitExitFullscreen();
      try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(e){}
      return;
    }
    // 优先标准全屏，成功后尝试横屏锁定（Android 和支持 Orientation API 的浏览器）。
    if(video.requestFullscreen){
      await video.requestFullscreen();
      try{if(screen.orientation&&screen.orientation.lock)await screen.orientation.lock('landscape');}catch(e){toast('请关闭竖屏锁定并将手机横过来');}
      return;
    }
    // iPhone QQ/Safari 只能让系统原生视频进入全屏；iOS 禁止网页强制旋转。
    if(video.webkitEnterFullscreen){video.webkitEnterFullscreen();return;}
    if(video.webkitRequestFullscreen){
      await video.webkitRequestFullscreen();
      try{if(screen.orientation&&screen.orientation.lock)await screen.orientation.lock('landscape');}catch(e){}
      return;
    }
    toast('请使用播放器自带全屏按钮');
  }catch(e){toast('无法强制横屏，请关闭竖屏锁定后手动旋转手机');}
}

async function requestVideoCast(video,url){
  try{
    // Safari / iPhone / iPad 的 AirPlay
    if(window.WebKitPlaybackTargetAvailabilityEvent && typeof video.webkitShowPlaybackTargetPicker==='function'){
      video.webkitShowPlaybackTargetPicker();
      return;
    }

    // Chromium Remote Playback API（部分 Chrome / Android / TV 环境支持）
    if(video.remote && typeof video.remote.prompt==='function'){
      await video.remote.prompt();
      return;
    }

    // Web Share 作为兼容兜底：把当前播放地址交给支持的投屏/播放器应用
    if(navigator.share){
      await navigator.share({title:document.title||'视频投屏',text:'视频播放地址',url:url});
      return;
    }

    toast('当前浏览器没有可用的投屏接口，请使用系统投屏/浏览器投屏功能');
  }catch(e){
    if(e&&e.name==='AbortError')return;
    toast('投屏启动失败，请确认电视和手机在同一网络');
  }
}

// ===== 智能换源 V10 =====
function smartSourceKey(){
  return CACHE_PREFIX+'smart_source_score';
}
function loadSourceScore(){
  try{return JSON.parse(localStorage.getItem(smartSourceKey())||'{}')}catch(e){return {}}
}
function saveSourceScore(data){
  try{localStorage.setItem(smartSourceKey(),JSON.stringify(data))}catch(e){}
}
async function testPlayLine(url){
  const t=Date.now();
  try{
    await timeoutFetch(url,{method:'HEAD',mode:'no-cors'},3000);
    return Date.now()-t;
  }catch(e){
    return 9999;
  }
}
async function smartPickEpisode(lines){
  if(!lines||!lines.length)return null;
  let score=loadSourceScore();
  let result=[];
  for(const item of lines){
    let old=score[item.url]||{};
    result.push({
      ...item,
      speed:old.speed||9999,
      ok:old.fail?false:true
    });
  }
  let best=result.sort((a,b)=>a.speed-b.speed)[0];

  // 后台检测最快线路
  Promise.all(lines.map(async item=>{
    const speed=await testPlayLine(item.url);
    score[item.url]={
      speed:speed,
      fail:speed>=9000,
      time:Date.now()
    };
    saveSourceScore(score);
  }));

  return best;
}
function smartPlayFailed(url){
  const score=loadSourceScore();
  if(score[url]){
    score[url].fail=true;
    saveSourceScore(score);
  }
}

function startVideo(url){
  const video=document.getElementById('video');state.trialStopped=false;
  const fs=document.getElementById('fullScreenBtn');
  const cast=document.getElementById('castBtn');
  const rewind=document.getElementById('rewindBtn'),forward=document.getElementById('forwardBtn');
  if(rewind)rewind.onclick=()=>{try{video.currentTime=Math.max(0,video.currentTime-10)}catch(e){toast('当前视频不支持后退')}};
  if(forward)forward.onclick=()=>{try{video.currentTime=Math.min(Number.isFinite(video.duration)?video.duration:video.currentTime+10,video.currentTime+10)}catch(e){toast('当前视频不支持快进')}};
  if(fs)fs.onclick=()=>requestVideoFullscreen(video);
  if(cast)cast.onclick=()=>requestVideoCast(video,url);

  let failed=false;
  video.onerror=function(){
    if(failed)return;
    failed=true;
    smartPlayFailed(url);
    handleFailedVideoSource(url).catch(()=>toast('自动寻找备用播放源失败'));
  };

  if(window.Hls&&Hls.isSupported()&&/\.m3u8(?:$|\?)/i.test(url)){
    state.hls=new Hls({enableWorker:true,maxBufferLength:30});
    state.hls.on(Hls.Events.ERROR,function(event,data){
      if(data&&data.fatal){
        smartPlayFailed(url);
        handleFailedVideoSource(url).catch(()=>toast('播放失败，暂时无法切换备用资源站'));
      }
    });
    state.hls.loadSource(url);
    state.hls.attachMedia(video);
  }else video.src=url;
  video.play().catch(()=>{});
  setupAdSkip(video);
  setupTrial(video);
  setupPlaybackMemory(video);
}
function destroyPlayer(){
  const v=document.getElementById('video');
  if(v){try{v.pause();v.autoplay=false;v.removeAttribute('autoplay');v.removeAttribute('src');v.querySelectorAll('source').forEach(x=>x.remove());v.load();}catch(e){}try{v.remove();}catch(e){}}
  if(state.hls){try{state.hls.destroy()}catch(e){}state.hls=null;}
  // iOS 浏览器可能把原生全屏媒体保留在渲染层，先退出原生全屏再销毁。
  try{if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});}catch(e){}
  try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(e){}
}
function userVip(){return !!(state.user&&state.user.vip&&state.user.vip_until&&new Date(state.user.vip_until).getTime()>Date.now())}

function setupPlaybackMemory(video){
  try{
    const id=String(state.detail&&pick(state.detail,['vod_id','id'],''));
    const ep=String(new URLSearchParams(location.search).get('ep')||0);
    if(!id)return;
    const key='video_history_'+id+'_'+ep;
    const old=localStorage.getItem(key);
    if(old){
      const t=Number(old);
      if(t>10 && t<video.duration){
        video.addEventListener('loadedmetadata',function(){
          if(video.currentTime<5){
            video.currentTime=t;
            toast('继续播放');
          }
        },{once:true});
      }
    }
    let last=0;
    video.addEventListener('timeupdate',function(){
      if(video.currentTime-last>5){
        localStorage.setItem(key,String(Math.floor(video.currentTime)));
        last=video.currentTime;
      }
    });
    video.addEventListener('ended',function(){
      const next=document.querySelector('[data-episode="'+(Number(ep)+1)+'"]');
      if(next){
        toast('本集播放结束，请手动点击下一集');
      }
    });
  }catch(e){}
}

function setupTrial(video){
  const settings=state.boot&&state.boot.settings||{};
  if(settings.charge_mode==='free'||userVip()||(state.detail&&state.detail.is_free))return;

  const min=Math.max(1,Number(settings.trial_minutes||6));
  const limit=min*60;
  const tip=document.getElementById('trialTip');

  if(tip){
    tip.classList.remove('hidden');
    tip.textContent='试看剩余 '+min+' 分钟';
  }

  // 试看锁定：未登录结束后禁止关闭弹窗继续播放
  video.addEventListener('play',function(){
    if(state.trialStopped && !userVip()){
      video.pause();
      setTimeout(function(){
        showVipPayBox();
      },50);
    }
  });

  video.addEventListener('seeking',function(){
    if(state.trialStopped && !userVip()){
      video.currentTime=Math.min(video.currentTime,limit);
      video.pause();
    }
  });

  video.addEventListener('timeupdate',function(){
    if(state.trialStopped)return;

    const left=Math.max(0,limit-video.currentTime);

    if(tip){
      tip.textContent='试看剩余 '+Math.ceil(left/60)+' 分钟';
    }

    if(video.currentTime>=limit){
      state.trialStopped=true;
      video.pause();
      showVipPayBox();
    }
  });
}


function videoPauseLock(){
  try{
    const v=document.getElementById('video');
    if(v){
      v.pause();
      v.currentTime=Math.min(v.currentTime||0,360);
    }
  }catch(e){}
}

async function showVipPayBox(){
  // 试看结束先判断登录状态：游客进入登录注册，不请求套餐
  const hasLogin = !!(state.user && (state.token || localStorage.getItem('token')));
  if(!hasLogin){
    const oldBox=document.getElementById('vipPayBox');
    if(oldBox) oldBox.remove();
    try{
      renderMember();
      modal('memberModal',true);
    }catch(e){
      toast('请先登录账号');
    }
    return;
  }

  let box=document.getElementById('vipPayBox');

  if(!box){
    box=document.createElement('div');
    box.id='vipPayBox';
    box.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:999999;display:flex;align-items:center;justify-content:center;padding:20px';
    box.innerHTML='<div style="background:#151515;color:#fff;width:100%;max-width:380px;border-radius:12px;padding:20px"><h3>试看结束</h3><p>开通会员继续观看</p><div id="vipPlans"></div><div style="margin-top:15px;text-align:center;color:#aaa;font-size:13px">升级会员后继续观看</div></div>';
    document.body.appendChild(box);
}

  const area=document.getElementById('vipPlans');
  if(!area)return;

  area.innerHTML='加载套餐...';

  try{
    const token=localStorage.getItem('token')||'';
    const res=await api('plans',{token:token});
    const plans=res.plans||[];

    area.innerHTML=plans.map(function(p){
      return '<button style="width:100%;margin-top:10px;height:42px" data-plan="'+esc(p.code)+'">'+
      esc(p.name)+' '+esc(p.price)+'元</button>';
    }).join('');

    area.querySelectorAll('[data-plan]').forEach(function(btn){
      btn.onclick=async function(){
        // 未登录：先关闭试看套餐层，再打开登录/注册窗口
        if(!state.user || !state.token){
          const payBox=document.getElementById('vipPayBox');
          if(payBox)payBox.remove();
          renderMember();
          modal('memberModal',true);
          return;
        }

        const r=await api('create_payment',{
          token:state.token,
          plan:btn.dataset.plan,
          pay_type:'alipay',
          return_url:location.href
        });

        if(r&&r.pay_url){
          location.href=r.pay_url;
        }else{
          toast((r&&r.msg)||'创建订单失败');
        }
      };
    });

  }catch(e){
    area.innerHTML='获取套餐失败';
  }
}

function setNav(name){document.querySelectorAll('[data-nav]').forEach(x=>x.classList.toggle('active',x.dataset.nav===name))}
function getLiveChannels(){
  const boot=state.boot||{};
  const raw=Array.isArray(boot.live)?boot.live:
    (Array.isArray(boot.live_channels)?boot.live_channels:
    (boot.settings&&Array.isArray(boot.settings.live_channels)?boot.settings.live_channels:[]));
  return raw.map((x,i)=>{
    const url=pick(x,['playUrl','play_url','stream_url','url','m3u8','src','address'],'');
    return {
      title:String(pick(x,['title','name','channel_name'],'直播频道'+(i+1))),
      tag:String(pick(x,['tag','description','remark','group'],'正在直播')),
      cover:normalizeUrl(pick(x,['cover','poster','logo','pic'],'')),
      playUrl:normalizeUrl(url),
      enabled:!(x&&(['0',0,false,'false'].includes(x.enabled)||['0',0,false,'false'].includes(x.status)))
    };
  }).filter(x=>x.enabled&&/^https?:\/\//i.test(x.playUrl));
}
function openLive(){
  leavePlayback();closeLive();state.view='live';
  const list=getLiveChannels();setNav('live');
  if(!list.length){
    app.innerHTML='<div class="empty">后台暂无可用直播线路<br><small>请在后台添加直播频道，并填写 HLS（m3u8）或 MP4 播放地址后启用</small></div>';
    return;
  }
  destroyPlayer();
  const box=document.createElement('div');box.className='live-view';box.id='liveView';
  box.innerHTML='<button class="live-close" id="liveClose" aria-label="返回上页">×</button><div class="live-hint">上下滑动切换直播</div>'+
    list.map((x,i)=>'<section class="live-item" data-live="'+i+'">'+
      '<video playsinline webkit-playsinline x5-video-player-type="h5" x5-video-player-fullscreen="false" x5-playsinline preload="none" muted poster="'+esc(x.cover)+'" data-src="'+esc(x.playUrl)+'"></video>'+
      '<div class="live-info"><b>'+esc(x.title)+'</b><div>'+esc(x.tag)+'</div></div>'+
      '<div class="live-actions"><button type="button" data-sound>开声音</button><button type="button" data-live-play>暂停</button></div>'+
    '</section>').join('');
  document.body.appendChild(box);
  document.getElementById('liveClose').onclick=historyBack;
  const observer=new IntersectionObserver(entries=>entries.forEach(e=>{
    const v=e.target.querySelector('video');
    if(e.isIntersecting&&e.intersectionRatio>.65){loadLive(v);v.play().catch(()=>{});}
    else if(v){v.pause();}
  }),{root:box,threshold:[.25,.65,.9]});
  box.querySelectorAll('.live-item').forEach(x=>observer.observe(x));box._observer=observer;
  box.querySelectorAll('[data-sound]').forEach(b=>b.onclick=()=>{
    const v=b.closest('.live-item').querySelector('video');v.muted=!v.muted;
    b.textContent=v.muted?'开声音':'静音';v.play().catch(()=>{});
  });
  box.querySelectorAll('[data-live-play]').forEach(b=>b.onclick=()=>{
    const v=b.closest('.live-item').querySelector('video');
    if(v.paused){v.play().catch(()=>{});b.textContent='暂停';}
    else{v.pause();b.textContent='播放';}
  });
  const first=box.querySelector('video');if(first){first.muted=true;loadLive(first);first.play().catch(()=>{});}
}
function loadLive(v){
  if(!v||v.src||v._hls||!v.dataset.src)return;
  const u=v.dataset.src;
  if(/\.m3u8(?:$|[?#])/i.test(u)&&window.Hls&&Hls.isSupported()){
    v._hls=new Hls({enableWorker:true,maxBufferLength:20,liveSyncDurationCount:3});
    v._hls.loadSource(u);v._hls.attachMedia(v);
    v._hls.on(Hls.Events.ERROR,(_,data)=>{if(data&&data.fatal)toast('当前直播线路播放失败，请切换其他频道');});
  }else{v.src=u;v.load();}
}
function closeLive(){
  const box=document.getElementById('liveView');if(!box)return;
  if(box._observer)box._observer.disconnect();
  box.querySelectorAll('video').forEach(v=>{
    v.pause();if(v._hls){v._hls.destroy();v._hls=null;}
    v.removeAttribute('src');v.load();
  });
  box.remove();
}
function applyBottomNavSettings(){
 const cfg=(state.boot&&state.boot.settings)||{};
 const earn=document.querySelector('[data-nav="earn"]'),live=document.querySelector('[data-nav="live"]');
 if(earn)earn.classList.toggle('hidden',String(cfg.promo_enabled||'1')==='0');
 if(live)live.classList.remove('hidden');
}
async function openShortFeed(){
 leavePlayback();closeLive();stopHomeSlides();const current=++pageGeneration;state.view='short';setNav('short');
 app.innerHTML='<div class="loading">正在加载直播线路…</div>';
 try{
   const r=await vod({ac:'list',pg:1,pagesize:15});if(current!==pageGeneration)return;
   const v=await fillImages(listOf(r));if(current!==pageGeneration)return;
   app.innerHTML='<div class="short-feed" aria-label="上下滑动短视频推荐">'+v.map(item=>{const id=esc(pick(item,['vod_id','id'])),name=esc(pick(item,['vod_name','name','title'],'影片'));return '<section class="short-item"><img src="'+esc(normalizeUrl(image(item)))+'" alt="'+name+'"><div class="short-caption"><h2>'+name+'</h2><p>上下滑动查看更多内容</p><button data-play="'+id+'">立即播放</button></div></section>';}).join('')+'</div>';
   bindContent();
 }catch(e){if(current===pageGeneration)app.innerHTML='<div class="empty">直播内容加载失败：'+esc(e.message||'网络错误')+'</div>'}
}
function injectAccountTheme(){
 if(document.getElementById('accountThemeStyle'))return;
 const st=document.createElement('style');st.id='accountThemeStyle';st.textContent=`
 .account-page{max-width:760px;margin:0 auto;padding:12px 12px 100px;color:#f7efff}
 .account-page .account-top{display:flex;align-items:center;justify-content:space-between;padding:8px 4px 18px}
 .account-close{width:38px;height:38px;border:1px solid #a96bd2;border-radius:50%;background:#241333;color:#fff;font-size:28px;line-height:1;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}
 .earn-top{display:flex;align-items:center;justify-content:space-between;padding:7px 4px 14px}
 .earn-top h1{font-size:25px;margin:0;font-weight:800}
 #sourceModal{z-index:100000!important}
 #sourceModal .dialog{position:relative;z-index:100001;max-height:82vh;overflow:auto}
 .account-page h1{font-size:25px;margin:0;font-weight:800;letter-spacing:1px}
 .account-page .account-panel{background:linear-gradient(145deg,rgba(52,28,79,.92),rgba(20,17,34,.96));border:1px solid rgba(214,150,255,.2);border-radius:20px;padding:17px;margin:0 0 14px;box-shadow:0 10px 30px rgba(0,0,0,.18)}
 .account-page .profile-row{display:flex;align-items:center;gap:14px;padding:10px 4px 18px}
 .account-page .avatar{width:68px;height:68px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(145deg,#d9a7ff,#7438ad);font-size:35px;box-shadow:0 0 24px #a64bff66}
 .account-page .vip-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;background:linear-gradient(110deg,#632b83,#a02c84,#48216d);border:1px solid #d889e566;border-radius:17px;padding:17px;margin-bottom:14px}
 .account-page .vip-banner button,.account-page .account-cta{border:0;border-radius:30px;padding:11px 17px;color:#40204f;background:linear-gradient(100deg,#ffe19b,#ffb6a0);font-weight:800;white-space:nowrap}
 .account-page .balance-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
 .account-page .balance-item{background:rgba(255,255,255,.055);border:1px solid rgba(230,190,255,.17);border-radius:14px;padding:13px;min-width:0}
 .account-page .balance-item strong{display:block;font-size:25px;margin-top:5px;overflow-wrap:anywhere}
 .account-page .shortcut-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px 8px;text-align:center}
 .account-page .shortcut{border:0;background:transparent;color:#f6eaff;display:flex;flex-direction:column;align-items:center;gap:7px;font-size:12px;padding:3px;min-width:0}
 .account-page .shortcut i{font-style:normal;font-size:25px;width:48px;height:48px;border-radius:15px;display:grid;place-items:center;background:linear-gradient(145deg,#59308a,#29203f);border:1px solid #c17bff55;box-shadow:0 4px 16px #a83fff22}
 .account-page .promo-banner{background:linear-gradient(110deg,#e56a42,#b72b85,#6622a4);border-radius:18px;padding:18px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:8px}
 .account-page .list-row{display:flex;justify-content:space-between;align-items:center;padding:14px 4px;border-bottom:1px solid #ffffff18;color:#f2eaff}
 .account-page .list-row:last-child{border-bottom:0}
 .earn-page{max-width:760px;margin:0 auto;padding:12px 12px 100px;color:#fff}
 .earn-page .earn-hero{border-radius:22px;padding:22px 18px;background:radial-gradient(circle at 85% 15%,#b64eff 0,transparent 35%),linear-gradient(135deg,#391078,#7b19bd 58%,#be2c91);box-shadow:0 12px 28px #6b21a855;margin-bottom:14px}
 .earn-page .earn-hero h1{font-size:26px;line-height:1.25;margin:0 0 8px}
 .earn-page .earn-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;background:#fff;border-radius:18px;padding:14px 8px;color:#25172f;margin-bottom:14px}
 .earn-page .earn-stats strong{display:block;font-size:18px;color:#8a31c1;margin:5px 0;overflow-wrap:anywhere}
 .earn-page .earn-stats small{font-size:11px;color:#786c80}
 .earn-page .earn-card{background:linear-gradient(145deg,#211a34,#171523);border:1px solid #9c62c344;border-radius:18px;padding:16px;margin-bottom:13px}
 .earn-page .ref-link{background:#fff;color:#382342;border-radius:12px;padding:10px;display:flex;align-items:center;gap:8px;overflow-wrap:anywhere;font-size:12px}
 .earn-page button{cursor:pointer}.earn-page .action-row{display:flex;gap:9px;flex-wrap:wrap;margin-top:12px}.earn-page .action-row button,.earn-page .earn-primary{border:0;border-radius:12px;padding:11px 14px;background:linear-gradient(100deg,#8b39ef,#d13d9a);color:white;font-weight:700}
 .earn-page .reward-line{display:flex;justify-content:space-between;gap:8px;padding:12px 0;border-bottom:1px solid #ffffff16;font-size:13px}.earn-page .reward-line:last-child{border:0}
 .earn-page .form input{background:#100d1c;border:1px solid #604477;color:white;border-radius:10px;padding:12px;width:100%;margin:5px 0}
 @media(max-width:520px){.account-page .shortcut-grid{gap:15px 3px}.account-page .shortcut i{width:43px;height:43px}.earn-page .earn-stats{grid-template-columns:repeat(2,minmax(0,1fr));text-align:center}.account-page .vip-banner{align-items:flex-start}.account-page .vip-banner button{padding:9px 11px;font-size:12px}}
 `;document.head.appendChild(st);
}
function accountButton(icon,label,action){return '<button class="shortcut" data-account-action="'+action+'"><i>'+icon+'</i><span>'+label+'</span></button>'}
let profileRenderSeq=0;
const profileWarm={info:null,history:null,time:0,pending:null};
async function warmProfileFeatures(force=false){
  if(!state.token||!state.user||!state.backend)return null;
  if(!force&&profileWarm.info&&Date.now()-profileWarm.time<45000)return profileWarm.info;
  if(profileWarm.pending)return profileWarm.pending;
  const token=state.token;
  profileWarm.pending=(async()=>{
    const payload={token,site_url:location.origin+location.pathname.replace(/[^/]*$/,'')};
    const order=[state.backend,...state.backends].filter((x,i,a)=>x&&a.indexOf(x)===i);
    try{
      // 轻量预热：钱包/推广摘要和收益记录在后台取回，不阻塞首页或用户点击。
      let activeBackend='';
      for(const backend of order){
        try{const info=await callAt(backend,'referral_info',payload);if(info&&info.ok){activeBackend=backend;if(token===state.token){profileWarm.info=info.info||{};profileWarm.time=Date.now();cacheSet('profile_info',profileWarm.info);}break;}}catch(e){}
      }
      if(activeBackend){
        const historyPromise=callAt(activeBackend,'referral_history',{token}).then(r=>{if(token===state.token&&r&&r.ok){profileWarm.history=r;cacheSet('profile_history',r);}}).catch(()=>{});
        await historyPromise;
      }
      return profileWarm.info;
    }catch(e){return profileWarm.info;}
    finally{profileWarm.pending=null;}
  })();
  return profileWarm.pending;
}
function renderProfilePage(){
  leavePlayback();closeLive();stopHomeSlides();++pageGeneration;state.view='profile';setNav('member');injectAccountTheme();
  const renderId=++profileRenderSeq;
  const tokenAtRender=state.token;
  const logged=!!(state.token&&state.user),u=state.user||{},vip=userVip();
  // 先渲染完整页面，不等待后台钱包/推广接口，避免头像点击后一直转圈。
  const cachedInfo=profileWarm.info||cacheGet('profile_info',300000)||{};
  const x={coins:cachedInfo.coins??'—',cash:cachedInfo.cash??'—',invites:cachedInfo.invites??'—',commission:cachedInfo.commission??'—'};
  const vipText=logged?(vip?(String(u.member_type)==='permanent'||String(u.vip_until||'').startsWith('9999')?'永久会员':(({'day':'天会员','month':'月会员','year':'年会员'})[u.member_type]||'VIP会员')+' · 到期：'+esc(u.vip_until||'')):'普通用户 · 开通会员享更多权益'):'游客模式 · 登录后同步会员与钱包数据';
  app.innerHTML=`<section class="account-page">
    <div class="account-top"><h1>个人中心</h1><button type="button" class="account-close" id="closeProfile" aria-label="返回首页">×</button></div>
    <div class="account-panel"><div class="profile-row"><div class="avatar">♙</div><div style="flex:1;min-width:0"><h2 style="margin:0 0 6px">${esc(u.username||'游客用户')}</h2><p style="margin:0;color:#cdb8df;font-size:13px">${vipText}</p></div></div>
    ${logged?'':'<button class="earn-primary" id="profileLogin" style="width:100%;margin-top:14px">登录 / 注册，启用账户功能</button>'}</div>
    <div class="vip-banner"><div><div style="font-size:20px;font-weight:900;color:#ffe3a1">♛ 会员中心</div><div style="font-size:12px;color:#f1d7fa;margin-top:6px">会员套餐、充值与金币兑换</div></div><button id="profileVip">查看会员 ›</button></div>
    <div class="account-panel"><div class="balance-grid"><div class="balance-item"><span>🪙 金币余额</span><strong id="profileCoins">${logged?(cachedInfo.coins!=null?Number(x.coins||0).toLocaleString():'同步中…'):'登录后查看'}</strong></div><div class="balance-item"><span>👛 我的现金</span><strong id="profileCash" style="color:#ff9cda">${logged?(cachedInfo.cash!=null?'¥'+esc(x.cash||'0.00'):'同步中…'):'登录后查看'}</strong></div></div></div>
    <div class="account-panel"><h3 style="margin:0 0 14px">账户服务</h3><div class="shortcut-grid">
      ${accountButton('♛','会员中心','vip')}${accountButton('▣','会员充值','recharge')}${accountButton('🎁','会员兑换','exchange')}${accountButton('📣','推广中心','earn')}${accountButton('👛','我的钱包','wallet')}${accountButton('￥','现金提现','withdraw')}${accountButton('▤','收益记录','history')}${accountButton('🎯','签到领金币','signin')}
    </div></div>
    <div class="promo-banner"><div><div style="font-size:22px;font-weight:900">开始推广赚钱</div><div style="font-size:12px;margin:6px 0 12px">推广中心无需登录即可浏览，登录后使用账户功能</div><button class="account-cta" id="profileEarn">进入推广中心 ›</button></div><div style="font-size:54px">🎁</div></div>
    <div class="account-panel"><div class="list-row"><span>♧　我的邀请</span><b id="profileInvites">${logged?(cachedInfo.invites!=null?Number(x.invites||0)+' 人':'同步中…'):'登录后查看'}　›</b></div><div class="list-row"><span>❔　帮助与客服</span><b>›</b></div><div class="list-row"><span>ⓘ　关于我们</span><b>›</b></div>${logged?'<div class="list-row" id="profileLogout"><span>退出登录</span><b>›</b></div>':''}</div>
  </section>`;
  const login=()=>{renderMember();modal('memberModal',true)};
  document.getElementById('closeProfile').onclick=()=>{leavePlayback();pushRoute('home');renderHome();};
  document.getElementById('profileLogin')?.addEventListener('click',login);
  document.getElementById('profileVip').onclick=login;
  document.getElementById('profileEarn').onclick=openEarnIntro;
  document.getElementById('profileLogout')?.addEventListener('click',logout);
  app.querySelectorAll('[data-account-action]').forEach(b=>b.onclick=()=>{
    const a=b.dataset.accountAction;
    if(a==='earn'){openEarnIntro();return;}
    if(a==='vip'||a==='recharge'){login();return;}
    openEarnIntro();
    setTimeout(()=>{
      const target=a==='exchange'?'exchangeVip':a==='signin'?'dailySign':a==='history'?'loadRefHistory':a==='withdraw'?'withdrawForm':a==='wallet'?'walletPanel':'';
      const el=target&&document.getElementById(target);
      if(el){el.scrollIntoView({behavior:'smooth',block:'center'});if(!logged)toast('请先登录后使用此账户功能');else if(a==='signin'||a==='history')el.click();}
    },250);
  });
  // 首页已预热则立即展示缓存；否则后台异步刷新，永不阻塞个人中心首屏。
  if(logged){
    warmProfileFeatures(true).then(info=>{
      if(!info||renderId!==profileRenderSeq||state.view!=='profile'||state.token!==tokenAtRender)return;
      const coins=document.getElementById('profileCoins'),cash=document.getElementById('profileCash'),invites=document.getElementById('profileInvites');
      if(coins)coins.textContent=Number(info.coins||0).toLocaleString();
      if(cash)cash.textContent='¥'+String(info.cash||'0.00');
      if(invites)invites.textContent=Number(info.invites||0)+' 人　›';
    }).catch(()=>{});
  }
}
async function openEarnIntro(prefetched=false){
  leavePlayback();closeLive();stopHomeSlides();++pageGeneration;state.view='earn';setNav('earn');injectAccountTheme();
  const logged=!!(state.token&&state.user);
  const cachedInfo=profileWarm.info||cacheGet('profile_info',300000)||{};
  let x=Object.assign({coins:0,cash:'0.00',invites:0,commission:'0.00',register_coins:0,visit_coins:0,commission_percent:0,signin_coins:0,min_withdraw:0,exchange_coins:0,exchange_days:0,code:'登录后生成',link:'',links:[]},logged?cachedInfo:{});
  // 无论后台是否在线，都先把推广中心完整页面绘制出来；随后静默刷新资料。
  if(logged&&!prefetched){
    warmProfileFeatures(true).then(info=>{
      if(info&&state.view==='earn'&&state.token){openEarnIntro(true);}
    }).catch(()=>{});
  }
  const qr=x.link?'https://api.qrserver.com/v1/create-qr-code/?size=190x190&data='+encodeURIComponent(x.link):'';
  const links=Array.isArray(x.links)&&x.links.length?x.links:(x.link?[{label:'推广地址1',url:x.link}]:[]);
  app.innerHTML=`<section class="earn-page">
    <div class="earn-top"><h1>推广中心</h1><button type="button" class="account-close" id="closeEarn" aria-label="返回首页">×</button></div>
    <div class="earn-hero"><h1>邀请好友看片<br>赚佣金 · 拿金币</h1><p style="margin:0;color:#f0d9ff">注册奖励　访问奖励　充值分成</p><div style="font-size:42px;text-align:right;margin-top:-6px">🎁 🪙</div></div>
    <div class="earn-stats"><div><small>金币余额</small><strong>${logged?(cachedInfo.coins!=null?Number(x.coins||0).toLocaleString():'同步中…'):'登录后查看'}</strong></div><div><small>现金余额</small><strong>${logged?'¥'+esc(x.cash||'0.00'):'登录后查看'}</strong></div><div><small>推广用户</small><strong>${logged?Number(x.invites||0):'登录后查看'}</strong></div><div><small>累计佣金</small><strong>${logged?'¥'+esc(x.commission||'0.00'):'登录后查看'}</strong></div></div>
    <div class="earn-card"><h3 style="margin-top:0">我的专属推广</h3>
      ${logged?`<div class="ref-links-list">${links.slice(0,5).map((item,i)=>`<div class="ref-link" style="display:flex;align-items:center;gap:8px;margin:8px 0"><span style="flex:1;min-width:0;overflow-wrap:anywhere;font-size:12px">${esc(item.url||item)}</span><button type="button" data-copy-ref-link="${i}" class="earn-primary">复制</button></div>`).join('')}</div><p style="color:#d8c3e7;font-size:13px">我的邀请码：<b>${esc(x.code||'')}</b></p>${qr?`<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><img src="${qr}" alt="推广二维码" style="width:126px;height:126px;background:#fff;padding:5px;border-radius:10px"><button id="saveQr" class="earn-primary">打开推广二维码</button></div>`:''}`:'<p style="color:#d1c0df">游客可以浏览推广规则。登录后自动生成专属邀请码、推广链接和二维码。</p><button class="earn-primary" id="earnLogin">登录 / 注册后获取推广码</button>'}
    </div>
    <div class="earn-card"><h3 style="margin-top:0">推广奖励规则</h3><div class="reward-line"><span>好友注册成功</span><b style="color:#ffc34e">${logged?'+'+Number(x.register_coins||0)+' 金币':'后台设置'}</b></div><div class="reward-line"><span>好友独立访问</span><b style="color:#ffc34e">${logged?'+'+Number(x.visit_coins||0)+' 金币':'后台设置'}</b></div><div class="reward-line"><span>好友充值</span><b style="color:#ffc34e">${logged?Number(x.commission_percent||0)+'% 现金佣金':'后台设置'}</b></div><div class="reward-line"><span>每日签到</span><b style="color:#ffc34e">${logged?'+'+Number(x.signin_coins||0)+' 金币':'后台设置'}</b></div>
      <div class="action-row"><button id="dailySign">每日签到</button><button id="exchangeVip">金币兑换会员</button><button id="loadRefHistory">收益记录</button></div><div id="earnMsg" style="margin-top:10px;color:#f7d8ff;font-size:13px">${x.load_error?esc(x.load_error):''}</div>
    </div>
    <div class="earn-card" id="walletPanel"><h3 style="margin-top:0">我的钱包</h3><div class="reward-line"><span>金币余额</span><b>${logged?(cachedInfo.coins!=null?Number(x.coins||0).toLocaleString():'同步中…'):'登录后查看'}</b></div><div class="reward-line"><span>现金余额</span><b>${logged?'¥'+esc(x.cash||'0.00'):'登录后查看'}</b></div></div>
    <div class="earn-card"><h3 style="margin-top:0">现金提现</h3><p style="color:#d1c0df;font-size:13px">可提现余额：${logged?'¥'+esc(x.cash||'0.00'):'登录后查看'}　最低提现：¥${Number(x.min_withdraw||0).toFixed(2)}</p><form id="withdrawForm" class="form"><input type="number" name="amount" min="${Number(x.min_withdraw||0)}" step="0.01" placeholder="提现金额" required><input name="alipay_name" maxlength="100" placeholder="支付宝收款姓名" required><input name="alipay_account" maxlength="150" placeholder="支付宝账号" required><button class="earn-primary">提交提现申请</button></form><p style="color:#aa9bb9;font-size:11px">提交后金额进入待审核状态；审核驳回会退回余额，确认打款后由管理员线下转账。</p></div>
    <div id="earnHistory"></div>
  </section>`;
  const login=()=>{renderMember();modal('memberModal',true)};
  document.getElementById('closeEarn').onclick=()=>{leavePlayback();pushRoute('home');renderHome();};
  document.getElementById('earnLogin')?.addEventListener('click',login);
  app.querySelectorAll('[data-copy-ref-link]').forEach(btn=>btn.onclick=async()=>{const row=btn.closest('.ref-link'),link=row?row.querySelector('span').textContent.trim():x.link;try{if(navigator.clipboard&&navigator.clipboard.writeText)await navigator.clipboard.writeText(link);else{const ta=document.createElement('textarea');ta.value=link;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();}toast('推广地址已复制')}catch(e){toast('复制失败，请长按地址复制')}});
  document.getElementById('saveQr')?.addEventListener('click',()=>window.open(qr,'_blank','noopener'));
  document.getElementById('dailySign').onclick=async()=>{if(!logged){toast('请先登录后签到');login();return;}const m=document.getElementById('earnMsg');try{const r=await api('referral_signin',{token:state.token});m.textContent=r.msg||'签到成功';if(r.ok)setTimeout(openEarnIntro,500)}catch(e){m.textContent=e.message}};
  document.getElementById('exchangeVip').onclick=async()=>{if(!logged){toast('请先登录后兑换会员');login();return;}if(!confirm('确定使用 '+x.exchange_coins+' 金币兑换 '+x.exchange_days+' 天会员？'))return;const m=document.getElementById('earnMsg');try{const r=await api('referral_exchange',{token:state.token});m.textContent=r.msg||'兑换成功';if(r.ok)setTimeout(openEarnIntro,500)}catch(e){m.textContent=e.message}};
  document.getElementById('withdrawForm').onsubmit=async e=>{e.preventDefault();if(!logged){toast('请先登录后申请提现');login();return;}const data=Object.fromEntries(new FormData(e.target));data.token=state.token;const m=document.getElementById('earnMsg');if(!Number.isFinite(Number(data.amount))||Number(data.amount)<Number(x.min_withdraw)||Number(data.amount)>Number(x.cash)){m.textContent='提现金额必须达到最低 ¥'+Number(x.min_withdraw).toFixed(2)+' 且不能超过现金余额';return;}try{const r=await api('referral_withdraw',data);m.textContent=r.msg||'已提交';if(r.ok){e.target.reset();setTimeout(openEarnIntro,500)}}catch(err){m.textContent=err.message}};
  document.getElementById('loadRefHistory').onclick=async()=>{if(!logged){toast('请先登录后查看收益记录');login();return;}const root=document.getElementById('earnHistory');root.innerHTML='<div class="loading">加载记录…</div>';try{const r=profileWarm.history||cacheGet('profile_history',300000)||await api('referral_history',{token:state.token});root.innerHTML='<div class="earn-card"><h3>收益记录</h3>'+((r.ledger||[]).map(a=>'<div class="reward-line"><span>'+esc(a.asset==='coin'?'金币':'现金')+' · '+esc(a.remark)+'</span><b>'+esc(a.amount)+'</b></div>').join(''))+'<h3>提现记录</h3>'+((r.withdrawals||[]).map(w=>'<div class="reward-line"><span>¥'+esc(w.amount)+' · '+esc(({pending:'待审核',approved:'已确认打款',rejected:'已驳回并退回余额'})[w.status]||w.status)+'</span><small>'+esc(w.created_at)+'</small></div>').join(''))+'</div>'}catch(e){root.textContent=e.message}};
}
function updateDesktopMemberButton(){
  const btn=document.getElementById('desktopMemberButton');
  if(!btn)return;
  btn.title=state.user?'进入个人中心':'进入游客个人中心';btn.setAttribute('aria-label',btn.title);
}

function renderMember(){
  updateDesktopMemberButton();
  const root=document.getElementById('memberContent');
  if(state.user){
    const plans=state.boot&&state.boot.plans||[];
    root.innerHTML='<div class="dialog-head"><h2>会员套餐 · 充值</h2><button class="close" data-close="memberModal">×</button></div><div id="memberMsg" class="msg"></div>'+plans.map(p=>'<form class="plan pay-form"><input type="hidden" name="plan" value="'+esc(p.code)+'"><div class="plan-row"><b>'+esc(p.name)+'</b><span class="price">¥'+esc(p.price)+'</span></div><div class="form"><select name="pay_type"><option value="alipay">支付宝</option><option value="wxpay">微信支付</option></select><button class="primary">立即充值</button></div></form>').join('');
    root.querySelectorAll('.pay-form').forEach(f=>f.onsubmit=pay);
  }else{
    root.innerHTML='<div class="dialog-head"><h2>登录 / 注册</h2><button class="close" data-close="memberModal">×</button></div><div id="memberMsg" class="msg"></div><div class="member-tabs"><button class="active" data-member-tab="login">登录</button><button data-member-tab="register">注册</button></div><form class="form" id="memberForm"><input name="username" placeholder="账号（至少3位）" required><input type="password" name="password" placeholder="密码（至少6位）" required><input name="referral_code" placeholder="邀请码（选填）" style="display:none" value="'+esc(localStorage.getItem('video_pending_ref')||'')+'"><button class="primary">登录</button></form>';
  }
  bindModalClosers();root.querySelectorAll('[data-member-tab]').forEach(b=>b.onclick=()=>{root.querySelectorAll('[data-member-tab]').forEach(x=>x.classList.toggle('active',x===b));root.dataset.mode=b.dataset.memberTab;root.querySelector('#memberForm button').textContent=b.dataset.memberTab==='login'?'登录':'注册';const invite=root.querySelector('[name=referral_code]');if(invite)invite.style.display=b.dataset.memberTab==='register'?'block':'none'});const f=document.getElementById('memberForm');if(f)f.onsubmit=auth;
}
async function auth(e){e.preventDefault();const root=document.getElementById('memberContent'),mode=root.dataset.mode||'login',btn=e.target.querySelector('button'),data=Object.fromEntries(new FormData(e.target));if(mode==='register'&&!data.referral_code)data.referral_code=localStorage.getItem('video_pending_ref')||'';btn.disabled=true;btn.textContent='请稍候…';try{const j=await api(mode,data);if(!j.ok)throw new Error(j.msg||'操作失败');state.token=j.token;state.user=j.user;if(mode==='register')localStorage.removeItem('video_pending_ref');localStorage.setItem(CACHE_PREFIX+'token',state.token);cacheSet('user',state.user);modal('memberModal',false);renderMember();toast(mode==='login'?'登录成功':'注册成功');if(state.view==='earn'){openEarnIntro()}else{pushRoute('profile');renderProfilePage()}}catch(x){document.getElementById('memberMsg').textContent=x.message}finally{if(btn.isConnected)btn.disabled=false}}
async function pay(e){e.preventDefault();const msg=document.getElementById('memberMsg'),data=Object.fromEntries(new FormData(e.target));data.token=state.token;data.return_url=location.href.split('#')[0];data.notify_url=state.backend+'/api.php?action=payment_notify';try{msg.textContent='正在创建支付订单…';const j=await api('create_payment',data);if(!j.ok||!j.pay_url)throw new Error(j.msg||'支付创建失败');location.href=j.pay_url}catch(x){msg.textContent=x.message}}
function logout(){state.token='';state.user=null;localStorage.removeItem(CACHE_PREFIX+'token');localStorage.removeItem(CACHE_PREFIX+'user');modal('memberModal',false);renderMember();if(state.view==='profile'||state.view==='earn')renderProfilePage();toast('已退出登录')}
async function refreshMember(){if(!state.token)return;const saved=state.user;if(saved&&saved.vip_until&&new Date(saved.vip_until).getTime()>Date.now())return;const last=Number(localStorage.getItem(CACHE_PREFIX+'me_time')||0);if(saved&&Date.now()-last<6*3600e3)return;try{const j=await api('me',{token:state.token});if(j.ok){state.user=j.user;cacheSet('user',j.user);localStorage.setItem(CACHE_PREFIX+'me_time',Date.now())}else logout()}catch(e){}}

function bindModalClosers(){document.querySelectorAll('[data-close]').forEach(x=>x.onclick=()=>modal(x.dataset.close,false))}
function bindGlobal(){
  document.getElementById('sourceButton').onclick=()=>{renderSources();modal('sourceModal',true);};
  const desktopMemberButton=document.getElementById('desktopMemberButton');
  if(desktopMemberButton)desktopMemberButton.onclick=()=>renderProfilePage();
  document.getElementById('searchForm').onsubmit=e=>{e.preventDefault();const q=document.getElementById('searchInput').value.trim();if(q){pushRoute('search',{typeId:0,page:1,keyword:q});renderList(0,1,q)}};
  applyBottomNavSettings();
  document.querySelectorAll('[data-nav]').forEach(x=>x.onclick=()=>{
    if(x.dataset.nav==='home'){closeLive();leavePlayback();app.innerHTML='';pushRoute('home');renderHome()}
    if(x.dataset.nav==='live'){pushRoute('live');openLive()}
    if(x.dataset.nav==='short'){openLive()}
    if(x.dataset.nav==='earn'){openEarnIntro()}
    if(x.dataset.nav==='member'){renderProfilePage()}
    if(x.dataset.nav==='app'){
      const u=state.boot&&state.boot.settings&&state.boot.settings.app_download_url||'';
      if(u){window.location.href=normalizeUrl(u)}else toast('后台暂未设置APP下载链接');
    }
  });
  document.getElementById('openMemberFromPaywall').onclick=()=>{modal('paywallModal',false);renderMember();modal('memberModal',true)};bindModalClosers();
  addEventListener('popstate',e=>{
    const r=e.state;
    if(!r||!r.videoApp)return;
    handlingPopState=true;
    leavePlayback();
    closeLive();
    modal('sourceModal',false);modal('categoryModal',false);modal('memberModal',false);modal('paywallModal',false);
    if(r.view==='play'&&r.id)openPlay(r.id,Number(r.episode)||0);
    else renderRouteSnapshot(r);
    setTimeout(()=>{handlingPopState=false},0);
  });document.addEventListener('contextmenu',e=>e.preventDefault());document.addEventListener('keydown',e=>{if(e.key==='F12'||(e.ctrlKey&&'usijc'.includes(e.key.toLowerCase())))e.preventDefault()});
}

function requestIdleCallbackSafe(fn){if('requestIdleCallback' in window)window.requestIdleCallback(fn,{timeout:1800});else setTimeout(fn,250);}
async function start(){
  const urlRef=new URLSearchParams(location.search).get('ref');if(urlRef){localStorage.setItem('video_pending_ref',urlRef.toUpperCase());}
  bindGlobal();replaceRoute('home');state.backend=localStorage.getItem(CACHE_PREFIX+'backend')||'';
  try{
    await remoteConfig();
    await loadBootstrap();
    // 推荐访问奖励、会员资料刷新均放到首屏之后静默执行，不阻塞首页和头像点击。
    const pendingRef=localStorage.getItem('video_pending_ref');
    if(pendingRef)api('ref_visit',{code:pendingRef,token:state.token||''}).catch(()=>{});
    updateDesktopMemberButton();applyBottomNavSettings();
    if(!state.categories.length)await ensureCategories(null);
    renderHome();
    if(!state.directMode&&state.token){refreshMember().then(()=>{updateDesktopMemberButton();if(state.user)warmProfileFeatures(false);}).catch(()=>{});}
    else if(state.user&&state.token)requestIdleCallbackSafe(()=>warmProfileFeatures(false));
    runDailySourceCheck().catch(()=>{});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)runDailySourceCheck().catch(()=>{});});
    // 运行期间定期复检：正常线路约10分钟刷新一次，异常线路约2分钟后重新探测。
    setInterval(()=>{if(!document.hidden)runDailySourceCheck().catch(()=>{});},120000);
    const settings=state.boot&&state.boot.settings||{};
    if(String(settings.announcement_enabled)==='1'&&settings.announcement)setTimeout(()=>toast(settings.announcement),600);
  }catch(e){
    const cached=cacheGet('boot',0);
    if(cached){setBoot(cached);renderHome();toast('后台暂时无法连接，正在后台重试');startBackendRecovery();}
    else app.innerHTML='<div class="empty">'+esc(e.message||'初始化失败')+'<br><button class="primary" onclick="location.reload()">重新加载</button></div>';
  }
}
start();
})();

/* v3 trial lock patch */
(function(){
  try{
    window.__TRIAL_MEMBER_LOCK__ = true;

    document.addEventListener('click',function(e){
      var v=document.querySelector('video');
      if(!v)return;
      if(window.state && window.state.trialStopped){
        if(!(window.state.user && (window.state.user.vip || window.state.user.member))){
          v.pause();
        }
      }
    },true);

    var timer=setInterval(function(){
      try{
        var v=document.querySelector('video');
        if(!v)return;
        if(window.state && window.state.trialStopped){
          if(!(window.state.user && (window.state.user.vip || window.state.user.member))){
            v.pause();
          }
        }
      }catch(e){}
    },500);
  }catch(e){}
})();


/* v4 member permission hard lock patch */
(function(){
  try{
    window.__MEMBER_PERMISSION_LOCK__ = true;

    function hasVip(){
      try{
        var s = window.state || {};
        var u = s.user || {};
        if(u.vip===true || u.member===true) return true;
        if(u.vip_expire){
          return new Date(u.vip_expire).getTime() > Date.now();
        }
        if(u.expire_time){
          return new Date(u.expire_time).getTime() > Date.now();
        }
      }catch(e){}
      return false;
    }

    function lockVideo(){
      var v=document.querySelector("video");
      if(v){
        try{ v.pause(); }catch(e){}
      }
    }

    document.addEventListener("play",function(e){
      if(e.target && e.target.tagName==="VIDEO"){
        var s=window.state||{};
        if(s.trialStopped && !hasVip()){
          e.target.pause();
          if(typeof showVipPayBox==="function"){
            showVipPayBox();
          }
        }
      }
    },true);

    setInterval(function(){
      var s=window.state||{};
      if(s.trialStopped && !hasVip()){
        lockVideo();
      }
    },800);

  }catch(e){}
})();
