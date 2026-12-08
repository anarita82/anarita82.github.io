import {config} from './owner-config.js';
import {providers,monthRows,balanceText} from './owner-model.js';
import {gameLinks} from './owner-game-links.js';
import './supabase-2.57.4.js';
const $=id=>document.getElementById(id),client=window.supabase.createClient(config.url,config.key,{auth:{persistSession:true,storage:sessionStorage,storageKey:'sm-operations-auth',detectSessionInUrl:true}});
let generation=0,timer;const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const won=v=>v.toLocaleString('ko-KR')+'원',stamp=v=>v?new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'아직 확인하지 않음';
function message(s){$('message').textContent=s;}
function showShell(){if($('private').hidden){$('private').hidden=false;$('loginPanel').hidden=true;$('pendingPanel').hidden=true;$('logout').hidden=false;}}
const supportText=config.supportPhone.replace(/^(\d{3})(\d{3,4})(\d{4})$/,'$1-$2-$3');
const RPC_MISSING=['PGRST202','42883'];
async function rpc(name,args){const r=await client.rpc(name,args);if(r.error){if(RPC_MISSING.includes(r.error.code))throw new Error('서버 연동 준비 중입니다. 관리자에게 서버 업데이트를 요청해 주세요.');if(name==='gw_delete_account'&&String(r.error.message||'').includes('사업자등록증 삭제'))throw new Error('사업자등록증 파일 삭제 후 탈퇴할 수 있습니다. 서울마우스 '+supportText+'로 요청해 주세요.');if(name==='gw_delete_account')throw new Error('수리 관리와 연결된 계정은 서울마우스 010-3100-4361로 계정 삭제를 요청해 주세요.');throw new Error('조회·저장에 실패했습니다. 로그인과 연결 상태를 확인해 주세요.');}return r.data;}

/* ── 사업자등록증 확인 (가입 승인제) ─────────────────────────────────────── */
const BUCKET='biz-docs',MAX_DOC=5*1024*1024,DOC_EXT=/\.(jpe?g|png|webp|pdf)$/i;
const DOC_TYPES=['image/jpeg','image/png','image/webp','application/pdf'];
const digits=v=>String(v||'').replace(/\D/g,'');
function formatBizNo(v){const d=digits(v).slice(0,10);return d.length<=3?d:d.length<=5?d.slice(0,3)+'-'+d.slice(3):d.slice(0,3)+'-'+d.slice(3,5)+'-'+d.slice(5);}
function bizNoValid(v){const d=digits(v);if(d.length!==10)return false;const w=[1,3,7,1,3,7,1,3,5];let s=0;for(let i=0;i<9;i++)s+=Number(d[i])*w[i];s+=Math.floor(Number(d[8])*5/10);return (10-s%10)%10===Number(d[9]);}
function docProblem(file){if(!file)return '사업자등록증 사진이나 PDF를 첨부해 주세요.';if(file.size>MAX_DOC)return '파일은 5MB 이하만 올릴 수 있습니다. 사진은 화면 캡처나 촬영본을 사용해 주세요.';const type=(file.type||'').toLowerCase();if(!DOC_TYPES.includes(type)&&!DOC_EXT.test(file.name||''))return 'JPG·PNG·WEBP 사진이나 PDF만 올릴 수 있습니다.';return '';}
function docExt(file){const m=/\.([a-z0-9]+)$/i.exec(file.name||'');let ext=(m?m[1]:'').toLowerCase();if(ext==='jpeg')ext='jpg';if(!ext)ext=(file.type||'').split('/')[1]||'bin';return ext.replace(/[^a-z0-9]/g,'')||'bin';}
function uploadText(error){const status=error?.statusCode||error?.status||0,text=String(error?.message||'');if(/bucket not found/i.test(text)||status===404)return '서류 저장소가 아직 준비되지 않았습니다. 잠시 후 다시 시도하거나 서울마우스 '+supportText+'로 알려 주세요.';if(/row-level security|not authorized|permission|jwt/i.test(text)||status===401||status===403)return '서류를 올릴 권한이 없습니다. 로그아웃 후 다시 로그인해 주세요.';if(/maximum|too large|exceeded|payload/i.test(text)||status===413)return '파일은 5MB 이하만 올릴 수 있습니다.';if(/mime|content.?type/i.test(text))return 'JPG·PNG·WEBP 사진이나 PDF만 올릴 수 있습니다.';return '사업자등록증을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.';}
function verifyText(error){const code=String(error?.code||''),text=String(error?.message||'');if(RPC_MISSING.includes(code)||/could not find the function|does not exist|schema cache/i.test(text))return '서버 준비 중입니다(사업자 확인 설정 미적용). 잠시 후 다시 시도하거나 서울마우스 '+supportText+'로 문의해 주세요.';if(/이미 승인된/.test(text))return '이미 승인된 계정입니다. 화면을 새로고침해 주세요.';if(/사업자등록번호/.test(text))return '사업자등록번호 10자리를 확인해 주세요.';if(/매장 이름/.test(text))return '매장 이름을 확인해 주세요.';if(/로그인이 필요/.test(text))return '로그인이 만료되었습니다. 다시 로그인해 주세요.';return '사업자 확인 요청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';}
function recentSignup(user){try{const saved=sessionStorage.getItem('sm-verify-email');if(saved&&user?.email&&saved===user.email)return true;}catch{}const created=Date.parse(user?.created_at||'');return Number.isFinite(created)&&Date.now()-created<14*24*3600*1000;}
async function verificationStatus(){try{const {data,error}=await client.rpc('gw_verification_status');if(error){return {supported:!RPC_MISSING.includes(error.code)&&!/could not find the function|schema cache|does not exist/i.test(String(error.message||'')),error};}return {supported:true,data:data||{}};}catch{return {supported:false};}}

