/* payroll.js — Page: ค่าแรง (payroll: roster, monthly summary, staff, access control, PDF) */
/* PAYROLL_MODULE */
/* =================================================================== */
/* ======================= PAYROLL (ค่าแรง) ========================== */
const PAY_ROLES={nurse:'พยาบาล',aide:'ผู้ช่วย'};
const PAY_TYPES={FT:'ประจำ (เงินเดือน)',PT:'พาร์ทไทม์'};
const GUAR={none:'ไม่มีการันตี',round:'การันตีรอบ',day:'การันตีวัน',both:'การันตีรอบและวัน'};
function payDefaults(){ return {
  settings:{ratio:4, dayMin:8, defaultGuarantee:'none', guaranteeEmptyRound:false, holidayBonus:8, ssoCap:17500, ssoMin:1650, wht:3,
    leave:[{code:'S',name:'ลาป่วย (Sick)',cases:8},{code:'V',name:'ลากิจ/ลาพักร้อน (Vacation)',cases:8},{code:'O',name:'ปฏิบัติงานอื่น/ประชุม (On duty)',cases:8}]},
  levels:[{id:'lv-nurse-exp',name:'พยาบาลผู้เชี่ยวชาญไตเทียม',role:'nurse',rate:250},{id:'lv-aide-1',name:'ผู้ช่วยพยาบาล ระดับ 1',role:'aide',rate:75}],
  staff:[], roster:{}, holidays:[], adj:{}, results:{}, paid:{} }; }
function normalizePay(){
  const d=payDefaults(); DB.pay=DB.pay||d;
  for(const k of Object.keys(d)) if(DB.pay[k]==null) DB.pay[k]=d[k];
  DB.pay.settings=Object.assign({},d.settings,DB.pay.settings||{});
  if(!Array.isArray(DB.pay.settings.leave)||!DB.pay.settings.leave.length) DB.pay.settings.leave=d.settings.leave;
}
const PY=()=>DB.pay;
const staffById=id=>PY().staff.find(s=>s.id===id)||null;
const levelById=id=>PY().levels.find(l=>l.id===id)||null;
const staffName=s=>s? [s.prefix,s.fname].filter(Boolean).join('')+(s.lname?' '+s.lname:'') : '';
const leaveDef=c=>PY().settings.leave.find(l=>l.code===c)||null;
const holidayOf=d=>PY().holidays.find(h=>h.date===d)||null;
const guaranteeOf=st=>st.guarantee||PY().settings.defaultGuarantee||'none';
const r2=v=>Math.round((+v||0)*100)/100;
const fmtN=v=>{ v=r2(v); return Number.isInteger(v)? String(v) : v.toFixed(2).replace(/0$/,''); };
const fmtB=v=>(+v||0).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2});
function rosterDay(d,create){ const R=PY().roster; if(!R[d]&&create) R[d]={rounds:{},leave:{}}; return R[d]||null; }
function rosterRound(d,r,create){ const D=rosterDay(d,create); if(!D) return null; D.rounds=D.rounds||{}; if(!D.rounds[r]&&create) D.rounds[r]={nurses:[],aides:[],pOverride:''}; return D.rounds[r]||null; }
function sessionCount(d,r){ return DB.sessions.filter(s=>s.date===d&&+s.round===+r).length; }
function patientsIn(d,r){ const rr=rosterRound(d,r); if(rr && rr.pOverride!==''&&rr.pOverride!=null) return +rr.pOverride; return sessionCount(d,r); }
function daysOfMonth(m){ const [y,mm]=m.split('-').map(Number); const n=new Date(y,mm,0).getDate(); return Array.from({length:n},(_,i)=>ymd(y,mm,i+1)); }

/* ---------- calculation engine ---------- */
function computeMonth(month){
  const S=PY().settings, days=daysOfMonth(month), per={};
  const P=id=>per[id]||(per[id]={days:{},warn:[]});
  for(const d of days){
    const D=rosterDay(d); if(!D) continue;
    for(const r of [1,2,3,4]){ const rr=D.rounds&&D.rounds[r]; if(!rr) continue; const pts=patientsIn(d,r);
      for(const role of ['nurses','aides']){ const ids=(rr[role]||[]).filter(id=>staffById(id)); const n=ids.length; if(!n) continue; const share=pts/n;
        for(const id of ids){ const st=staffById(id), g=guaranteeOf(st);
          const credited=((g==='round'||g==='both') && (pts>0||S.guaranteeEmptyRound))? Math.max(share,S.ratio) : share;
          const dd=P(id).days[d]||(P(id).days[d]={rounds:[]}); dd.rounds.push({r,pts,team:n,share:r2(share),credited:r2(credited),role}); } } }
    for(const [id,code] of Object.entries(D.leave||{})){ const st=staffById(id); if(!st||!code) continue; const lv=leaveDef(code); const dd=P(id).days[d]||(P(id).days[d]={rounds:[]});
      dd.leave={code, cases: st.empType==='FT'&&lv? +lv.cases||0 : 0}; if(dd.rounds.length) P(id).warn.push(fmtDate(d)+': ลงเวรและบันทึกลา '+code+' ในวันเดียวกัน'); if(st.empType!=='FT') P(id).warn.push(fmtDate(d)+': พนักงานพาร์ทไทม์ไม่ได้รับเคสชดเชยการลา'); }
  }
  const rows=[];
  for(const st of PY().staff){
    const rec=per[st.id]; if(!rec && !(st.active!==false && st.empType==='FT')) continue;
    const g=guaranteeOf(st), lv=levelById(st.levelId), rate=lv? +lv.rate||0 : 0;
    let actual=0, guar=0, hol=0, leave=0, workDays=0, holDays=0; const leaveCount={}; const dayRows=[];
    for(const [d,dd] of Object.entries(rec?rec.days:{}).sort()){
      const sumShare=dd.rounds.reduce((a,x)=>a+x.share,0), sumCred=dd.rounds.reduce((a,x)=>a+x.credited,0);
      const worked=dd.rounds.length>0, withPts=dd.rounds.some(x=>x.pts>0);
      let dayCred=sumCred;
      if((g==='day'||g==='both') && (withPts||(worked&&S.guaranteeEmptyRound))) dayCred=Math.max(sumCred,S.dayMin);
      const hAdd=(st.empType==='FT' && worked && holidayOf(d))? +S.holidayBonus||0 : 0;
      const lAdd=dd.leave? dd.leave.cases : 0;
      actual+=sumShare; guar+=dayCred-sumShare; hol+=hAdd; leave+=lAdd; if(worked) workDays++; if(hAdd) holDays++;
      if(dd.leave) leaveCount[dd.leave.code]=(leaveCount[dd.leave.code]||0)+1;
      dayRows.push({date:d, rounds:dd.rounds, share:r2(sumShare), credited:r2(dayCred), guarAdd:r2(dayCred-sumShare), holAdd:hAdd, leave:dd.leave||null, total:r2(dayCred+hAdd+lAdd)});
    }
    const total=r2(actual+guar+hol+leave);
    let base=0, quota=0, payCases=total, casePay, gross, dedName, ded;
    if(st.empType==='FT'){ base=r2((+st.salary||0)+(+st.allowance||0)); quota=+st.quota||0; payCases=r2(Math.max(0,total-quota)); casePay=r2(payCases*rate); gross=r2(base+casePay);
      const pct=+st.ssoPct||0; const wageBase=Math.min(Math.max(gross,+S.ssoMin||0),+S.ssoCap||gross); dedName='ประกันสังคม '+fmtN(pct)+'%'; ded=Math.round(wageBase*pct/100); }
    else { casePay=r2(total*rate); gross=casePay; const w=+S.wht||0; dedName='ภาษีหัก ณ ที่จ่าย '+fmtN(w)+'%'; ded=r2(gross*w/100); }
    rows.push({staffId:st.id, name:staffName(st), role:st.role, empType:st.empType, level:lv?lv.name:'-', rate, guarantee:g, workDays, holDays, leaveCount,
      actual:r2(actual), guar:r2(guar), hol:r2(hol), leave:r2(leave), total, quota, deficit: st.empType==='FT'? r2(Math.max(0,quota-total)) : 0, payCases, casePay, base, salary:+st.salary||0, allowance:+st.allowance||0, gross, dedName, ded, days:dayRows, warn:rec?rec.warn:[]});
  }
  rows.sort((a,b)=>a.role===b.role? (a.name<b.name?-1:1) : (a.role==='nurse'?-1:1));
  return rows;
}
const PAID={pending:'รอดำเนินการ',paid:'ชำระแล้ว'};
function paidOf(m,id){ return ((PY().paid[m]||{})[id])||{status:'pending'}; }
function setPaid(m,id,rec){ PY().paid[m]=PY().paid[m]||{}; if(!rec||rec.status==='pending') delete PY().paid[m][id]; else PY().paid[m][id]=rec; }
async function askPaid(m,rows){
  const html='<p>บันทึกการจ่ายค่าแรง '+monthLabel(m)+' ของ <b>'+rows.length+'</b> คน รวม <b>'+fmtB(rows.reduce((a,r)=>a+r.net,0))+'</b> บาท</p><div class="form" style="margin-top:8px"><label class="f">วันที่จ่าย<span id="pdDateBox"></span></label><label class="f">หมายเหตุ<input id="pdNote" placeholder="เช่น โอนผ่าน KTB Corporate"></label></div>';
  const pr=modal('บันทึกว่าชำระแล้ว',html,[{label:'ยกเลิก',value:false},{label:'บันทึกชำระแล้ว',value:true,cls:'primary'}]);
  $('pdDateBox').innerHTML=dateFieldHtml('pdDate',todayYmd(),'วันที่จ่าย'); wireDateFields($('pdDateBox'));
  const ok=await pr; if(!ok) return false;
  const d=readDate('pdDate')||todayYmd(); const note=($('pdNote')||{value:''}).value.trim();
  rows.forEach(r=>setPaid(m,r.staffId,{status:'paid',paidDate:d,note,net:r.net,at:nowIso()})); persist(); return true;
}
function adjOf(month,id){ return ((PY().adj[month]||{})[id])||[]; }
function withAdj(month,row){ const a=adjOf(month,row.staffId); const adj=r2(a.reduce((s,x)=>s+(+x.amount||0),0)); return {...row, adj, adjNotes:a, net:r2(row.gross-row.ded+adj)}; }
function payRowsHash(rows){ return JSON.stringify(rows.map(r=>[r.staffId,r.total,r.gross,r.ded])); }

