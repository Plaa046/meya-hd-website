/* doctors.js — Doctor registry (used by patients and sessions) */
/* =================================================================== */
/* ---------- doctor registry ---------- */
function stripDocPrefix(s){ return clean(s).replace(/^(ศ\.?\s*นพ\.|รศ\.?\s*นพ\.|ผศ\.?\s*นพ\.|ศ\.?\s*พญ\.|รศ\.?\s*พญ\.|ผศ\.?\s*พญ\.|นพ\.|พญ\.|พ\.|แพทย์หญิง|นายแพทย์|แพทย์|dr\.?)\s*/i,'').replace(/\s+/g,' ').trim(); }
function docById(id){ return id? (DB.doctors||[]).find(d=>d.id===id)||null : null; }
function docLabel(d){ return d? [d.fname,d.lname].filter(Boolean).join(' ') : ''; }
function docLabelId(id){ return docLabel(docById(id)); }
function docName(p){ return p? docLabelId(p.docId) : ''; }
function findDoctorByText(t){
  const f=stripDocPrefix(t); if(!f) return null; const L=DB.doctors||[];
  const full=L.find(d=>docLabel(d)===f); if(full) return full;
  const byF=L.filter(d=>d.fname===f); if(byF.length) return byF.find(d=>d.active!==false)||byF[0];
  const lic=L.find(d=>d.license && d.license===f); return lic||null;
}
function ensureDoctor(fname,lname,license){
  fname=stripDocPrefix(fname); lname=clean(lname); license=clean(license); if(!fname) return null;
  const L=DB.doctors;
  let d=(license && L.find(x=>x.license===license)) || L.find(x=>x.fname===fname && (x.lname||'')===lname);
  if(!d && !lname){ const c=L.filter(x=>x.fname===fname); if(c.length) d=c[0]; }
  if(!d && lname){ d=L.find(x=>x.fname===fname && !x.lname); if(d) d.lname=lname; }
  if(d){ if(license && !d.license) d.license=license; return d; }
  d={id:uid(), fname, lname, license, cid:'', rates:{}, active:true, note:'', createdAt:nowIso(), updatedAt:nowIso()}; L.push(d); return d;
}
function repairNames(){
  let fixed=0; const byK={};
  DB.sessions.forEach(x=>{ const n=clean(x.name); if(n && !/^\d+$/.test(n) && !byK[x.hnKey]) byK[x.hnKey]=n; });
  for(const [k,p] of Object.entries(DB.patients)){
    if(clean(p.fname)) continue; const n=byK[k]||clean(p.name); if(!n) continue;
    const t=splitThaiName(n); p.prefix=p.prefix||t.prefix; p.fname=t.fname; if(!clean(p.lname)) p.lname=t.lname; fixed++;
  }
  DB.sessions.forEach(x=>{ if(!clean(x.name)){ const pp=DB.patients[x.hnKey]; if(pp&&clean(pp.fname)) x.name=fullName(pp); } });
  return fixed;
}
function ptMissing(p){ const m=[]; if(noName(p)) m.push('ชื่อ'); if(!p.dob) m.push('วันเกิด'); return m; }
function repairFromSessions(){
  const by={}; DB.sessions.forEach(x=>{ (by[x.hnKey]=by[x.hnKey]||[]).push(x); });
  const r={scheme:0,drug:0,doc:0,newDrugs:0};
  const findDrug=n=>DB.drugs.find(d=>d.name.toLowerCase().replace(/\s/g,'')===String(n).toLowerCase().replace(/\s/g,''));
  for(const [k,p] of Object.entries(DB.patients)){
    const L=(by[k]||[]).slice().sort((a,b)=>a.date<b.date?1:-1); if(!L.length) continue;
    if(!p.scheme){ const x=L.find(x=>x.scheme); if(x){ p.scheme=x.scheme; if(x.scheme==='OTHER') p.schemeOther=x.schemeOther||''; r.scheme++; } }
    if(!drugById(p.drugId)){ const x=L.find(x=>clean(x.drug)); if(x){ let d=findDrug(x.drug); if(!d){ d={id:uid(),name:clean(x.drug),schemes:[],active:true}; DB.drugs.push(d); r.newDrugs++; } p.drugId=d.id; r.drug++; } }
    if(!p.docId || !docById(p.docId)){ const cnt={}; L.forEach(x=>{ if(x.doctorId&&docById(x.doctorId)) cnt[x.doctorId]=(cnt[x.doctorId]||0)+1; }); const best=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0]; if(best){ p.docId=best[0]; r.doc++; } }
  }
  return r;
}
let REPAIR_INFO=null;
function noName(p){ return !p || !clean(p.fname); }
function pName(p,alt){ return !noName(p)? fullName(p) : (clean(alt)||'(ไม่มีชื่อ)'); }
function migrateDoctors(){
  DB.doctors=DB.doctors||[];
  DB.doctors.forEach(d=>{ d.rates=d.rates||{}; });
  for(const p of Object.values(DB.patients)){
    if(p.docId && !docById(p.docId)) p.docId='';
    if(!p.docId && p.docFname){ const d=ensureDoctor(p.docFname,p.docLname,p.docLicense); if(d) p.docId=d.id; }
    else if(p.docId && p.docLicense){ const d=docById(p.docId); if(d && !d.license) d.license=p.docLicense; }
    delete p.docFname; delete p.docLname; delete p.docLicense;
    if(p.docId==null) p.docId='';
  }
  for(const s of DB.sessions){
    if(s.doctorId && !docById(s.doctorId)) s.doctorId='';
    if(!s.doctorId && s.doctor){ const d=findDoctorByText(s.doctor)||ensureDoctor(s.doctor,'',''); if(d) s.doctorId=d.id; }
    delete s.doctor;
  }
}
function activeDoctors(){ return (DB.doctors||[]).filter(d=>d.active!==false).sort((a,b)=>docLabel(a).localeCompare(docLabel(b),'th')); }
function doctorOptions(cur,blank){ const L=activeDoctors(); const c=docById(cur); if(c && c.active===false) L.push(c);
  return '<option value="">'+(blank||'— ไม่ระบุ —')+'</option>'+L.map(d=>'<option value="'+d.id+'"'+(d.id===cur?' selected':'')+'>'+esc(docLabel(d))+(d.license?' (ว.'+esc(d.license)+')':'')+(d.active===false?' (ปิดใช้งาน)':'')+'</option>').join(''); }