function showPending(v,mode){
 const rejected=mode==='rejected',missing=mode==='missing'||!v;
 $('private').hidden=true;$('loginPanel').hidden=true;$('pendingPanel').hidden=false;$('logout').hidden=false;$('erp').hidden=true;
 $('pendingTitle').textContent=rejected?'사업자 확인이 반려되었습니다':missing?'사업자등록증을 제출해 주세요':'사업자 확인 승인 대기 중입니다';
 const text=[];
 if(rejected){text.push(v?.reject_reason?('반려 사유: '+v.reject_reason):'사업자등록증을 다시 확인해 주세요.');text.push('아래에서 서류를 다시 제출하면 다시 검토합니다.');}
 else if(missing){text.push('매장 운영을 확인하기 위해 사업자등록증 사진이나 PDF가 필요합니다. 제출하면 관리자가 확인한 뒤 승인합니다.');}
 else{text.push('제출한 서류를 확인한 뒤 승인됩니다. 보통 하루 안에 처리하고, 승인되면 이 화면이 자동으로 바뀝니다.');}
 $('pendingMessage').textContent=text.join(' ');
 const facts=[];
 if(v?.store_name)facts.push(['매장 이름',v.store_name]);
 if(v?.biz_no)facts.push(['사업자등록번호',formatBizNo(v.biz_no)]);
 if(v?.submitted_at)facts.push(['제출 시각',stamp(v.submitted_at)]);
 if(v?.reviewed_at)facts.push(['처리 시각',stamp(v.reviewed_at)]);
 const dl=$('pendingFacts');dl.replaceChildren();for(const [k,val] of facts)dl.append(node('dt',k),node('dd',val));dl.hidden=!facts.length;
 const needForm=rejected||missing;
 $('verifyForm').hidden=!needForm;
 $('pendingRefresh').hidden=needForm;
 if(needForm){
  if(!$('verifyStore').value&&v?.store_name)$('verifyStore').value=v.store_name;
  if(!$('verifyBizNo').value&&v?.biz_no)$('verifyBizNo').value=formatBizNo(v.biz_no);
 }
 if(!needForm)timer=setTimeout(()=>act(load),60000);
}

async function submitVerification(store,bizNo,file){
 const {data:{session}}=await client.auth.getSession();
 if(!session?.user?.id)throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
 const path=session.user.id+'/biz-doc.'+docExt(file);
 const up=await client.storage.from(BUCKET).upload(path,file,{cacheControl:'3600',upsert:true,contentType:file.type||undefined});
 if(up.error)throw new Error(uploadText(up.error));
 const {error}=await client.rpc('gw_submit_verification',{p_store_name:store,p_biz_no:digits(bizNo),p_doc_path:path});
 if(error){try{await client.storage.from(BUCKET).remove([path]);}catch{}throw new Error(verifyText(error));}
 try{await client.functions.invoke('notify-push',{body:{user_id:session.user.id}});}catch{}
 try{sessionStorage.removeItem('sm-verify-email');}catch{}
}

/* ── 운영자 승인 화면 ────────────────────────────────────────────────────── */
const STATUS_TEXT={pending:'승인 대기',approved:'승인',rejected:'반려'};
const AUTH_ERROR=['PGRST301','PGRST302','401','403','42501'];
// 로그인 직후에는 세션 토큰이 막 세팅되어 첫 RPC가 권한 오류로 떨어질 수 있습니다.
// 그때는 0건으로 보여 주지 않고, 한 번 더 기다렸다 다시 조회합니다.
async function loadAdmin(operator,current){
 const panel=$('adminApprovalPanel');
 if(!operator){panel.hidden=true;return;}
 panel.hidden=false;
 const note=$('adminSetupNote'),list=$('adminList'),badge=$('adminPendingCount');
 badge.textContent='불러오는 중…';badge.classList.remove('warning-badge');badge.title='';
 list.replaceChildren(node('li','승인 목록을 불러오고 있습니다.','approval-empty'));
 note.hidden=true;
 let res=null;
 for(let attempt=0;attempt<2;attempt++){
  try{res=await client.rpc('gw_list_verifications');}catch(e){res={error:e};}
  if(current!=null&&current!==generation)return;
  if(!res.error)break;
  const code=String(res.error?.code||''),text=String(res.error?.message||'');
  const retryable=AUTH_ERROR.includes(code)||/jwt|token|permission denied|not authorized|운영자만|로그인이 필요/i.test(text);
  if(!retryable||attempt===1)break;
  await new Promise(r=>setTimeout(r,800));
  try{await client.auth.getSession();}catch{}
  if(current!=null&&current!==generation)return;
 }
 if(res&&(res.error||!Array.isArray(res.data))){
  const text=String(res.error?.message||'');
  badge.textContent='확인 불가';badge.classList.remove('warning-badge');
  list.replaceChildren();note.hidden=false;
  note.textContent=RPC_MISSING.includes(res.error?.code)||/could not find the function|schema cache|does not exist/i.test(text)
   ? '사업자 확인 서버 설정(SQL)이 아직 적용되지 않았습니다. Supabase SQL Editor에서 documents/seoulmouse-biz-verification/01_supabase_setup.sql을 실행하면 이 목록과 승인 버튼이 나타납니다.'
   : '승인 목록을 불러오지 못했습니다. 로그인과 연결 상태를 확인해 주세요.';
  return;
 }
 note.hidden=true;
 const rows=res.data;
 const pending=rows.filter(r=>r.status==='pending').length;
 badge.textContent='대기 '+pending+'건';badge.classList.toggle('warning-badge',pending>0);
 list.replaceChildren(...(rows.length?rows.map(approvalItem):[node('li','아직 사업자 가입 신청이 없습니다.','approval-empty')]));
}

function approvalItem(r){
 const li=node('li',null,'approval-item');
 const head=node('div',null,'approval-head');
 head.append(node('strong',r.store_name||'매장 이름 없음'),node('span',STATUS_TEXT[r.status]||r.status,'chip '+r.status));
 li.append(head);
 const facts=node('dl',null,'facts');
 const add=(k,v)=>{if(v!=null&&v!=='')facts.append(node('dt',k),node('dd',v));};
 add('이메일',r.email||'—');add('사업자등록번호',formatBizNo(r.biz_no));add('신청',stamp(r.created_at));
 if(r.reviewed_at)add('처리',stamp(r.reviewed_at));
 if(r.status==='rejected'&&r.reject_reason)add('반려 사유',r.reject_reason);
 li.append(facts);
 if(r.doc_path&&/\.(jpe?g|png|webp)$/i.test(r.doc_path)){const img=node('img',null,'doc-preview');img.loading='lazy';img.alt=(r.store_name||'신청 매장')+' 사업자등록증 미리보기';li.append(img);client.storage.from(BUCKET).createSignedUrl(r.doc_path,300).then(({data})=>{if(data?.signedUrl)img.src=data.signedUrl;}).catch(()=>{});}
 const actions=node('div',null,'approval-actions');
 if(r.doc_path){
  const view=node('button','서류 보기');
  view.addEventListener('click',()=>act(async()=>{view.disabled=true;try{const {data,error}=await client.storage.from(BUCKET).createSignedUrl(r.doc_path,300);if(error)throw new Error('서류 링크를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.');const w=window.open(data.signedUrl,'_blank','noopener');if(!w)message('새 창이 차단되었습니다. 팝업을 허용한 뒤 다시 눌러 주세요.');}finally{view.disabled=false;}}));
  actions.append(view);
 }
 if(r.status!=='approved'){const ok=node('button','승인','primary');ok.addEventListener('click',()=>act(()=>review(r,'approved')));actions.append(ok);}
 if(r.status!=='rejected'){const no=node('button','반려','danger');no.addEventListener('click',()=>act(()=>review(r,'rejected')));actions.append(no);}
 li.append(actions);
 return li;
}

