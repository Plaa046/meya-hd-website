/* qi.js — Page: ตัวชี้วัดคุณภาพ (quality indicators) */
/* =================================================================== */
/* ======================= QUALITY INDICATORS ======================== */
const QI=[
  [1,'ความดันโลหิตต่ำระหว่างฟอกเลือด และ/หรือภายใน 6 ชั่วโมงหลังฟอกเลือด','BP ต่ำ'],
  [2,'ความดันโลหิตสูงระหว่างฟอกเลือด','BP สูง'],
  [3,'ไข้ / หนาวสั่น ระหว่าง และ/หรือภายใน 6 ชั่วโมงหลังฟอกเลือด','ไข้/หนาวสั่น'],
  [4,'ตะคริวระหว่างฟอกเลือด และ/หรือหลังฟอกเลือด','ตะคริว'],
  [5,'อื่น ๆ','อื่น ๆ'],
  [6,'การเสียชีวิตของผู้ป่วยที่มารับการฟอกเลือดประจำที่หน่วยไตเทียม','เสียชีวิต'],
  [7,'การนอนโรงพยาบาลของผู้ป่วยที่มารับการฟอกเลือดประจำที่หน่วยไตเทียม','นอน รพ.'],
  [8,'การติดเชื้อของ vascular access','ติดเชื้อ access'],
];
const qui={editing:null, year:null, month:'', q:''};
function qiDate(){ const v=readDate('qDate'); return v||''; }
function qiFillPatientLists(){
  const date=qiDate();
  const todays=date? DB.sessions.filter(s=>s.date===date).sort((a,b)=>a.round-b.round||a.seat-b.seat) : [];
  const seen=new Set(); let hnOpts='', nameOpts='';
  for(const s of todays){ const p=patientOf(s.hn); if(!p||seen.has(s.hnKey)) continue; seen.add(s.hnKey);
    hnOpts+='<option value="'+esc(p.hn)+'">ฟอกวันนี้ · รอบ '+s.round+'-'+s.seat+' · '+esc(fullName(p))+'</option>';
    nameOpts+='<option value="'+esc(fullName(p))+'">ฟอกวันนี้ · HN '+esc(p.hn)+'</option>'; }
  for(const p of Object.values(DB.patients).sort((a,b)=>a.hn<b.hn?-1:1)){ const k=hnKey(p.hn); if(seen.has(k)) continue;
    hnOpts+='<option value="'+esc(p.hn)+'">'+esc(fullName(p))+(p.deathDate?' (เสียชีวิต)':p.active===false?' (ปิดใช้งาน)':'')+'</option>';
    nameOpts+='<option value="'+esc(fullName(p))+'">HN '+esc(p.hn)+'</option>'; }
  $('dlQiHn').innerHTML=hnOpts; $('dlQiName').innerHTML=nameOpts;
  $('qToday').innerHTML = !date? '' : todays.length? '<span class="muted small">ฟอกวันนี้ '+seen.size+' คน · กดเพื่อเลือก:</span> '+[...seen].map(k=>{ const p=DB.patients[k]; const s=todays.find(x=>x.hnKey===k); return p? '<button type="button" class="chip pickchip'+(hnKey($('qHn').value)===k?' on':'')+'" data-hn="'+esc(p.hn)+'">'+s.round+'-'+s.seat+' '+esc(fullName(p))+'</button>' : ''; }).join('') : '<span class="muted small">ไม่มีการฟอกที่บันทึกไว้ในวันนี้ ค้นหาจากผู้ป่วยทั้งหมดได้</span>';
  $('qToday').querySelectorAll('[data-hn]').forEach(b=>b.onclick=()=>{ $('qHn').value=b.dataset.hn; qiOnHn(); });
}
function qiSetPatient(p){
  $('qHn').value=p?p.hn:''; $('qName').value=p?fullName(p):'';
  $('qPatInfo').innerHTML = p? schemePill(p.scheme,schemeText(p.scheme,p.schemeOther))+(p.deathDate?' <span class="tag drop">เสียชีวิต '+fmtDate(p.deathDate)+'</span>':'') : '';
  qiFillSessions(); qiFillPatientLists();
}
function qiOnHn(){ const v=$('qHn').value.trim(); if(!v){ qiSetPatient(null); return; } const p=patientOf(v); if(p) qiSetPatient(p); else { $('qName').value=''; $('qPatInfo').innerHTML='<span class="err small">ไม่พบ HN นี้ในเวชระเบียน</span>'; qiFillSessions(); } }
function qiOnName(){
  const v=normName($('qName').value); if(!v){ qiSetPatient(null); return; }
  const hits=Object.values(DB.patients).filter(p=>normName(fullName(p))===v);
  if(hits.length===1) qiSetPatient(hits[0]);
  else if(hits.length>1){ $('qHn').value=''; $('qPatInfo').innerHTML='<span class="err small">ชื่อนี้มี '+hits.length+' คน เลือกจาก HN แทน</span>'; }
  else { const part=Object.values(DB.patients).filter(p=>normName(fullName(p)).includes(v)); if(part.length===1) qiSetPatient(part[0]); else { $('qHn').value=''; $('qPatInfo').innerHTML='<span class="err small">'+(part.length?'พบ '+part.length+' คน พิมพ์ให้ละเอียดขึ้น':'ไม่พบชื่อนี้ในเวชระเบียน')+'</span>'; } }
}
function qiFillSessions(selId){
  const date=qiDate(), p=patientOf($('qHn').value);
  const list = date&&p? DB.sessions.filter(s=>s.date===date && s.hnKey===hnKey(p.hn)) : [];
  $('qSess').innerHTML='<option value="">— ไม่ระบุครั้งฟอก —</option>'+list.map(s=>'<option value="'+s.id+'">รอบ '+s.round+' ที่นั่ง '+s.seat+' · '+schemeText(s.scheme,s.schemeOther)+(s.drug?' · '+esc(s.drug):'')+'</option>').join('');
  if(selId && list.some(s=>s.id===selId)) $('qSess').value=selId; else if(list.length===1) $('qSess').value=list[0].id;
  $('qSessHint').textContent = !p? '' : list.length? 'พบการฟอกของคนไข้นี้ในวันนี้ '+list.length+' ครั้ง' : (date?'ไม่มีการฟอกของคนไข้นี้ในวันที่เลือก':'');
}
function qiToggleBlocks(){ [5,6,7,8].forEach(n=>{ $('qBlk'+n).hidden=!$('qi'+n).checked; }); }
function qiReset(rec){
  qui.editing=rec?rec.id:null;
  setDate('qDate', rec? rec.date : todayYmd());
  QI.forEach(([n])=>$('qi'+n).checked = rec? (rec.items||[]).includes(n) : false);
  const F=['otherDetail','deathCause','deathPlace','admitHosp','admitDx','accessType','accessSite','accessNote','note','treatment'];
  F.forEach(f=>$('q_'+f).value = rec? rec[f]||'' : '');
  ['deathDate','admitDate','dischargeDate','infectionDate'].forEach(f=>setDate('q_'+f, rec? rec[f]||'' : ''));
  $('q_recorder').value = rec? rec.recorder||'' : (DB.meta.lastRecorder||'');
  { const d=rec&&rec.recordedAt? new Date(rec.recordedAt) : new Date(); setDate('q_recDate', ymd(d.getFullYear(),d.getMonth()+1,d.getDate())); $('q_recTime').value=pad(d.getHours())+':'+pad(d.getMinutes()); }
  $('q_syncDeath').checked=true;
  const p=rec? patientOf(rec.hn) : null;
  if(rec){ $('qHn').value=rec.hn; $('qName').value=p?fullName(p):rec.name||''; $('qPatInfo').innerHTML=p?schemePill(p.scheme,schemeText(p.scheme,p.schemeOther)):''; }
  else { $('qHn').value=''; $('qName').value=''; $('qPatInfo').innerHTML=''; }
  qiFillPatientLists(); qiFillSessions(rec?rec.sessionId:''); qiToggleBlocks();
  $('qFormTitle').textContent = rec? 'แก้ไขบันทึกตัวชี้วัด · '+fmtDate(rec.date) : 'บันทึกตัวชี้วัดคุณภาพ';
  $('qSave').textContent = rec? 'บันทึกการแก้ไข' : 'บันทึก';
  $('qReset').textContent = rec? 'ยกเลิกการแก้ไข' : 'ล้างฟอร์ม';
  $('qDelete').hidden=!rec; $('qErr').hidden=true;
}
async function qiSave(){
  const errs=[];
  const date=readDate('qDate'); if(!date) errs.push('ใส่วันที่ (วว/ดด/ปปปป)');
  const p=patientOf($('qHn').value); if(!p) errs.push('เลือกผู้ป่วยจากเวชระเบียน (HN หรือชื่อ-สกุล)');
  const items=QI.map(x=>x[0]).filter(n=>$('qi'+n).checked); if(!items.length) errs.push('เลือกตัวชี้วัดอย่างน้อย 1 รายการ');
  const v=f=>$('q_'+f).value.trim();
  if(items.includes(5) && !v('otherDetail')) errs.push('ข้อ 5 อื่น ๆ: กรอกรายละเอียด');
  const dates={}; for(const f of ['deathDate','admitDate','dischargeDate','infectionDate']){ const x=readDate('q_'+f); if(x===null) errs.push('รูปแบบวันที่ไม่ถูกต้อง (วว/ดด/ปปปป)'); dates[f]=x||''; }
  if(items.includes(6) && !dates.deathDate) errs.push('ข้อ 6: ใส่วันที่เสียชีวิต');
  if(items.includes(7) && dates.admitDate && dates.dischargeDate && dates.dischargeDate<dates.admitDate) errs.push('ข้อ 7: วันที่ Discharge ก่อนวันที่ Admit');
  if(!v('recorder')) errs.push('ใส่ชื่อผู้บันทึก');
  const recD=readDate('q_recDate'), recT=normTime($('q_recTime').value);
  if(!recD || recT===null || !recT) errs.push('วันเวลาที่บันทึก: ใช้วันที่ วว/ดด/ปปปป และเวลา ชช:นน (24 ชั่วโมง)');
  if(errs.length){ $('qErr').innerHTML=[...new Set(errs)].map(esc).join('<br>'); $('qErr').hidden=false; return; }
  const now=nowIso();
  const old=qui.editing? DB.qi.find(r=>r.id===qui.editing) : null;
  const rec={id:old?old.id:uid(), date, hn:p.hn, hnKey:hnKey(p.hn), name:fullName(p), sessionId:$('qSess').value||'', items,
    otherDetail:items.includes(5)?v('otherDetail'):'',
    deathDate:items.includes(6)?dates.deathDate:'', deathCause:items.includes(6)?v('deathCause'):'', deathPlace:items.includes(6)?v('deathPlace'):'',
    admitDate:items.includes(7)?dates.admitDate:'', dischargeDate:items.includes(7)?dates.dischargeDate:'', admitHosp:items.includes(7)?v('admitHosp'):'', admitDx:items.includes(7)?v('admitDx'):'',
    accessType:items.includes(8)?v('accessType'):'', accessSite:items.includes(8)?v('accessSite'):'', infectionDate:items.includes(8)?dates.infectionDate:'', accessNote:items.includes(8)?v('accessNote'):'',
    note:v('note'), treatment:v('treatment'), recorder:v('recorder'), recordedAt:(()=>{ const [yy,mm,dd]=recD.split('-').map(Number); const [hh,mi]=recT.split(':').map(Number); return new Date(yy,mm-1,dd,hh,mi).toISOString(); })(),
    createdAt:old?old.createdAt:now, updatedAt:now};
  if(old) Object.assign(old,rec); else DB.qi.push(rec);
  DB.meta.lastRecorder=rec.recorder;
  let synced=false;
  if(items.includes(6) && $('q_syncDeath').checked){ p.deathDate=rec.deathDate; p.deathCause=rec.deathCause; p.deathPlace=rec.deathPlace; p.updatedAt=now; synced=true; refreshPatientList(); }
  persist(); qiReset(null); renderQiList();
  toast((old?'บันทึกการแก้ไขแล้ว':'บันทึกตัวชี้วัดแล้ว')+(synced?' · อัพเดตการเสียชีวิตในเวชระเบียนแล้ว':''));
}
async function qiDelete(){
  const r=DB.qi.find(x=>x.id===qui.editing); if(!r) return;
  if(!(await confirmBox('ลบบันทึก','<p>ลบบันทึกตัวชี้วัดของ '+esc(r.name)+' วันที่ '+fmtDate(r.date)+'</p>','ลบ','danger'))) return;
  DB.qi=DB.qi.filter(x=>x.id!==r.id); persist(); qiReset(null); renderQiList(); toast('ลบแล้ว');
}
function qiDetail(r){
  const parts=[];
  if(r.items.includes(5)&&r.otherDetail) parts.push('อื่น ๆ: '+r.otherDetail);
  if(r.items.includes(6)) parts.push('เสียชีวิต '+fmtDate(r.deathDate)+(r.deathPlace?' ที่ '+r.deathPlace:'')+(r.deathCause?' · '+r.deathCause:''));
  if(r.items.includes(7)) parts.push('Admit '+(fmtDate(r.admitDate)||'?')+' – D/C '+(fmtDate(r.dischargeDate)||'?')+(r.admitHosp?' · '+r.admitHosp:'')+(r.admitDx?' · Dx: '+r.admitDx:''));
  if(r.items.includes(8)) parts.push('Access: '+[r.accessType,r.accessSite].filter(Boolean).join(' · ')+(r.infectionDate?' · พบ '+fmtDate(r.infectionDate):'')+(r.accessNote?' · '+r.accessNote:''));
  return parts;
}
function renderQi(){
  if(!qui.inited){ qui.inited=true; qiReset(null); }
  qiFillPatientLists();
  renderQiList();
}
function renderQiList(){
  const years=[...new Set(DB.qi.map(r=>r.date.slice(0,4)).concat(DB.sessions.map(s=>s.date.slice(0,4))))].sort().reverse(); const cy=String(new Date().getFullYear()); if(!years.includes(cy)) years.unshift(cy);
  const ys=$('qYear'); const cur=qui.year||ys.value||years[0]; ys.innerHTML=years.map(y=>'<option value="'+y+'">พ.ศ. '+(+y+543)+'</option>').join(''); ys.value=years.includes(cur)?cur:years[0]; qui.year=ys.value;
  const y=qui.year;
  // monthly summary
  let h='<div class="tablebox"><table class="rep"><thead><tr><th>เดือน</th><th class="num">ครั้งฟอก</th>'+QI.map(([n,,s])=>'<th class="num" title="'+esc(QI[n-1][1])+'">'+n+'. '+esc(s)+'</th>').join('')+'<th class="num">บันทึกทั้งหมด</th></tr></thead><tbody>';
  const tot=Array(9).fill(0); let totS=0, totR=0;
  for(let m=1;m<=12;m++){
    const mk=y+'-'+pad(m); const recs=DB.qi.filter(r=>r.date.startsWith(mk)); const ns=DB.sessions.filter(s=>s.date.startsWith(mk)).length;
    totS+=ns; totR+=recs.length;
    h+='<tr class="click'+(qui.month===mk?' sel':'')+'" data-m="'+mk+'" tabindex="0"><td>'+monthLabel(mk)+'</td><td class="num">'+(ns||'-')+'</td>'+QI.map(([n])=>{ const c=recs.filter(r=>r.items.includes(n)).length; tot[n]+=c; return '<td class="num">'+(c? '<b>'+c+'</b>'+(ns&&n!==6&&n!==7?'<span class="rate">'+(c/ns*100).toFixed(2)+'%</span>':'') : '-')+'</td>'; }).join('')+'<td class="num">'+(recs.length||'-')+'</td></tr>';
  }
  h+='</tbody><tfoot><tr><td>รวมทั้งปี</td><td class="num">'+totS+'</td>'+QI.map(([n])=>'<td class="num">'+(tot[n]||'-')+(tot[n]&&totS&&n!==6&&n!==7?'<span class="rate">'+(tot[n]/totS*100).toFixed(2)+'%</span>':'')+'</td>').join('')+'<td class="num">'+totR+'</td></tr></tfoot></table></div><p class="muted small">ตัวเลขคือจำนวนบันทึกที่มีตัวชี้วัดนั้น % คือต่อจำนวนครั้งฟอกในเดือน (ข้อ 6 และ 7 นับเป็นราย) กดที่เดือนเพื่อกรองรายการด้านล่าง</p>';
  $('qSummary').innerHTML=h;
  $('qSummary').querySelectorAll('tr[data-m]').forEach(tr=>{ const go=()=>{ qui.month = qui.month===tr.dataset.m? '' : tr.dataset.m; renderQiList(); }; tr.onclick=go; tr.onkeydown=e=>{ if(e.key==='Enter') go(); }; });
  // record list
  const q=qui.q.toLowerCase(), qd=q.replace(/\D/g,'');
  const list=DB.qi.filter(r=>r.date.startsWith(qui.month||y) && (!q || (qd&&r.hn.includes(qd)) || String(r.name).toLowerCase().includes(q))).sort((a,b)=>a.date===b.date?(a.recordedAt<b.recordedAt?1:-1):(a.date<b.date?1:-1));
  $('qListTitle').textContent='รายการที่บันทึก · '+(qui.month?monthLabel(qui.month):'พ.ศ. '+(+y+543))+' ('+list.length+')';
  $('qList').innerHTML= list.length? '<div class="tablebox histtable"><table><thead><tr><th>วันที่</th><th>HN</th><th>ชื่อ-สกุล</th><th>ครั้งฟอก</th><th>ตัวชี้วัด</th><th>รายละเอียด</th><th>การแก้ไข/การรักษา</th><th>ผู้บันทึก</th><th>บันทึกเมื่อ</th><th></th></tr></thead><tbody>'+
    list.map(r=>{ const s=r.sessionId? DB.sessions.find(x=>x.id===r.sessionId) : null; const p=patientOf(r.hn);
      return '<tr class="'+(qui.editing===r.id?'sel':'')+'"><td class="mono">'+fmtDate(r.date)+'</td><td class="mono">'+esc(r.hn)+'</td><td>'+esc(p?fullName(p):r.name)+'</td><td class="mono small">'+(s?'รอบ '+s.round+'-'+s.seat:'-')+'</td><td class="qchips">'+r.items.map(n=>'<span class="qchip q'+n+'" title="'+esc(QI[n-1][1])+'">'+n+'. '+esc(QI[n-1][2])+'</span>').join('')+'</td><td class="small wrap">'+qiDetail(r).map(esc).join('<br>')+(r.note?'<div class="muted">หมายเหตุ: '+esc(r.note)+'</div>':'')+'</td><td class="small wrap">'+esc(r.treatment||'')+'</td><td class="small">'+esc(r.recorder||'')+'</td><td class="mono small">'+fmtDT(r.recordedAt)+'</td><td><button class="link small" type="button" data-qe="'+r.id+'">แก้ไข</button></td></tr>'; }).join('')+'</tbody></table></div>'
    : '<div class="empty">ยังไม่มีบันทึกในช่วงนี้</div>';
  $('qList').querySelectorAll('[data-qe]').forEach(b=>b.onclick=()=>{ const r=DB.qi.find(x=>x.id===b.dataset.qe); if(r){ qiReset(r); $('qFormBox').scrollIntoView({behavior:'smooth',block:'start'}); renderQiList(); } });
}
function exportQi(){
  const y=qui.year; const wb=XLSX.utils.book_new();
  const head=['เดือน','ครั้งฟอก'].concat(QI.map(([n,,s])=>n+'. '+s)).concat(['บันทึกทั้งหมด']);
  const aoa=[head];
  for(let m=1;m<=12;m++){ const mk=y+'-'+pad(m); const recs=DB.qi.filter(r=>r.date.startsWith(mk)); aoa.push([monthLabel(mk),DB.sessions.filter(s=>s.date.startsWith(mk)).length].concat(QI.map(([n])=>recs.filter(r=>r.items.includes(n)).length)).concat([recs.length])); }
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(aoa),'สรุปรายเดือน');
  const rows=DB.qi.filter(r=>r.date.startsWith(y)).sort((a,b)=>a.date<b.date?-1:1);
  const det=[QCOLS.filter(c=>c[1]!=='id'&&c[1]!=='sessionId').map(c=>c[0])];
  rows.forEach(r=>det.push(QCOLS.filter(c=>c[1]!=='id'&&c[1]!=='sessionId').map(c=>encodeQi(r,c))));
  XLSX.utils.book_append_sheet(wb,sheetOf(det),'รายการบันทึก');
  saveWorkbook(wb,'ตัวชี้วัดคุณภาพ_'+(+y+543)+'.xlsx');
}
const QCOLS=[['id','id'],['วันที่','date','date'],['HN','hn'],['ชื่อ-สกุล','name'],['sessionId','sessionId'],['รอบ-ที่นั่ง','_seat'],['ตัวชี้วัด','items','items'],['รายละเอียดอื่น ๆ','otherDetail'],
  ['วันที่เสียชีวิต','deathDate','date'],['สาเหตุการเสียชีวิต','deathCause'],['สถานที่เสียชีวิต','deathPlace'],['วันที่ Admit','admitDate','date'],['วันที่ Discharge','dischargeDate','date'],['โรงพยาบาล','admitHosp'],['สาเหตุ/Diagnosis','admitDx'],
  ['ประเภท vascular access','accessType'],['ตำแหน่ง','accessSite'],['วันที่พบการติดเชื้อ','infectionDate','date'],['หมายเหตุ vascular access','accessNote'],['หมายเหตุ','note'],['การแก้ไข/การรักษาที่ให้','treatment'],['ผู้บันทึก','recorder'],['วันเวลาที่บันทึก','recordedAt'],['สร้างเมื่อ','createdAt'],['แก้ไขเมื่อ','updatedAt']];
function encodeQi(r,c){
  if(c[1]==='_seat'){ const s=r.sessionId? DB.sessions.find(x=>x.id===r.sessionId):null; return s? s.round+'-'+s.seat : ''; }
  if(c[2]==='items') return (r.items||[]).join(',');
  if(c[2]==='date') return r[c[1]]? toCellDate(r[c[1]]) : null;
  return r[c[1]]==null?'':r[c[1]];
}
