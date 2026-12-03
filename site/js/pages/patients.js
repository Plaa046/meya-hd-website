/* patients.js — Page: เวชระเบียน (patient registry, drugs) */
/* =================================================================== */
/* ======================= PATIENTS ================================= */
const pui={editing:null, mode:'new', dirty:false};
function schemeSelectOptions(withAll){ return (withAll?'<option value="">ทุกสิทธิ์</option>':'')+SCHEMES.map(s=>'<option value="'+s+'">'+SCHEME_FULL[s]+'</option>').join(''); }
function renderPatients(){
  const q=$('pSearch').value.trim().toLowerCase(), qd=q.replace(/\D/g,''); const sc=$('pFScheme').value; const act=$('pFActive').value;
  const last={}; for(const s of DB.sessions){ if(!last[s.hnKey]||s.date>last[s.hnKey]) last[s.hnKey]=s.date; }
  const all=Object.values(DB.patients);
  const inc=all.filter(p=>p.active!==false && !p.deathDate && ptMissing(p).length);
  $('pIncomplete').innerHTML= inc.length? '<div class="cover gap"><div class="row between"><div><h3>คนไข้ข้อมูลไม่ครบ '+inc.length+' คน</h3><div class="ln small">ไม่มีชื่อ '+inc.filter(p=>noName(p)).length+' · ไม่มีวันเกิด '+inc.filter(p=>!p.dob).length+' · ไม่มียา EPO '+inc.filter(p=>!drugById(p.drugId)).length+' คน — เติมทีละคน หรืออัพโหลดไฟล์เวชระเบียนแล้วติ๊ก “อัพเดตข้อมูลคนไข้ที่ HN ซ้ำ”</div></div><button class="btn" type="button" id="pIncBtn">'+(pui.onlyInc?'แสดงทั้งหมด':'แสดงเฉพาะที่ไม่ครบ')+'</button></div></div>' : '';
  if($('pIncBtn')) $('pIncBtn').onclick=()=>{ pui.onlyInc=!pui.onlyInc; renderPatients(); };
  if(!inc.length) pui.onlyInc=false;
  const list=all.filter(p=>(!pui.onlyInc||inc.includes(p)) && (!sc||p.scheme===sc) && (act===''||String(p.active!==false?1:0)===act) &&
    (!q || fullName(p).toLowerCase().includes(q) || (qd && (p.hn.includes(qd)||String(p.cid||'').includes(qd)))))
    .sort((a,b)=>a.hn<b.hn?-1:1);
  $('pCount').textContent='('+all.filter(p=>p.active!==false).length+' คนที่ใช้งาน)';
  $('pBody').innerHTML=list.length? list.map(p=>{ const d=drugById(p.drugId); const k=hnKey(p.hn);
    const cidT=p.cid? fmtCid(p.cid) : '<span class="err">ไม่มีเลขบัตร</span>'; const dobT=p.dob? fmtDate(p.dob)+(ageOf(p.dob)!==''?' ('+ageOf(p.dob)+' ปี)':'') : '<span class="err">ไม่มีวันเกิด</span>';
    return '<tr class="click'+(pui.editing===k?' sel':'')+'" data-k="'+esc(k)+'" tabindex="0"><td class="mono">'+esc(p.hn)+'</td><td>'+(noName(p)?'<span class="err small">(ไม่มีชื่อ) กดเพื่อแก้ไข</span>':esc(fullName(p)))+(p.deathDate?' <span class="tag drop">เสียชีวิต</span>':'')+(p.active===false?' <span class="muted small">(ปิด)</span>':'')+'<span class="sub mono">'+cidT+' · '+dobT+'</span></td><td>'+schemePill(p.scheme,p.scheme?schemeText(p.scheme,p.schemeOther):'ไม่ระบุสิทธิ์')+'<span class="sub">'+esc(d?d.name:'ไม่ใช้ยา')+'</span></td><td class="small">'+(p.docId&&docById(p.docId)?esc(docLabelId(p.docId)):'<span class="muted">-</span>')+'<span class="sub mono">'+(last[k]?'ฟอก '+fmtDate(last[k]):'ยังไม่เคยฟอก')+'</span></td></tr>'; }).join('')
    : '<tr><td colspan="4" class="empty">'+(all.length?'ไม่พบตามตัวกรอง':'ยังไม่มีคนไข้ กด “+ ลงทะเบียนใหม่” หรืออัพโหลดไฟล์เวชระเบียนด้านบน')+'</td></tr>';
  $('pBody').querySelectorAll('tr[data-k]').forEach(tr=>{ const go=()=>openPatient(tr.dataset.k,'view'); tr.onclick=go; tr.onkeydown=e=>{ if(e.key==='Enter') go(); }; });
}
function fillDrugSelect(sc, curId){
  const list=drugsFor(sc); const cur=drugById(curId);
  if(cur && !list.includes(cur)) list.unshift(cur);
  $('f_drug').innerHTML='<option value="">— ไม่ใช้ยา EPO —</option>'+list.map(d=>'<option value="'+d.id+'"'+(d.id===curId?' selected':'')+'>'+esc(d.name)+(d.active===false?' (ปิด)':'')+'</option>').join('')+'<option value="__new">+ เพิ่มยาใหม่…</option>';
}
const PF=['hn','cid','prefix','fname','lname','phone','ec1Name','ec1Rel','ec1Phone','ec2Name','ec2Rel','ec2Phone','note','schemeOther','deathPlace','deathCause'];
async function openPatient(k, mode, force){
  if(!force && pui.dirty && (pui.mode==='edit'||pui.mode==='new') && !(await confirmBox('ยังไม่ได้บันทึก','<p>ข้อมูลที่แก้ไขในฟอร์มยังไม่ได้บันทึก ถ้าเปลี่ยนตอนนี้การแก้ไขจะหาย</p>','ทิ้งการแก้ไข','danger'))) return;
  const p=k? DB.patients[k] : null; pui.editing=p? k : null; pui.dirty=false;
  pui.mode = p? (mode||'view') : 'new';
  PF.forEach(f=>$('f_'+f).value= p? (f==='cid'? fmtCid(p.cid) : (p[f]||'')) : '');
  $('f_dob').value = p&&p.dob? fmtDate(p.dob) : '';
  setDate('f_deathDate', p&&p.deathDate? p.deathDate : '');
  $('f_scheme').value = p? p.scheme||'' : 'SOCD';
  $('f_active').checked = p? p.active!==false : true;
  $('f_otherBox').hidden = $('f_scheme').value!=='OTHER';
  fillDrugSelect($('f_scheme').value, p?p.drugId:''); fillDocSelect(p?p.docId:'');
  setFormMode();
  $('pFormMeta').textContent = p? 'แก้ไขล่าสุด '+fmtDT(p.updatedAt) : '';
  const n=p? sessionsOf(p.hn).length : 0;
  $('pDelete').textContent = n? 'ปิดใช้งาน' : 'ลบคนไข้';
  $('pErr').hidden=true; updAge();
  renderHistory(p); renderPatients();
  if(window.innerWidth<900) $('pFormBox').scrollIntoView({behavior:'smooth'});
}
function setFormMode(){
  const m=pui.mode, p=pui.editing? DB.patients[pui.editing] : null;
  $('pForm').querySelectorAll('fieldset').forEach(f=>f.disabled = m==='view');
  $('pForm').classList.toggle('viewmode', m==='view');
  $('pFormTitle').textContent = m==='view'? 'เวชระเบียน · '+fullName(p) : m==='edit'? 'แก้ไขเวชระเบียน · '+fullName(p) : 'ลงทะเบียนคนไข้ใหม่';
  $('pEdit').hidden = m!=='view';
  $('pSave').hidden = m==='view';
  $('pCancel').hidden = m==='view';
  $('pCancel').textContent = m==='edit'? 'ยกเลิกการแก้ไข' : 'ล้างฟอร์ม';
  $('pDelete').hidden = m!=='edit';
}
function renderHistory(p){
  if(!p){ $('histCount').textContent=''; $('pHistory').innerHTML='<p class="muted small">เลือกคนไข้จากรายการเพื่อดูประวัติการฟอก</p>'; return; }
  const list=sessionsOf(p.hn).sort((a,b)=>a.date===b.date?0:(a.date<b.date?1:-1));
  $('histCount').textContent='· '+fullName(p)+' (HN '+p.hn+') '+list.length+' ครั้ง';
  if(!list.length){ $('pHistory').innerHTML='<p class="muted small">ยังไม่มีการฟอก</p>'; return; }
  $('pHistory').innerHTML=sessionTable(list,{summary:true});
  wireGo($('pHistory'));
}
function sessionTable(list,opt){
  opt=opt||{};
  const byScheme={}; list.forEach(s=>byScheme[s.scheme]=(byScheme[s.scheme]||0)+1);
  const byMonth={}; list.forEach(s=>{ const m=s.date.slice(0,7); byMonth[m]=(byMonth[m]||0)+1; });
  const epo=list.filter(s=>s.drug).length, chk=list.filter(s=>s.stmHd).length;
  let h='';
  if(opt.summary) h+='<div class="chips" style="margin-bottom:10px">'+Object.entries(byScheme).map(([k,v])=>'<span class="chip">'+SCHEME_LABEL[k]+' <b>'+v+'</b></span>').join('')+'<span class="chip">ฉีดยา <b>'+epo+'</b></span><span class="chip">ยืนยัน STM แล้ว <b>'+chk+'</b></span>'+
    '<span class="chip">ล่าสุด <b>'+fmtDate(list[0].date)+'</b></span></div>'+
    '<div class="monthstrip">'+Object.keys(byMonth).sort().slice(-12).map(m=>'<span class="mcell"><span class="ml">'+monthLabel(m)+'</span><b>'+byMonth[m]+'</b></span>').join('')+'</div>';
  h+='<div class="tablebox histtable"><table><thead><tr><th>วันที่</th><th>วัน</th>'+(opt.patient?'<th>HN</th><th>ชื่อ-สกุล</th>':'')+'<th>รอบ-ที่นั่ง</th><th>สิทธิ์</th><th>ยา EPO</th><th class="num">จำนวน</th><th>หมายเหตุ</th><th>STM ฟอกเลือด</th><th>STM ฉีดยา</th><th>ผลตรวจ STM</th></tr></thead><tbody>'+
    list.map(s=>{ const pp=opt.patient?patientOf(s.hn):null; const st=s.stmResult; const cls=st==='ok'||st==='prev'?'ok':st==='warn'?'warn':st==='error'?'error':'pending';
      return '<tr><td class="mono"><button class="link" type="button" data-go="'+s.date+'">'+fmtDate(s.date)+'</button></td><td class="small">'+TH_DAYS[weekday(s.date)]+'</td>'+(opt.patient?'<td class="mono">'+esc(s.hn)+'</td><td>'+esc(pp?fullName(pp):s.name)+'</td>':'')+'<td class="mono">'+s.round+'-'+s.seat+'</td><td>'+schemePill(s.scheme,schemeText(s.scheme,s.schemeOther))+'</td><td class="small">'+(s.drug?esc(s.drug):'<span class="muted">ไม่ฉีด</span>')+'</td><td class="num">'+(s.drug?esc(s.qty):'')+'</td><td class="small">'+esc(s.note||'')+'</td><td class="stm">'+esc(s.stmHd||'')+'</td><td class="stm">'+esc(s.stmEpo||'')+'</td><td>'+(st?'<span class="st '+cls+'" title="'+esc(s.stmNote||'')+'">'+esc(STATUS_TXT[st]||st)+'</span>':'<span class="muted small">ยังไม่ตรวจ</span>')+'</td></tr>'; }).join('')+
    '</tbody></table></div>';
  return h;
}
function updAge(){ const v=parseDobInput($('f_dob').value); $('f_age').textContent = v===null? 'รูปแบบวันที่ไม่ถูกต้อง' : v? 'อายุ '+ageOf(v)+' ปี · '+fmtDate(v) : ''; $('f_age').className='hint2'+(v===null?' err':''); }
async function savePatient(e){
  e.preventDefault();
  const v=f=>$('f_'+f).value.trim();
  const errs=[];
  const hn=v('hn').replace(/\s/g,''); const k=hnKey(hn);
  if(!k) errs.push('ใส่ HN');
  const exists=DB.patients[k];
  if(exists && pui.editing!==k) errs.push('HN '+hn+' มีในทะเบียนแล้ว ('+fullName(exists)+')');
  if(!v('fname')) errs.push('ใส่ชื่อ');
  const cid=v('cid').replace(/\D/g,'');
  if(cid && cid.length!==13) errs.push('เลขบัตรประชาชนต้องมี 13 หลัก');
  if(cid){ const other=Object.values(DB.patients).find(p=>p.cid===cid && hnKey(p.hn)!==pui.editing); if(other) errs.push('เลขบัตรนี้ซ้ำกับ HN '+other.hn+' '+fullName(other)); }
  const dob=parseDobInput(v('dob')); if(dob===null) errs.push('วันเกิดใช้รูปแบบ วว/ดด/ปปปป เช่น 15/03/2501');
  const scheme=$('f_scheme').value; if(!scheme) errs.push('เลือกสิทธิ์ที่ใช้เบิก'); if(scheme==='OTHER' && !v('schemeOther')) errs.push('ระบุชื่อสิทธิ์อื่นๆ');
  const deathDate=readDate('f_deathDate'); if(deathDate===null) errs.push('วันที่เสียชีวิตใช้รูปแบบ วว/ดด/ปปปป');
  if(errs.length){ $('pErr').innerHTML=errs.map(esc).join('<br>'); $('pErr').hidden=false; return; }
  if(cid && !cidValid(cid) && !(await confirmBox('เลขบัตรประชาชนอาจไม่ถูกต้อง','<p>เลข '+fmtCid(cid)+' ไม่ผ่านการตรวจหลักสุดท้าย ตรวจอีกครั้งหรือบันทึกต่อ</p>','บันทึกต่อ'))) return;
  const now=nowIso();
  const oldK=pui.editing; const old=oldK? DB.patients[oldK] : null;
  if(old && oldK!==k){
    const n=sessionsOf(old.hn).length;
    if(n && !(await confirmBox('เปลี่ยน HN','<p>เปลี่ยน HN จาก '+esc(old.hn)+' เป็น '+esc(hn)+' ประวัติการฟอก '+n+' ครั้งจะเปลี่ยนตามด้วย</p>','เปลี่ยน HN'))) return;
    DB.sessions.forEach(s=>{ if(s.hnKey===oldK){ s.hn=hn; s.hnKey=k; } });
    delete DB.patients[oldK];
  }
  const drugId=$('f_drug').value==='__new'?'':$('f_drug').value;
  DB.patients[k]={...(old||{}), hn, cid, prefix:v('prefix'), fname:v('fname'), lname:v('lname'), dob:dob||'', scheme, schemeOther:scheme==='OTHER'?v('schemeOther'):'', drugId,
    docId:$('f_docId').value, phone:v('phone'), ec1Name:v('ec1Name'), ec1Rel:v('ec1Rel'), ec1Phone:v('ec1Phone'), ec2Name:v('ec2Name'), ec2Rel:v('ec2Rel'), ec2Phone:v('ec2Phone'), note:v('note'),
    deathDate:deathDate||'', deathPlace:v('deathPlace'), deathCause:$('f_deathCause').value.trim(),
    active:$('f_active').checked, createdAt:(old&&old.createdAt)||now, updatedAt:now};
  pui.dirty=false; persist(); refreshPatientList(); openPatient(k,'view',true);
  toast(old?'บันทึกการแก้ไขแล้ว':'ลงทะเบียน '+hn+' แล้ว');
}
async function deletePatient(){
  const k=pui.editing; const p=DB.patients[k]; if(!p) return;
  const n=sessionsOf(p.hn).length;
  if(n){ if(!(await confirmBox('ปิดใช้งานคนไข้','<p>'+esc(fullName(p))+' มีประวัติการฟอก '+n+' ครั้ง จึงลบไม่ได้ จะปิดใช้งานแทน (ไม่แสดงในรายการเลือกคนไข้ ประวัติยังอยู่)</p>','ปิดใช้งาน'))) return;
    p.active=false; p.updatedAt=nowIso(); }
  else { if(!(await confirmBox('ลบคนไข้','<p>ลบ HN '+esc(p.hn)+' '+esc(fullName(p))+' ออกจากทะเบียน</p>','ลบ','danger'))) return; delete DB.patients[k]; pui.editing=null; }
  pui.dirty=false; persist(); refreshPatientList(); openPatient(DB.patients[k]?k:null,'view',true); toast('บันทึกแล้ว');
}
async function newDrugInline(){
  const sc=$('f_scheme').value;
  const ok=await confirmBox('เพิ่มยาใหม่','<label class="f">ชื่อยา<input class="search" id="ndName" style="width:100%" autocomplete="off"></label><p class="muted small">จะใช้กับสิทธิ์ '+SCHEME_FULL[sc]+' แก้ไขสิทธิ์ที่ใช้ได้ภายหลังที่ “รายการยา EPO”</p>','เพิ่มยา');
  const name=(document.getElementById('ndName')?.value||'').trim();
  if(ok && name){
    let d=drugByName(name);
    if(!d){ d={id:uid(), name, schemes:[sc], active:true}; DB.drugs.push(d); persist(); }
    fillDrugSelect(sc,d.id); renderDrugs(); toast('เพิ่มยา '+name+' แล้ว');
  } else fillDrugSelect(sc, pui.editing&&DB.patients[pui.editing]?DB.patients[pui.editing].drugId:'');
}
function renderDrugs(){
  $('drugCount').textContent='('+DB.drugs.filter(d=>d.active!==false).length+' รายการ)';
  const use={}; Object.values(DB.patients).forEach(p=>{ if(p.drugId) use[p.drugId]=(use[p.drugId]||0)+1; });
  $('drugBody').innerHTML=DB.drugs.length? DB.drugs.map(d=>'<tr data-id="'+d.id+'"><td><input class="small-in" data-f="name" value="'+esc(d.name)+'" aria-label="ชื่อยา"></td><td class="row" style="gap:6px">'+SCHEMES.map(s=>'<label class="mini"><input type="checkbox" data-s="'+s+'"'+((d.schemes||[]).includes(s)?' checked':'')+'> '+SCHEME_LABEL[s]+'</label>').join('')+'</td><td class="num">'+(use[d.id]||0)+'</td><td><label class="mini"><input type="checkbox" data-f="active"'+(d.active!==false?' checked':'')+'> ใช้งาน</label></td><td>'+(use[d.id]?'':'<button class="link small" type="button" data-del="'+d.id+'">ลบ</button>')+'</td></tr>').join('')
    : '<tr><td colspan="5" class="empty">ยังไม่มีรายการยา</td></tr>';
  $('drugBody').querySelectorAll('tr[data-id]').forEach(tr=>{
    const d=DB.drugs.find(x=>x.id===tr.dataset.id);
    tr.querySelector('[data-f="name"]').addEventListener('change',e=>{ const n=e.target.value.trim(); const o=drugByName(n); if(!n||(o&&o!==d)){ toast(n?'มีชื่อยานี้แล้ว':'ชื่อยาว่างไม่ได้'); e.target.value=d.name; return; } d.name=n; persist(); toast('บันทึกชื่อยาแล้ว'); });
    tr.querySelectorAll('[data-s]').forEach(c=>c.addEventListener('change',()=>{ d.schemes=[...tr.querySelectorAll('[data-s]:checked')].map(x=>x.dataset.s); persist(); }));
    tr.querySelector('[data-f="active"]').addEventListener('change',e=>{ d.active=e.target.checked; persist(); });
  });
  $('drugBody').querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{ DB.drugs=DB.drugs.filter(x=>x.id!==b.dataset.del); persist(); renderDrugs(); });
  $('drugNewSchemes').innerHTML=SCHEMES.map(s=>'<label class="mini"><input type="checkbox" value="'+s+'"'+(s==='SOCD'||s==='COCD'?' checked':'')+'> '+SCHEME_LABEL[s]+'</label>').join('');
}
function addDrug(e){
  e.preventDefault(); const n=$('drugName').value.trim(); if(!n) return;
  if(drugByName(n)){ toast('มียานี้แล้ว'); return; }
  DB.drugs.push({id:uid(), name:n, schemes:[...$('drugNewSchemes').querySelectorAll('input:checked')].map(x=>x.value), active:true});
  $('drugName').value=''; persist(); renderDrugs(); fillDrugSelect($('f_scheme').value, $('f_drug').value); toast('เพิ่มยา '+n+' แล้ว');
}