async function review(r,status){
 let reason=null;
 if(status==='rejected'){
  reason=window.prompt('반려 사유를 입력해 주세요. 신청자 화면에 그대로 안내됩니다.','사업자등록증이 흐리거나 사업자 정보가 확인되지 않습니다.');
  if(reason===null)return;
  reason=reason.trim().slice(0,200);
  if(!reason){message('반려 사유를 입력해 주세요.');return;}
 }else if(!window.confirm((r.store_name||'이 신청')+'의 사업자 확인을 승인할까요? 승인하면 바로 장부 화면을 이용할 수 있습니다.'))return;
 const wantsDelete=$('adminDeleteDoc').checked&&Boolean(r.doc_path);
 let deleted=false,deleteFailed=false;
 if(wantsDelete){
  const {error}=await client.storage.from(BUCKET).remove([r.doc_path]);
  deleted=!error;deleteFailed=Boolean(error)&&error.statusCode!==404;
 }
 const {error}=await client.rpc('gw_review_verification',{p_user_id:r.user_id,p_status:status,p_reason:reason,p_doc_deleted:deleted});
 if(error)throw new Error(verifyText(error));
 await load();
 message((status==='approved'?'승인했습니다.':'반려했습니다.')+(deleted?' 사업자등록증 파일도 저장소에서 삭제했습니다.':deleteFailed?' 다만 서류 파일은 지우지 못해 서버에 보관 중입니다.':''));
}

/* ── 14개 게임사 통합 카드 (잔여량 · 올해 결제 · 바로 열기) ───────────────── */
// 승인된 사장님 대시보드(#private) 안에서만 보입니다. 주소는 확장프로그램 providers.js와 같습니다.
// 일괄 조회 상태(#sweepList)와 잔여량 카드(#cards), 바로 열기(#gameLinkGrid)를 게임사 1장으로 합쳤습니다.
const LINK_BY_ID=new Map(gameLinks.map(g=>[g.id,g]));
let ledger=null,sweepResults=[],sweepView=null;
const ledgerBalanceRows=id=>((ledger&&ledger.statuses)||[]).filter(r=>r.provider===id&&r.mode==='balance');
function ledgerYearTotal(id){
 const year=Number($('year').value);
 const rows=((ledger&&ledger.months)||[]).filter(r=>r.provider===id&&String(r.month||'').slice(0,4)===String(year));
 if(!rows.length)return null;
 return rows.reduce((a,r)=>({sum:a.sum+(Number(r.net)||0),count:a.count+(Number(r.count)||0)}),{sum:0,count:0});
}
function cardState(name,rows,res){
 if(res)return {label:SWEEP_LABEL[res.status]||'확인',cls:'sweep-chip '+(res.status||'')};
 if(sweepView&&sweepView.running)return {label:sweepView.name&&sweepView.name===name?'조회 중':'대기',cls:'sweep-chip waiting'};
 if(rows&&rows.length){
  if(rows.some(r=>r.status==='ok'))return {label:'확인됨',cls:'sweep-chip ok'};
  if(rows.some(r=>r.status==='login_required'||r.status==='challenge'))return {label:'로그인 필요',cls:'sweep-chip login_required'};
  if(rows.every(r=>r.status==='no_record'))return {label:'내역 없음',cls:'sweep-chip no_record'};
  return {label:'이전 값',cls:'sweep-chip skipped'};
 }
 return {label:'미확인',cls:'sweep-chip waiting'};
}
function cardBalance(rows,res){
 if(res&&res.balance&&res.balance.status==='ok'&&res.balance.display)return {text:res.balance.display,small:false,extra:''};
 if(!rows.length)return {text:'미확인',small:true,extra:''};
 const ok=rows.filter(r=>r.status==='ok');
 if(!ok.length)return {text:'미확인',small:true,extra:''};
 const text=balanceText(ok[0]);
 const extra=rows.map((r,i)=>({r,slot:i+1})).filter(x=>x.r!==ok[0]).map(x=>'장부 '+x.slot+' · '+(x.r.status==='ok'?balanceText(x.r):'미확인')).join(' / ');
 return {text,small:text.length>13,extra};
}
function cardStamp(rows,res){
 const row=rows.find(r=>r.observed_at)||rows[0];
 const at=(res&&res.checkedAt)||(row&&row.observed_at);
 return at?'최근 확인 '+stamp(at):'아직 확인하지 않음';
}
// 카드에 남길 안내 — 결제를 모두 확인하지 못했으면 그 이유(적용되지 않은 달·화면 구성)를 그대로 보여 준다.
function cardNote(res){
 if(!res)return '';
 const sweep=(res.message||'').trim();
 const pay=((res.payment&&res.payment.message)||'').trim();
 if(sweep&&pay&&sweep!==pay)return sweep+' '+pay;
 return sweep||pay;
}
function renderCards(){
 const box=$('cards');if(!box)return;
 const cards=providers.map(([id,name])=>{
  const gate=LINK_BY_ID.get(id)||{login:'',balance:'',payment:''};
  const rows=ledgerBalanceRows(id);
  const res=sweepResults.find(r=>r.id===id)||null;
  const card=node('article',null,'gw-card');
  card.dataset.provider=id;
  const head=node('div',null,'gw-head');
  head.append(node('h3',name));
  const state=cardState(name,rows,res);
  head.append(node('span',state.label,state.cls));
  card.append(head);
  const bal=cardBalance(rows,res);
  card.append(node('p',bal.text,'gw-value'+(bal.small?' small':'')));
  if(bal.extra)card.append(node('p',bal.extra,'gw-extra'));
  const pay=node('p',null,'gw-pay');
  const tot=ledgerYearTotal(id);
  if(tot===null)pay.append(document.createTextNode('올해 결제 미확인'));
  else{pay.append(document.createTextNode('올해 결제 '),node('b',won(tot.sum)),document.createTextNode(tot.count?' · '+tot.count+'건':''));}
  if(res&&res.payment&&res.payment.status==='ok')pay.append(document.createTextNode(' · 이번 조회 '+(Number(res.payment.count)||0)+'건 '+won(Number(res.payment.total)||0)));
  card.append(pay);
  card.append(node('p',cardStamp(rows,res),'gw-stamp'));
  const note=cardNote(res);
  if(note){const p=node('p',note,'gw-stamp gw-note');p.title=note;card.append(p);}
  const btns=node('div',null,'gw-btns');
  const link=(href,text,cls)=>{const a=node('a',text,'gl-btn'+(cls?' '+cls:''));a.href=href;a.target='_blank';a.rel='noopener';a.title=name+' '+text;return a;};
  if(gate.login)btns.append(link(gate.login,'로그인','primary'));
  if(gate.balance)btns.append(link(gate.balance,'잔여량',''));
  if(gate.payment)btns.append(link(gate.payment,'결제내역',''));
  card.append(btns);
  return card;
 });
 box.replaceChildren(...cards);
}