/* ======================= ACCESS CONTROL (ค่าแรง) ======================= */
function sha256hex(str){
  const b=new TextEncoder().encode(str); const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  let H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const l=b.length, n=((l+9+63)>>6)<<6, m=new Uint8Array(n); m.set(b); m[l]=0x80; const bits=l*8; for(let i=0;i<4;i++) m[n-1-i]=(bits>>>(8*i))&255; m[n-5]=Math.floor(bits/2**32)&255;
  const w=new Uint32Array(64); const r=(x,k)=>(x>>>k)|(x<<(32-k));
  for(let o=0;o<n;o+=64){ for(let i=0;i<16;i++) w[i]=(m[o+4*i]<<24)|(m[o+4*i+1]<<16)|(m[o+4*i+2]<<8)|m[o+4*i+3];
    for(let i=16;i<64;i++){ const s0=r(w[i-15],7)^r(w[i-15],18)^(w[i-15]>>>3), s1=r(w[i-2],17)^r(w[i-2],19)^(w[i-2]>>>10); w[i]=(w[i-16]+s0+w[i-7]+s1)|0; }
    let [a,bb,c,d,e,f,g,h]=H;
    for(let i=0;i<64;i++){ const S1=r(e,6)^r(e,11)^r(e,25), ch=(e&f)^(~e&g), t1=(h+S1+ch+K[i]+w[i])|0, S0=r(a,2)^r(a,13)^r(a,22), mj=(a&bb)^(a&c)^(bb&c), t2=(S0+mj)|0; h=g; g=f; f=e; e=(d+t1)|0; d=c; c=bb; bb=a; a=(t1+t2)|0; }
    H=[H[0]+a,H[1]+bb,H[2]+c,H[3]+d,H[4]+e,H[5]+f,H[6]+g,H[7]+h].map(x=>x|0); }
  return H.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('');
}
const PROTECTED_TABS=['sum','df','staff','set','users'];
const AUTH_ROLE={god:'God Admin',admin:'Admin'};
let authUser=null, authTimer=null; const AUTH_IDLE_MS=30*60*1000;
function pwHash(salt,pw){ let h=salt+'|'+pw; for(let i=0;i<500;i++) h=sha256hex(h+'|'+salt); return h; }
function mkCred(pw){ const salt=uid()+uid(); return {salt, hash:pwHash(salt,pw)}; }
function normalizeAuth(){
  DB.auth=DB.auth||{users:[]}; DB.auth.users=DB.auth.users||[];
  const gods=DB.auth.users.filter(u=>u.role==='god');
  if(!gods.length){ DB.auth.users.unshift({id:uid(), user:'admin', role:'god', active:true, ...mkCred('Genesis00$'), mustChange:true, createdAt:nowIso()}); }
  else if(gods.length>1){ gods.slice(1).forEach(u=>u.role='admin'); }
}
function authFind(name){ return DB.auth.users.find(u=>u.user.toLowerCase()===String(name).trim().toLowerCase()); }
function authOk(){ return !!authUser && !!DB.auth.users.find(u=>u.id===authUser.id&&u.active!==false); }
function authTouch(){ clearTimeout(authTimer); if(authUser) authTimer=setTimeout(()=>{ authLogout(true); },AUTH_IDLE_MS); }
function authLogout(idle){ authUser=null; clearTimeout(authTimer); renderAuthBar(); if(ui.page==='pay') renderPay(); if(idle) toast('ออกจากระบบอัตโนมัติ (ไม่มีการใช้งาน 30 นาที)'); }
function renderAuthBar(){
  const el=$('payAuthBar'); if(!el) return;
  el.innerHTML= authOk()? '<span class="small">เข้าสู่ระบบ: <b>'+esc(authUser.user)+'</b> <span class="pill '+(authUser.role==='god'?'cocd':'socd')+'">'+AUTH_ROLE[authUser.role]+'</span></span><button class="btn" type="button" id="authOut">ออกจากระบบ</button>'
    : '<span class="small muted">🔒 สรุปค่าแรง, Doctor Fee, พนักงาน และตั้งค่าค่าแรง ต้องเข้าสู่ระบบ</span>';
  if($('authOut')) $('authOut').onclick=()=>{ authLogout(false); toast('ออกจากระบบแล้ว'); };
  document.querySelectorAll('#paySub button').forEach(b=>{ const t=b.dataset.ptab; const lock=PROTECTED_TABS.includes(t)&&!authOk(); b.classList.toggle('locked',lock); });
}
function renderLogin(){
  $('pay-lock').innerHTML='<div class="loginbox"><h3>🔒 เข้าสู่ระบบเพื่อดูข้อมูลค่าแรง</h3><p class="muted small">ส่วนนี้มีข้อมูลเงินเดือน ค่าตอบแทน และบัญชีธนาคาร เฉพาะ Admin ที่ได้รับสิทธิ์เท่านั้น</p>'+
    '<form id="loginForm" class="pformin" autocomplete="off"><label class="f">ชื่อผู้ใช้<input id="lgUser" autocomplete="username" autocapitalize="off"></label><label class="f">รหัสผ่าน<input id="lgPass" type="password" autocomplete="current-password"></label><label class="f chk"><input type="checkbox" id="lgShow"> แสดงรหัสผ่าน</label><span class="hint2" id="lgHint"></span><div class="formerr" id="lgErr" hidden></div><button class="btn primary" type="submit">เข้าสู่ระบบ</button></form></div>';
  $('lgUser').focus();
  $('lgShow').onchange=()=>{ $('lgPass').type=$('lgShow').checked?'text':'password'; };
  const hint=e=>{ const v=$('lgPass').value; const caps=e&&e.getModifierState&&e.getModifierState('CapsLock'); $('lgHint').textContent= /[\u0E00-\u0E7F]/.test(v)? 'รหัสผ่านมีตัวอักษรไทย — ตรวจว่าแป้นพิมพ์เป็นภาษาอังกฤษ' : caps? 'Caps Lock เปิดอยู่' : ''; $('lgHint').classList.toggle('err',!!$('lgHint').textContent); };
  $('lgPass').addEventListener('keyup',hint); $('lgPass').addEventListener('input',hint);
  wireForm($('loginForm'),async e=>{ const u=authFind($('lgUser').value.trim()); const raw=$('lgPass').value; const pw=raw.trim();
    const fail=m=>{ $('lgErr').textContent=m; $('lgErr').hidden=false; $('lgPass').value=''; $('lgPass').focus(); };
    if(!u||u.active===false||(pwHash(u.salt,pw)!==u.hash && pwHash(u.salt,raw)!==u.hash)){ await new Promise(r=>setTimeout(r,600)); return fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
    authUser={id:u.id,user:u.user,role:u.role}; u.lastLogin=nowIso(); persist(); authTouch(); renderAuthBar(); toast('ยินดีต้อนรับ '+u.user);
    if(u.mustChange){ await changeOwnPassword(true); }
    renderPay(); });
}
function pwRule(pw){ if(pw!==pw.trim()) return 'รหัสผ่านต้องไม่ขึ้นต้นหรือลงท้ายด้วยช่องว่าง'; if(/[\u0E00-\u0E7F]/.test(pw)) return 'รหัสผ่านใช้ตัวอักษรภาษาอังกฤษ ตัวเลข และสัญลักษณ์เท่านั้น'; if(pw.length<8) return 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร'; if(!/[A-Za-z]/.test(pw)||!/\d/.test(pw)) return 'รหัสผ่านต้องมีทั้งตัวอักษรและตัวเลข'; return ''; }
async function changeOwnPassword(forced){
  const u=DB.auth.users.find(x=>x.id===authUser.id); if(!u) return;
  const pr=modal(forced?'ตั้งรหัสผ่านใหม่ก่อนใช้งาน':'เปลี่ยนรหัสผ่าน','<p class="small muted">'+(forced?'บัญชีนี้ยังใช้รหัสผ่านเริ่มต้น ควรเปลี่ยนเป็นรหัสของคุณเอง ':'')+'อย่างน้อย 8 ตัว มีทั้งตัวอักษรและตัวเลข</p><div class="form"><label class="f">รหัสผ่านปัจจุบัน<input id="cpOld" type="password" autocomplete="current-password"></label><label class="f">รหัสผ่านใหม่<input id="cpNew" type="password" autocomplete="new-password"></label><label class="f">ยืนยันรหัสผ่านใหม่<input id="cpNew2" type="password" autocomplete="new-password"></label></div><div class="formerr" id="cpErr" hidden></div>',[{label:forced?'ไว้ทีหลัง':'ยกเลิก',value:false},{label:'บันทึกรหัสผ่าน',value:true,cls:'primary'}]);
  const btn=$('mBtns').querySelector('button:last-child'); let ok=false;
  btn.addEventListener('click',ev=>{ const o=$('cpOld').value, n=$('cpNew').value, n2=$('cpNew2').value; let m='';
    if(pwHash(u.salt,o)!==u.hash && pwHash(u.salt,o.trim())!==u.hash) m='รหัสผ่านปัจจุบันไม่ถูกต้อง'; else if(n!==n2) m='รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน'; else m=pwRule(n)||(n===o?'รหัสผ่านใหม่ต้องไม่ซ้ำรหัสเดิม':'');
    if(m){ ev.stopImmediatePropagation(); $('cpErr').textContent=m; $('cpErr').hidden=false; return; } Object.assign(u,mkCred(n)); u.mustChange=false; u.pwChangedAt=nowIso(); ok=true; },{capture:true});
  await pr; if(ok){ persist(); toast('เปลี่ยนรหัสผ่านแล้ว'); if(pyui.tab==='users') renderUsers(); }
}
function renderUsers(){
  const me=authUser, god=me.role==='god';
  let h='<div class="row between"><div><h3>ผู้ใช้งานส่วนค่าแรง</h3><p class="muted small">'+(god?'God Admin เพิ่ม/แก้ไข Admin ได้ (God Admin มีได้คนเดียว) · Admin เข้าดู สรุปค่าแรง, Doctor Fee, พนักงาน และตั้งค่าค่าแรงได้':'เปลี่ยนรหัสผ่านของตัวเองได้ การเพิ่มหรือแก้ไขผู้ใช้ทำได้เฉพาะ God Admin')+'</p></div><div class="row"><button class="btn" type="button" id="usMyPw">เปลี่ยนรหัสผ่านของฉัน</button>'+(god?'<button class="btn primary" type="button" id="usNew">+ เพิ่ม Admin</button>':'')+'</div></div>';
  if(god){ h+='<div class="tablebox"><table><thead><tr><th>ชื่อผู้ใช้</th><th>ระดับ</th><th>สถานะ</th><th>เข้าใช้ล่าสุด</th><th>สร้างเมื่อ</th><th></th></tr></thead><tbody>'+
    DB.auth.users.map(u=>'<tr><td class="mono"><b>'+esc(u.user)+'</b>'+(u.id===me.id?' <span class="muted small">(คุณ)</span>':'')+(u.mustChange?' <span class="tag edit">รหัสเริ่มต้น</span>':'')+'</td><td><span class="pill '+(u.role==='god'?'cocd':'socd')+'">'+AUTH_ROLE[u.role]+'</span></td><td>'+(u.active===false?'<span class="err small">ปิดใช้งาน</span>':'ใช้งาน')+'</td><td class="mono small">'+(u.lastLogin?fmtDT(u.lastLogin):'-')+'</td><td class="mono small">'+fmtDT(u.createdAt)+'</td><td style="white-space:nowrap">'+(u.role==='god'?(u.id===me.id?'<button class="link small" type="button" data-uname="'+u.id+'">เปลี่ยนชื่อผู้ใช้</button>':''):'<button class="link small" type="button" data-ureset="'+u.id+'">ตั้งรหัสใหม่</button> · <button class="link small" type="button" data-utoggle="'+u.id+'">'+(u.active===false?'เปิดใช้งาน':'ปิดใช้งาน')+'</button> · <button class="link small" type="button" data-udel="'+u.id+'">ลบ</button>')+'</td></tr>').join('')+'</tbody></table></div>'; }
  $('pay-users').innerHTML=h;
  $('usMyPw').onclick=()=>changeOwnPassword(false);
  if(!god) return;
  $('usNew').onclick=()=>userForm(null);
  $('pay-users').querySelectorAll('[data-ureset]').forEach(b=>b.onclick=()=>userForm(b.dataset.ureset));
  $('pay-users').querySelectorAll('[data-uname]').forEach(b=>b.onclick=()=>userForm(b.dataset.uname,true));
  $('pay-users').querySelectorAll('[data-utoggle]').forEach(b=>b.onclick=()=>{ const u=DB.auth.users.find(x=>x.id===b.dataset.utoggle); u.active=u.active===false; persist(); renderUsers(); toast(u.active?'เปิดใช้งานแล้ว':'ปิดใช้งานแล้ว'); });
  $('pay-users').querySelectorAll('[data-udel]').forEach(b=>b.onclick=async()=>{ const u=DB.auth.users.find(x=>x.id===b.dataset.udel); if(!(await confirmBox('ลบผู้ใช้','<p>ลบ Admin <b>'+esc(u.user)+'</b></p>','ลบ','danger'))) return; DB.auth.users=DB.auth.users.filter(x=>x.id!==u.id); persist(); renderUsers(); toast('ลบผู้ใช้แล้ว'); });
}
async function userForm(id,nameOnly){
  const u=id? DB.auth.users.find(x=>x.id===id) : null;
  const html='<div class="form">'+(u&&!nameOnly?'<p class="wide">ตั้งรหัสผ่านใหม่ให้ <b class="mono">'+esc(u.user)+'</b></p>':'<label class="f">ชื่อผู้ใช้<input id="ufUser" value="'+esc(u?u.user:'')+'" autocomplete="off" autocapitalize="off"></label>')+
    (nameOnly?'':'<label class="f">รหัสผ่าน<input id="ufPw" type="password" autocomplete="new-password"></label><label class="f">ยืนยันรหัสผ่าน<input id="ufPw2" type="password" autocomplete="new-password"></label><label class="f chk wide"><input type="checkbox" id="ufMust"'+(u?' checked':' checked')+'> ให้ผู้ใช้เปลี่ยนรหัสผ่านเองเมื่อเข้าระบบครั้งแรก</label>')+'</div><div class="formerr" id="ufErr" hidden></div>';
  const pr=modal(nameOnly?'เปลี่ยนชื่อผู้ใช้':u?'ตั้งรหัสผ่านใหม่':'เพิ่ม Admin',html,[{label:'ยกเลิก',value:false},{label:'บันทึก',value:true,cls:'primary'}]);
  let out=null;
  $('mBtns').querySelector('button:last-child').addEventListener('click',ev=>{ let m='';
    const name=$('ufUser')? $('ufUser').value.trim() : u.user;
    if(!/^[A-Za-z0-9._-]{3,30}$/.test(name)) m='ชื่อผู้ใช้ 3–30 ตัว ใช้ได้เฉพาะ a-z, 0-9, จุด, ขีด';
    else { const o=authFind(name); if(o && o.id!==(u&&u.id)) m='ชื่อผู้ใช้นี้มีแล้ว'; }
    if(!m && !nameOnly){ const a=$('ufPw').value, b=$('ufPw2').value; m= a!==b? 'รหัสผ่านทั้งสองช่องไม่ตรงกัน' : pwRule(a); }
    if(m){ ev.stopImmediatePropagation(); $('ufErr').textContent=m; $('ufErr').hidden=false; return; }
    out={name, pw:nameOnly?null:$('ufPw').value, must:nameOnly?null:$('ufMust').checked}; },{capture:true});
  await pr; if(!out) return;
  if(u){ u.user=out.name; if(out.pw){ Object.assign(u,mkCred(out.pw)); u.mustChange=out.must; } if(u.id===authUser.id) authUser.user=u.user; }
  else DB.auth.users.push({id:uid(), user:out.name, role:'admin', active:true, ...mkCred(out.pw), mustChange:out.must, createdAt:nowIso(), createdBy:authUser.user});
  persist(); renderAuthBar(); renderUsers(); toast(nameOnly?'เปลี่ยนชื่อผู้ใช้แล้ว':u?'ตั้งรหัสผ่านใหม่แล้ว':'เพิ่ม Admin '+out.name+' แล้ว');
}

/* ---------- UI shell ---------- */
const pyui={tab:'roster', date:null, month:null, staffEdit:null, staffDirty:false};
function renderPay(){
  normalizePay();
  document.querySelectorAll('#paySub button').forEach(b=>{ if(b.dataset.ptab===pyui.tab) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current'); });
  normalizeAuth(); renderAuthBar();
  const locked=PROTECTED_TABS.includes(pyui.tab) && !authOk();
  ['roster','sum','df','staff','set','users'].forEach(t=>$('pay-'+t).hidden= locked || t!==pyui.tab);
  $('pay-lock').hidden=!locked;
  document.querySelectorAll('#paySub button').forEach(b=>{ if(b.dataset.ptab===pyui.tab) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current'); });
  if(locked){ renderLogin(); return; }
  if(PROTECTED_TABS.includes(pyui.tab)) authTouch();
  if(pyui.tab==='users') renderUsers();
  if(pyui.tab==='df') renderDF();
  if(pyui.tab==='roster') renderRoster();
  if(pyui.tab==='sum') renderPaySum();
  if(pyui.tab==='staff') renderStaff();
  if(pyui.tab==='set') renderPaySet();
}

/* ---------- roster ---------- */
function activeStaff(role){ return PY().staff.filter(s=>s.active!==false && (!role||s.role===role)).sort((a,b)=>staffName(a)<staffName(b)?-1:1); }
function renderRoster(){
  if(!pyui.date) pyui.date=todayYmd();
  const d=pyui.date; setDate('pyDate',d);
  const hol=holidayOf(d);
  $('pyDayLabel').innerHTML='วัน'+TH_DAYS[weekday(d)]+' '+fmtDate(d)+(hol?' <span class="tag drop">วันหยุด: '+esc(hol.name||'นักขัตฤกษ์')+'</span>':'');
  const S=PY().settings; const nurses=activeStaff('nurse'), aides=activeStaff('aide');
  if(!PY().staff.length){ $('pyRounds').innerHTML='<div class="empty">ยังไม่มีพนักงาน เพิ่มพนักงานที่แท็บ “พนักงาน” ก่อน แล้วกลับมาลงเวร</div>'; $('pyLeave').innerHTML=''; return; }
  const D=rosterDay(d)||{rounds:{},leave:{}};
  let h='';
  for(const r of [1,2,3,4]){
    const rr=(D.rounds||{})[r]||{nurses:[],aides:[],pOverride:''}; const auto=sessionCount(d,r); const pts=patientsIn(d,r);
    const nN=(rr.nurses||[]).length, nA=(rr.aides||[]).length;
    const chips=(list,role,sel)=> list.length? list.map(s=>{ const on=sel.includes(s.id); const lv=levelById(s.levelId); return '<button type="button" class="chip pychip'+(on?' on':'')+'" aria-pressed="'+on+'" data-r="'+r+'" data-role="'+role+'" data-id="'+s.id+'" title="'+esc((lv?lv.name+' · ':'')+PAY_TYPES[s.empType]+' · '+GUAR[guaranteeOf(s)])+'">'+esc(staffName(s))+(s.empType==='FT'?' <span class="ft">ประจำ</span>':(PY().staff.some(o=>o.id!==s.id&&o.active!==false&&staffName(o)===staffName(s))?' <span class="ft">PT</span>':''))+'</button>'; }).join('') : '<span class="muted small">ยังไม่มี'+PAY_ROLES[role==='nurses'?'nurse':'aide']+'</span>';
    const prev=(ids)=>ids.map(id=>{ const st=staffById(id); if(!st) return ''; const share=nN||nA? pts/ids.length : 0; const g=guaranteeOf(st); const cred=((g==='round'||g==='both')&&(pts>0||S.guaranteeEmptyRound))?Math.max(share,S.ratio):share; return '<span class="pv">'+esc(staffName(st))+' <b>'+fmtN(cred)+'</b>'+(cred>share?' <span class="muted">(หาร '+fmtN(share)+')</span>':'')+'</span>'; }).join('');
    h+='<div class="rcard'+(nN||nA?'':' empty-r')+'"><div class="rhead"><h3>รอบ '+r+'</h3><span class="muted small">คนไข้จากบันทึกการฟอก <b>'+auto+'</b> คน</span>'+
      '<label class="small muted">ใช้จำนวน <input class="num mono pyov" type="number" min="0" step="1" data-r="'+r+'" value="'+esc(rr.pOverride??'')+'" placeholder="'+auto+'" aria-label="จำนวนคนไข้รอบ '+r+' (เว้นว่าง = ตามบันทึก)"></label>'+
      (nN||nA?'<span class="ratio">พยาบาล '+nN+' : ผู้ช่วย '+nA+' : คนไข้ '+pts+'</span>':'')+'</div>'+
      '<div class="rrow"><span class="rl">พยาบาล</span><div class="chips">'+chips(nurses,'nurses',rr.nurses||[])+'</div></div>'+
      '<div class="rrow"><span class="rl">ผู้ช่วย</span><div class="chips">'+chips(aides,'aides',rr.aides||[])+'</div></div>'+
      ((nN||nA)?'<div class="rprev"><span class="muted small">เคสที่ได้รอบนี้:</span> '+prev(rr.nurses||[])+prev(rr.aides||[])+'</div>':'')+'</div>';
  }
  $('pyRounds').innerHTML=h;
  $('pyRounds').querySelectorAll('.pychip').forEach(b=>b.onclick=()=>{ const rr=rosterRound(d,+b.dataset.r,true); const arr=rr[b.dataset.role]; const i=arr.indexOf(b.dataset.id); if(i>=0) arr.splice(i,1); else arr.push(b.dataset.id); payTouch(); renderRoster(); });
  $('pyRounds').querySelectorAll('.pyov').forEach(el=>el.addEventListener('change',()=>{ const rr=rosterRound(d,+el.dataset.r,true); rr.pOverride=el.value===''?'':Math.max(0,+el.value); payTouch(); renderRoster(); }));
  // leave for full-time
  const fts=PY().staff.filter(s=>s.active!==false && s.empType==='FT');
  const onDuty=new Set(Object.values(D.rounds||{}).flatMap(x=>(x.nurses||[]).concat(x.aides||[])));
  $('pyLeave').innerHTML= fts.length? '<h3>การลา / ปฏิบัติงานอื่น (พนักงานประจำ)</h3><div class="leavegrid">'+fts.map(s=>{ const c=(D.leave||{})[s.id]||''; return '<label class="lv'+(c?' on':'')+'"><span>'+esc(staffName(s))+'</span><select class="sel" data-lv="'+s.id+'"><option value="">— มาทำงาน/ไม่ลา —</option>'+S.leave.map(l=>'<option value="'+esc(l.code)+'"'+(c===l.code?' selected':'')+'>'+esc(l.code)+' · '+esc(l.name)+' ('+fmtN(l.cases)+' เคส)</option>').join('')+'</select>'+(c&&onDuty.has(s.id)?'<span class="err small">ลงเวรด้วย</span>':'')+'</label>'; }).join('')+'</div>' : '';
  $('pyLeave').querySelectorAll('[data-lv]').forEach(el=>el.addEventListener('change',()=>{ const D2=rosterDay(d,true); D2.leave=D2.leave||{}; if(el.value) D2.leave[el.dataset.lv]=el.value; else delete D2.leave[el.dataset.lv]; payTouch(); renderRoster(); }));
}
function payTouch(){ persist(); $('pySaved').textContent='บันทึกอัตโนมัติ · '+fmtDT(nowIso()); }
async function copyRoster(){
  const dates=Object.keys(PY().roster).filter(x=>x!==pyui.date && Object.values(PY().roster[x].rounds||{}).some(r=>(r.nurses||[]).length||(r.aides||[]).length)).sort().reverse().slice(0,60);
  if(!dates.length){ toast('ยังไม่มีวันที่ลงเวรไว้ให้คัดลอก'); return; }
  const same=dates.find(x=>weekday(x)===weekday(pyui.date));
  const ok=await confirmBox('คัดลอกเวรจากวันอื่น','<p>คัดลอกรายชื่อพยาบาลและผู้ช่วยทุกรอบมาที่วันที่ '+fmtDate(pyui.date)+' (ไม่คัดลอกการลาและจำนวนคนไข้ที่แก้เอง) เวรที่ลงไว้ในวันนี้จะถูกแทนที่</p><label class="f">วันต้นทาง<select class="sel" id="pyCpSrc">'+dates.map(x=>'<option value="'+x+'"'+(x===same?' selected':'')+'>วัน'+TH_DAYS[weekday(x)]+' '+fmtDate(x)+'</option>').join('')+'</select></label>','คัดลอก');
  if(!ok) return; const src=document.getElementById('pyCpSrc').value;
  const D=rosterDay(pyui.date,true); const S=PY().roster[src];
  D.rounds={}; for(const [r,x] of Object.entries(S.rounds||{})) D.rounds[r]={nurses:[...(x.nurses||[])],aides:[...(x.aides||[])],pOverride:''};
  payTouch(); renderRoster(); toast('คัดลอกเวรจาก '+fmtDate(src)+' แล้ว');
}

/* ---------- monthly summary ---------- */
function payMonths(){ const s=new Set(Object.keys(PY().roster).map(d=>d.slice(0,7))); DB.sessions.forEach(x=>s.add(x.date.slice(0,7))); s.add(todayYmd().slice(0,7)); Object.keys(PY().results).forEach(m=>s.add(m)); return [...s].sort().reverse(); }
function renderPaySum(){
  const ms=payMonths(); if(!pyui.month) pyui.month=ms[0];
  $('pyMonth').innerHTML=ms.map(m=>'<option value="'+m+'"'+(m===pyui.month?' selected':'')+'>'+monthLabel(m)+'</option>').join('');
  const m=pyui.month, res=PY().results[m];
  if(!res){ $('pyStatus').innerHTML='<span class="savestate unsaved">ยังไม่ได้ประมวลผลเดือนนี้</span>'; $('pySumBody').innerHTML='<div class="empty">กด “ประมวลผล” เพื่อคำนวณค่าแรงของ '+monthLabel(m)+' จากตารางเวรและจำนวนคนไข้ที่บันทึกไว้</div>'; $('pyMatrix').innerHTML=''; ['pyPdfAll','pyPdfSlips','pyXlsx'].forEach(id=>$(id).disabled=true); return; }
  const stale=payRowsHash(computeMonth(m))!==res.hash;
  $('pyStatus').innerHTML='<span class="savestate '+(stale?'unsaved':'saved')+'">'+(stale?'ข้อมูลเปลี่ยนหลังประมวลผล กดประมวลผลใหม่':'ประมวลผลแล้ว')+' · '+fmtDT(res.processedAt)+'</span>';
  ['pyPdfAll','pyPdfSlips','pyXlsx'].forEach(id=>$(id).disabled=false);
  const rows=res.rows.map(r=>withAdj(m,r));
  const T=k=>r2(rows.reduce((a,r)=>a+(+r[k]||0),0));
  const warn=rows.flatMap(r=>r.warn.map(w=>staffName(staffById(r.staffId))+' · '+w));
  let h=(warn.length?'<div class="cover gap"><h3>ข้อควรตรวจ ('+warn.length+')</h3>'+warn.slice(0,12).map(w=>'<div class="ln small">'+esc(w)+'</div>').join('')+'</div>':'')+
   '<div class="paybar">'+(()=>{ const pd=rows.filter(r=>paidOf(m,r.staffId).status==='paid'); const amt=r2(pd.reduce((a,r)=>a+r.net,0)); return '<span>ชำระแล้ว <b>'+pd.length+'/'+rows.length+'</b> คน</span><span>จ่ายแล้ว <b>'+fmtB(amt)+'</b> บาท</span><span>รอดำเนินการ <b>'+fmtB(r2(T('net')-amt))+'</b> บาท</span>'+(pd.length<rows.length?'<button class="btn" type="button" id="pyPayAll">บันทึกชำระแล้วทั้งหมดที่เหลือ ('+(rows.length-pd.length)+')</button>':''); })()+'</div>'+
   '<div class="tablebox"><table class="paytbl"><thead><tr><th>พนักงาน</th><th>สถานะการจ่าย</th><th class="num">วัน<br>ทำงาน</th><th class="num">เคส<br>ฟอกจริง</th><th class="num">เคส<br>การันตี</th><th class="num">เคส<br>วันหยุด</th><th class="num">เคส<br>ลา</th><th class="num">รวม<br>เคส</th><th class="num">โควตา<br>เงินเดือน</th><th class="num">เคส<br>คิดเงิน</th><th class="num">บาท/<br>เคส</th><th class="num">เงินเดือน<br>+วิชาชีพ</th><th class="num">ค่าเคส</th><th class="num">รายได้รวม</th><th class="num">หัก</th><th class="num">ปรับเพิ่ม/ลด</th><th class="num">สุทธิ</th><th></th></tr></thead><tbody>'+
   rows.map(r=>'<tr><td><b>'+esc(staffName(staffById(r.staffId))||r.name)+'</b><div class="muted small">'+(r.empType==='FT'?'ประจำ':'พาร์ทไทม์')+' · '+esc(r.level)+' · '+GUAR[r.guarantee]+'</div></td><td>'+(()=>{ const pd=paidOf(m,r.staffId); const chg=pd.status==='paid'&&pd.net!=null&&r2(pd.net)!==r.net; return '<select class="paysel '+pd.status+'" data-pay="'+r.staffId+'" aria-label="สถานะการจ่าย">'+Object.entries(PAID).map(([k,v])=>'<option value="'+k+'"'+(k===pd.status?' selected':'')+'>'+v+'</option>').join('')+'</select>'+(pd.status==='paid'?'<div class="paidmeta">'+fmtDate(pd.paidDate)+(pd.note?' · '+esc(pd.note):'')+'</div>':'')+(chg?'<div class="err small">ยอดเปลี่ยนจากที่จ่าย '+fmtB(pd.net)+'</div>':''); })()+'</td><td class="num">'+r.workDays+'</td><td class="num">'+fmtN(r.actual)+'</td><td class="num">'+fmtN(r.guar)+'</td><td class="num">'+fmtN(r.hol)+'</td><td class="num">'+fmtN(r.leave)+'</td><td class="num"><b>'+fmtN(r.total)+'</b></td><td class="num">'+(r.empType==='FT'?fmtN(r.quota)+(r.deficit?'<div class="err small">ขาด '+fmtN(r.deficit)+'</div>':''):'-')+'</td><td class="num">'+fmtN(r.payCases)+'</td><td class="num">'+fmtB(r.rate)+'</td><td class="num">'+(r.empType==='FT'?fmtB(r.base):'-')+'</td><td class="num">'+fmtB(r.casePay)+'</td><td class="num">'+fmtB(r.gross)+'</td><td class="num" title="'+esc(r.dedName)+'">-'+fmtB(r.ded)+'<div class="muted small">'+(r.empType==='FT'?'ปกส.':'ภาษี 3%')+'</div></td><td class="num">'+(r.adj?(r.adj>0?'+':'')+fmtB(r.adj):'-')+(r.adjNotes.length?'<div class="muted small">'+esc(r.adjNotes.map(a=>a.note).filter(Boolean).join(', '))+'</div>':'')+'</td><td class="num"><b>'+fmtB(r.net)+'</b></td><td style="white-space:nowrap"><button class="link small" type="button" data-adj="'+r.staffId+'">ปรับเงิน</button> · <button class="link small" type="button" data-slip="'+r.staffId+'">PDF</button></td></tr>').join('')+
   '</tbody><tfoot><tr><td colspan="3">รวม '+rows.length+' คน</td><td class="num">'+fmtN(T('actual'))+'</td><td class="num">'+fmtN(T('guar'))+'</td><td class="num">'+fmtN(T('hol'))+'</td><td class="num">'+fmtN(T('leave'))+'</td><td class="num">'+fmtN(T('total'))+'</td><td></td><td class="num">'+fmtN(T('payCases'))+'</td><td></td><td class="num">'+fmtB(T('base'))+'</td><td class="num">'+fmtB(T('casePay'))+'</td><td class="num">'+fmtB(T('gross'))+'</td><td class="num">-'+fmtB(T('ded'))+'</td><td class="num">'+fmtB(T('adj'))+'</td><td class="num"><b>'+fmtB(T('net'))+'</b></td><td></td></tr></tfoot></table></div>';
  $('pySumBody').innerHTML=h;
  $('pySumBody').querySelectorAll('[data-adj]').forEach(b=>b.onclick=()=>editAdj(m,b.dataset.adj));
  $('pySumBody').querySelectorAll('[data-pay]').forEach(el=>el.onchange=async()=>{ const r=rows.find(x=>x.staffId===el.dataset.pay);
    if(el.value==='paid'){ if(!(await askPaid(m,[r]))){ renderPaySum(); return; } toast('บันทึกชำระแล้ว: '+(staffName(staffById(r.staffId))||r.name)); }
    else { if(!(await confirmBox('เปลี่ยนเป็นรอดำเนินการ','<p>ยกเลิกสถานะชำระแล้วของ '+esc(staffName(staffById(r.staffId))||r.name)+' (วันที่จ่ายและหมายเหตุจะถูกลบ)</p>','ยืนยัน'))){ renderPaySum(); return; } setPaid(m,r.staffId,null); persist(); }
    renderPaySum(); });
  if($('pyPayAll')) $('pyPayAll').onclick=async()=>{ const rest=rows.filter(r=>paidOf(m,r.staffId).status!=='paid'); if(await askPaid(m,rest)){ renderPaySum(); toast('บันทึกชำระแล้ว '+rest.length+' คน'); } };
  $('pySumBody').querySelectorAll('[data-slip]').forEach(b=>b.onclick=()=>payPdf('slip',b.dataset.slip));
  renderPayMatrix(m,rows);
}
function renderPayMatrix(m,rows){
  const days=daysOfMonth(m);
  let h='<div class="tablebox histtable"><table class="matrix"><thead><tr><th>พนักงาน</th>'+days.map(d=>'<th class="num'+(holidayOf(d)?' hol':'')+'" title="'+esc(holidayOf(d)?.name||'')+'">'+(+d.slice(8))+'<div class="dw">'+TH_DAYS[weekday(d)].slice(0,2)+'</div></th>').join('')+'<th class="num">รวม</th></tr></thead><tbody>';
  for(const r of rows){ const by=Object.fromEntries(r.days.map(x=>[x.date,x]));
    h+='<tr><td style="white-space:nowrap">'+esc(staffName(staffById(r.staffId))||r.name)+'</td>'+days.map(d=>{ const x=by[d]; if(!x) return '<td class="'+(holidayOf(d)?'hol':'')+'"></td>'; const t=x.leave&&!x.rounds.length? '<span class="lvc">'+esc(x.leave.code)+'</span>' : fmtN(x.total);
      return '<td class="num'+(holidayOf(d)?' hol':'')+(x.guarAdd>0?' g':'')+'" title="'+esc(x.rounds.map(q=>'รอบ '+q.r+': '+q.pts+' คน/'+q.team+' คน = '+fmtN(q.share)+(q.credited>q.share?' → การันตี '+fmtN(q.credited):'')).join('\n')+(x.guarAdd>0&&!x.rounds.some(q=>q.credited>q.share)?'\nการันตีวัน → '+fmtN(x.credited):'')+(x.holAdd?'\nวันหยุด +'+fmtN(x.holAdd):'')+(x.leave?'\n'+x.leave.code+' +'+fmtN(x.leave.cases):''))+'">'+t+'</td>'; }).join('')+'<td class="num"><b>'+fmtN(r.total)+'</b></td></tr>'; }
  h+='</tbody></table></div><p class="muted small">ตัวเลขคือเคสที่ได้ในแต่ละวัน (รวมการันตี วันหยุด และการลา) ช่องสีเขียวคือวันที่ได้เคสเพิ่มจากการการันตี ช่องสีเหลืองคือวันหยุดนักขัตฤกษ์ ชี้ที่ตัวเลขเพื่อดูรายละเอียดแต่ละรอบ</p>';
  $('pyMatrix').innerHTML=h;
}
async function processPay(){
  const m=pyui.month; const nPaid=Object.keys(PY().paid[m]||{}).length;
  if(nPaid && !(await confirmBox('มีรายการที่ชำระแล้ว','<p>เดือนนี้บันทึกชำระแล้ว <b>'+nPaid+'</b> คน ถ้าประมวลผลใหม่ สถานะการจ่ายยังคงอยู่ แต่ยอดอาจเปลี่ยน ระบบจะแสดงเตือนในรายการที่ยอดไม่ตรงกับที่จ่ายไป</p>','ประมวลผลใหม่'))) return;
  const rows=computeMonth(m);
  if(!rows.length){ toast('ยังไม่มีพนักงานหรือตารางเวรในเดือนนี้'); }
  PY().results[m]={processedAt:nowIso(), rows, hash:payRowsHash(rows), settings:JSON.parse(JSON.stringify(PY().settings))};
  persist(); renderPaySum(); toast('ประมวลผลค่าแรง '+monthLabel(m)+' แล้ว '+rows.length+' คน');
}
async function editAdj(m,id){
  if(paidOf(m,id).status==='paid' && !(await confirmBox('รายการนี้ชำระแล้ว','<p>'+esc(staffName(staffById(id)))+' บันทึกชำระแล้ว การปรับเงินจะทำให้ยอดสุทธิไม่ตรงกับที่จ่าย</p>','ปรับต่อ'))) return;
  const cur=adjOf(m,id).map(a=>({...a}));
  const rowHtml=(a,i)=>'<div class="row adjrow" data-i="'+i+'"><input class="num mono adjA" type="number" step="0.01" value="'+esc(a.amount??'')+'" placeholder="+/- บาท" aria-label="จำนวนเงิน"><input class="search adjN" style="flex:1;min-width:160px" value="'+esc(a.note||'')+'" placeholder="หมายเหตุ เช่น ค่าเวรพิเศษ / หักเบิกล่วงหน้า" aria-label="หมายเหตุ"><button type="button" class="link small adjDel">ลบ</button></div>';
  const html='<p class="muted small">ใส่จำนวนเงินเป็นบวกเพื่อเพิ่ม และติดลบเพื่อหัก รายการปรับจะคิดหลังหักประกันสังคม/ภาษี</p><div id="adjList">'+(cur.length?cur:[{amount:'',note:''}]).map(rowHtml).join('')+'</div><button type="button" class="btn" id="adjAdd" style="margin-top:8px">+ เพิ่มรายการ</button>';
  const p=modal('ปรับเพิ่ม/ลดเงิน · '+staffName(staffById(id))+' · '+monthLabel(m),html,[{label:'ยกเลิก',value:false},{label:'บันทึก',value:true,cls:'primary'}]);
  const wire=()=>document.querySelectorAll('#adjList .adjDel').forEach(b=>b.onclick=()=>{ b.closest('.adjrow').remove(); });
  wire(); document.getElementById('adjAdd').onclick=()=>{ document.getElementById('adjList').insertAdjacentHTML('beforeend',rowHtml({amount:'',note:''},Date.now())); wire(); };
  const ok=await p; if(!ok) return;
  const list=[...document.querySelectorAll('#adjList .adjrow')].map(r=>({amount:r.querySelector('.adjA').value===''?'':+r.querySelector('.adjA').value, note:r.querySelector('.adjN').value.trim()})).filter(a=>a.amount!==''&&a.amount!==0);
  if(list.some(a=>!a.note)){ toast('ใส่หมายเหตุของการปรับทุกรายการ'); return editAdj(m,id); }
  PY().adj[m]=PY().adj[m]||{}; if(list.length) PY().adj[m][id]=list; else delete PY().adj[m][id];
  persist(); renderPaySum(); toast('บันทึกการปรับเงินแล้ว');
}
function exportPayXlsx(){
  const m=pyui.month, res=PY().results[m]; if(!res) return; const rows=res.rows.map(r=>withAdj(m,r));
  const wb=XLSX.utils.book_new();
  const head=['ชื่อ-สกุล','ตำแหน่ง','ประเภท','ระดับ','การันตี','วันทำงาน','เคสฟอกจริง','เคสการันตี','เคสวันหยุด','เคสลา','รวมเคส','โควตาเงินเดือน','เคสคิดเงิน','บาท/เคส','เงินเดือน','ค่าวิชาชีพ','ค่าเคส','รายได้รวม','รายการหัก','จำนวนหัก','ปรับเพิ่ม/ลด','หมายเหตุการปรับ','สุทธิ','วิธีจ่าย','ธนาคาร','เลขที่บัญชี/พร้อมเพย์','ชื่อบัญชี','สถานะการจ่าย','วันที่จ่าย','หมายเหตุการจ่าย'];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([head].concat(rows.map(r=>[staffName(staffById(r.staffId))||r.name,PAY_ROLES[r.role],r.empType==='FT'?'ประจำ':'พาร์ทไทม์',r.level,GUAR[r.guarantee],r.workDays,r.actual,r.guar,r.hol,r.leave,r.total,r.empType==='FT'?r.quota:'',r.payCases,r.rate,r.empType==='FT'?r.salary:'',r.empType==='FT'?r.allowance:'',r.casePay,r.gross,r.dedName,r.ded,r.adj,r.adjNotes.map(a=>a.note+' ('+a.amount+')').join(', '),r.net,...(()=>{ const st=staffById(r.staffId)||{}; const pd=paidOf(m,r.staffId); return [PAY_METHOD[st.payMethod||'transfer'],st.bank||'',st.accNo||'',st.accName||(st.payMethod==='cash'?'':staffName(st)),PAID[pd.status],pd.paidDate?toCellDate(pd.paidDate):'',pd.note||'']; })()]))),'สรุปค่าแรง');
  const det=[['ชื่อ-สกุล','วันที่','รอบ','คนไข้','จำนวนในทีม','เคสหาร','เคสหลังการันตีรอบ','เคสทั้งวัน','วันหยุด','ลา','รวมวันนั้น']];
  rows.forEach(r=>r.days.forEach(x=>{ const nm=staffName(staffById(r.staffId))||r.name; if(!x.rounds.length) det.push([nm,toCellDate(x.date),'','','','','',x.credited,x.holAdd||'',x.leave?x.leave.code+' +'+x.leave.cases:'',x.total]); x.rounds.forEach((q,i)=>det.push([nm,toCellDate(x.date),q.r,q.pts,q.team,q.share,q.credited,i===0?x.credited:'',i===0?(x.holAdd||''):'',i===0&&x.leave?x.leave.code+' +'+x.leave.cases:'',i===0?x.total:''])); }));
  XLSX.utils.book_append_sheet(wb,sheetOf(det),'รายละเอียดรายวัน');
  saveWorkbook(wb,'ค่าแรง_'+monthLabel(m).replace(' ','_')+'.xlsx');
}

/* ---------- staff ---------- */
const SF=['cid','prefix','name','phone','email','ecName','ecRel','ecPhone','note','salary','allowance','quota','ssoPct','bank','accNo','accName','bankBranch'];
const PAY_METHOD={transfer:'โอนเข้าบัญชี',promptpay:'พร้อมเพย์',cash:'เงินสด'};
function maskAcc(a){ a=String(a||'').replace(/\D/g,''); return a.length>4? 'x'.repeat(a.length-4)+a.slice(-4) : a; }
function bankUi(){ const m=$('st_payMethod').value; document.querySelectorAll('#stBankBox [data-bank]').forEach((el,i)=>el.hidden= m==='cash' || (m==='promptpay'&&(i===0||i===3))); $('st_accLbl').textContent= m==='promptpay'? 'เบอร์มือถือ/เลขบัตรพร้อมเพย์' : 'เลขที่บัญชี'; }
function renderStaff(){
  const q=($('stSearch').value||'').trim().toLowerCase();
  const list=PY().staff.filter(s=>!q||staffName(s).toLowerCase().includes(q)||String(s.cid||'').includes(q.replace(/\D/g,'')||'@')).sort((a,b)=>(a.active===false)-(b.active===false)||(a.role===b.role?(staffName(a)<staffName(b)?-1:1):(a.role==='nurse'?-1:1)));
  $('stCount').textContent='('+PY().staff.filter(s=>s.active!==false).length+' คนที่ใช้งาน)';
  $('stBody').innerHTML= list.length? list.map(s=>{ const lv=levelById(s.levelId); return '<tr class="click'+(pyui.staffEdit===s.id?' sel':'')+'" data-id="'+s.id+'" tabindex="0"><td>'+esc(staffName(s))+(s.active===false?' <span class="muted small">(ปิด)</span>':'')+'</td><td>'+PAY_ROLES[s.role]+'</td><td class="small">'+esc(lv?lv.name:'-')+'</td><td>'+(s.empType==='FT'?'<span class="pill socd">ประจำ</span>':'<span class="pill cash">พาร์ทไทม์</span>')+'</td><td class="num">'+(lv?fmtB(lv.rate):'-')+'</td></tr>'; }).join('') : '<tr><td colspan="5" class="empty">ยังไม่มีพนักงาน กด “+ เพิ่มพนักงาน”</td></tr>';
  $('stBody').querySelectorAll('tr[data-id]').forEach(tr=>{ const go=()=>openStaff(tr.dataset.id); tr.onclick=go; tr.onkeydown=e=>{ if(e.key==='Enter') go(); }; });
  if(!$('st_role').options.length){ $('st_role').innerHTML='<option value="nurse">พยาบาล</option><option value="aide">ผู้ช่วยพยาบาล / ผู้ช่วยเหลือคนไข้</option>'; $('st_type').innerHTML='<option value="PT">พาร์ทไทม์ (หักภาษี ณ ที่จ่าย)</option><option value="FT">ประจำ (เงินเดือน, หักประกันสังคม)</option>'; }
  const gv=$('st_guar').value;
  $('st_guar').innerHTML='<option value="">ตามค่าเริ่มต้นของหน่วย ('+GUAR[PY().settings.defaultGuarantee]+')</option>'+Object.entries(GUAR).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join(''); $('st_guar').value=gv;
}
function fillLevelSel(role,cur){ const has=PY().levels.some(l=>l.role===role); $('st_level').innerHTML='<option value="">'+(has?'— เลือกระดับ —':'ยังไม่มีระดับของ'+PAY_ROLES[role]+' (เพิ่มที่ตั้งค่าค่าแรง)')+'</option>'+PY().levels.filter(l=>l.role===role).map(l=>'<option value="'+l.id+'"'+(l.id===cur?' selected':'')+'>'+esc(l.name)+' · '+fmtB(l.rate)+' บาท/เคส</option>').join(''); }
function stAge(){ const v=readDate('st_dob'); $('st_age').textContent= v===null? 'รูปแบบวันที่ไม่ถูกต้อง' : v? 'อายุ '+ageOf(v)+' ปี' : ''; $('st_age').classList.toggle('err',v===null); }
function staffTypeUi(){ const ft=$('st_type').value==='FT'; $('stFtBox').hidden=!ft; $('stPtNote').hidden=ft; $('stPtNote').textContent='พาร์ทไทม์: คิดค่าเคสทุกเคส และหักภาษี ณ ที่จ่าย '+fmtN(PY().settings.wht)+'% (ตั้งค่าได้ที่แท็บตั้งค่า)'; }
async function openStaff(id,force){
  if(!force && pyui.staffDirty && !(await confirmBox('ยังไม่ได้บันทึก','<p>ข้อมูลพนักงานที่แก้ไขยังไม่ได้บันทึก</p>','ทิ้งการแก้ไข','danger'))) return;
  const s=id? staffById(id) : null; pyui.staffEdit=s?s.id:null; pyui.staffDirty=false;
  SF.forEach(f=>$('st_'+f).value= s? (f==='cid'?fmtCid(s.cid):f==='name'?[s.fname,s.lname].filter(Boolean).join(' '):(s[f]??'')) : (f==='quota'?176:f==='ssoPct'?5:''));
  setDate('st_dob', s&&s.dob? s.dob : ''); stAge(); setDate('st_hire', s&&s.hireDate? s.hireDate : '');
  $('st_role').value=s?s.role:'nurse'; $('st_type').value=s?s.empType:'PT'; $('st_guar').value=s?(s.guarantee||''):''; $('st_active').checked=s? s.active!==false : true;
  $('st_payMethod').value=(s&&s.payMethod)||'transfer'; bankUi(); $('stFtBox').open=!s; $('stBankBox').open=!s;
  fillLevelSel($('st_role').value, s?s.levelId:''); staffTypeUi();
  $('stTitle').textContent= s? 'แก้ไขพนักงาน · '+staffName(s) : 'เพิ่มพนักงานใหม่';
  $('stDelete').hidden=!s; $('stErr').hidden=true; renderStaff();
}
function staffUsed(id){ return Object.values(PY().roster).some(D=>Object.values(D.rounds||{}).some(r=>(r.nurses||[]).includes(id)||(r.aides||[]).includes(id))||(D.leave||{})[id]); }
async function saveStaff(e){
  e.preventDefault(); const v=f=>$('st_'+f).value.trim(); const errs=[];
  if(!v('name')) errs.push('ใส่ชื่อ-สกุล');
  const cid=v('cid').replace(/\D/g,''); if(cid && cid.length!==13) errs.push('เลขบัตรประชาชนต้องมี 13 หลัก');
  if(cid){ const o=PY().staff.find(s=>s.cid===cid&&s.id!==pyui.staffEdit&&s.empType===$('st_type').value); if(o) errs.push('เลขบัตรนี้ซ้ำกับ '+staffName(o)); }
  const dob=readDate('st_dob'); if(dob===null) errs.push('วันเกิดใช้รูปแบบ วว/ดด/ปปปป');
  const hire=readDate('st_hire'); if(hire===null) errs.push('วันเริ่มงานใช้รูปแบบ วว/ดด/ปปปป');
  if(!$('st_level').value) errs.push('เลือกระดับและค่าเคส (ถ้ายังไม่มีตัวเลือก ให้เพิ่มที่ ตั้งค่าค่าแรง > ระดับและค่าเคส)');
  const ft=$('st_type').value==='FT';
  if(ft){ if(!(+v('salary')>=0)||v('salary')==='') errs.push('ใส่เงินเดือน'); if(v('quota')===''||+v('quota')<0) errs.push('ใส่จำนวนเคสที่ถือเป็นเงินเดือน'); if(v('ssoPct')===''||+v('ssoPct')<0||+v('ssoPct')>10) errs.push('อัตราประกันสังคมต้องอยู่ระหว่าง 0–10%'); }
  const email=v('email'); if(email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errs.push('รูปแบบอีเมลไม่ถูกต้อง');
  const pm=$('st_payMethod').value, acc=v('accNo').replace(/[\s-]/g,'');
  if(pm!=='cash' && acc && !/^\d{9,15}$/.test(acc)) { errs.push(pm==='promptpay'?'พร้อมเพย์ต้องเป็นตัวเลข 10 หรือ 13 หลัก':'เลขที่บัญชีต้องเป็นตัวเลข 9–15 หลัก'); $('stBankBox').open=true; }
  if(ft && errs.some(e=>/เงินเดือน|โควตา|เคสที่|ประกันสังคม/.test(e))) $('stFtBox').open=true;
  if(errs.length){ $('stErr').innerHTML=errs.map(esc).join('<br>'); $('stErr').hidden=false; return; }
  if(cid && !cidValid(cid) && !(await confirmBox('เลขบัตรประชาชนอาจไม่ถูกต้อง','<p>เลข '+fmtCid(cid)+' ไม่ผ่านการตรวจหลักสุดท้าย</p>','บันทึกต่อ'))) return;
  const old=pyui.staffEdit? staffById(pyui.staffEdit) : null; const now=nowIso();
  const rec={...(old||{}), id:old?old.id:uid(), cid, prefix:v('prefix'), fname:v('name').replace(/\s+/g,' '), lname:'', dob:dob||'', role:$('st_role').value, levelId:$('st_level').value, empType:$('st_type').value,
    salary: ft? +v('salary')||0 : '', allowance: ft? +v('allowance')||0 : '', quota: ft? +v('quota')||0 : '', ssoPct: ft? +v('ssoPct') : '',
    payMethod:pm, bank: pm==='transfer'? v('bank') : '', accNo: pm==='cash'? '' : acc, accName: pm==='cash'? '' : v('accName'), bankBranch: pm==='transfer'? v('bankBranch') : '', hireDate:hire||'', guarantee:$('st_guar').value, phone:v('phone'), email, ecName:v('ecName'), ecRel:v('ecRel'), ecPhone:v('ecPhone'), note:v('note'), active:$('st_active').checked, createdAt:old?old.createdAt:now, updatedAt:now};
  if(old) Object.assign(old,rec); else PY().staff.push(rec);
  pyui.staffDirty=false; persist(); openStaff(rec.id,true); toast(old?'บันทึกข้อมูลพนักงานแล้ว':'เพิ่มพนักงานแล้ว');
}
async function deleteStaff(){
  const s=staffById(pyui.staffEdit); if(!s) return;
  if(staffUsed(s.id)){ if(!(await confirmBox('ปิดใช้งานพนักงาน','<p>'+esc(staffName(s))+' มีประวัติลงเวรแล้ว จึงลบไม่ได้ จะปิดใช้งานแทน (ไม่แสดงในการลงเวร ประวัติยังอยู่)</p>','ปิดใช้งาน'))) return; s.active=false; }
  else { if(!(await confirmBox('ลบพนักงาน','<p>ลบ '+esc(staffName(s))+'</p>','ลบ','danger'))) return; PY().staff=PY().staff.filter(x=>x.id!==s.id); }
  persist(); openStaff(null,true); toast('บันทึกแล้ว');
}

/* ---------- settings + holidays ---------- */
function renderPaySet(){
  const S=PY().settings;
  $('psRatio').value=S.ratio; $('psDayMin').value=S.dayMin; $('psGuar').innerHTML=Object.entries(GUAR).map(([k,v])=>'<option value="'+k+'"'+(k===S.defaultGuarantee?' selected':'')+'>'+v+'</option>').join('');
  $('psEmpty').checked=!!S.guaranteeEmptyRound; $('psHol').value=S.holidayBonus; $('psSsoCap').value=S.ssoCap; $('psSsoMin').value=S.ssoMin; $('psWht').value=S.wht;
  $('psLevels').innerHTML=PY().levels.map((l,i)=>'<tr><td><input class="small-in" style="width:220px" data-lvk="name" data-i="'+i+'" value="'+esc(l.name)+'" aria-label="ชื่อระดับ"></td><td><select class="sel" data-lvk="role" data-i="'+i+'">'+Object.entries(PAY_ROLES).map(([k,v])=>'<option value="'+k+'"'+(l.role===k?' selected':'')+'>'+v+'</option>').join('')+'</select></td><td><input class="num mono" type="number" min="0" step="0.01" data-lvk="rate" data-i="'+i+'" value="'+esc(l.rate)+'" aria-label="บาทต่อเคส"></td><td class="num">'+PY().staff.filter(s=>s.levelId===l.id).length+'</td><td>'+(PY().staff.some(s=>s.levelId===l.id)?'':'<button class="link small" type="button" data-lvdel="'+i+'">ลบ</button>')+'</td></tr>').join('');
  $('psLevels').querySelectorAll('[data-lvk]').forEach(el=>el.addEventListener('change',()=>{ const l=PY().levels[+el.dataset.i]; const k=el.dataset.lvk; l[k]= k==='rate'? +el.value||0 : el.value; persist(); toast('บันทึกระดับแล้ว'); }));
  $('psLevels').querySelectorAll('[data-lvdel]').forEach(b=>b.onclick=()=>{ PY().levels.splice(+b.dataset.lvdel,1); persist(); renderPaySet(); });
  $('psLeave').innerHTML=S.leave.map((l,i)=>'<tr><td><input class="small-in mono" style="width:60px" data-lk="code" data-i="'+i+'" value="'+esc(l.code)+'" aria-label="รหัส"></td><td><input class="small-in" style="width:240px" data-lk="name" data-i="'+i+'" value="'+esc(l.name)+'" aria-label="ความหมาย"></td><td><input class="num mono" type="number" min="0" step="0.5" data-lk="cases" data-i="'+i+'" value="'+esc(l.cases)+'" aria-label="เคสชดเชยต่อวัน"></td><td><button class="link small" type="button" data-ldel="'+i+'">ลบ</button></td></tr>').join('');
  $('psLeave').querySelectorAll('[data-lk]').forEach(el=>el.addEventListener('change',()=>{ const l=S.leave[+el.dataset.i]; const k=el.dataset.lk; let v=el.value.trim(); if(k==='code'){ v=v.toUpperCase(); if(!v||S.leave.some((x,j)=>j!==+el.dataset.i&&x.code===v)){ toast('รหัสว่างหรือซ้ำ'); el.value=l.code; return; } } l[k]= k==='cases'? +v||0 : v; persist(); toast('บันทึกแล้ว'); }));
  $('psLeave').querySelectorAll('[data-ldel]').forEach(b=>b.onclick=()=>{ S.leave.splice(+b.dataset.ldel,1); persist(); renderPaySet(); });
  renderHolidays();
}
function savePaySet(){
  const S=PY().settings; const n=id=>+$(id).value;
  if(!(n('psRatio')>0)||!(n('psDayMin')>=0)){ toast('ตรวจตัวเลขอีกครั้ง'); return; }
  Object.assign(S,{ratio:n('psRatio'),dayMin:n('psDayMin'),defaultGuarantee:$('psGuar').value,guaranteeEmptyRound:$('psEmpty').checked,holidayBonus:n('psHol'),ssoCap:n('psSsoCap'),ssoMin:n('psSsoMin'),wht:n('psWht')});
  persist(); toast('บันทึกการตั้งค่าค่าแรงแล้ว');
}
function renderHolidays(){
  const y=$('hdYear').value || String(new Date().getFullYear());
  const years=[...new Set(PY().holidays.map(h=>h.date.slice(0,4)).concat([String(new Date().getFullYear()),String(new Date().getFullYear()+1)]))].sort().reverse();
  $('hdYear').innerHTML=years.map(v=>'<option value="'+v+'"'+(v===y?' selected':'')+'>พ.ศ. '+(+v+543)+'</option>').join('');
  const list=PY().holidays.filter(h=>h.date.startsWith(y)).sort((a,b)=>a.date<b.date?-1:1);
  $('hdBody').innerHTML= list.length? list.map(h=>'<tr><td class="mono">'+fmtDate(h.date)+'</td><td class="small">'+TH_DAYS[weekday(h.date)]+'</td><td><input class="small-in" style="width:260px" data-hd="'+h.date+'" value="'+esc(h.name||'')+'" aria-label="ชื่อวันหยุด"></td><td><button class="link small" type="button" data-hddel="'+h.date+'">ลบ</button></td></tr>').join('') : '<tr><td colspan="4" class="empty">ยังไม่มีวันหยุดของปีนี้ เพิ่มทีละวันหรืออัพโหลด Template</td></tr>';
  $('hdBody').querySelectorAll('[data-hd]').forEach(el=>el.addEventListener('change',()=>{ const h=holidayOf(el.dataset.hd); if(h){ h.name=el.value.trim(); persist(); } }));
  $('hdBody').querySelectorAll('[data-hddel]').forEach(b=>b.onclick=()=>{ PY().holidays=PY().holidays.filter(h=>h.date!==b.dataset.hddel); persist(); renderHolidays(); });
}
function addHoliday(){ const d=readDate('hdDate'); const n=$('hdName').value.trim(); if(!d){ toast('ใส่วันที่ (วว/ดด/ปปปป)'); return; }
  const h=holidayOf(d); if(h) h.name=n||h.name; else PY().holidays.push({date:d,name:n||'วันหยุดนักขัตฤกษ์'}); persist(); setDate('hdDate',''); $('hdName').value=''; $('hdYear').value=d.slice(0,4); renderHolidays(); toast('เพิ่มวันหยุดแล้ว'); }
function holidayTemplate(){ const wb=XLSX.utils.book_new(); const ws=XLSX.utils.aoa_to_sheet([['วันที่ (วว/ดด/ปปปป)','ชื่อวันหยุด'],['01/01/2570','วันขึ้นปีใหม่']]); ws['!cols']=[{wch:22},{wch:40}]; XLSX.utils.book_append_sheet(wb,ws,'วันหยุด'); saveWorkbook(wb,'Template_วันหยุดนักขัตฤกษ์.xlsx'); }
async function importHolidays(file){
  let wb; try{ wb=XLSX.read(new Uint8Array(await file.arrayBuffer()),{type:'array'}); }catch(e){ toast('อ่านไฟล์ไม่ได้'); return; }
  const aoa=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:''}).slice(1).filter(r=>r[0]!=='' && r[0]!=null);
  const ok=[], bad=[];
  aoa.forEach((r,i)=>{ const d=excelDate(r[0])||parseDobInput(String(r[0])); if(d) ok.push({date:d,name:clean(r[1])||'วันหยุดนักขัตฤกษ์'}); else bad.push('แถว '+(i+2)+': '+r[0]); });
  const nNew=ok.filter(h=>!holidayOf(h.date)).length;
  const go=await confirmBox('นำเข้าวันหยุด','<p>อ่านได้ '+ok.length+' วัน · เพิ่มใหม่ '+nNew+' · อัพเดตชื่อ '+(ok.length-nNew)+'</p>'+(bad.length?'<p class="err small">อ่านวันที่ไม่ได้: '+bad.map(esc).join(', ')+'</p>':''),'นำเข้า');
  if(!go) return;
  ok.forEach(h=>{ const e=holidayOf(h.date); if(e) e.name=h.name; else PY().holidays.push(h); });
  persist(); if(ok[0]) $('hdYear').value=ok[0].date.slice(0,4); renderHolidays(); toast('นำเข้าวันหยุด '+ok.length+' วันแล้ว');
}

/* ---------- PDF reports ---------- */
function canvasPage(land){ const W=land?PDF_H:PDF_W, H=land?PDF_W:PDF_H; const c=document.createElement('canvas'); c.width=Math.round(W*PDF_SC); c.height=Math.round(H*PDF_SC); const g=c.getContext('2d'); g.scale(PDF_SC,PDF_SC); g.fillStyle='#fff'; g.fillRect(0,0,W,H); return {c,g,W,H,land}; }
function tx(P,t,x,y,o){ o=o||{}; const g=P.g; lfont(g,o.size||10,o.bold); g.fillStyle=o.color||'#111'; let s=String(t??''); if(o.maxW){ while(g.measureText(s).width>o.maxW && s.length>2) s=s.slice(0,-2)+'…'; } const w=g.measureText(s).width; g.fillText(s, o.align==='right'? x-w : o.align==='center'? x-w/2 : x, y); return w; }
function hl(P,x0,x1,y,c,w){ const g=P.g; g.strokeStyle=c||'#bbb'; g.lineWidth=w||0.6; g.beginPath(); g.moveTo(x0,y); g.lineTo(x1,y); g.stroke(); }
function unitHeader(P,title,sub){
  const u=DB.unit||{};
  tx(P,u.unitName||'หน่วยไตเทียม',40,48,{size:15,bold:true}); tx(P,u.hospName||'',40,64,{size:10,color:'#555'});
  tx(P,title,P.W-40,48,{size:15,bold:true,align:'right'}); tx(P,sub,P.W-40,64,{size:10,color:'#555',align:'right'});
  hl(P,40,P.W-40,74,'#0b6e78',1.2);
}
function footer(P,n,of){ tx(P,'ออกโดยระบบบันทึกฟอกเลือด · พิมพ์เมื่อ '+fmtDT(nowIso()),40,P.H-24,{size:8,color:'#777'}); if(of) tx(P,'หน้า '+n+'/'+of,P.W-40,P.H-24,{size:8,color:'#777',align:'right'}); }
function summaryPages(m,rows){
  const pages=[]; const cols=[['พนักงาน',112,'l'],['ประเภท',48,'l'],['รวมเคส',40,'r'],['โควตา',38,'r'],['เคสคิดเงิน',44,'r'],['บาท/เคส',42,'r'],['เงินเดือนรวม',66,'r'],['ค่าเคส',60,'r'],['รายได้รวม',64,'r'],['หัก',52,'r'],['ปรับ',50,'r'],['สุทธิ',66,'r'],['การจ่าย',80,'l']];
  const per=22; const total=Math.max(1,Math.ceil(rows.length/per));
  for(let p=0;p<total;p++){
    const P=canvasPage(true); unitHeader(P,'สรุปค่าตอบแทนพยาบาลและผู้ช่วย','ประจำเดือน '+TH_MONTH_FULL[+m.slice(5)]+' '+(+m.slice(0,4)+543));
    let y=100; let x=40; const g=P.g; g.fillStyle='#e8f1f2'; g.fillRect(40,y-14,P.W-80,20);
    cols.forEach(c=>{ tx(P,c[0],c[2]==='r'?x+c[1]-4:x+4,y,{size:8.5,bold:true,align:c[2]==='r'?'right':undefined}); x+=c[1]; }); y+=20;
    rows.slice(p*per,(p+1)*per).forEach((r,i)=>{ x=40; if(i%2){ g.fillStyle='#f6f8f9'; g.fillRect(40,y-13,P.W-80,19); }
      const vals=[staffName(staffById(r.staffId))||r.name,(r.empType==='FT'?'ประจำ':'พาร์ทไทม์'),fmtN(r.total),r.empType==='FT'?fmtN(r.quota):'-',fmtN(r.payCases),fmtB(r.rate),r.empType==='FT'?fmtB(r.base):'-',fmtB(r.casePay),fmtB(r.gross),'-'+fmtB(r.ded),r.adj?fmtB(r.adj):'-',fmtB(r.net),(()=>{ const pd=paidOf(m,r.staffId); return pd.status==='paid'? 'ชำระ '+fmtDate(pd.paidDate).slice(0,6)+fmtDate(pd.paidDate).slice(8) : 'รอดำเนินการ'; })()];
      cols.forEach((c,j)=>{ tx(P,vals[j],c[2]==='r'?x+c[1]-4:x+4,y,{size:9,bold:j===11,align:c[2]==='r'?'right':undefined,maxW:c[1]-8}); x+=c[1]; }); y+=19; });
    if(p===total-1){ hl(P,40,P.W-40,y-12,'#333',0.8); x=40; const T=k=>r2(rows.reduce((a,r)=>a+(+r[k]||0),0));
      const tv=['รวม '+rows.length+' คน','',fmtN(T('total')),'',fmtN(T('payCases')),'',fmtB(T('base')),fmtB(T('casePay')),fmtB(T('gross')),'-'+fmtB(T('ded')),fmtB(T('adj')),fmtB(T('net')),rows.filter(r=>paidOf(m,r.staffId).status==='paid').length+'/'+rows.length+' ชำระ'];
      cols.forEach((c,j)=>{ tx(P,tv[j],c[2]==='r'?x+c[1]-4:x+4,y+4,{size:9,bold:true,align:c[2]==='r'?'right':undefined}); x+=c[1]; });
      const notes=rows.filter(r=>r.adjNotes.length).map(r=>(staffName(staffById(r.staffId))||r.name)+': '+r.adjNotes.map(a=>a.note+' '+(a.amount>0?'+':'')+fmtB(a.amount)).join(', '));
      let yy=y+30; if(notes.length){ tx(P,'หมายเหตุการปรับเงิน',40,yy,{size:9.5,bold:true}); notes.slice(0,8).forEach(n=>{ yy+=14; tx(P,'• '+n,48,yy,{size:8.5,maxW:P.W-100}); }); }
      tx(P,'อัตรา: ทีม 1 พยาบาล : 1 ผู้ช่วย : '+fmtN(PY().settings.ratio)+' คนไข้ต่อรอบ · การันตีวัน '+fmtN(PY().settings.dayMin)+' เคส · วันหยุดนักขัตฤกษ์ +'+fmtN(PY().settings.holidayBonus)+' เคส (พนักงานประจำ)',40,P.H-40,{size:8,color:'#555'}); }
    pages.push(P);
  }
  pages.forEach((P,i)=>footer(P,i+1,pages.length));
  return pages;
}
function slipPage(m,r){
  const P=canvasPage(false), st=staffById(r.staffId)||{};
  unitHeader(P,'ใบแจ้งค่าตอบแทน','ประจำเดือน '+TH_MONTH_FULL[+m.slice(5)]+' '+(+m.slice(0,4)+543));
  let y=98; const L=40, R=P.W-40;
  tx(P,staffName(st)||r.name,L,y,{size:13,bold:true}); tx(P,PAY_ROLES[r.role]+' · '+r.level+' · '+(r.empType==='FT'?'พนักงานประจำ':'พนักงานพาร์ทไทม์'),L,y+15,{size:9.5,color:'#444'});
  tx(P,'เลขบัตร '+(st.cid? 'x-xxxx-xxxxx-'+st.cid.slice(10,12)+'-'+st.cid.slice(12) : '-'),R,y,{size:9.5,align:'right',color:'#444'}); tx(P,'เงื่อนไข: '+GUAR[r.guarantee],R,y+15,{size:9.5,align:'right',color:'#444'});
  const pm=st.payMethod||'transfer', pd=paidOf(m,r.staffId);
  tx(P,'รับเงิน: '+PAY_METHOD[pm]+(pm==='transfer'&&st.bank?' '+st.bank:'')+(pm!=='cash'&&st.accNo?' '+maskAcc(st.accNo):''),L,y+30,{size:9.5,color:'#444',maxW:R-L-170});
  tx(P,'สถานะ: '+(pd.status==='paid'?'ชำระแล้ว '+fmtDate(pd.paidDate):'รอดำเนินการ'),R,y+30,{size:9.5,align:'right',bold:true,color:pd.status==='paid'?'#067647':'#b54708'});
  y+=49; hl(P,L,R,y);
  const line=(a,b,o)=>{ y+=17; tx(P,a,L+(o&&o.indent?14:0),y,{size:10,bold:o&&o.bold,color:o&&o.color}); tx(P,b,R,y,{size:10,bold:o&&o.bold,align:'right',color:o&&o.color}); };
  y+=4; tx(P,'จำนวนเคส',L,y+13,{size:11,bold:true}); y+=12;
  line('เคสจากการฟอกเลือดจริง ('+r.workDays+' วันทำงาน)',fmtN(r.actual)+' เคส',{indent:1});
  if(r.guar) line('เคสเพิ่มจาก'+GUAR[r.guarantee],'+'+fmtN(r.guar)+' เคส',{indent:1});
  if(r.hol) line('ทำงานวันหยุดนักขัตฤกษ์ '+r.holDays+' วัน','+'+fmtN(r.hol)+' เคส',{indent:1});
  Object.entries(r.leaveCount||{}).forEach(([c,n])=>{ const d=leaveDef(c); line((d?d.name:c)+' '+n+' วัน','+'+fmtN(n*(d?+d.cases:0)*(r.empType==='FT'?1:0))+' เคส',{indent:1}); });
  line('รวมเคส',fmtN(r.total)+' เคส',{bold:1});
  if(r.empType==='FT'){ line('โควตาที่รวมอยู่ในเงินเดือน',fmtN(r.quota)+' เคส',{indent:1}); if(r.deficit) line('เคสยังไม่ครบโควตา',fmtN(r.deficit)+' เคส',{indent:1,color:'#b42318'}); }
  line('เคสที่คิดเงิน × '+fmtB(r.rate)+' บาท',fmtN(r.payCases)+' เคส',{bold:1});
  y+=8; hl(P,L,R,y); y+=4; tx(P,'รายได้',L,y+13,{size:11,bold:true}); y+=12;
  if(r.empType==='FT'){ line('เงินเดือน',fmtB(r.salary)+' บาท',{indent:1}); if(r.allowance) line('ค่าวิชาชีพ/ค่าเชี่ยวชาญ',fmtB(r.allowance)+' บาท',{indent:1}); }
  line('ค่าเคส',fmtB(r.casePay)+' บาท',{indent:1}); line('รายได้รวม',fmtB(r.gross)+' บาท',{bold:1});
  y+=8; hl(P,L,R,y); y+=4; tx(P,'รายการหักและปรับ',L,y+13,{size:11,bold:true}); y+=12;
  line(r.dedName,'-'+fmtB(r.ded)+' บาท',{indent:1});
  r.adjNotes.forEach(a=>line('ปรับ: '+(a.note||'-'),(a.amount>0?'+':'')+fmtB(a.amount)+' บาท',{indent:1}));
  y+=10; P.g.fillStyle='#e8f1f2'; P.g.fillRect(L,y,R-L,30); tx(P,'รับสุทธิ',L+10,y+20,{size:13,bold:true}); tx(P,fmtB(r.net)+' บาท',R-10,y+20,{size:14,bold:true,align:'right',color:'#0b6e78'}); y+=44;
  // daily detail
  tx(P,'รายละเอียดรายวัน',L,y+6,{size:11,bold:true}); y+=14;
  const cx=[L,L+64,L+392,L+440]; const head=['วันที่','รอบ: คนไข้ ÷ ทีม = เคส','เคส/วัน','หมายเหตุ'];
  P.g.fillStyle='#f0f3f5'; P.g.fillRect(L,y,R-L,16); head.forEach((h,i)=>tx(P,h,cx[i]+4,y+11.5,{size:8.5,bold:true})); y+=16;
  const rowsD=r.days; const rh=Math.min(14,(P.H-60-y)/Math.max(1,rowsD.length));
  rowsD.forEach(x=>{ const fs=Math.max(6.5,Math.min(8.5,rh-5)); y+=rh;
    tx(P,fmtDate(x.date),cx[0]+4,y-3,{size:fs});
    tx(P,x.rounds.map(q=>q.r+': '+q.pts+'÷'+q.team+'='+fmtN(q.share)+(q.credited>q.share?'→'+fmtN(q.credited):'')).join('  ')||'-',cx[1]+4,y-3,{size:fs,maxW:cx[2]-cx[1]-8});
    tx(P,fmtN(x.total),cx[3]-6,y-3,{size:fs,align:'right',bold:true});
    tx(P,[x.guarAdd>0&&x.rounds.every(q=>q.credited<=q.share)?'การันตีวัน':'',x.rounds.some(q=>q.credited>q.share)?'การันตีรอบ':'',x.holAdd?'วันหยุด +'+fmtN(x.holAdd):'',x.leave?x.leave.code+' +'+fmtN(x.leave.cases):''].filter(Boolean).join(', '),cx[3]+4,y-3,{size:fs,maxW:R-cx[3]-8});
    hl(P,L,R,y+1,'#e3e7ea',0.4); });
  if(!rowsD.length){ y+=16; tx(P,'ไม่มีการลงเวรในเดือนนี้',L+4,y,{size:9,color:'#777'}); }
  footer(P);
  return P;
}
async function payPdf(kind,id){
  const m=pyui.month, res=PY().results[m]; if(!res){ toast('ประมวลผลก่อน'); return; }
  const rows=res.rows.map(r=>withAdj(m,r));
  try{
    toast('กำลังสร้าง PDF…');
    await ensurePdfReady();
    const pages = kind==='sum'? summaryPages(m,rows) : (kind==='slip'? [slipPage(m,rows.find(r=>r.staffId===id))] : rows.map(r=>slipPage(m,r)));
    const doc=await PDFLib.PDFDocument.create();
    for(const P of pages){ const pg=doc.addPage([P.W,P.H]); const img=await doc.embedPng(await canvasBytes(P.c)); pg.drawImage(img,{x:0,y:0,width:P.W,height:P.H}); }
    const ml=monthLabel(m).replace(' ','_');
    const fname= kind==='sum'? 'สรุปค่าแรง_'+ml+'.pdf' : kind==='slip'? 'สลิป_'+(staffName(staffById(id))||'พนักงาน').replace(/\s+/g,'_')+'_'+ml+'.pdf' : 'สลิปทุกคน_'+ml+'.pdf';
    doc.setTitle(fname.replace('.pdf','')); await saveBytes(await doc.save(),fname,'application/pdf');
  }catch(e){ console.error(e); toast('สร้าง PDF ไม่สำเร็จ: '+(e&&e.message||e)); }
}
function wirePay(){
  document.querySelectorAll('#paySub button').forEach(b=>b.onclick=async()=>{ if(pyui.tab==='staff'&&pyui.staffDirty&&!(await confirmBox('ยังไม่ได้บันทึก','<p>ข้อมูลพนักงานที่แก้ไขยังไม่ได้บันทึก</p>','ทิ้งการแก้ไข','danger'))) return; pyui.staffDirty=false; pyui.tab=b.dataset.ptab; renderPay(); });
  $('pyDateBox').innerHTML=dateFieldHtml('pyDate',todayYmd(),'วันที่');
  wireDateFields($('pyDateBox'),(id,v)=>{ if(v){ pyui.date=v; renderRoster(); } });
  $('pyPrev').onclick=()=>{ pyui.date=addDays(pyui.date,-1); renderRoster(); }; $('pyNext').onclick=()=>{ pyui.date=addDays(pyui.date,1); renderRoster(); }; $('pyToday').onclick=()=>{ pyui.date=todayYmd(); renderRoster(); };
  $('pyCopy').onclick=copyRoster;
  $('pyMonth').onchange=()=>{ pyui.month=$('pyMonth').value; renderPaySum(); }; $('pyRun').onclick=processPay;
  $('pyPdfAll').onclick=()=>payPdf('sum'); $('pyPdfSlips').onclick=()=>payPdf('all'); $('pyXlsx').onclick=exportPayXlsx;
  $('sImportFile').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; if(f) importSessionsFile(f); };
  $('stImport').onclick=()=>$('stImportFile').click(); $('stTpl').onclick=staffTemplate; $('stImportFile').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; if(f) importStaffFile(f); };
  $('st_hireBox').innerHTML=dateFieldHtml('st_hire','','วันเริ่มงาน'); wireDateFields($('st_hireBox'),()=>{ pyui.staffDirty=true; });
  $('stSearch').oninput=renderStaff; $('stNew').onclick=()=>openStaff(null); wireForm($('stForm'),saveStaff); $('stForm').addEventListener('input',()=>{ pyui.staffDirty=true; });
  $('stCancel').onclick=()=>openStaff(pyui.staffEdit,true); $('stDelete').onclick=deleteStaff;
  $('st_role').onchange=()=>fillLevelSel($('st_role').value,''); $('st_payMethod').onchange=bankUi; $('st_type').onchange=staffTypeUi;
  $('st_dobBox').innerHTML=dateFieldHtml('st_dob','','วันเกิด'); wireDateFields($('st_dobBox'),()=>{ pyui.staffDirty=true; stAge(); });
  $('st_cid').addEventListener('blur',()=>{ const d=$('st_cid').value.replace(/\D/g,''); if(d.length===13) $('st_cid').value=fmtCid(d); });
  $('psSave').onclick=savePaySet;
  $('dfMonth').onchange=()=>{ dfui.month=$('dfMonth').value; dfui.doc=null; renderDF(); }; $('dfPdfSum').onclick=()=>dfPdf('sum'); $('dfPdfAll').onclick=()=>dfPdf('all'); $('dfXlsx').onclick=exportDFXlsx;
  $('stGoLevels').onclick=async()=>{ if(pyui.staffDirty&&!(await confirmBox('ยังไม่ได้บันทึก','<p>ข้อมูลพนักงานที่แก้ไขยังไม่ได้บันทึก</p>','ทิ้งการแก้ไข','danger'))) return; pyui.staffDirty=false; pyui.tab='set'; renderPay(); const t=$('psLevels'); if(t) t.closest('.pform').scrollIntoView({behavior:'smooth',block:'start'}); };
  $('psAddLevel').onclick=()=>{ PY().levels.push({id:uid(),name:'ระดับใหม่',role:'nurse',rate:0}); persist(); renderPaySet(); };
  $('psAddLeave').onclick=()=>{ const S=PY().settings; let c='X'; for(const ch of 'ABCDEFGHIJKLMNPQRTUWXYZ'){ if(!S.leave.some(l=>l.code===ch)){ c=ch; break; } } S.leave.push({code:c,name:'ประเภทใหม่',cases:0}); persist(); renderPaySet(); };
  $('hdDateBox').innerHTML=dateFieldHtml('hdDate','','วันที่'); wireDateFields($('hdDateBox'));
  $('hdAdd').onclick=addHoliday; $('hdYear').onchange=renderHolidays; $('hdTpl').onclick=holidayTemplate;
  $('hdPick').onclick=()=>$('hdFile').click(); $('hdFile').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; if(f) importHolidays(f); };
}
