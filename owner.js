import {config} from './owner-config.js';
import {providers,monthRows,balanceText,freshness} from './owner-model.js';
import './supabase-2.57.4.js';
const $=id=>document.getElementById(id),client=window.supabase.createClient(config.url,config.key,{auth:{persistSession:true,storage:sessionStorage,storageKey:'sm-operations-auth',detectSessionInUrl:false}});
let generation=0,timer;const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const won=v=>v.toLocaleString('ko-KR')+'원',stamp=v=>v?new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'아직 확인하지 않음';
function message(s){$('message').textContent=s;}
async function rpc(name,args){const r=await client.rpc(name,args);if(r.error){if(['PGRST202','42883'].includes(r.error.code))throw new Error('서버 연동 준비 중입니다. 관리자에게 서버 업데이트를 요청해 주세요.');if(name==='gw_delete_account')throw new Error('수리 관리와 연결된 계정은 서울마우스 010-3100-4361로 계정 삭제를 요청해 주세요.');throw new Error('조회·저장에 실패했습니다. 로그인과 연결 상태를 확인해 주세요.');}return r.data;}
function clear(){generation++;clearTimeout(timer);$('private').hidden=true;$('loginPanel').hidden=false;$('logout').hidden=true;$('erp').hidden=true;for(const id of ['cards','months','devices'])$(id).replaceChildren();$('storeName').value='';$('password').value='';if(window.NativeOwner)NativeOwner.clearSession();}
async function load(){const current=++generation;clearTimeout(timer);const {data:{session}}=await client.auth.getSession();if(!session){clear();return;}const year=Number($('year').value);if(!Number.isInteger(year)||year<2020||year>2100){message('연도를 확인해 주세요.');return;}
 if(window.NativeOwner&&session.user?.id)NativeOwner.saveSession(JSON.stringify({uid:session.user.id,access:session.access_token,refresh:session.refresh_token}));
 const data=await rpc('gw_read',{p_year:year}).catch(e=>{if(window.NativeOwner){const raw=NativeOwner.readCached(year);if(raw){const cached=JSON.parse(raw);cached.offline=true;return cached;}}throw e;});if(current!==generation)return;
 if(window.NativeOwner&&!data.offline)NativeOwner.saveCache(JSON.stringify({year,data}));
 $('private').hidden=false;$('loginPanel').hidden=true;$('logout').hidden=false;$('storeName').value=data.store?.name||'';$('lastRead').textContent='폰 조회 '+stamp(data.serverTime);
 const erp=await client.rpc('sm_is_operator').catch(()=>({error:true}));if(current!==generation)return;$('erp').hidden=erp.error||erp.data!==true;$('erp').href='https://anarita82.github.io/operations.html';
 const cards=[];for(const [id,name]of providers){const rows=(data.statuses||[]).filter(x=>x.provider===id&&x.mode==='balance');if(!rows.length)rows.push(null);rows.forEach((r,i)=>{const card=node('article',null,'card');card.append(node('h3',name+(rows.length>1?' · 장부 '+(i+1):'')),node('p',balanceText(r),'value'),node('p',freshness(r),'stamp warning'),node('p',stamp(r?.observed_at),'stamp'));cards.push(card);});}$('cards').replaceChildren(...cards);
 const head=node('tr');head.append(node('th','게임사'));for(let i=1;i<=12;i++)head.append(node('th',i+'월'));$('head').replaceChildren(head);
 $('months').replaceChildren(...monthRows(data,year).map(r=>{const tr=node('tr');tr.append(node('th',r.name));for(const m of r.months){const td=node('td',m.net==null?'미확인':won(m.net),m.net==null?'unknown':'');td.title=m.state==='confirmed_empty'?'조회 기간 확인 · 내역 없음':m.net==null?'아직 조회하지 못함':m.count+'건';tr.append(td);}return tr;}));
 $('devices').replaceChildren(...(data.devices||[]).map(d=>{const li=node('li');li.append(node('span',d.name+' · '+(d.revoked?'연결 해제됨':'최근 '+stamp(d.lastSeen))));if(!d.revoked){const b=node('button','PC 연결 해제');b.addEventListener('click',()=>act(async()=>{if(!confirm(d.name+'의 업로드 권한을 해제할까요?'))return;await rpc('gw_revoke_pc',{p_device:d.id});await load();}));li.append(b);}return li;}));message(data.offline?'연결 실패 · 이 기기에 보관한 이전 장부입니다. 확인 시각을 확인해 주세요.':data.store?'내 매장 자료를 불러왔습니다.':'먼저 내 매장 이름을 저장해 주세요.');timer=setTimeout(()=>act(load),60000);
}
async function act(fn){try{await fn();}catch(e){message(e.message||'연결 상태를 확인해 주세요.');}}
$('year').value=new Date().getFullYear();
$('login').addEventListener('submit',e=>{e.preventDefault();act(async()=>{$('signin').disabled=true;try{const {error}=await client.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});$('password').value='';if(error)throw new Error('이메일과 비밀번호를 확인해 주세요.');await load();}finally{$('signin').disabled=false;}});});
$('logout').addEventListener('click',()=>act(async()=>{clear();await client.auth.signOut({scope:'local'});message('로그아웃했습니다.');}));
$('refresh').addEventListener('click',()=>act(load));$('year').addEventListener('change',()=>act(load));
$('storeForm').addEventListener('submit',e=>{e.preventDefault();act(async()=>{await rpc('gw_create_store',{p_name:$('storeName').value.trim()});await load();});});
$('deleteData').addEventListener('click',()=>act(async()=>{if(prompt('게임사 장부와 PC 연결을 모두 삭제합니다. 확인하려면 “장부 삭제”를 입력하세요.')!=='장부 삭제')return;await rpc('gw_delete_data',{p_confirm:true});await load();}));
$('deleteAccount').addEventListener('click',()=>act(async()=>{if(prompt('계정과 게임사 장부를 삭제합니다. 복구할 수 없습니다. “계정 삭제”를 입력하세요.')!=='계정 삭제')return;await rpc('gw_delete_account',{p_confirm:true});await client.auth.signOut({scope:'local'});clear();message('계정과 게임사 장부를 삭제했습니다.');}));
client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')clear();});document.addEventListener('visibilitychange',()=>{if(!document.hidden)act(load);});
if(window.NativeOwner){$('phoneSettings').hidden=false;const renderMorning=()=>{$('morning').textContent=NativeOwner.morningEnabled()?'오전 9시 알림 끄기':'오전 9시 알림 켜기';};renderMorning();$('morning').addEventListener('click',()=>{if(NativeOwner.morningEnabled())NativeOwner.disableMorning();else NativeOwner.enableMorning();renderMorning();});}
act(async()=>{if(window.NativeOwner){const raw=NativeOwner.readSession();if(raw){const saved=JSON.parse(raw);await client.auth.setSession({access_token:saved.access,refresh_token:saved.refresh});}}await load();});