/* ── 화면 상태 ───────────────────────────────────────────────────────────── */
function clear(){generation++;clearTimeout(timer);ledger=null;sweepResults=[];sweepView=null;$('private').hidden=true;$('pendingPanel').hidden=true;$('loginPanel').hidden=false;$('logout').hidden=true;$('erp').hidden=true;$('adminApprovalPanel').hidden=true;for(const id of ['cards','months','devices','adminList'])$(id).replaceChildren();$('storeName').value='';$('password').value='';$('verifyDoc').value='';$('verifyDocInfo').hidden=true;$('verifyDocPreview').hidden=true;$('verifyBizNo').value='';$('verifyStore').value='';if(window.NativeOwner)NativeOwner.clearSession();}
async function load(){const current=++generation;clearTimeout(timer);const {data:{session}}=await client.auth.getSession();if(current!==generation)return 'stale';if(!session){clear();return 'signed-out';}const year=Number($('year').value);if(!Number.isInteger(year)||year<2020||year>2100){message('연도를 확인해 주세요.');return 'error';}
 if(window.NativeOwner&&session.user?.id)NativeOwner.saveSession(JSON.stringify({uid:session.user.id,access:session.access_token,refresh:session.refresh_token}));
 const ver=await verificationStatus();if(current!==generation)return 'stale';
 if(!ver.supported||ver.error){$('private').hidden=true;$('loginPanel').hidden=true;$('pendingPanel').hidden=false;$('logout').hidden=false;$('erp').hidden=true;$('adminApprovalPanel').hidden=true;$('verifyForm').hidden=true;$('pendingRefresh').hidden=false;$('pendingTitle').textContent='승인 상태를 확인할 수 없습니다';$('pendingMessage').textContent='잠시 후 승인 상태 새로고침을 눌러 주세요.';message('승인 상태 확인에 실패해 장부를 표시하지 않습니다.');return 'error';}
 const info=ver.data||{},isOps=info.is_operator===true;
 if(ver.supported&&info.status==='pending'&&!isOps){showPending(info,'pending');return 'pending';}
 if(ver.supported&&info.status==='rejected'&&!isOps){showPending(info,'rejected');return 'rejected';}
 if(ver.supported&&!info.status&&!isOps){showPending(null,'missing');return 'missing';}
 const data=await rpc('gw_read',{p_year:year}).catch(e=>{if(window.NativeOwner){const raw=NativeOwner.readCached(year);if(raw){const cached=JSON.parse(raw);cached.offline=true;return cached;}}throw e;});if(current!==generation)return 'stale';
 if(window.NativeOwner&&!data.offline)NativeOwner.saveCache(JSON.stringify({year,data}));
 showShell();
 $('storeName').value=data.store?.name||((info.status==='approved'&&info.store_name)?info.store_name:'');$('lastRead').textContent='폰 조회 '+stamp(data.serverTime);
 let erp={error:true};try{const res=await client.rpc('sm_is_operator');if(!res.error)erp={data:res.data};}catch{}if(current!==generation)return 'stale';
 const operator=isOps||erp.data===true;
 $('erp').hidden=erp.error||erp.data!==true;$('erp').href='https://anarita82.github.io/operations.html';
 ledger=data;renderCards();
 const head=node('tr');head.append(node('th','게임사'));for(let i=1;i<=12;i++)head.append(node('th',i+'월'));$('head').replaceChildren(head);
 $('months').replaceChildren(...monthRows(data,year,sweepResults).map(r=>{const tr=node('tr');tr.append(node('th',r.name));for(const m of r.months){const td=node('td',m.net==null?'미확인':won(m.net),m.net==null?'unknown':'');td.title=m.state==='confirmed_empty'?'조회 기간 확인 · 내역 없음':m.net==null?'아직 조회하지 못함':m.count+'건';tr.append(td);}return tr;}));
 $('devices').replaceChildren(...((data.devices||[]).map(d=>{const li=node('li');li.append(node('span',d.name+' · '+(d.revoked?'연결 해제됨':'최근 '+stamp(d.lastSeen))));if(!d.revoked){const b=node('button','PC 연결 해제');b.addEventListener('click',()=>act(async()=>{if(!confirm(d.name+'의 업로드 권한을 해제할까요?'))return;await rpc('gw_revoke_pc',{p_device:d.id});await load();}));li.append(b);}return li;})).concat(data.devices?.length?[]:[node('li','아직 연결된 PC가 없습니다. 위의 ‘Chrome 웹 스토어에서 설치’로 확장프로그램을 설치한 뒤 ‘이 PC 연결’을 눌러 주세요.','muted')]));
 await loadAdmin(operator,current);if(current!==generation)return 'stale';
 message(data.offline?'연결 실패 · 이 기기에 보관한 이전 장부입니다. 확인 시각을 확인해 주세요.':data.store?'내 매장 자료를 불러왔습니다.':'먼저 내 매장 이름을 저장해 주세요.');timer=setTimeout(()=>act(load),60000);return 'dashboard';
}
async function act(fn){try{await fn();}catch(e){message(e.message||'연결 상태를 확인해 주세요.');}}

