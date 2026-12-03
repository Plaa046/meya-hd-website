/* report.js — Page: รายงาน (monthly report and history) */
/* =================================================================== */
/* ======================= REPORT =================================== */
function monthStats(month){
  const ss=DB.sessions.filter(s=>s.date.startsWith(month));
  const per={}; // hnKey -> {counts:{}, last:{date,scheme}}
  for(const s of ss){ const x=per[s.hnKey]||(per[s.hnKey]={counts:{},last:null,hn:s.hn}); x.counts[s.scheme]=(x.counts[s.scheme]||0)+1; if(!x.last||s.date>x.last.date) x.last={date:s.date,scheme:s.scheme}; }
  const pts={}; SCHEMES.forEach(s=>pts[s]=0);
  const detail=[];
  for(const [k,x] of Object.entries(per)){
    let best=null; for(const [sc,n] of Object.entries(x.counts)){ if(!best||n>best.n||(n===best.n&&x.last.scheme===sc)) best={sc,n}; }
    pts[best.sc]=(pts[best.sc]||0)+1; detail.push({k,hn:x.hn,counts:x.counts,assigned:best.sc});
  }
  const ses={}; SCHEMES.forEach(s=>ses[s]=0); ss.forEach(s=>ses[s.scheme]=(ses[s.scheme]||0)+1);
  return {month, sessions:ss.length, patients:Object.keys(per).length, pts, ses, epo:ss.filter(s=>s.drug).length, detail};
}
const rep={month:null};
function renderReport(){
  const years=[...new Set(DB.sessions.map(s=>s.date.slice(0,4)))].sort().reverse(); const cy=String(new Date().getFullYear()); if(!years.includes(cy)) years.unshift(cy);
  const sel=$('repYear'); const cur=sel.value||years[0];
  sel.innerHTML=years.map(y=>'<option value="'+y+'">พ.ศ. '+(+y+543)+'</option>').join(''); sel.value=years.includes(cur)?cur:years[0];
  const y=sel.value; const months=[]; for(let m=1;m<=12;m++) months.push(y+'-'+pad(m));
  const stats=months.map(monthStats);
  const max=Math.max(1,...stats.map(s=>s.sessions));
  const yearTot={sessions:0,epo:0,ses:{}}; SCHEMES.forEach(s=>yearTot.ses[s]=0);
  stats.forEach(s=>{ yearTot.sessions+=s.sessions; yearTot.epo+=s.epo; SCHEMES.forEach(sc=>yearTot.ses[sc]+=s.ses[sc]); });
  const yUnique=new Set(DB.sessions.filter(s=>s.date.startsWith(y)).map(s=>s.hnKey)).size;
  let h='<div class="tablebox"><table class="rep"><thead><tr><th rowspan="2">เดือน</th><th rowspan="2" class="num">ครั้งฟอก</th><th rowspan="2" class="barcol"></th><th rowspan="2" class="num">คนไข้</th>'+SCHEMES.map(s=>'<th colspan="2" class="num grp">'+SCHEME_LABEL[s]+'</th>').join('')+'<th rowspan="2" class="num">ฉีดยา</th></tr><tr>'+SCHEMES.map(()=>'<th class="num sub">คน</th><th class="num sub">ครั้ง</th>').join('')+'</tr></thead><tbody>';
  stats.forEach(s=>{
    h+='<tr class="click'+(rep.month===s.month?' sel':'')+'" data-m="'+s.month+'" tabindex="0"><td>'+monthLabel(s.month)+'</td><td class="num"><b>'+(s.sessions||'-')+'</b></td><td class="barcol">'+(s.sessions?'<span class="bar" style="width:'+(s.sessions/max*100)+'%"></span>':'')+'</td><td class="num"><b>'+(s.patients||'-')+'</b></td>'+
      SCHEMES.map(sc=>'<td class="num grp">'+(s.pts[sc]||'-')+'</td><td class="num">'+(s.ses[sc]||'-')+'</td>').join('')+'<td class="num">'+(s.epo||'-')+'</td></tr>';
  });
  h+='</tbody><tfoot><tr><td>รวมทั้งปี</td><td class="num"><b>'+yearTot.sessions+'</b></td><td></td><td class="num" title="คนไข้ไม่ซ้ำทั้งปี"><b>'+yUnique+'</b></td>'+SCHEMES.map(sc=>'<td class="num grp"></td><td class="num">'+(yearTot.ses[sc]||'-')+'</td>').join('')+'<td class="num">'+yearTot.epo+'</td></tr></tfoot></table></div><p class="muted small">กดที่เดือนเพื่อดูรายชื่อคนไข้และสิทธิ์ที่ใช้นับ</p>';
  $('repBody').innerHTML=h;
  $('repBody').querySelectorAll('tr[data-m]').forEach(tr=>{ const go=()=>{ rep.month=tr.dataset.m; renderReport(); $('repDetail').scrollIntoView({behavior:'smooth',block:'start'}); }; tr.onclick=go; tr.onkeydown=e=>{ if(e.key==='Enter') go(); }; });
  renderRepDetail(); renderRepHistory();
}
const rh={page:0};
function renderRepHistory(){
  const y=$('repYear').value;
  const months=[...new Set(DB.sessions.filter(s=>s.date.startsWith(y)).map(s=>s.date.slice(0,7)))].sort().reverse();
  const ms=$('rhMonth'); const cur=ms.value;
  ms.innerHTML='<option value="">ทั้งปี</option>'+months.map(m=>'<option value="'+m+'">'+monthLabel(m)+'</option>').join('');
  if(months.includes(cur)) ms.value=cur;
  if(!$('rhScheme').options.length) $('rhScheme').innerHTML='<option value="">ทุกสิทธิ์</option>'+SCHEMES.map(s=>'<option value="'+s+'">'+SCHEME_LABEL[s]+'</option>').join('');
  const m=ms.value, sc=$('rhScheme').value, q=$('rhSearch').value.trim().toLowerCase(), qd=q.replace(/\D/g,'');
  const list=DB.sessions.filter(s=>s.date.startsWith(m||y) && (!sc||s.scheme===sc) && (!q || (qd&&s.hn.includes(qd)) || fullName(patientOf(s.hn)).toLowerCase().includes(q) || String(s.name||'').toLowerCase().includes(q)))
    .sort((a,b)=>a.date===b.date?(a.round-b.round||a.seat-b.seat):(a.date<b.date?1:-1));
  $('rhCount').textContent='· '+(m?monthLabel(m):'พ.ศ. '+(+y+543))+' '+list.length.toLocaleString()+' ครั้ง';
  const pages=Math.max(1,Math.ceil(list.length/PAGE)); if(rh.page>=pages) rh.page=pages-1;
  $('rhBody').innerHTML= list.length? sessionTable(list.slice(rh.page*PAGE,(rh.page+1)*PAGE),{patient:true}) : '<p class="muted small">ไม่มีการฟอกตามตัวกรอง</p>';
  wireGo($('rhBody'));
  pager($('rhPager'), list.length, rh.page, p=>{ rh.page=p; renderRepHistory(); });
}
function renderRepDetail(){
  if(!rep.month){ $('repDetail').innerHTML=''; return; }
  const s=monthStats(rep.month);
  const rows=s.detail.map(d=>({...d,p:DB.patients[d.k]})).sort((a,b)=>a.assigned===b.assigned? (a.hn<b.hn?-1:1) : SCHEMES.indexOf(a.assigned)-SCHEMES.indexOf(b.assigned));
  $('repDetail').innerHTML='<h3 style="margin-top:18px">'+monthLabel(rep.month)+' · คนไข้ '+s.patients+' คน · ฟอก '+s.sessions+' ครั้ง</h3><div class="tablebox" style="margin-top:8px"><table><thead><tr><th>HN</th><th>ชื่อ-สกุล</th><th>นับเป็นสิทธิ์</th>'+SCHEMES.map(sc=>'<th class="num">'+SCHEME_LABEL[sc]+'</th>').join('')+'<th class="num">รวม</th></tr></thead><tbody>'+
    (rows.length? rows.map(d=>{ const multi=Object.keys(d.counts).length>1; return '<tr><td class="mono">'+esc(d.hn)+'</td><td>'+esc(d.p?fullName(d.p):'')+(multi?' <span class="tag edit">หลายสิทธิ์</span>':'')+'</td><td>'+schemePill(d.assigned,SCHEME_LABEL[d.assigned])+'</td>'+SCHEMES.map(sc=>'<td class="num">'+(d.counts[sc]||'')+'</td>').join('')+'<td class="num"><b>'+Object.values(d.counts).reduce((a,b)=>a+b,0)+'</b></td></tr>'; }).join('') : '<tr><td colspan="9" class="empty">ไม่มีการฟอกในเดือนนี้</td></tr>')+'</tbody></table></div>';
}
function exportReport(){
  const y=$('repYear').value; const wb=XLSX.utils.book_new();
  const head=['เดือน','ครั้งฟอก','คนไข้'].concat(SCHEMES.flatMap(s=>[SCHEME_LABEL[s]+' (คน)',SCHEME_LABEL[s]+' (ครั้ง)'])).concat(['ฉีดยา']);
  const aoa=[head];
  for(let m=1;m<=12;m++){ const s=monthStats(y+'-'+pad(m)); aoa.push([monthLabel(s.month),s.sessions,s.patients].concat(SCHEMES.flatMap(sc=>[s.pts[sc],s.ses[sc]])).concat([s.epo])); }
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(aoa),'สรุปรายเดือน');
  const det=[['เดือน','HN','ชื่อ-สกุล','นับเป็นสิทธิ์'].concat(SCHEMES.map(s=>SCHEME_LABEL[s])).concat(['รวม'])];
  for(let m=1;m<=12;m++){ const s=monthStats(y+'-'+pad(m)); s.detail.forEach(d=>{ const p=DB.patients[d.k]; det.push([monthLabel(s.month),d.hn,p?fullName(p):'',SCHEME_LABEL[d.assigned]].concat(SCHEMES.map(sc=>d.counts[sc]||0)).concat([Object.values(d.counts).reduce((a,b)=>a+b,0)])); }); }
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(det),'คนไข้รายเดือน');
  saveWorkbook(wb,'รายงานฟอกเลือด_'+(+y+543)+'.xlsx');
}