function refreshDoctorLists(){ /* doctor pickers are rendered from the registry each time */ }
function fillDocSelect(cur){ $('f_docId').innerHTML=doctorOptions(cur,'— ยังไม่ระบุแพทย์ —'); $('f_docId').value=cur||''; docHint(); }
function docHint(){ const d=docById($('f_docId').value); $('f_docHint').textContent= d? ('ว.'+(d.license||' -')+' · DF '+(dfText(d)||'ยังไม่ได้ตั้ง')) : ''; }
function dfText(d){ return SCHEMES.filter(s=>d.rates&&d.rates[s]!=null&&d.rates[s]!=='').map(s=>SCHEME_LABEL[s]+' '+fmtB(d.rates[s])).join(' · '); }
function renderDoctors(){
  const L=(DB.doctors||[]).slice().sort((a,b)=>(a.active===false)-(b.active===false)||docLabel(a).localeCompare(docLabel(b),'th'));
  $('docCount').textContent='('+L.filter(d=>d.active!==false).length+' คน)';
  const pat={}, ses={}; Object.values(DB.patients).forEach(p=>{ if(p.docId) pat[p.docId]=(pat[p.docId]||0)+1; }); DB.sessions.forEach(s=>{ if(s.doctorId) ses[s.doctorId]=(ses[s.doctorId]||0)+1; });
  $('docBody').innerHTML= L.length? L.map(d=>'<tr class="click" data-id="'+d.id+'" tabindex="0"><td><b>'+esc(docLabel(d))+'</b>'+(d.active===false?' <span class="muted small">(ปิดใช้งาน)</span>':'')+'</td><td class="mono">'+esc(d.license||'-')+'</td><td class="small">'+(SCHEMES.filter(s=>d.rates&&d.rates[s]!=null&&d.rates[s]!=='').map(s=>schemePill(s)+' <span class="mono">'+fmtB(d.rates[s])+'</span>').join(' ')||'<span class="err">ยังไม่ได้ตั้ง DF</span>')+'</td><td class="num">'+(pat[d.id]||0)+'</td><td class="num">'+(ses[d.id]||0)+'</td><td><button class="link small" type="button" data-docedit="'+d.id+'">แก้ไข</button></td></tr>').join('')
    : '<tr><td colspan="6" class="empty">ยังไม่มีแพทย์ กด “+ เพิ่มแพทย์”</td></tr>';
  $('docBody').querySelectorAll('tr[data-id]').forEach(tr=>{ const go=()=>editDoctor(tr.dataset.id); tr.onclick=go; tr.onkeydown=e=>{ if(e.key==='Enter') go(); }; });
}
async function editDoctor(id){
  const d=docById(id); const r=d? d.rates||{} : {};
  const html='<div class="form">'+
    '<label class="f">ชื่อแพทย์ *<input id="dc_fname" value="'+esc(d?d.fname:'')+'" autocomplete="off"></label>'+
    '<label class="f">นามสกุลแพทย์<input id="dc_lname" value="'+esc(d?d.lname:'')+'" autocomplete="off"></label>'+
    '<label class="f">เลข ว.<input id="dc_license" class="mono" value="'+esc(d?d.license:'')+'" autocomplete="off"></label>'+
    '<label class="f">เลขบัตรประชาชน<input id="dc_cid" class="mono" inputmode="numeric" maxlength="17" value="'+esc(d&&d.cid?fmtCid(d.cid):'')+'" autocomplete="off"></label></div>'+
    '<h3 style="margin:14px 0 6px">ค่าตอบแทนแพทย์ (DF) ต่อการฟอก 1 ครั้ง แยกตามสิทธิ์</h3><p class="small muted">ติ๊กสิทธิ์ที่แพทย์รับดูแล แล้วใส่ DF เป็นบาทต่อครั้ง (ใส่ 0 ได้)</p>'+
    '<div class="tablebox"><table><thead><tr><th>รับสิทธิ์</th><th>สิทธิ์</th><th>DF (บาท/ครั้ง)</th></tr></thead><tbody>'+
    SCHEMES.map(s=>{ const on=r[s]!=null&&r[s]!==''; return '<tr><td><input type="checkbox" class="dc_on" data-s="'+s+'"'+(on?' checked':'')+' aria-label="รับสิทธิ์ '+SCHEME_FULL[s]+'"></td><td>'+schemePill(s)+' '+esc(SCHEME_FULL[s])+'</td><td><input class="num mono dc_rate" data-s="'+s+'" type="number" min="0" step="0.01" value="'+(on?esc(r[s]):'')+'" '+(on?'':'disabled')+' aria-label="DF '+SCHEME_FULL[s]+'"></td></tr>'; }).join('')+
    '</tbody></table></div><div class="form" style="margin-top:10px"><label class="f wide">หมายเหตุ<input id="dc_note" value="'+esc(d?d.note||'':'')+'"></label><label class="f chk wide"><input type="checkbox" id="dc_active"'+(!d||d.active!==false?' checked':'')+'> ใช้งานอยู่ (แสดงเป็นตัวเลือก)</label></div><div class="formerr" id="dc_err" hidden></div>';
  const btns=[{label:'ยกเลิก',value:false}]; if(d) btns.push({label:'ลบ / ปิดใช้งาน',value:'del',cls:'danger'}); btns.push({label:'บันทึก',value:true,cls:'primary'});
  const pr=modal(d?'แก้ไขแพทย์ · '+docLabel(d):'เพิ่มแพทย์',html,btns);
  document.querySelectorAll('#mBody .dc_on').forEach(c=>c.onchange=()=>{ const i=document.querySelector('#mBody .dc_rate[data-s="'+c.dataset.s+'"]'); i.disabled=!c.checked; if(c.checked&&i.value==='') i.focus(); });
  // keep the modal open on validation errors
  const saveBtn=[...document.querySelectorAll('#mBtns button')].find(b=>b.textContent==='บันทึก');
  let payload=null;
  saveBtn.addEventListener('click',ev=>{
    const g=id=>document.getElementById(id).value.trim(); const errs=[];
    const fname=stripDocPrefix(g('dc_fname')); if(!fname) errs.push('ใส่ชื่อแพทย์');
    const cid=g('dc_cid').replace(/\D/g,''); if(cid && cid.length!==13) errs.push('เลขบัตรประชาชนต้องมี 13 หลัก');
    const lic=g('dc_license'); if(lic){ const o=DB.doctors.find(x=>x.license===lic&&x.id!==(d&&d.id)); if(o) errs.push('เลข ว. นี้ซ้ำกับ '+docLabel(o)); }
    const o2=DB.doctors.find(x=>x.fname===fname&&(x.lname||'')===g('dc_lname')&&x.id!==(d&&d.id)); if(o2) errs.push('มีแพทย์ชื่อนี้แล้ว');
    const rates={}; document.querySelectorAll('#mBody .dc_on:checked').forEach(c=>{ const v=document.querySelector('#mBody .dc_rate[data-s="'+c.dataset.s+'"]').value; if(v===''||+v<0) errs.push('ใส่ DF ของสิทธิ์ '+SCHEME_LABEL[c.dataset.s]); else rates[c.dataset.s]=+v; });
    if(errs.length){ ev.stopImmediatePropagation(); const e=document.getElementById('dc_err'); e.innerHTML=errs.map(esc).join('<br>'); e.hidden=false; return; }
    payload={fname, lname:g('dc_lname'), license:lic, cid, rates, note:g('dc_note'), active:document.getElementById('dc_active').checked};
  },{capture:true});
  const v=await pr;
  if(v==='del'){
    const used=Object.values(DB.patients).some(p=>p.docId===d.id)||DB.sessions.some(s=>s.doctorId===d.id);
    if(used){ if(!(await confirmBox('ปิดใช้งานแพทย์','<p>'+esc(docLabel(d))+' มีคนไข้หรือการฟอกที่อ้างถึงอยู่ จึงลบไม่ได้ จะปิดใช้งานแทน (ไม่แสดงเป็นตัวเลือก ประวัติและรายงาน DF ยังอยู่)</p>','ปิดใช้งาน'))) return; d.active=false; }
    else { if(!(await confirmBox('ลบแพทย์','<p>ลบ '+esc(docLabel(d))+'</p>','ลบ','danger'))) return; DB.doctors=DB.doctors.filter(x=>x.id!==d.id); }
    persist(); renderDoctors(); toast('บันทึกแล้ว'); return;
  }
  if(v!==true || !payload) return;
  if(d) Object.assign(d,payload,{updatedAt:nowIso()}); else DB.doctors.push({id:uid(),...payload,createdAt:nowIso(),updatedAt:nowIso()});
  persist(); renderDoctors(); if(pui && (pui.mode==='edit'||pui.mode==='new')) fillDocSelect($('f_docId').value); toast(d?'บันทึกข้อมูลแพทย์แล้ว':'เพิ่มแพทย์แล้ว');
}