/* ── 입력 도우미 ─────────────────────────────────────────────────────────── */
for(const id of ['signupBizNo','verifyBizNo']){const el=$(id);el.addEventListener('input',()=>{const end=el.selectionStart===el.value.length;el.value=formatBizNo(el.value);if(end)el.setSelectionRange(el.value.length,el.value.length);});el.addEventListener('blur',()=>{el.value=formatBizNo(el.value);});}
function wireDoc(inputId,infoId,imgId){const input=$(inputId),info=$(infoId),img=$(imgId);input.addEventListener('change',()=>{if(img.dataset.url){URL.revokeObjectURL(img.dataset.url);delete img.dataset.url;}img.hidden=true;img.removeAttribute('src');const file=input.files&&input.files[0];if(!file){info.hidden=true;info.textContent='';info.classList.remove('warn');return;}info.hidden=false;const problem=docProblem(file);info.classList.toggle('warn',Boolean(problem));if(problem){info.textContent=problem;return;}info.textContent=file.name+' · '+Math.max(1,Math.round(file.size/1024))+'KB';if(/^image\//.test(file.type||'')||/\.(jpe?g|png|webp)$/i.test(file.name)){const url=URL.createObjectURL(file);img.src=url;img.hidden=false;img.dataset.url=url;}});}
wireDoc('signupBizDoc','signupDocInfo','signupDocPreview');
wireDoc('verifyDoc','verifyDocInfo','verifyDocPreview');

/* ── 인증 · 탭 ───────────────────────────────────────────────────────────── */
$('year').value=new Date().getFullYear();
function loginText(error){const code=String(error?.code||''),text=String(error?.message||''),status=Number(error?.status||0);if(code==='email_not_confirmed'||/email.*not.*confirm/i.test(text))return '이메일 인증이 아직 끝나지 않은 계정입니다. 가입할 때 받은 메일함(스팸함 포함)의 인증 링크를 누른 뒤 다시 로그인해 주세요. 메일이 없으면 아래 인증 메일 다시 받기를 이용해 주세요.';if(code==='invalid_credentials')return '이메일 또는 비밀번호가 맞지 않습니다. 비밀번호를 잊으셨다면 아래 비밀번호 재설정에서 새로 정해 주세요.';if(code==='over_request_rate_limit'||code==='over_email_send_rate_limit'||status===429)return '로그인 시도가 너무 많습니다. 1분 정도 기다린 뒤 다시 시도해 주세요.';if(code==='user_banned')return '이용이 정지된 계정입니다. 서울마우스 '+supportText+'로 문의해 주세요.';if(code==='email_provider_disabled'||code==='provider_disabled'||code==='signup_disabled')return '지금은 이메일 로그인을 쓸 수 없습니다. 서울마우스 '+supportText+'로 문의해 주세요.';if(code==='weak_password')return '비밀번호가 너무 단순합니다. 비밀번호 재설정에서 12자 이상으로 다시 정해 주세요.';if(status>=500)return '서버가 잠시 응답하지 않습니다. 잠시 후 다시 시도해 주세요.';return '로그인하지 못했습니다. 잠시 후 다시 시도하거나 서울마우스 '+supportText+'로 문의해 주세요.';}
$('login').addEventListener('submit',e=>{e.preventDefault();act(async()=>{$('signin').disabled=true;$('resendMail').hidden=true;try{const {error}=await client.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});$('password').value='';if(error){$('resendMail').hidden=!(String(error.code||'')==='email_not_confirmed'||/email.*not.*confirm/i.test(String(error.message||'')));throw new Error(loginText(error));}message('로그인했습니다. 매장 자료를 불러오고 있습니다.');await load();}finally{$('signin').disabled=false;}});});
const authPanes={login:$('loginPane'),signup:$('signupPane'),done:$('signupDone')};
function showAuth(which){for(const [key,pane]of Object.entries(authPanes))pane.hidden=key!==which;for(const key of ['login','signup'])$('tab'+key[0].toUpperCase()+key.slice(1)).setAttribute('aria-selected',String(key===(which==='done'?'signup':which)));}
function signupText(e){const code=e?.code||'',text=String(e?.message||'');if(e?.status===500||['email_address_not_authorized','unexpected_failure','email_send_failed'].includes(code))return '인증메일 발송 설정이 필요합니다. 서울마우스 '+supportText+'로 문의해 주세요.';if(code==='weak_password'||/weak.*(password|pass)/i.test(text))return '비밀번호가 너무 단순합니다. 12자 이상으로 영문·숫자를 섞어 주세요.';if(code==='email_address_invalid'||code==='email_exists'||code==='user_already_exists')return '이미 가입된 이메일이거나 이메일 형식이 올바르지 않습니다. 로그인하거나 비밀번호를 재설정해 주세요.';if(code==='signup_disabled')return '현재 새 계정을 받지 않고 있습니다. 서울마우스 '+supportText+'로 문의해 주세요.';if(code==='over_email_send_rate_limit'||code==='over_request_rate_limit'||e?.status===429)return '가입 요청이 많습니다. 잠시 후 다시 시도해 주세요.';if(code==='validation_failed'||e?.status===400)return '입력한 내용을 다시 확인해 주세요.';return '가입을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';}
showAuth(location.hash==='#signup'?'signup':'login');
$('tabLogin').addEventListener('click',()=>{showAuth('login');$('email').focus();});
$('tabSignup').addEventListener('click',()=>{showAuth('signup');$('signupEmail').focus();});
$('backToLogin').addEventListener('click',()=>{showAuth('login');$('email').value=$('signupEmail').value.trim();$('password').value='';$('password').focus();});
$('signup').addEventListener('submit',e=>{e.preventDefault();act(async()=>{
 if(!$('signupConsent').checked){message('개인정보 처리 안내를 확인하고 동의해 주세요.');$('signupConsent').focus();return;}
 const email=$('signupEmail').value.trim(),password=$('signupPassword').value,store=$('signupStore').value.trim(),biz=$('signupBizNo').value,file=$('signupBizDoc').files&&$('signupBizDoc').files[0];
 if(password.length<12){message('비밀번호는 12자 이상으로 정해 주세요.');$('signupPassword').focus();return;}
 if(password!==$('signupPasswordAgain').value){$('signupPasswordAgain').value='';message('두 비밀번호가 일치하지 않습니다.');$('signupPasswordAgain').focus();return;}
 if(!store){message('매장 이름을 입력해 주세요.');$('signupStore').focus();return;}
 if(!bizNoValid(biz)){message('사업자등록번호 10자리를 확인해 주세요. 예: 422-07-01663');$('signupBizNo').focus();return;}
 const problem=docProblem(file);if(problem){message(problem);$('signupBizDoc').focus();return;}
 if($('signupSubmit').disabled)return;$('signupSubmit').disabled=true;message('가입과 사업자 확인 요청을 처리하고 있습니다.');
 try{const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo:'https://anarita82.github.io/owner.html',data:{privacy_version:'2026-12-02',store_name:store,biz_no:digits(biz)}}});$('signupPassword').value='';$('signupPasswordAgain').value='';
  if(error)throw new Error(signupText(error));
  const user=data?.user;
  if(user&&Array.isArray(user.identities)&&user.identities.length===0){showAuth('login');$('email').value=email;$('password').value='';$('password').focus();message('이미 가입된 이메일입니다. 로그인하거나 비밀번호를 재설정해 주세요.');return;}
  if(data?.session){
   try{await submitVerification(store,biz,file);$('signupBizDoc').value='';$('signupDocInfo').hidden=true;$('signupDocPreview').hidden=true;showPending({status:'pending',store_name:store,biz_no:digits(biz),submitted_at:new Date().toISOString()},'pending');message('가입과 사업자 확인 요청이 접수되었습니다. 관리자가 서류를 확인한 뒤 승인합니다.');timer=setTimeout(()=>act(load),60000);}
   catch(err){showPending({store_name:store,biz_no:digits(biz)},'missing');message('가입은 완료되었습니다. '+(err.message||'사업자등록증을 올리지 못했습니다.')+' 아래에서 다시 제출해 주세요.');}
   return;
  }
  try{sessionStorage.setItem('sm-verify-email',email);}catch{}
  $('signupDoneText').textContent=(email?email+' 주소로 ':'')+'인증 메일을 보냈습니다. 메일함(스팸함 포함)의 인증 링크를 누른 뒤 사업자등록증을 제출하면 관리자 확인 후 승인됩니다. 메일이 오지 않으면 서울마우스 '+supportText+'로 문의해 주세요.';showAuth('done');message('가입 신청이 완료되었습니다. 인증 메일을 확인해 주세요.');
 }finally{$('signupSubmit').disabled=false;}
});});
$('verifyForm').addEventListener('submit',e=>{e.preventDefault();act(async()=>{
 const store=$('verifyStore').value.trim(),biz=$('verifyBizNo').value,file=$('verifyDoc').files&&$('verifyDoc').files[0];
 if(!store){message('매장 이름을 입력해 주세요.');$('verifyStore').focus();return;}
 if(!bizNoValid(biz)){message('사업자등록번호 10자리를 확인해 주세요. 예: 422-07-01663');$('verifyBizNo').focus();return;}
 const problem=docProblem(file);if(problem){message(problem);$('verifyDoc').focus();return;}
 if($('verifySubmit').disabled)return;$('verifySubmit').disabled=true;message('사업자등록증을 올리고 있습니다.');
 try{await submitVerification(store,biz,file);$('verifyDoc').value='';$('verifyDocInfo').hidden=true;$('verifyDocPreview').hidden=true;showPending({status:'pending',store_name:store,biz_no:digits(biz),submitted_at:new Date().toISOString()},'pending');message('사업자 확인 요청을 접수했습니다. 관리자가 확인한 뒤 승인합니다.');timer=setTimeout(()=>act(load),60000);}
 finally{$('verifySubmit').disabled=false;}
});});
$('pendingRefresh').addEventListener('click',()=>act(async()=>{$('pendingRefresh').disabled=true;try{const state=await load();if(state==='pending')message('아직 사업자 확인 승인 대기 중입니다.');else if(state==='rejected')message('사업자 확인이 반려되었습니다. 사유를 확인하고 다시 제출해 주세요.');}finally{$('pendingRefresh').disabled=false;}}));
$('pendingLogout').addEventListener('click',()=>act(async()=>{clear();await client.auth.signOut({scope:'local'});message('로그아웃했습니다.');}));
$('adminReload').addEventListener('click',()=>act(async()=>{$('adminReload').disabled=true;try{await loadAdmin(true);message('승인 목록을 새로고침했습니다.');}finally{$('adminReload').disabled=false;}}));
$('logout').addEventListener('click',()=>act(async()=>{clear();await client.auth.signOut({scope:'local'});message('로그아웃했습니다.');}));
$('refresh').addEventListener('click',()=>act(load));$('year').addEventListener('change',()=>act(load));
$('storeForm').addEventListener('submit',e=>{e.preventDefault();act(async()=>{await rpc('gw_create_store',{p_name:$('storeName').value.trim()});await load();});});
$('deleteData').addEventListener('click',()=>act(async()=>{if(prompt('게임사 장부와 PC 연결을 모두 삭제합니다. 확인하려면 “장부 삭제”를 입력하세요.')!=='장부 삭제')return;await rpc('gw_delete_data',{p_confirm:true});await load();}));
$('deleteAccount').addEventListener('click',()=>act(async()=>{if(prompt('계정과 게임사 장부를 삭제합니다. 복구할 수 없습니다. “계정 삭제”를 입력하세요.')!=='계정 삭제')return;await rpc('gw_delete_account',{p_confirm:true});await client.auth.signOut({scope:'local'});clear();message('계정과 게임사 장부를 삭제했습니다.');}));
client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')clear();});document.addEventListener('visibilitychange',()=>{if(!document.hidden)act(load);});
if(window.NativeOwner){$('phoneSettings').hidden=false;const renderMorning=()=>{$('morning').textContent=NativeOwner.morningEnabled()?'오전 9시 알림 끄기':'오전 9시 알림 켜기';};renderMorning();$('morning').addEventListener('click',()=>{if(NativeOwner.morningEnabled())NativeOwner.disableMorning();else NativeOwner.enableMorning();renderMorning();});}
const linkParams=new URLSearchParams(location.hash.slice(1)),linkBroken=Boolean(linkParams.get('error_code')||linkParams.get('error_description')),linkSignin=linkParams.has('access_token');
act(async()=>{
 if(window.NativeOwner){const raw=NativeOwner.readSession();if(raw){const saved=JSON.parse(raw);await client.auth.setSession({access_token:saved.access,refresh_token:saved.refresh});}}
 let loadError=null,state=null;try{state=await load();}catch(e){loadError=e;}
 const signedOut=$('loginPanel').hidden===false;
 if(linkBroken&&signedOut)message('인증 링크가 만료됐거나 사용할 수 없습니다. 로그인하거나 새 인증 메일을 받아 주세요.');
 else if(linkSignin&&signedOut){const {data:{session}}=await client.auth.getSession();if(session){showShell();message('이메일 인증이 완료되었습니다. '+($('storeName').value?'현황을 새로고침해 주세요.':'내 매장 이름을 저장한 뒤 현황을 새로고침해 주세요.'));}}
 else if(linkSignin&&state==='missing')message('이메일 인증이 완료되었습니다. 사업자등록증을 제출하면 관리자 확인 후 승인됩니다.');
 const stripHash=()=>{if(location.href.includes('#'))history.replaceState(null,'',location.pathname+location.search);};
 stripHash();setTimeout(stripHash,400);
 if(loadError&&$('private').hidden&&$('pendingPanel').hidden)throw loadError;
});

