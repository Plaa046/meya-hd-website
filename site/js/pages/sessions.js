/* sessions.js — Page: บันทึกการฟอก (daily dialysis entry by round/seat) */
/* =================================================================== */
/* ======================= SESSIONS (daily entry) ==================== */
const day={date:null, rounds:null, editing:false, dirty:false, round:1, isNew:true};
function loadDay(date){
  day.date=date; day.dirty=false;
  const list=DB.sessions.filter(s=>s.date===date);
  day.rounds={1:[],2:[],3:[],4:[]};
  for(const s of list){ const o={...s}; if(o.doctorId==null){ const pp=patientOf(s.hn); o.doctorId=pp&&pp.docId||''; } (day.rounds[s.round]||(day.rounds[s.round]=[])).push(o); }
  ROUNDS.forEach(r=>day.rounds[r].sort((a,b)=>a.seat-b.seat));
  day.isNew=!list.length; day.editing=!list.length;
  if(!day.rounds[day.round].length){ const f=ROUNDS.find(r=>day.rounds[r].length); if(f) day.round=f; }
}
async function guardDirty(){
  if(!day.dirty) return true;
  return await confirmBox('ยังไม่ได้บันทึก','<p>รายการของวันที่ '+fmtDate(day.date)+' ยังไม่ได้บันทึก ถ้าออกตอนนี้ การแก้ไขจะหาย</p>','ออกโดยไม่บันทึก','danger');
}
async function changeDate(d){ if(!d) return; if(d===day.date && day.rounds){ setDate('dDate',d); return; } if(!(await guardDirty())) { setDate('dDate',day.date); return; } loadDay(d); renderDay(); }
function markDirty(){ if(!day.dirty){ day.dirty=true; renderDayHeader(); } }
function renderDayHeader(){
  setDate('dDate',day.date);
  $('dLabel').textContent='วัน'+TH_DAYS[weekday(day.date)]+' '+fmtDate(day.date);
  const total=ROUNDS.reduce((a,r)=>a+day.rounds[r].filter(x=>x.hn).length,0);
  const epo=ROUNDS.reduce((a,r)=>a+day.rounds[r].filter(x=>x.hn&&x.drug).length,0);
  let st;
  if(day.editing) st='<span class="tag edit">'+(day.isNew?'วันใหม่ ยังไม่บันทึก':'กำลังแก้ไข')+'</span>'+(day.dirty?' <span class="muted small">มีการเปลี่ยนแปลงที่ยังไม่บันทึก</span>':'');
  else st='<span class="tag keep">บันทึกแล้ว</span> <span class="muted small">'+(()=>{ const t=ROUNDS.flatMap(r=>day.rounds[r]).map(x=>x.savedAt).filter(Boolean).sort().pop(); return t?'บันทึกล่าสุด '+fmtDT(t):''; })()+'</span>';
  $('dayState').innerHTML=st+'<span class="daysum">คนไข้ <b>'+total+'</b> คน · ฉีดยา <b>'+epo+'</b></span>';
  const A=$('dayActions'); let h='';
  if(day.editing){
    h+='<button class="btn" type="button" id="aCopyFrom">คัดลอกคิวจากวันอื่น</button>';
    if(!day.isNew) h+='<button class="btn" type="button" id="aCancel">ยกเลิกการแก้ไข</button>';
    h+='<button class="btn primary" type="button" id="aSave">บันทึก</button>';
  } else {
    h+='<button class="btn" type="button" id="aImport" title="นำเข้าการฟอกจากไฟล์ Excel (รูปแบบ Data)">นำเข้า Excel</button><button class="btn" type="button" id="aCopyTo">คัดลอกคิวไปวันอื่น</button><button class="btn primary" type="button" id="aEdit">แก้ไข</button>';
  }
  A.innerHTML=h;
  if($('aSave')) $('aSave').onclick=saveDay;
  if($('aEdit')) $('aEdit').onclick=()=>{ day.editing=true; renderDay(); };
  if($('aCancel')) $('aCancel').onclick=async()=>{ if(day.dirty && !(await confirmBox('ยกเลิกการแก้ไข','<p>การเปลี่ยนแปลงที่ยังไม่บันทึกจะหาย</p>','ยกเลิกการแก้ไข','danger'))) return; loadDay(day.date); renderDay(); };
  if($('aCopyTo')) $('aCopyTo').onclick=copyTo;
  if($('aImport')) $('aImport').onclick=async()=>{ const v=await modal('นำเข้าการฟอกจาก Excel','<p>เลือกไฟล์ Excel ที่มีคอลัมน์ No., Date, Shift, Seat, HNno., Name-Surname, EPO_Name, EPO_no., Nephologist, Sponser_list ระบบจะหาชีตที่มีหัวคอลัมน์นี้ให้เอง</p><p class="small muted">ข้ามอัตโนมัติ: คนไข้ที่มีการฟอกในวันเดียวกันแล้ว และที่นั่งที่มีคนอื่นอยู่ คนไข้ที่ยังไม่มีในเวชระเบียนจะถูกเพิ่มให้</p>',[{label:'ดาวน์โหลด Template',value:'tpl'},{label:'เลือกไฟล์ Excel',value:'pick',cls:'primary'}]); if(v==='tpl') sessionTemplate(); if(v==='pick') $('sImportFile').click(); };
  if($('aCopyFrom')) $('aCopyFrom').onclick=copyFrom;
}
function renderDay(){
  if(!day.date) loadDay(todayYmd());
  renderDayHeader();
  $('roundTabs').innerHTML=ROUNDS.map(r=>{ const n=day.rounds[r].filter(x=>x.hn).length; return '<button type="button" role="tab" aria-selected="'+(day.round===r)+'" data-r="'+r+'">รอบ '+r+' <span class="cnt">'+n+'/'+MAXSEAT+'</span></button>'; }).join('');
  $('roundTabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{ day.round=+b.dataset.r; renderDay(); });
  renderRound();
}
function seatOptions(rows, cur){
  const used=new Set(rows.map(x=>x.seat));
  let h=''; for(let i=1;i<=MAXSEAT;i++){ if(used.has(i)&&i!==cur) continue; h+='<option value="'+i+'"'+(i===cur?' selected':'')+'>'+i+'</option>'; }
  return h;
}
function drugOptions(sc, cur){
  const list=drugsFor(sc).map(d=>d.name);
  if(cur && !list.includes(cur)) list.unshift(cur);
  return '<option value="">— ไม่ฉีด —</option>'+list.map(n=>'<option'+(n===cur?' selected':'')+'>'+esc(n)+'</option>').join('');
}
function dupHns(){
  const c={}; ROUNDS.forEach(r=>day.rounds[r].forEach(x=>{ if(x.hnKey) (c[x.hnKey]=c[x.hnKey]||[]).push(r+'-'+x.seat); }));
  return Object.fromEntries(Object.entries(c).filter(([k,v])=>v.length>1));
}
function stmBadge(x){
  if(!x.stmResult) return '<span class="muted small">ยังไม่ตรวจ</span>';
  const cls=x.stmResult==='ok'||x.stmResult==='prev'?'ok':x.stmResult==='warn'?'warn':x.stmResult==='error'?'error':'pending';
  return '<span class="st '+cls+'" title="'+esc(x.stmNote||'')+'">'+esc(x.stmHd||STATUS_TXT[x.stmResult]||'')+'</span>'+(x.stmEpo?'<div class="small mono muted">ยา: '+esc(x.stmEpo)+'</div>':'');
}
function renderRound(){
  const rows=day.rounds[day.round]; const dups=dupHns();
  const B=$('roundBody');
  if(!day.editing){
    const list=rows.filter(x=>x.hn);
    B.innerHTML=list.length? '<div class="tablebox"><table class="seats"><thead><tr><th class="num">ที่นั่ง</th><th>HN</th><th>ชื่อ-สกุล</th><th>สิทธิ์</th><th>แพทย์</th><th>ยา EPO</th><th class="num">จำนวน</th><th>หมายเหตุ</th><th>STM</th></tr></thead><tbody>'+
      list.map(x=>{ const p=patientOf(x.hn); return '<tr><td class="num">'+x.seat+'</td><td class="mono">'+esc(x.hn)+'</td><td>'+esc(pName(p,x.name))+'</td><td>'+schemePill(x.scheme,schemeText(x.scheme,x.schemeOther))+'</td><td class="small">'+(x.doctorId?esc(docLabelId(x.doctorId)):'<span class="muted">-</span>')+(x.doctorId&&p&&p.docId&&x.doctorId!==p.docId?' <span class="tag edit" title="แพทย์ประจำตัว: '+esc(docName(p))+'">เฉพาะครั้งนี้</span>':'')+'</td><td>'+(x.drug?esc(x.drug):'<span class="muted">ไม่ฉีด</span>')+'</td><td class="num">'+(x.drug?esc(x.qty):'')+'</td><td class="small">'+esc(x.note||'')+'</td><td>'+stmBadge(x)+'</td></tr>'; }).join('')+
      '</tbody></table></div>' : '<div class="empty">รอบ '+day.round+' ไม่มีคนไข้ กด “แก้ไข” เพื่อเพิ่มที่นั่ง</div>';
    return;
  }
  let h='<div class="tablebox"><table class="seats edit"><thead><tr><th>ที่นั่ง</th><th>ค้นหาคนไข้ (HN หรือชื่อ)</th><th>ชื่อ-สกุล</th><th>สิทธิ์ครั้งนี้</th><th>แพทย์</th><th>ยา EPO</th><th>จำนวน</th><th>หมายเหตุ</th><th></th></tr></thead><tbody>';
  if(!rows.length) h+='<tr><td colspan="9" class="empty">ยังไม่มีที่นั่งในรอบนี้ กด “+ เพิ่มที่นั่ง”</td></tr>';
  rows.forEach((x,i)=>{
    const p=x.hn?patientOf(x.hn):null; const dup=x.hnKey&&dups[x.hnKey];
    h+='<tr data-i="'+i+'" class="'+(dup?'duprow':'')+'">'+
      '<td><select class="sel seatsel" data-f="seat" aria-label="ที่นั่ง">'+seatOptions(rows,x.seat)+'</select></td>'+
      '<td><input class="pick mono" data-f="pick" list="dlPatients" value="'+esc(x.hn||'')+'" placeholder="พิมพ์ HN หรือชื่อ" aria-label="ค้นหาคนไข้" autocomplete="off">'+(x._err?'<div class="err small">'+esc(x._err)+'</div>':'')+(dup?'<div class="err small">คนไข้นี้อยู่หลายที่นั่งในวันเดียวกัน ('+dup.join(', ')+')</div>':'')+'</td>'+
      '<td>'+(x.hn? '<b>'+esc(pName(p,x.name))+'</b>'+(p&&p.active===false?' <span class="muted small">(ปิดใช้งาน)</span>':'') : '<span class="muted">-</span>')+'</td>'+
      '<td><select class="sel" data-f="scheme" aria-label="สิทธิ์" '+(x.hn?'':'disabled')+'>'+SCHEMES.map(s=>'<option value="'+s+'"'+(s===x.scheme?' selected':'')+'>'+SCHEME_LABEL[s]+'</option>').join('')+'</select>'+
        (x.scheme==='OTHER'?'<input class="small-in" data-f="schemeOther" value="'+esc(x.schemeOther||'')+'" placeholder="ระบุ" aria-label="ระบุสิทธิ์">':'')+'</td>'+
      '<td><select class="sel docin" data-f="doctor" aria-label="แพทย์" '+(x.hn?'':'disabled')+'>'+doctorOptions(x.doctorId)+'</select>'+(x.hn&&p&&p.docId&&x.doctorId!==p.docId?'<div class="small"><span class="tag edit">เฉพาะครั้งนี้</span> <button type="button" class="link small" data-docreset="'+i+'">ใช้แพทย์ประจำตัว</button></div>':'')+'</td>'+
      '<td><select class="sel" data-f="drug" aria-label="ยา EPO" '+(x.hn?'':'disabled')+'>'+drugOptions(x.scheme,x.drug)+'</select></td>'+
      '<td><input class="qty mono" data-f="qty" type="number" min="0" step="0.5" value="'+(x.drug?esc(x.qty):'')+'" '+(x.drug?'':'disabled')+' aria-label="จำนวนที่ฉีด"></td>'+
      '<td><input class="small-in" data-f="note" value="'+esc(x.note||'')+'" aria-label="หมายเหตุ"></td>'+
      '<td><button class="link small" type="button" data-del="'+i+'">ลบ</button></td></tr>';
  });
  h+='</tbody></table></div><div class="row" style="margin-top:10px"><button class="btn" type="button" id="addSeat" '+(rows.length>=MAXSEAT?'disabled':'')+'>+ เพิ่มที่นั่ง</button><button class="btn" type="button" id="fillSeats" '+(rows.length>=MAXSEAT?'disabled':'')+'>เพิ่มจนครบ '+MAXSEAT+' ที่นั่ง</button><span class="muted small">ที่นั่งที่ไม่ได้เลือกคนไข้จะไม่ถูกบันทึก</span></div>';
  B.innerHTML=h;
  B.querySelectorAll('tr[data-i]').forEach(tr=>{
    const i=+tr.dataset.i, x=rows[i];
    tr.querySelectorAll('[data-f]').forEach(el=>{
      const f=el.dataset.f;
      const ev = (f==='pick'||f==='seat'||f==='scheme'||f==='drug'||f==='doctor')? 'change' : 'input';
      el.addEventListener(ev,()=>{
        if(f==='pick'){ pickPatient(x, el.value); renderDay(); markDirty(); return; }
        if(f==='seat'){ x.seat=+el.value; rows.sort((a,b)=>a.seat-b.seat); renderRound(); markDirty(); return; }
        if(f==='scheme'){ x.scheme=el.value; if(x.scheme!=='OTHER') x.schemeOther=''; renderRound(); markDirty(); return; }
        if(f==='drug'){ x.drug=el.value; x.qty = x.drug ? (x.qty||1) : ''; renderRound(); markDirty(); return; }
        if(f==='qty'){ x.qty=el.value; markDirty(); return; }
        if(f==='note'){ x.note=el.value; markDirty(); return; }
        if(f==='doctor'){ x.doctorId=el.value; renderRound(); markDirty(); return; }
        if(f==='schemeOther'){ x.schemeOther=el.value; markDirty(); return; }
      });
    });
  });
  B.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{ rows.splice(+b.dataset.del,1); renderDay(); markDirty(); });
  B.querySelectorAll('[data-docreset]').forEach(b=>b.onclick=()=>{ const x=rows[+b.dataset.docreset]; const pp=patientOf(x.hn); x.doctorId=pp&&pp.docId||''; renderRound(); markDirty(); });
  if($('addSeat')) $('addSeat').onclick=()=>{ addSeat(rows); renderDay(); markDirty(); const ins=B.querySelectorAll('input.pick'); if(ins.length) ins[ins.length-1].focus(); };
  if($('fillSeats')) $('fillSeats').onclick=()=>{ while(rows.length<MAXSEAT) addSeat(rows); renderDay(); markDirty(); };
}
function addSeat(rows){ const used=new Set(rows.map(x=>x.seat)); let s=1; while(used.has(s)&&s<=MAXSEAT) s++; if(s>MAXSEAT) return; rows.push({id:null,seat:s,hn:'',hnKey:'',name:'',scheme:'',schemeOther:'',doctorId:'',drug:'',qty:'',note:''}); rows.sort((a,b)=>a.seat-b.seat); }
function findPatient(q){
  q=String(q||'').trim(); if(!q) return {p:null};
  const byHn=patientOf(q); if(byHn && /^\d+$/.test(q.replace(/\s/g,''))) return {p:byHn};
  const ql=q.toLowerCase(); const qd=q.replace(/\D/g,'');
  const hits=Object.values(DB.patients).filter(p=>p.active!==false && (fullName(p).toLowerCase().includes(ql) || (qd.length>=3 && p.hn.includes(qd))));
  if(hits.length===1) return {p:hits[0]};
  return {p:null, n:hits.length};
}
function pickPatient(x, q){
  x._err='';
  if(!String(q).trim()){ Object.assign(x,{hn:'',hnKey:'',name:'',scheme:'',schemeOther:'',doctorId:'',drug:'',qty:''}); return; }
  const {p,n}=findPatient(q);
  if(!p){ x._err = n>1? 'พบ '+n+' คน พิมพ์ให้ละเอียดขึ้น หรือเลือกจากรายการ' : 'ไม่พบคนไข้ “'+q+'” ในทะเบียน ลงทะเบียนก่อนที่หน้าเวชระเบียน'; x.hn=''; x.hnKey=''; x.name=''; return; }
  const d=drugById(p.drugId);
  Object.assign(x,{hn:p.hn, hnKey:hnKey(p.hn), name:fullName(p), scheme:p.scheme||'', schemeOther:p.schemeOther||'', doctorId:p.docId||'', drug:d?d.name:'', qty:d?1:''});
}
async function saveDay(){
  const all=ROUNDS.flatMap(r=>day.rounds[r].map(x=>({...x,round:r})));
  const filled=all.filter(x=>x.hn);
  const dups=dupHns();
  if(Object.keys(dups).length){ await modal('บันทึกไม่ได้','<p>คนไข้คนเดียวกันฟอกวันเดียวกันได้ครั้งเดียว มีคนไข้อยู่หลายที่นั่ง:</p><ul>'+Object.entries(dups).map(([k,v])=>'<li>HN '+esc(DB.patients[k]?DB.patients[k].hn:k)+' '+esc(fullName(DB.patients[k]))+' ที่นั่ง (รอบ-ที่นั่ง) '+v.join(', ')+'</li>').join('')+'</ul>',[{label:'กลับไปแก้ไข',value:true,cls:'primary'}]); return; }
  const bad=filled.filter(x=>x.drug && !(+x.qty>0));
  if(bad.length){ await modal('บันทึกไม่ได้','<p>ใส่จำนวนที่ฉีดให้ครบ (รอบ-ที่นั่ง '+bad.map(x=>x.round+'-'+x.seat).join(', ')+')</p>',[{label:'กลับไปแก้ไข',value:true,cls:'primary'}]); return; }
  const noScheme=filled.filter(x=>!x.scheme);
  if(noScheme.length){ await modal('บันทึกไม่ได้','<p>เลือกสิทธิ์ให้ครบ (รอบ-ที่นั่ง '+noScheme.map(x=>x.round+'-'+x.seat).join(', ')+')</p>',[{label:'กลับไปแก้ไข',value:true,cls:'primary'}]); return; }
  const unresolved=all.filter(x=>!x.hn && x._err);
  if(unresolved.length && !(await confirmBox('มีช่องที่ยังเลือกคนไข้ไม่สำเร็จ','<p>ที่นั่ง '+unresolved.map(x=>x.round+'-'+x.seat).join(', ')+' ยังไม่ได้เลือกคนไข้ ที่นั่งเหล่านี้จะไม่ถูกบันทึก</p>','บันทึกต่อ'))) return;
  const old=DB.sessions.filter(s=>s.date===day.date);
  const oldByKey=new Map(old.map(s=>[s.hnKey,s]));
  const now=nowIso();
  const fresh=filled.map(x=>{
    const prev=(x.id && old.find(s=>s.id===x.id)) || oldByKey.get(x.hnKey);
    const keepStm = prev && prev.hnKey===x.hnKey;
    return {id:(prev&&prev.id)||uid(), date:day.date, round:x.round, seat:x.seat, hn:x.hn, hnKey:x.hnKey, name:x.name, scheme:x.scheme, schemeOther:x.scheme==='OTHER'?(x.schemeOther||''):'',
      doctorId:x.doctorId||'', drug:x.drug||'', qty:x.drug? +x.qty : '', note:x.note||'',
      stmHd:keepStm?prev.stmHd||'':'', stmEpo:keepStm?prev.stmEpo||'':'', stmResult:keepStm?prev.stmResult||'':'', stmNote:keepStm?prev.stmNote||'':'', stmCheckedAt:keepStm?prev.stmCheckedAt||'':'',
      createdAt:(prev&&prev.createdAt)||now, savedAt:now};
  });
  DB.sessions=DB.sessions.filter(s=>s.date!==day.date).concat(fresh);
  persist(); refreshDoctorLists(); loadDay(day.date); day.editing=false; renderDay();
  toast('บันทึกวันที่ '+fmtDate(day.date)+' แล้ว '+fresh.length+' คน');
}
function copyRows(fromDate){
  const src=DB.sessions.filter(s=>s.date===fromDate);
  const rounds={1:[],2:[],3:[],4:[]};
  for(const s of src){
    const p=patientOf(s.hn); if(p && p.active===false) continue;
    rounds[s.round].push({id:null, seat:s.seat, hn:s.hn, hnKey:s.hnKey, name:p?fullName(p):s.name, scheme:s.scheme, schemeOther:s.schemeOther||'', doctorId:p&&p.docId? p.docId : (s.doctorId||''), drug:s.drug||'', qty:s.drug?(s.qty||1):'', note:''});
  }
  ROUNDS.forEach(r=>rounds[r].sort((a,b)=>a.seat-b.seat));
  return {rounds, n:src.length};
}
function lastDatesWithData(before, n){ return [...new Set(DB.sessions.map(s=>s.date))].filter(d=>d<before||!before).sort().reverse().slice(0,n); }
async function copyFrom(){
  const cands=lastDatesWithData(null,60).filter(d=>d!==day.date);
  if(!cands.length){ toast('ยังไม่มีวันที่บันทึกไว้ให้คัดลอก'); return; }
  const same=cands.find(d=>weekday(d)===weekday(day.date));
  const html='<p>เลือกวันต้นทาง คิวทุกรอบของวันนั้นจะถูกคัดลอกมาเป็นร่างของวันที่ '+fmtDate(day.date)+' แก้ไขได้ก่อนกดบันทึก</p><label class="f">วันต้นทาง<select class="sel" id="cpSrc">'+cands.map(d=>'<option value="'+d+'"'+(d===same?' selected':'')+'>'+'วัน'+TH_DAYS[weekday(d)]+' '+fmtDate(d)+' ('+DB.sessions.filter(s=>s.date===d).length+' คน)</option>').join('')+'</select></label>'+
    (ROUNDS.some(r=>day.rounds[r].some(x=>x.hn))?'<p class="err small">รายการที่อยู่ในหน้านี้ตอนนี้จะถูกแทนที่</p>':'');
  const ok=await confirmBox('คัดลอกคิวจากวันอื่น',html,'คัดลอก');
  if(!ok) return;
  const src=document.getElementById('cpSrc')?.value || same || cands[0];
  const {rounds,n}=copyRows(src);
  day.rounds=rounds; day.editing=true; day.dirty=true; renderDay();
  toast('คัดลอก '+n+' คนจาก '+fmtDate(src)+' แล้ว ตรวจแล้วกดบันทึก');
}
async function copyTo(){
  const def=addDays(day.date,7);
  const html='<p>คัดลอกคิวทุกรอบของวันที่ '+fmtDate(day.date)+' ไปเป็นร่างของวันใหม่ แก้ไขได้ก่อนกดบันทึก</p><label class="f">วันปลายทาง'+dateFieldHtml('cpDst',def,'วันปลายทาง')+'</label><p class="muted small" id="cpInfo"></p>';
  const p=confirmBox('คัดลอกคิวไปวันอื่น',html,'คัดลอก');
  const info=document.getElementById('cpInfo');
  const upd=()=>{ const d=readDate('cpDst')||''; const n=DB.sessions.filter(s=>s.date===d).length; info.innerHTML=d? 'วัน'+TH_DAYS[weekday(d)]+' '+fmtDate(d)+(n?' · <span class="err">วันนี้มีรายการแล้ว '+n+' คน จะถูกแทนที่เมื่อกดบันทึก</span>':''):''; };
  wireDateFields($('mBody'),upd); upd();
  const ok=await p; if(!ok) return;
  const dst=readDate('cpDst'); if(!dst){ toast('ใส่วันปลายทางให้ถูกต้อง (วว/ดด/ปปปป)'); return; }
  const {rounds,n}=copyRows(day.date);
  loadDay(dst); day.rounds=rounds; day.editing=true; day.dirty=true; renderDay();
  toast('คัดลอก '+n+' คนไปวันที่ '+fmtDate(dst)+' แล้ว ตรวจแล้วกดบันทึก');
}
