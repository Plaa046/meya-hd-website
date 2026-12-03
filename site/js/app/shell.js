/* shell.js — Lookups, modal dialog, page navigation, backup reminder banner */
/* ---------- lookups ---------- */
const patientOf=hn=>DB.patients[hnKey(hn)]||null;
function fullName(p){ return p? [p.prefix,p.fname].filter(Boolean).join('')+(p.lname?' '+p.lname:'') : ''; }
const drugById=id=>DB.drugs.find(d=>d.id===id)||null;
const drugByName=n=>DB.drugs.find(d=>d.name.trim().toLowerCase()===String(n||'').trim().toLowerCase())||null;
function drugsFor(sc){ return DB.drugs.filter(d=>d.active!==false && (!d.schemes||!d.schemes.length||d.schemes.includes(sc))); }
function sessionsOf(hn){ const k=hnKey(hn); return DB.sessions.filter(s=>s.hnKey===k); }

/* ---------- modal ---------- */
function modal(title, html, buttons){
  return new Promise(resolve=>{
    $('mTitle').textContent=title; $('mBody').innerHTML=html;
    $('mBtns').innerHTML=buttons.map((b,i)=>'<button type="button" class="btn '+(b.cls||'')+'" data-i="'+i+'">'+esc(b.label)+'</button>').join('');
    $('modal').hidden=false;
    const close=v=>{ $('modal').hidden=true; document.removeEventListener('keydown',onKey); resolve(v); };
    const onKey=e=>{ if(e.key==='Escape') close(null); };
    document.addEventListener('keydown',onKey);
    $('mBtns').querySelectorAll('button').forEach(b=>b.onclick=()=>close(buttons[+b.dataset.i].value));
    const last=$('mBtns').querySelector('button:last-child'); if(last) last.focus();
  });
}
const confirmBox=(title,html,ok='ยืนยัน',cls='primary')=>modal(title,html,[{label:'ยกเลิก',value:false},{label:ok,value:true,cls}]);

/* ---------- navigation ---------- */
const ui={page:'sessions'};
function goPage(p){
  ui.page=p;
  document.querySelectorAll('.page').forEach(s=>s.hidden = s.id!=='page-'+p);
  document.querySelectorAll('.apptabs button').forEach(b=>{ if(b.dataset.page===p) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
  if(p==='sessions') renderDay();
  if(p==='patients'){ renderPatients(); renderDrugs(); renderDoctors(); }
  if(p==='report') renderReport();
  if(p==='stm'){ renderStms(); goSStep(stm.sstep||1); }
  if(p==='backup') renderBackup();
  if(p==='qi') renderQi();
  if(p==='pay') renderPay();
  if(p==='unit'){ unitUi.draft=unitUi.dirty? unitUi.draft : cloneUnit(); renderUnit(); }
}
function renderNag(){
  const b=$('storeBadge');
  b.textContent = storageMode==='idb'? 'เก็บข้อมูลในเครื่องนี้' : storageMode==='local'? 'เก็บข้อมูลในเครื่องนี้ (โหมดสำรอง)' : 'ไม่สามารถเก็บข้อมูลได้';
  b.className='storebadge'+(storageMode==='memory'?' bad':'');
  const n=$('nag');
  const has=Object.keys(DB.patients).length||DB.sessions.length;
  const changedAfter = DB.meta.changedAt && (!DB.meta.backupAt || DB.meta.changedAt>DB.meta.backupAt);
  const old = !DB.meta.backupAt || (Date.now()-new Date(DB.meta.backupAt).getTime())>3*864e5;
  if(storageMode==='memory'){ n.hidden=false; n.className='nag bad'; n.innerHTML='<span>เบราว์เซอร์นี้ไม่อนุญาตให้เก็บข้อมูล ข้อมูลจะหายเมื่อปิดหน้า ดาวน์โหลด Backup ก่อนปิดทุกครั้ง</span><button class="btn" type="button" data-nav="backup">ไปหน้าสำรองข้อมูล</button>'; }
  else if(has && changedAfter && old){ n.hidden=false; n.className='nag'; n.innerHTML='<span>'+(DB.meta.backupAt?'Backup ล่าสุดเมื่อ '+fmtDT(DB.meta.backupAt)+' มีข้อมูลเปลี่ยนแปลงหลังจากนั้น':'ยังไม่เคย Backup ข้อมูล')+' ถ้าล้างข้อมูลเบราว์เซอร์ ข้อมูลจะหาย</span><button class="btn" type="button" id="nagBk">ดาวน์โหลด Backup</button>'; $('nagBk').onclick=downloadBackup; }
  else n.hidden=true;
  n.querySelectorAll('[data-nav]').forEach(x=>x.onclick=()=>goPage(x.dataset.nav));
}
function refreshPatientList(){
  try{ refreshDoctorLists(); }catch(e){}
  $('dlPatients').innerHTML=Object.values(DB.patients).filter(p=>p.active!==false && !p.deathDate).sort((a,b)=>a.hn<b.hn?-1:1)
    .map(p=>'<option value="'+esc(p.hn)+'">'+esc(fullName(p))+' · '+esc(schemeText(p.scheme,p.schemeOther))+'</option>').join('');
}