/* ── 14개 게임사 한번에 조회(크롬 확장 v0.2.7과 postMessage로 대화) ───────── */
/* 배포 ZIP·스토어 안내는 v0.2.7으로 쓴다. 달별 결제 집계는 v0.2.7부터라 그 아래 버전은 업데이트를 안내한다. */
const SWEEP_PAGE='sm-owner-page',SWEEP_EXT='sm-owner-ext',SWEEP_NEED='0.2.7';
const sweep={installed:false,version:'',running:false,busy:false,waiting:new Map(),pingers:new Map()};
const SWEEP_LABEL={ok:'완료',no_record:'내역 없음',login_required:'로그인 필요',challenge:'인증 필요',access_required:'IP·권한 확인',permission:'권한 필요',error:'오류',skipped:'건너뜀',pending:'확인 안 됨'};

function versionAtLeast(value,need){const a=String(value||'0').split('.').map(n=>Number(n)||0),b=String(need).split('.').map(n=>Number(n)||0);for(let i=0;i<Math.max(a.length,b.length);i++){const d=(a[i]||0)-(b[i]||0);if(d)return d>0;}return true;}
function sweepSays(action,extra={},timeout=8000){
 return new Promise(resolve=>{
  const id='s'+Math.random().toString(36).slice(2,10);
  const timer=setTimeout(()=>{sweep.waiting.delete(id);resolve({ok:false,error:'확장프로그램 응답이 없습니다.',timeout:true});},timeout);
  sweep.waiting.set(id,result=>{clearTimeout(timer);sweep.waiting.delete(id);resolve(result);});
  window.postMessage({source:SWEEP_PAGE,type:'request',id,action,extra},location.origin);
 });
}
function sweepPing(timeout=1500){
 return new Promise(resolve=>{
  const id='p'+Math.random().toString(36).slice(2,10);
  const timer=setTimeout(()=>{sweep.pingers.delete(id);resolve('');},timeout);
  sweep.pingers.set(id,version=>{clearTimeout(timer);sweep.pingers.delete(id);resolve(version);});
  window.postMessage({source:SWEEP_PAGE,type:'ping',id},location.origin);
 });
}

