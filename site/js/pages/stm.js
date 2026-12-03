/* stm.js — Page: ตรวจ STM (Statement COCD/SOCD check) */
/* ======================= STM CHECK ================================= */
const stm={stms:[], result:null, sstep:1, rPage:0, rFilter:'all'};
const STATUS_TXT={ok:'ตรงกัน',warn:'ตรง มีข้อสังเกต',error:'ไม่ตรงกัน',pending:'หลังงวดที่อัพโหลด',before:'ก่อนงวดที่อัพโหลด',nostm:'ยังไม่มี STM สิทธิ์นี้',skip:'ไม่ต้องตรวจ',prev:'ยืนยันแล้ว (STM ก่อนหน้า)'};
function goSStep(n){
  stm.sstep=n;
  [1,2,3].forEach(i=>$('sstep'+i).hidden=i!==n);
  document.querySelectorAll('.substeps button').forEach(b=>{ if(+b.dataset.sstep===n) b.setAttribute('aria-current','step'); else b.removeAttribute('aria-current'); b.classList.toggle('done', (+b.dataset.sstep===1&&stm.stms.length>0)||(+b.dataset.sstep>1&&!!stm.result)); });
  if(n===3) renderSummary();
}
function logOf(no){ return DB.stmLog.find(l=>l.stm===no)||null; }
function renderStms(){
  const body=$('stmBody');
  const nS=stm.stms.filter(x=>x.scheme==='SOCD').length, nC=stm.stms.filter(x=>x.scheme==='COCD').length;
  $('stmCount').textContent='Statement ที่อัพโหลด '+stm.stms.length+' ไฟล์'+(stm.stms.length?' (COCD '+nC+' · SOCD '+nS+')':'');
  $('stmClear').hidden=!stm.stms.length;
  $('runBtn').disabled=!stm.stms.length;
  if(!stm.stms.length){ body.innerHTML='<tr><td colspan="9" class="empty">ยังไม่มีไฟล์ Statement เพิ่มได้ครั้งละหลายไฟล์ และเพิ่มต่อได้เรื่อยๆ</td></tr>'; $('rerunWarn').innerHTML=''; renderStmHistory(); return; }
  const base=+$('cocdBase').value||0;
  body.innerHTML=stm.stms.map((s,i)=>{
    const hdSum=s.hd.reduce((a,h)=>a+(s.scheme==='SOCD'?h.paid:h.amount),0);
    const epSum=s.epo.reduce((a,e)=>a+e.paid+e.fee,0);
    const epN = s.scheme==='SOCD'? s.epo.length : s.hd.filter(h=>h.amount>base).length;
    const warn=[...s.warnings]; if(s.other) warn.push('รายการ รพ.อื่น '+s.other+' รายการ (ไม่นับ)');
    const lg=logOf(s.stm);
    return '<tr class="'+(s._new?'new':'')+'"><td class="num">'+(i+1)+'</td><td class="stm">'+esc(s.stm)+(s._updated?' <span class="muted small">(แทนที่ไฟล์เดิม)</span>':'')+
      (lg?'<div class="warnline">เคยประมวลผลแล้ว '+lg.runs+' ครั้ง ล่าสุด '+fmtDT(lg.lastAt)+'</div>':'')+(warn.length?'<div class="warnline">'+warn.map(esc).join('<br>')+'</div>':'')+'</td><td>'+schemePill(s.scheme,s.scheme)+'</td><td class="mono small" style="white-space:nowrap">'+(s.period? fmtDate(s.period.from)+' – '+fmtDate(s.period.to)+(s.period.guessed?'*':''):'-')+'</td><td class="num">'+s.hd.length+'</td><td class="num">'+epN+'</td><td class="num">'+fmtMoney(hdSum+epSum)+'</td><td class="small">'+esc(s.fname)+'</td><td><button class="link small" type="button" data-rm="'+i+'">นำออก</button></td></tr>';
  }).join('');
  body.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{ stm.stms.splice(+b.dataset.rm,1); stm.result=null; renderStms(); });
  $('rerunWarn').innerHTML='';
  renderStmHistory();
}
async function onStm(fileList){
  const list=[...fileList].filter(f=>/\.html?$/i.test(f.name));
  if(!list.length){ toast('กรุณาเลือกไฟล์ .htm หรือ .html'); return; }
  let added=0, replaced=0; const blocked=[];
  stm.stms.forEach(x=>{x._new=false; x._updated=false;});
  for(const f of list){
    try{
      const s=parseStatement(decodeBytes(new Uint8Array(await f.arrayBuffer())), f.name);
      if(logOf(s.stm)){ blocked.push({stm:s.stm, fname:f.name}); continue; }
      s._new=true;
      const i=stm.stms.findIndex(x=>x.stm===s.stm);
      if(i>=0){ s._updated=true; stm.stms[i]=s; replaced++; } else { stm.stms.push(s); added++; }
    }catch(e){ console.error(e); toast('อ่านไฟล์ '+f.name+' ไม่ได้'); }
  }
  stm.result=null; renderStms(); goSStep(1);
  if(added||replaced) toast('เพิ่ม Statement '+added+' ไฟล์'+(replaced?' แทนที่ '+replaced:''));
  if(blocked.length) await showBlocked(blocked);
}
async function showBlocked(list){
  const html='<p>ไฟล์ต่อไปนี้<b>เคยตรวจไปแล้ว</b> ระบบไม่รับเข้ามาตรวจซ้ำ เพราะ Statement ออกจากหน่วยงานเบิกจ่ายและแก้ไขไม่ได้ ผลตรวจครั้งแรกยังอยู่ครบในบันทึกการฟอกและรายการ “Statement ที่เคยตรวจแล้ว”</p>'+
    '<p class="small muted">ถ้าพบรายการไม่ตรงกัน ให้แก้ไขที่หน้าบันทึกการฟอกให้ตรงกับ Statement</p>'+
    '<div class="tablebox"><table><thead><tr><th>เลขที่ STM</th><th>ไฟล์ที่เลือก</th><th>งวด</th><th>ตรวจเมื่อ</th></tr></thead><tbody>'+
    list.map(x=>{ const l=logOf(x.stm)||{}; return '<tr><td class="stm">'+esc(x.stm)+'</td><td class="small">'+esc(x.fname)+'</td><td class="mono small">'+(l.from?fmtDate(l.from)+' – '+fmtDate(l.to):'-')+'</td><td class="mono small">'+fmtDT(l.firstAt)+'</td></tr>'; }).join('')+'</tbody></table></div>';
  await modal('ไม่รับ Statement ที่เคยตรวจแล้ว '+list.length+' ไฟล์',html,[{label:'ตกลง',value:true,cls:'primary'}]);
}
function renderStmHistory(){
  const q=($('stmHistSearch').value||'').trim().toLowerCase();
  const cur=new Set(stm.stms.map(x=>x.stm));
  const list=DB.stmLog.slice().sort((a,b)=>(a.lastAt||'')<(b.lastAt||'')?1:-1).filter(l=>!q || String(l.stm).toLowerCase().includes(q) || String(l.fname||'').toLowerCase().includes(q) || (l.fnames||[]).some(f=>String(f).toLowerCase().includes(q)));
  $('stmHistCount').textContent='('+DB.stmLog.length+' ไฟล์)';
  $('stmHist').innerHTML= list.length? '<div class="tablebox" style="max-height:420px;overflow:auto"><table><thead><tr><th>เลขที่ STM</th><th>สิทธิ์</th><th>งวด</th><th>ชื่อไฟล์</th><th class="num">ฟอกเลือด</th><th class="num">ยา</th><th>ตรวจครั้งแรก</th><th>ตรวจล่าสุด</th><th class="num">ครั้ง</th><th></th></tr></thead><tbody>'+
    list.map(l=>'<tr'+(cur.has(l.stm)?' class="sel"':'')+'><td class="stm">'+esc(l.stm)+(cur.has(l.stm)?' <span class="tag edit">อยู่ในรายการรอบนี้</span>':'')+'</td><td>'+schemePill(l.scheme,l.scheme)+'</td><td class="mono small" style="white-space:nowrap">'+(l.from?fmtDate(l.from)+' – '+fmtDate(l.to):'-')+'</td><td class="small" style="word-break:break-all;min-width:140px">'+esc([...new Set((l.fnames||[]).concat(l.fname?[l.fname]:[]))].join(', '))+'</td><td class="num">'+(l.hd||0)+'</td><td class="num">'+(l.epo||0)+'</td><td class="mono small">'+fmtDT(l.firstAt)+'</td><td class="mono small">'+fmtDT(l.lastAt)+'</td><td class="num">'+(l.runs||1)+'</td><td>'+(cur.has(l.stm)?'<button class="link small" type="button" data-hrm="'+esc(l.stm)+'">นำออกจากรอบนี้</button>':'')+'</td></tr>').join('')+'</tbody></table></div>'
    : '<div class="empty">'+(DB.stmLog.length?'ไม่พบตามคำค้น':'ยังไม่เคยตรวจ Statement')+'</div>';
  $('stmHist').querySelectorAll('[data-hrm]').forEach(b=>b.onclick=()=>{ stm.stms=stm.stms.filter(x=>x.stm!==b.dataset.hrm); stm.result=null; renderStms(); });
}
function sessionRows(){
  return DB.sessions.map(s=>{ const p=patientOf(s.hn);
    return {rowNo:s.round+'-'+s.seat, ses:s, date:s.date, hn:s.hn, hnKey:s.hnKey, name:p?fullName(p):s.name, sponsor:schemeText(s.scheme,s.schemeOther), scheme:s.scheme||'', realScheme:s.scheme,
      epo:!!s.drug, epoName:s.drug||'', epoNo:s.qty, oldStm:s.stmHd||'', oldEpo:s.stmEpo||'', prevResult:s.stmResult||''}; })
    .sort((a,b)=>a.date===b.date? (a.ses.round-b.ses.round||a.ses.seat-b.ses.seat) : (a.date<b.date?-1:1));
}
async function run(){
  if(!DB.sessions.length){ toast('ยังไม่มีการฟอกที่บันทึกไว้ในโปรแกรม'); return; }
  if(!stm.stms.length){ toast('อัพโหลด Statement ก่อน'); return; }
  const seen=stm.stms.filter(s=>logOf(s.stm));
  if(seen.length){ stm.stms=stm.stms.filter(s=>!logOf(s.stm)); renderStms(); await showBlocked(seen.map(x=>({stm:x.stm,fname:x.fname}))); if(!stm.stms.length) return; }
  const rows=sessionRows();
  const R=reconcile(rows, stm.stms, {cocdBase:$('cocdBase').value});
  // write back
  const now=nowIso(); let wrote=0;
  for(const r of R.results){
    const s=r.row.ses;
    const upl=new Set(stm.stms.map(x=>x.stm)); const keepOld=v=>stmList(v).filter(x=>!upl.has(x));
    if(r.hd.length){ s.stmHd=[...new Set(stmList(r.hdStm).concat(keepOld(s.stmHd)))].join(', '); s.stmEpo=[...new Set(stmList(r.epStm).concat(keepOld(s.stmEpo)))].join(', '); s.stmResult=r.status; s.stmNote=r.issues.map(i=>i.text).join(' | '); s.stmCheckedAt=now; wrote++; }
    else if(r.status==='error' && r.issues.some(i=>i.code==='missing'||i.code==='epo-only')){ s.stmHd=''; s.stmEpo=''; s.stmResult='error'; s.stmNote=r.issues.map(i=>i.text).join(' | '); s.stmCheckedAt=now; wrote++; }
  }
  for(const s of stm.stms){
    const l=logOf(s.stm);
    const rec={stm:s.stm, scheme:s.scheme, from:s.period?s.period.from:'', to:s.period?s.period.to:'', fname:s.fname, hd:s.hd.length, epo:s.epo.length, lastAt:now};
    if(l) Object.assign(l,rec,{runs:(l.runs||1)+1, fnames:[...new Set((l.fnames||[]).concat(l.fname?[l.fname]:[],[s.fname]))]}); else DB.stmLog.push({...rec, fnames:[s.fname], firstAt:now, runs:1});
  }
  persist();
  stm.result=R;
  const w=R.windows;
  const wtxt=['COCD','SOCD'].map(sc=>w[sc].length? sc+' '+w[sc].map(p=>fmtDate(p.from)+'–'+fmtDate(p.to)).join(', ') : null).filter(Boolean).join(' · ');
  $('runInfo').textContent='ช่วงงวดที่ตรวจ: '+wtxt+' · บันทึกเลข STM ลงการฟอก '+wrote+' ครั้งแล้ว';
  const months=[...new Set(rows.map(r=>monthOf(r.date)))].sort();
  const sel=$('rMonth'); sel.innerHTML='<option value="">ทั้งหมด</option>'+months.slice().reverse().map(m=>'<option value="'+m+'">'+monthLabel(m)+'</option>').join('');
  const hit=[...new Set(R.results.filter(r=>r.hd.length).map(r=>monthOf(r.date)))].sort(); if(hit.length) sel.value=hit[hit.length-1];
  stm.rPage=0; stm.rFilter='all'; $('resArea').hidden=false; renderResults(); renderStms(); goSStep(2);
  toast('ประมวลผลเสร็จ บันทึกผลลงการฟอกแล้ว');
}
function passFilter(row, month, scheme, q){
  if(month && monthOf(row.date)!==month) return false;
  if(scheme && (row.realScheme||row.scheme)!==scheme) return false;
  if(q){ const s=q.toLowerCase(); const d=s.replace(/\D/g,''); if(!((d && row.hn.includes(d)) || row.name.toLowerCase().includes(s))) return false; }
  return true;
}
function pager(el, total, page, onGo){
  const pages=Math.max(1,Math.ceil(total/PAGE));
  el.innerHTML='<span class="small muted">'+total.toLocaleString()+' รายการ</span>'+
    (pages>1? '<button class="btn" type="button" data-p="prev" '+(page<=0?'disabled':'')+'>ก่อนหน้า</button><span class="small mono">'+(page+1)+' / '+pages+'</span><button class="btn" type="button" data-p="next" '+(page>=pages-1?'disabled':'')+'>ถัดไป</button>':'');
  el.querySelectorAll('button').forEach(b=>b.onclick=()=>onGo(b.dataset.p==='prev'?page-1:page+1));
}
function coverageHtml(month, rowsInView){
  const R=stm.result; if(!R) return '';
  const W=R.windows; const fmtR=(a,b)=> a===b? fmtDate(a) : fmtDate(a)+' – '+fmtDate(b);
  const need={}; rowsInView.forEach(r=>{ if(r.row.needStm) need[r.row.needStm]=(need[r.row.needStm]||0)+1; });
  const needList=Object.entries(need).sort();
  const schemes=['SOCD','COCD'].filter(sc=> rowsInView.some(r=>r.row.scheme===sc) || W[sc].length);
  let gap=false; const lines=[];
  for(const sc of schemes){
    const label=schemePill(sc,sc);
    if(!W[sc].length){ gap=true; lines.push('<div class="ln">'+label+'<span class="miss">ยังไม่ได้อัพโหลด Statement '+sc+'</span></div>'); continue; }
    if(month){
      const [y,m]=month.split('-').map(Number); const last=new Date(y,m,0).getDate();
      const runs=[]; let cur=null;
      for(let d=1; d<=last; d++){ const k=ymd(y,m,d); const cov=W[sc].some(w=>k>=w.from&&k<=w.to);
        if(!cur||cur.cov!==cov){ cur={cov,from:k,to:k}; runs.push(cur); } else cur.to=k; }
      const covered=runs.filter(r=>r.cov), missing=runs.filter(r=>!r.cov);
      if(missing.length) gap=true;
      lines.push('<div class="ln">'+label+'<span>'+monthLabel(month)+':</span>'+
        (covered.length?'<span class="ok">ตรวจได้ '+covered.map(r=>fmtR(r.from,r.to)).join(', ')+'</span>':'')+
        (missing.length?'<span class="miss">ไม่มี STM ครอบคลุม '+missing.map(r=>fmtR(r.from,r.to)).join(', ')+'</span>':'')+'</div>');
    } else {
      lines.push('<div class="ln">'+label+'<span>งวดที่อัพโหลด: '+W[sc].slice().sort((a,b)=>a.from<b.from?-1:1).map(w=>fmtR(w.from,w.to)).join(', ')+'</span></div>');
    }
  }
  if(needList.length){ gap=true; lines.push('<div class="ln"><span>การฟอกในมุมมองนี้เคยยืนยันกับ Statement ที่ไม่ได้อัพโหลดรอบนี้:</span>'+needList.map(([k,n])=>'<span class="need">'+esc(k)+' ('+n+')</span>').join(' ')+'</div>'); }
  return '<div class="cover'+(gap?' gap':'')+'"><h3>'+(gap?'Statement ที่อัพโหลดยังไม่ครอบคลุมทั้งหมด':'Statement ที่อัพโหลดครอบคลุมช่วงนี้ครบ')+'</h3>'+lines.join('')+
    (gap?'<p class="small muted">รายการในช่วงที่ไม่มี STM ครอบคลุมอยู่ในกลุ่ม “นอกงวด STM ที่อัพโหลด” ยังไม่ได้แปลว่าผิด อัพโหลด Statement ที่ขาดแล้วกดประมวลผลใหม่</p>':'')+'</div>';
}
function renderResults(){
  const R=stm.result; if(!R) return;
  const month=$('rMonth').value, sc=$('rScheme').value, q=$('rSearch').value.trim();
  const base=R.results.filter(r=>passFilter(r.row,month,sc,q));
  const OUT=['before','pending','nostm'];
  const counts={all:base.length}; for(const r of base){ const k=OUT.includes(r.status)?'out':r.status; counts[k]=(counts[k]||0)+1; }
  const opts=[['all','ทั้งหมด'],['ok','ตรงกัน'],['prev','ยืนยันไว้แล้ว'],['warn','มีข้อสังเกต'],['error','ไม่ตรงกัน'],['out','นอกงวด STM ที่อัพโหลด'],['skip','ไม่ต้องตรวจ']];
  $('coverage').innerHTML=coverageHtml(month, base);
  $('rFilter').innerHTML=opts.filter(([k])=>k!=='prev'||counts.prev).map(([k,l])=>'<button type="button" class="chip" aria-pressed="'+(stm.rFilter===k)+'" data-f="'+k+'">'+l+' <b>'+(counts[k]||0)+'</b></button>').join('');
  $('rFilter').querySelectorAll('button').forEach(b=>b.onclick=()=>{stm.rFilter=b.dataset.f; stm.rPage=0; renderResults();});
  const f=stm.rFilter==='all'? base : base.filter(r=> stm.rFilter==='out'? OUT.includes(r.status) : r.status===stm.rFilter);
  const pages=Math.max(1,Math.ceil(f.length/PAGE)); if(stm.rPage>=pages) stm.rPage=pages-1;
  const slice=f.slice(stm.rPage*PAGE,(stm.rPage+1)*PAGE);
  $('rBody').innerHTML= slice.length? slice.map(r=>{
    const x=r.row;
    const note=r.issues.map(i=>'<div class="note"><div>'+esc(i.text)+'</div><div class="fix'+(i.level==='info'?' next':'')+'">'+esc(i.fix)+'</div></div>').join('') ||
      (r.status==='ok'? '<span class="muted small">'+esc(r.hd.map(h=>(h.inv?'Inv '+h.inv:'')+(h.paid!=null?' · '+fmtMoney(h.paid):'')).join(' '))+'</span>':'');
    return '<tr class="lv-'+r.status+'"><td class="mono">'+x.rowNo+'</td><td class="mono"><button class="link" type="button" data-go="'+x.date+'">'+fmtDate(x.date)+'</button></td><td class="mono">'+esc(x.hn)+'</td><td>'+esc(x.name)+'</td><td>'+schemePill(x.realScheme,x.sponsor||'ไม่ระบุ')+'</td><td>'+(x.epo?esc(x.epoName):'<span class="muted">-</span>')+'</td><td class="stm">'+esc(r.hdStm||(r.status==='prev'?x.oldStm:''))+'</td><td class="stm">'+esc(r.epStm||(r.status==='prev'?x.oldEpo:''))+'</td><td><span class="st '+r.status+'">'+STATUS_TXT[r.status]+'</span></td><td style="min-width:260px">'+note+'</td></tr>';
  }).join('') : '<tr><td colspan="10" class="empty">ไม่มีรายการตามตัวกรอง</td></tr>';
  $('rBody').querySelectorAll('[data-go]').forEach(b=>b.onclick=async()=>{ goPage('sessions'); await changeDate(b.dataset.go); });
  pager($('rPager'), f.length, stm.rPage, p=>{stm.rPage=p; renderResults();});
}
const ISSUE_GUIDE={
  'missing':['ไม่พบใน Statement','error','ตรวจว่าส่งเบิกแล้วหรือไม่ ถ้ายังให้ส่งเบิกเพิ่ม ถ้าส่งแล้วให้ตรวจ HN/วันที่ในระบบเบิกกับที่บันทึกไว้'],
  'scheme':['สิทธิ์ที่บันทึกไม่ตรงกับ Statement','error','ตรวจสิทธิ์ผู้ป่วย แล้วแก้สิทธิ์ของการฟอกครั้งนั้นในหน้าบันทึกการฟอก'],
  'epo-missing':['บันทึกฉีดยา แต่ไม่พบการเบิกยา','error','ส่งเบิกค่ายาเพิ่ม หรือลบชื่อยาในหน้าบันทึกการฟอกถ้าไม่ได้ฉีดจริง'],
  'epo-rejected':['ฉีดยา แต่ STM ไม่อนุมัติค่ายา','error','ตรวจเงื่อนไขการเบิก (เช่น Hct) แล้วอุทธรณ์'],
  'epo-extra':['STM เบิกยา แต่ไม่ได้บันทึกการฉีด','error','เพิ่มชื่อยาในหน้าบันทึกการฟอกถ้าฉีดจริง ถ้าไม่ได้ฉีดต้องแจ้งคืนเงิน'],
  'epo-only':['มีค่ายาแต่ไม่มีค่าฟอกเลือด','error','ตรวจสอบการส่งเบิกค่าฟอกเลือดวันนั้น'],
  'dup-claim':['เบิกค่าฟอกเลือดซ้ำ','error','แจ้งยกเลิกรายการที่ซ้ำ'],
  'repeat':['รายการปรากฏหลายงวด (ยกมา)','warn','ตรวจว่ารับเงินเพียงครั้งเดียว'],
  'cancel':['รายการถูกยกเลิก (X)','error','ตรวจเหตุผลการยกเลิก แล้วส่งเบิกใหม่ถ้าจำเป็น'],
  'near':['วันที่ที่บันทึกไม่ตรงกับ STM','error','แก้วันที่ในโปรแกรมหรือในระบบเบิกให้ตรงกัน'],
  'hn':['HN ไม่ตรงกับ STM','error','แก้ HN ให้ตรงกัน'],
  'unpaid':['อยู่ใน STM แต่ยอดจ่าย 0','warn','ตรวจโควต้าสัปดาห์หรือรายการที่ถูกกันไว้ พิจารณาอุทธรณ์'],
  'hold':['รายการกันไว้ (H)','warn','รอรับเงินงวดถัดไป'],
  'carry':['ค้างเบิกยกมา','warn','ตรวจว่าไม่ซ้ำกับงวดเดิม'],
  'stat':['มีสถานะพิเศษใน STM','warn','ตรวจความหมายสถานะ'],
  'noscheme':['ไม่ได้ระบุสิทธิ์','warn','ใส่สิทธิ์ในหน้าบันทึกการฟอก'],
  'old-stm':['เคยยืนยันกับ STM อื่นมาก่อน','warn','ตรวจว่าไม่ได้เบิกซ้ำสองงวด'],
  'old-epo':['ยาเคยยืนยันกับ STM อื่น','warn','ตรวจว่าไม่ได้เบิกยาซ้ำ'],
};
function renderSummary(){
  const R=stm.result, A=$('sumArea');
  $('exportBtn').disabled=!R;
  if(!R){ A.innerHTML='<div class="empty">ยังไม่ได้ประมวลผล อัพโหลด Statement แล้วกด “ประมวลผล”</div>'; $('sumInfo').textContent=''; return; }
  const res=R.results; const c=s=>res.filter(r=>r.status===s).length;
  $('sumInfo').textContent='การฟอก '+res.length.toLocaleString()+' ครั้ง เทียบกับ Statement '+stm.stms.length+' ไฟล์';
  let h='<div class="kpis">'+
    '<div class="kpi ok"><div class="v">'+(c('ok')+c('prev')).toLocaleString()+'</div><div class="l">ตรงกัน'+(c('prev')?' (รวมยืนยันไว้ก่อน '+c('prev')+')':'')+'</div></div>'+
    '<div class="kpi warn"><div class="v">'+c('warn').toLocaleString()+'</div><div class="l">ตรงกัน มีข้อสังเกต</div></div>'+
    '<div class="kpi error"><div class="v">'+c('error').toLocaleString()+'</div><div class="l">ไม่ตรงกัน ต้องแก้ไข</div></div>'+
    '<div class="kpi error"><div class="v">'+R.stmOnly.length.toLocaleString()+'</div><div class="l">มีใน STM แต่ไม่ได้บันทึกการฟอก</div></div>'+
    '<div class="kpi idle"><div class="v">'+(c('pending')+c('before')+c('nostm')).toLocaleString()+'</div><div class="l">นอกงวด STM ที่อัพโหลด</div></div>'+
    '<div class="kpi idle"><div class="v">'+c('skip').toLocaleString()+'</div><div class="l">เงินสด / สปสช. / อื่นๆ</div></div></div>'+
    '<div style="margin-top:12px">'+coverageHtml('', res)+'</div>';
  h+='<h3 style="margin-top:22px">แยกตาม Statement</h3><div class="tablebox" style="margin-top:8px"><table><thead><tr><th>Statement</th><th>สิทธิ์</th><th class="num">ฟอกเลือดใน STM</th><th class="num">ตรงกับที่บันทึก</th><th class="num">ไม่พบในที่บันทึก</th><th class="num">ยาใน STM</th><th class="num">ยอดจ่าย (บาท)</th></tr></thead><tbody>';
  for(const s of stm.stms.slice().sort((a,b)=>a.stm<b.stm?-1:1)){
    const used=s.hd.filter(x=>x.used).length;
    const eps = s.scheme==='COCD'? s.hd.filter(x=>x.amount>(+$('cocdBase').value||0)) : s.epo;
    const paid = s.hd.reduce((a,x)=>a+(s.scheme==='SOCD'?x.paid:x.amount),0)+s.epo.reduce((a,e)=>a+e.paid+e.fee,0);
    h+='<tr><td class="stm">'+esc(s.stm)+'</td><td>'+schemePill(s.scheme,s.scheme)+'</td><td class="num">'+s.hd.length+'</td><td class="num">'+used+'</td><td class="num" style="color:'+(s.hd.length-used?'var(--bad)':'inherit')+'">'+(s.hd.length-used)+'</td><td class="num">'+eps.length+'</td><td class="num">'+fmtMoney(paid)+'</td></tr>';
  }
  h+='</tbody></table></div>';
  const groups={}; for(const r of res) for(const i of r.issues){ if(i.level==='info') continue; (groups[i.code]=groups[i.code]||[]).push(r); }
  const keys=Object.keys(groups).sort((a,b)=>(ISSUE_GUIDE[a]?.[1]==='error'?0:1)-(ISSUE_GUIDE[b]?.[1]==='error'?0:1) || groups[b].length-groups[a].length);
  h+='<h3 style="margin-top:22px">สิ่งที่ต้องแก้ไข</h3><div class="issues" style="margin-top:8px">';
  if(!keys.length && !R.stmOnly.length) h+='<div class="empty">ไม่พบรายการที่ต้องแก้ไข</div>';
  for(const k of keys){ const g=ISSUE_GUIDE[k]||[k,'warn','']; const n=new Set(groups[k]).size;
    h+='<div class="issue '+g[1]+'"><span class="cnt">'+n+'</span><b>'+esc(g[0])+'</b><button class="link small" type="button" data-show="'+k+'">ดูรายการ</button><div class="fixline">'+esc(g[2])+'</div></div>'; }
  if(R.stmOnly.length) h+='<div class="issue error"><span class="cnt">'+R.stmOnly.length+'</span><b>มีใน Statement แต่ไม่ได้บันทึกการฟอก</b><span></span><div class="fixline">บันทึกการฟอกวันนั้นเพิ่ม หรือแก้ HN/วันที่ที่บันทึกผิด ดูตารางด้านล่าง</div></div>';
  h+='</div>';
  const bad=res.filter(r=>r.status==='error'||r.status==='warn');
  h+='<h3 style="margin-top:22px" id="badTitle">การฟอกที่ไม่ตรงกันหรือมีข้อสังเกต ('+bad.length+')</h3><div class="tablebox" style="margin-top:8px;max-height:520px;overflow:auto"><table><thead><tr><th>วันที่</th><th>รอบ-ที่นั่ง</th><th>HN</th><th>ชื่อ-สกุล</th><th>สิทธิ์</th><th>ผล</th><th>ปัญหาและวิธีแก้</th></tr></thead><tbody id="badBody">'+badRows(bad)+'</tbody></table></div>';
  h+='<h3 style="margin-top:22px">มีใน Statement แต่ไม่ได้บันทึกการฟอก ('+R.stmOnly.length+')</h3><div class="tablebox" style="margin-top:8px;max-height:520px;overflow:auto"><table><thead><tr><th>Statement</th><th>ประเภท</th><th>วันที่</th><th>HN</th><th>ชื่อ</th><th>InvNo</th><th class="num">ยอด</th><th>วิธีแก้</th></tr></thead><tbody>'+
    (R.stmOnly.length? R.stmOnly.map(s=>{const x=s.rec; const p=patientOf(x.hn); return '<tr class="lv-error"><td class="stm">'+esc(x.stm)+'</td><td>'+s.type+'</td><td class="mono"><button class="link" type="button" data-go="'+x.date+'">'+fmtDate(x.date)+'</button>'+(x.time?' '+x.time:'')+'</td><td class="mono">'+esc(hnShow(x.hn))+'</td><td>'+esc(pName(p,x.name))+(p?'':' <span class="muted small">(ไม่มีในเวชระเบียน)</span>')+'</td><td class="mono">'+esc(x.inv||'')+'</td><td class="num">'+fmtMoney(x.scheme==='SOCD'?x.paid+(x.fee||0):x.amount)+'</td><td class="note"><div class="fix">'+esc(s.fix)+'</div></td></tr>';}).join('') : '<tr><td colspan="8" class="empty">ไม่มี</td></tr>')+'</tbody></table></div>';
  A.innerHTML=h;
  A.querySelectorAll('[data-show]').forEach(b=>b.onclick=()=>{ const k=b.dataset.show; const rows=res.filter(r=>r.issues.some(i=>i.code===k)); $('badBody').innerHTML=badRows(rows); wireGo($('badBody')); $('badTitle').textContent=(ISSUE_GUIDE[k]?.[0]||k)+' ('+rows.length+')'; $('badTitle').scrollIntoView({behavior:'smooth',block:'start'}); });
  wireGo(A);
}
function wireGo(el){ el.querySelectorAll('[data-go]').forEach(b=>b.onclick=async()=>{ goPage('sessions'); await changeDate(b.dataset.go); }); }
function badRows(list){
  if(!list.length) return '<tr><td colspan="7" class="empty">ไม่มี</td></tr>';
  return list.map(r=>{const x=r.row; return '<tr class="lv-'+r.status+'"><td class="mono"><button class="link" type="button" data-go="'+x.date+'">'+fmtDate(x.date)+'</button></td><td class="mono">'+x.rowNo+'</td><td class="mono">'+esc(x.hn)+'</td><td>'+esc(x.name)+'</td><td>'+schemePill(x.realScheme,x.sponsor||'ไม่ระบุ')+'</td><td><span class="st '+r.status+'">'+STATUS_TXT[r.status]+'</span></td><td style="min-width:280px">'+r.issues.map(i=>'<div class="note"><div>'+esc(i.text)+'</div><div class="fix'+(i.level==='info'?' next':'')+'">'+esc(i.fix)+'</div></div>').join('')+'</td></tr>';}).join('');
}
function toCellDate(k){ if(!k) return null; const [y,m,d]=k.split('-').map(Number); return {__d:(Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/864e5}; }
function sheetOf(aoa){
  const ws=XLSX.utils.aoa_to_sheet(aoa.map(r=>r.map(v=>v&&v.__d!=null? v.__d : v)));
  aoa.forEach((r,ri)=>r.forEach((v,cj)=>{ if(v&&v.__d!=null){ const c=ws[XLSX.utils.encode_cell({r:ri,c:cj})]; if(c){ c.t='n'; c.z='dd/mm/yyyy'; } } }));
  return ws;
}
function exportStm(){
  const R=stm.result; if(!R){ toast('ยังไม่ได้ประมวลผล'); return; }
  const wb=XLSX.utils.book_new();
  const all=[['วันที่','รอบ','ที่นั่ง','HN','ชื่อ-สกุล','สิทธิ์','ยา EPO','จำนวน','STM ฟอกเลือด','STM ฉีดยา','ผลตรวจ','รายละเอียด/วิธีแก้']];
  for(const r of R.results){ const x=r.row, s=x.ses; all.push([toCellDate(x.date),s.round,s.seat,x.hn,x.name,x.sponsor,s.drug||'',s.drug?s.qty:'',r.hdStm||(r.status==='prev'?x.oldStm:''),r.epStm||(r.status==='prev'?x.oldEpo:''),STATUS_TXT[r.status],r.issues.map(i=>i.text+' → '+i.fix).join(' | ')]); }
  const ws=sheetOf(all); ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:all.length-1,c:all[0].length-1}})};
  XLSX.utils.book_append_sheet(wb,ws,'ผลตรวจการฟอก');
  const bad=[['วันที่','รอบ-ที่นั่ง','HN','ชื่อ-สกุล','สิทธิ์','STM ฟอกเลือด','STM ฉีดยา','ผลตรวจ','ปัญหา','วิธีแก้']];
  for(const r of R.results) if(r.status==='error'||r.status==='warn') for(const i of r.issues) bad.push([toCellDate(r.row.date),r.row.rowNo,r.row.hn,r.row.name,r.row.sponsor,r.hdStm,r.epStm,STATUS_TXT[r.status],i.text,i.fix]);
  XLSX.utils.book_append_sheet(wb,sheetOf(bad),'ไม่ตรงกัน');
  const so=[['Statement','สิทธิ์','ประเภท','วันที่','เวลา','HN','ชื่อ','InvNo','ยอด','สถานะ','วิธีแก้']];
  for(const s of R.stmOnly){ const x=s.rec; so.push([x.stm,x.scheme,s.type,toCellDate(x.date),x.time||'',hnShow(x.hn),x.name,x.inv||'',x.scheme==='SOCD'?x.paid+(x.fee||0):x.amount,x.status||x.stat||'',s.fix]); }
  XLSX.utils.book_append_sheet(wb,sheetOf(so),'STM ไม่พบในที่บันทึก');
  const lst=[['Statement','สิทธิ์','ประเภท','วันที่','เวลา','HN','ชื่อ','InvNo','ยอดเบิก','ยอดจ่าย','สถานะ','พบในที่บันทึก']];
  for(const s of stm.stms){ for(const h of s.hd) lst.push([s.stm,s.scheme,'ฟอกเลือด',toCellDate(h.date),h.time,hnShow(h.hn),h.name,h.inv,h.amount,h.paid,h.status,h.used?'พบ':'ไม่พบ']);
    for(const e of s.epo) lst.push([s.stm,s.scheme,'ยา '+e.drug,toCellDate(e.date),'',hnShow(e.hn),e.name,'',e.amount,e.paid+e.fee,'Stat '+e.stat,e.used?'พบ':'ไม่พบ']); }
  XLSX.utils.book_append_sheet(wb,sheetOf(lst),'รายการใน STM');
  const d=new Date(); saveWorkbook(wb,'ผลตรวจSTM_'+(d.getFullYear()+543)+pad(d.getMonth()+1)+pad(d.getDate())+'.xlsx');
}