function renderSweepBase(){
 const badge=$('sweepBadge'),status=$('sweepStatus'),start=$('sweepStart'),grant=$('sweepGrant'),stop=$('sweepStop'),install=$('sweepInstall');
 if(!badge||!status||!start)return;
 stop.hidden=!sweep.running;
 if(!sweep.installed){
  badge.textContent='확장 미설치';badge.classList.add('warning-badge');grant.hidden=true;install.hidden=false;
  status.textContent='크롬 확장프로그램(v0.2.7)을 설치하면 이 버튼으로 14곳을 한 번에 조회할 수 있습니다. 아래 「연결된 매장 PC」에서 설치하거나 ZIP을 받아 주세요.';
  return;
 }
 if(!versionAtLeast(sweep.version,SWEEP_NEED)){
  badge.textContent='확장 업데이트 필요';badge.classList.add('warning-badge');grant.hidden=true;install.hidden=false;
  status.textContent='설치된 확장프로그램은 v'+(sweep.version||'알 수 없음')+'입니다. ZIP(v0.2.7)으로 업데이트하면 14곳 한번에 조회가 켜집니다. 웹 스토어에 v0.2.7이 게시되면 자동 업데이트됩니다.';
  return;
 }
 install.hidden=true;
 if(sweep.running)return;
 badge.textContent='확장 v'+(sweep.version||SWEEP_NEED)+' 연결됨';badge.classList.remove('warning-badge');start.disabled=false;
 status.textContent='매장 PC 크롬에서 아래 버튼을 누르면 14곳을 차례로 조회합니다. 로그인이 풀린 게임사는 「로그인 필요」로 표시되고 다음 게임사로 넘어갑니다.';
}
function renderSweepResults(results){
 sweepResults=Array.isArray(results)?results:[];
 renderCards();
}
function renderSweepState(state){
 const badge=$('sweepBadge'),status=$('sweepStatus'),grant=$('sweepGrant'),stop=$('sweepStop');
 if(!badge||!status)return;
 if(!state){renderSweepBase();return;}
 if(state.running){
  sweep.running=true;stop.hidden=false;grant.hidden=true;
  sweepView={running:true,position:state.position,name:state.name,step:state.step};
  badge.textContent=(state.position||0)+'/'+(state.total||14)+' 확인 중';badge.classList.add('warning-badge');
  status.textContent=(state.position||0)+'/'+(state.total||14)+' '+(state.name||'')+' '+(state.step||'조회 중')+'…';
  if(state.results)renderSweepResults(state.results);else renderCards();
  return;
 }
 sweep.running=false;stop.hidden=true;sweepView=null;
 if(state.results&&state.results.length)renderSweepResults(state.results);else renderCards();
 const c=state.counts||{};
 if(state.error){badge.textContent='조회 실패';badge.classList.add('warning-badge');status.textContent=state.error;return;}
 if(state.results&&state.results.length){
  const bad=(c.loginRequired||0)+(c.challenge||0)+(c.access||0)+(c.permission||0)+(c.error||0)+(c.skipped||0);
  badge.textContent='완료 '+(c.ok||0)+'곳';badge.classList.toggle('warning-badge',bad>0);
  status.textContent=(state.finishedAt?stamp(state.finishedAt)+' · ':'')+'완료 '+(c.ok||0)+'곳 · 로그인 필요 '+((c.loginRequired||0)+(c.challenge||0))+'곳 · 오류 '+(bad-((c.loginRequired||0)+(c.challenge||0)))+'곳';
  return;
 }
 renderSweepBase();
}
async function refreshSweepStatus(){
 if(!sweep.installed)return;
 const reply=await sweepSays('status',{},6000);
 if(!reply||!reply.ok)return;
 if(reply.version)sweep.version=reply.version;
 if(reply.missing&&reply.missing.length&&!reply.state){renderSweepBase();$('sweepGrant').hidden=false;}
 renderSweepState(reply.state||null);
}

window.addEventListener('message',event=>{
 if(event.origin!==location.origin)return;
 const data=event.data;if(!data||data.source!==SWEEP_EXT)return;
 if(data.type==='pong'||data.type==='ready'){
  const wasInstalled=sweep.installed;sweep.installed=true;sweep.version=data.version||sweep.version;
  const pinger=sweep.pingers.get(data.id);if(pinger)pinger(sweep.version);
  if(!wasInstalled)renderSweepBase();
  return;
 }
 if(data.type==='reply'){const done=sweep.waiting.get(data.id);if(done)done(data.result);return;}
 if(data.type==='gw-progress'){renderSweepState(data.state||{running:true,position:data.position,total:data.total,name:data.name,step:data.step,results:data.results});return;}
 if(data.type==='gw-done'){finishSweep(data.state||{});}
});

async function startSweep(){
 if(sweep.busy||sweep.running)return;
 if(!sweep.installed){message('크롬 확장프로그램(v0.2.7)이 필요합니다. 아래 「연결된 매장 PC」에서 설치하거나 ZIP으로 업데이트해 주세요.');$('pcInstall')?.scrollIntoView({behavior:'smooth',block:'start'});return;}
 if(!versionAtLeast(sweep.version,SWEEP_NEED)){message('설치된 확장프로그램이 v'+(sweep.version||'알 수 없음')+'입니다. ZIP(v0.2.7)으로 업데이트해 주세요.');$('pcInstall')?.scrollIntoView({behavior:'smooth',block:'start'});return;}
 sweep.busy=true;$('sweepStart').disabled=true;$('sweepGrant').hidden=true;
 $('sweepBadge').textContent='시작하는 중';$('sweepStatus').textContent='확장프로그램에 조회를 요청하고 있습니다…';
 const reply=await sweepSays('sweep',{reason:'owner'},12000);
 sweep.busy=false;$('sweepStart').disabled=false;
 if(!reply||reply.ok===false){
  if(reply&&reply.code==='permission'){
   $('sweepBadge').textContent='권한 필요';$('sweepBadge').classList.add('warning-badge');
   $('sweepGrant').hidden=false;
   $('sweepStatus').textContent='게임사 사이트 '+(reply.missing&&reply.missing.length?reply.missing.length:14)+'곳의 접근 권한이 아직 없습니다. 「권한 1클릭 허용」을 누르면 크롬이 한 창에서 한 번에 물어봅니다.';
   return;
  }
  if(reply&&reply.code==='not_paired'){message('확장프로그램에서 이 PC를 먼저 연결해 주세요. 크롬 오른쪽 위 확장 아이콘 → 이 PC 연결.');return;}
  message((reply&&reply.error)||'조회를 시작하지 못했습니다.');
  renderSweepBase();
  return;
 }
 message('14개 게임사 조회를 시작했습니다. 창을 그대로 두면 차례로 확인합니다.');
 renderSweepState(reply.state||{running:true,position:0,total:14,step:'준비 중'});
}
async function finishSweep(state){
 sweep.running=false;
 renderSweepState(state);
 const c=state.counts||{};
 if(state.error){message('조회를 끝내지 못했습니다. '+state.error);return;}
 message('조회가 끝났습니다. 완료 '+(c.ok||0)+'곳 · 로그인 필요 '+((c.loginRequired||0)+(c.challenge||0))+'곳. 장부를 새로 불러옵니다.');
 try{await load();}catch{}
}

$('sweepStart')?.addEventListener('click',startSweep);
$('sweepStop')?.addEventListener('click',async()=>{const reply=await sweepSays('stop',{},6000);if(reply&&reply.ok){message('조회를 중지했습니다.');sweep.running=false;$('sweepStop').hidden=true;}else message((reply&&reply.error)||'조회를 중지하지 못했습니다.');});
$('sweepGrant')?.addEventListener('click',async()=>{
 $('sweepGrant').disabled=true;
 const reply=await sweepSays('grant',{},8000);
 $('sweepGrant').disabled=false;
 if(!reply||reply.ok===false){message('권한 허용 탭을 열지 못했습니다. 크롬 오른쪽 위 확장 아이콘을 눌러 「🚀 14개 게임사 전체 한번에 조회」를 눌러 주세요.');return;}
 $('sweepGrant').hidden=true;
 $('sweepStatus').textContent='새로 열린 탭에서 「14개 게임사 권한 한 번에 허용」을 눌러 주세요. 허용하면 조회가 바로 시작됩니다.';
 message('게임사 권한 허용 탭을 열었습니다.');
});

(async()=>{
 for(const wait of [0,500,1200]){
  if(wait)await new Promise(r=>setTimeout(r,wait));
  if(sweep.installed)break;
  const version=await sweepPing(700);
  if(version){sweep.installed=true;sweep.version=version||sweep.version;break;}
 }
 renderSweepBase();
})();
const privatePane=$('private');
if(privatePane)new MutationObserver(()=>{if(!privatePane.hidden)refreshSweepStatus();}).observe(privatePane,{attributes:true,attributeFilter:['hidden']});
