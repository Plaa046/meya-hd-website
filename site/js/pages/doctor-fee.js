/* doctor-fee.js — Doctor fee report */
/* ---------- Doctor Fee ---------- */
const dfui={month:null, doc:null};
function sessionDoctorId(s){ if(s.doctorId) return s.doctorId; const p=patientOf(s.hn); return p&&p.docId? p.docId : ''; }
function computeDF(month){
  const docs=new Map(), noDoc=[], noRate=[];
  for(const s of DB.sessions){
    if(!s.date.startsWith(month)) continue;
    const did=sessionDoctorId(s); const d=docById(did);
    if(!d){ noDoc.push(s); continue; }
    const has=d.rates&&d.rates[s.scheme]!=null&&d.rates[s.scheme]!=='';
    const rate=has? +d.rates[s.scheme] : 0; if(!has) noRate.push({s,d});
    let D=docs.get(d.id); if(!D){ D={doc:d, n:0, total:0, byScheme:{}, pats:new Map()}; docs.set(d.id,D); }
    D.n++; D.total=r2(D.total+rate);
    const B=D.byScheme[s.scheme]||(D.byScheme[s.scheme]={n:0,amt:0,rates:new Set()}); B.n++; B.amt=r2(B.amt+rate); B.rates.add(rate);
    const pk=s.hnKey+'|'+s.scheme; const p=patientOf(s.hn);
    let P=D.pats.get(pk); if(!P){ P={hn:s.hn, name:p?fullName(p):s.name, scheme:s.scheme, dates:[], n:0, amt:0, rates:new Set(), noRate:false}; D.pats.set(pk,P); }
    P.n++; P.amt=r2(P.amt+rate); P.dates.push(s.date); P.rates.add(rate); if(!has) P.noRate=true;
  }
  const list=[...docs.values()].sort((a,b)=>docLabel(a.doc).localeCompare(docLabel(b.doc),'th'));
  list.forEach(D=>{ D.patList=[...D.pats.values()].sort((a,b)=>a.name.localeCompare(b.name,'th')||(a.scheme<b.scheme?-1:1)); D.patients=new Set(D.patList.map(x=>hnKey(x.hn))).size; D.patList.forEach(x=>x.dates.sort()); });
  return {list, noDoc, noRate, total:r2(list.reduce((a,D)=>a+D.total,0)), n:list.reduce((a,D)=>a+D.n,0)};
}
const rateTxt=set=>[...set].map(fmtB).join(' / ');
function dfMonths(){ const s=new Set(DB.sessions.map(x=>x.date.slice(0,7))); s.add(todayYmd().slice(0,7)); return [...s].sort().reverse(); }
function renderDF(){
  const ms=dfMonths(); if(!dfui.month||!ms.includes(dfui.month)) dfui.month=ms.find(m=>DB.sessions.some(s=>s.date.startsWith(m)))||ms[0];
  $('dfMonth').innerHTML=ms.map(m=>'<option value="'+m+'"'+(m===dfui.month?' selected':'')+'>'+monthLabel(m)+'</option>').join('');
  const m=dfui.month, R=computeDF(m);
  ['dfPdfSum','dfPdfAll','dfXlsx'].forEach(id=>$(id).disabled=!R.list.length);
  const usedSch=SCHEMES.filter(s=>R.list.some(D=>D.byScheme[s]));
  let h='<div class="kpis" style="margin:10px 0"><div class="kpi"><div class="v">'+fmtB(R.total)+'</div><div class="l">DF รวม '+monthLabel(m)+' (บาท)</div></div><div class="kpi"><div class="v">'+R.list.length+'</div><div class="l">แพทย์</div></div><div class="kpi"><div class="v">'+R.n+'</div><div class="l">การฟอกที่มีแพทย์</div></div>'+(R.noDoc.length?'<div class="kpi warn"><div class="v">'+R.noDoc.length+'</div><div class="l">การฟอกที่ไม่มีแพทย์</div></div>':'')+'</div>';
  if(R.noDoc.length||R.noRate.length){
    h+='<div class="cover gap"><h3>ข้อควรตรวจ</h3>'+
      (R.noDoc.length?'<div class="ln small">การฟอก '+R.noDoc.length+' ครั้งยังไม่ได้ระบุแพทย์ และคนไข้ไม่มีแพทย์ประจำตัว จึงไม่ถูกนับ DF: '+[...new Set(R.noDoc.map(s=>s.hn+' '+(fullName(patientOf(s.hn))||s.name)))].slice(0,8).map(esc).join(', ')+(R.noDoc.length>8?' …':'')+' <span class="muted">(ระบุแพทย์ประจำตัวในเวชระเบียน หรือระบุแพทย์ในหน้าบันทึกการฟอก)</span></div>':'')+
      (R.noRate.length?'<div class="ln small">'+[...new Set(R.noRate.map(x=>docLabel(x.d)+' ยังไม่ได้ตั้ง DF สิทธิ์ '+SCHEME_LABEL[x.s.scheme]))].map(esc).join(' · ')+' ('+R.noRate.length+' ครั้ง คิด 0 บาท) <span class="muted">ตั้งได้ที่ เวชระเบียน &gt; รายชื่อแพทย์</span></div>':'')+'</div>';
  }
  h+= R.list.length? '<div class="tablebox"><table class="paytbl"><thead><tr><th>แพทย์</th><th>เลข ว.</th><th class="num">คนไข้</th><th class="num">ครั้งฟอก</th>'+usedSch.map(s=>'<th class="num">'+SCHEME_LABEL[s]+'<br><span class="muted small">ครั้ง · บาท</span></th>').join('')+'<th class="num">DF รวม (บาท)</th><th></th></tr></thead><tbody>'+
    R.list.map(D=>'<tr class="click'+(dfui.doc===D.doc.id?' sel':'')+'" data-doc="'+D.doc.id+'" tabindex="0"><td><b>'+esc(docLabel(D.doc))+'</b></td><td class="mono">'+esc(D.doc.license||'-')+'</td><td class="num">'+D.patients+'</td><td class="num">'+D.n+'</td>'+usedSch.map(s=>{ const B=D.byScheme[s]; return '<td class="num">'+(B? B.n+' · '+fmtB(B.amt) : '-')+'</td>'; }).join('')+'<td class="num"><b>'+fmtB(D.total)+'</b></td><td style="white-space:nowrap"><button class="link small" type="button" data-dfpdf="'+D.doc.id+'">PDF</button></td></tr>').join('')+
    '</tbody><tfoot><tr><td colspan="2">รวม '+R.list.length+' คน</td><td class="num">'+R.list.reduce((a,D)=>a+D.patients,0)+'</td><td class="num">'+R.n+'</td>'+usedSch.map(s=>{ const n=R.list.reduce((a,D)=>a+(D.byScheme[s]?D.byScheme[s].n:0),0), amt=r2(R.list.reduce((a,D)=>a+(D.byScheme[s]?D.byScheme[s].amt:0),0)); return '<td class="num">'+n+' · '+fmtB(amt)+'</td>'; }).join('')+'<td class="num"><b>'+fmtB(R.total)+'</b></td><td></td></tr></tfoot></table></div><p class="muted small">กดที่แถวเพื่อดูรายชื่อคนไข้ของแพทย์แต่ละคน · DF คำนวณจากอัตราที่ตั้งไว้ปัจจุบัน × จำนวนครั้งฟอก (แพทย์ของการฟอกแต่ละครั้ง ถ้าไม่ได้ระบุ ใช้แพทย์ประจำตัวของคนไข้)</p>'
    : '<div class="empty">ยังไม่มีการฟอกที่ระบุแพทย์ใน '+monthLabel(m)+'</div>';
  $('dfBody').innerHTML=h;
  $('dfBody').querySelectorAll('tr[data-doc]').forEach(tr=>{ const go=()=>{ dfui.doc=tr.dataset.doc; renderDF(); $('dfDetail').scrollIntoView({behavior:'smooth',block:'start'}); }; tr.onclick=e=>{ if(e.target.closest('button')) return; go(); }; tr.onkeydown=e=>{ if(e.key==='Enter') go(); }; });
  $('dfBody').querySelectorAll('[data-dfpdf]').forEach(b=>b.onclick=()=>dfPdf('one',b.dataset.dfpdf));
  // detail
  if(dfui.doc && !R.list.some(D=>D.doc.id===dfui.doc)) dfui.doc=null;
  if(!dfui.doc && R.list.length) dfui.doc=R.list[0].doc.id;
  const D=R.list.find(x=>x.doc.id===dfui.doc);
  $('dfDetail').innerHTML= D? '<div class="row between" style="margin-top:18px"><h3>'+esc(docLabel(D.doc))+(D.doc.license?' <span class="muted small mono">ว.'+esc(D.doc.license)+'</span>':'')+' · '+monthLabel(m)+'</h3><div class="row"><select class="sel" id="dfDocSel" aria-label="เลือกแพทย์">'+R.list.map(x=>'<option value="'+x.doc.id+'"'+(x.doc.id===D.doc.id?' selected':'')+'>'+esc(docLabel(x.doc))+'</option>').join('')+'</select><button class="btn primary" type="button" id="dfOnePdf">PDF ของแพทย์คนนี้</button></div></div>'+
    '<div class="chips" style="margin:8px 0">'+SCHEMES.filter(s=>D.byScheme[s]).map(s=>'<span class="chip">'+SCHEME_LABEL[s]+' <b>'+D.byScheme[s].n+'</b> ครั้ง × '+rateTxt(D.byScheme[s].rates)+' = <b>'+fmtB(D.byScheme[s].amt)+'</b></span>').join('')+'<span class="chip">รวม <b>'+fmtB(D.total)+'</b> บาท</span></div>'+
    '<div class="tablebox"><table><thead><tr><th class="num">#</th><th>HN</th><th>ชื่อ-สกุล</th><th>สิทธิ์</th><th>วันที่ฟอก</th><th class="num">ครั้ง</th><th class="num">DF/ครั้ง</th><th class="num">รวม (บาท)</th></tr></thead><tbody>'+
    D.patList.map((x,i)=>'<tr><td class="num">'+(i+1)+'</td><td class="mono">'+esc(x.hn)+'</td><td>'+esc(x.name)+'</td><td>'+schemePill(x.scheme)+'</td><td class="small mono">'+x.dates.map(d=>+d.slice(8)).join(', ')+'</td><td class="num">'+x.n+'</td><td class="num">'+(x.noRate?'<span class="err">ไม่ได้ตั้ง</span>':rateTxt(x.rates))+'</td><td class="num"><b>'+fmtB(x.amt)+'</b></td></tr>').join('')+
    '</tbody><tfoot><tr><td colspan="5">รวม '+D.patients+' คน</td><td class="num">'+D.n+'</td><td></td><td class="num"><b>'+fmtB(D.total)+'</b></td></tr></tfoot></table></div>' : '';
  if($('dfDocSel')) $('dfDocSel').onchange=()=>{ dfui.doc=$('dfDocSel').value; renderDF(); };
  if($('dfOnePdf')) $('dfOnePdf').onclick=()=>dfPdf('one',dfui.doc);
  renderDFYear();
}
function renderDFYear(){
  const y=dfui.month.slice(0,4); const months=Array.from({length:12},(_,i)=>y+'-'+pad(i+1)); const Rs=months.map(m=>computeDF(m));
  const docs=new Map(); Rs.forEach(R=>R.list.forEach(D=>docs.set(D.doc.id,D.doc)));
  if(!docs.size){ $('dfYear').innerHTML='<div class="empty">ยังไม่มีข้อมูล DF ในปี พ.ศ. '+(+y+543)+'</div>'; return; }
  const cell=(R,id)=>{ const D=R.list.find(x=>x.doc.id===id); return D? D.total : 0; };
  $('dfYear').innerHTML='<div class="tablebox"><table class="paytbl"><thead><tr><th>แพทย์</th>'+months.map(m=>'<th class="num">'+monthLabel(m).split(' ')[0]+'</th>').join('')+'<th class="num">รวมทั้งปี</th></tr></thead><tbody>'+
    [...docs.values()].sort((a,b)=>docLabel(a).localeCompare(docLabel(b),'th')).map(d=>{ const v=Rs.map(R=>cell(R,d.id)); return '<tr><td>'+esc(docLabel(d))+'</td>'+v.map((x,i)=>'<td class="num'+(months[i]===dfui.month?' cur':'')+'">'+(x?fmtB(x):'-')+'</td>').join('')+'<td class="num"><b>'+fmtB(v.reduce((a,b)=>a+b,0))+'</b></td></tr>'; }).join('')+
    '</tbody><tfoot><tr><td>รวม</td>'+Rs.map(R=>'<td class="num">'+(R.total?fmtB(R.total):'-')+'</td>').join('')+'<td class="num"><b>'+fmtB(Rs.reduce((a,R)=>a+R.total,0))+'</b></td></tr></tfoot></table></div>';
}
function exportDFXlsx(){
  const m=dfui.month, R=computeDF(m); const wb=XLSX.utils.book_new(); const usedSch=SCHEMES.filter(s=>R.list.some(D=>D.byScheme[s]));
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['แพทย์','เลข ว.','คนไข้','ครั้งฟอก'].concat(usedSch.flatMap(s=>[SCHEME_LABEL[s]+' (ครั้ง)',SCHEME_LABEL[s]+' (บาท)'])).concat(['DF รวม'])].concat(R.list.map(D=>[docLabel(D.doc),D.doc.license||'',D.patients,D.n].concat(usedSch.flatMap(s=>D.byScheme[s]?[D.byScheme[s].n,D.byScheme[s].amt]:[0,0])).concat([D.total])))),'สรุป DF');
  const det=[['แพทย์','เลข ว.','HN','ชื่อ-สกุล','สิทธิ์','วันที่ฟอก','ครั้ง','DF/ครั้ง','รวม']];
  R.list.forEach(D=>D.patList.forEach(x=>det.push([docLabel(D.doc),D.doc.license||'',x.hn,x.name,SCHEME_LABEL[x.scheme],x.dates.map(fmtDate).join(', '),x.n,x.noRate?'ไม่ได้ตั้ง':[...x.rates].join('/'),x.amt])));
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(det),'รายละเอียด');
  if(R.noDoc.length) XLSX.utils.book_append_sheet(wb,sheetOf([['วันที่','รอบ','ที่นั่ง','HN','ชื่อ-สกุล','สิทธิ์']].concat(R.noDoc.map(s=>[toCellDate(s.date),s.round,s.seat,s.hn,fullName(patientOf(s.hn))||s.name,SCHEME_LABEL[s.scheme]]))),'ไม่มีแพทย์');
  saveWorkbook(wb,'DoctorFee_'+monthLabel(m).replace(' ','_')+'.xlsx');
}
function dfDocPages(m,D){
  const pages=[]; const L=40; let P, y;
  const newPage=first=>{ P=canvasPage(false); unitHeader(P,'รายงานค่าตอบแทนแพทย์ (Doctor Fee)','ประจำเดือน '+TH_MONTH_FULL[+m.slice(5)]+' '+(+m.slice(0,4)+543)); pages.push(P); y=96;
    if(first){ tx(P,docLabel(D.doc),L,y+4,{size:14,bold:true}); tx(P,(D.doc.license?'เลขที่ใบอนุญาต ว.'+D.doc.license:'')+'',L,y+20,{size:9.5,color:'#444'});
      tx(P,'คนไข้ '+D.patients+' คน · ฟอกเลือด '+D.n+' ครั้ง',P.W-L,y+4,{size:10,align:'right'}); tx(P,'DF รวม '+fmtB(D.total)+' บาท',P.W-L,y+20,{size:12,bold:true,align:'right',color:'#0b6e78'}); y+=34;
      hl(P,L,P.W-L,y); y+=4; tx(P,'สรุปตามสิทธิ์',L,y+12,{size:10.5,bold:true}); y+=14;
      SCHEMES.filter(s=>D.byScheme[s]).forEach(s=>{ const B=D.byScheme[s]; y+=15; tx(P,SCHEME_FULL[s],L+12,y,{size:9.5}); tx(P,B.n+' ครั้ง × '+rateTxt(B.rates)+' บาท',P.W-L-120,y,{size:9.5,align:'right'}); tx(P,fmtB(B.amt)+' บาท',P.W-L,y,{size:9.5,align:'right',bold:true}); });
      y+=12; }
    head(); };
  const cx=[L,L+20,L+80,L+200,L+236,L+380,L+404,L+452]; const R=P0=>P0.W-L;
  const head=()=>{ P.g.fillStyle='#e8f1f2'; P.g.fillRect(L,y,P.W-2*L,18); ['#','HN','ชื่อ-สกุล','สิทธิ์','วันที่ฟอก','ครั้ง','DF/ครั้ง','รวม (บาท)'].forEach((t,i)=>tx(P,t,i>=5? (i===7?R(P)-4:cx[i+1]-6) : cx[i]+4,y+12.5,{size:8.5,bold:true,align:i>=5?'right':undefined})); y+=18; };
  newPage(true);
  D.patList.forEach((x,i)=>{
    const dl=[]; { lfont(P.g,8,false); let cur=''; x.dates.map(d=>String(+d.slice(8))).forEach(t=>{ const nx=cur?cur+', '+t:t; if(P.g.measureText(nx).width>cx[5]-cx[4]-8 && cur){ dl.push(cur+','); cur=t; } else cur=nx; }); if(cur) dl.push(cur); }
    const rh=16+(dl.length-1)*11;
    if(y+rh>P.H-70){ newPage(false); }
    y+=16; if(i%2){ P.g.fillStyle='#f6f8f9'; P.g.fillRect(L,y-11.5,P.W-2*L,rh); }
    tx(P,String(i+1),cx[0]+4,y,{size:8.5}); tx(P,x.hn,cx[1]+4,y,{size:8.5}); tx(P,x.name,cx[2]+4,y,{size:8.5,maxW:cx[3]-cx[2]-8}); tx(P,SCHEME_LABEL[x.scheme],cx[3]+4,y,{size:8.5});
    dl.forEach((t,k)=>tx(P,t,cx[4]+4,y+k*11,{size:8})); tx(P,String(x.n),cx[6]-6,y,{size:8.5,align:'right'}); tx(P,x.noRate?'-':rateTxt(x.rates),cx[7]-6,y,{size:8.5,align:'right'}); tx(P,fmtB(x.amt),R(P)-4,y,{size:8.5,align:'right',bold:true});
    y+=(dl.length-1)*11;
  });
  if(y>P.H-130) newPage(false);
  y+=8; hl(P,L,P.W-L,y,'#333',0.8); y+=14; tx(P,'รวม '+D.patients+' คน',cx[2]+4,y,{size:9.5,bold:true}); tx(P,String(D.n),cx[6]-6,y,{size:9.5,bold:true,align:'right'}); tx(P,fmtB(D.total),R(P)-4,y,{size:9.5,bold:true,align:'right'});
  y+=50; tx(P,'ลงชื่อ ................................................ ผู้จัดทำ',L+10,y,{size:9.5}); tx(P,'ลงชื่อ ................................................ แพทย์ผู้รับ',P.W/2+10,y,{size:9.5});
  y+=16; tx(P,'(..................................................)',L+40,y,{size:9.5}); tx(P,'( '+docLabel(D.doc)+' )',P.W/2+40,y,{size:9.5});
  pages.forEach((p,i)=>footer(p,i+1,pages.length));
  return pages;
}
function dfSumPages(m,R){
  const P=canvasPage(true); unitHeader(P,'สรุปค่าตอบแทนแพทย์ (Doctor Fee)','ประจำเดือน '+TH_MONTH_FULL[+m.slice(5)]+' '+(+m.slice(0,4)+543));
  const usedSch=SCHEMES.filter(s=>R.list.some(D=>D.byScheme[s]));
  const cols=[['แพทย์',170,'l'],['เลข ว.',70,'l'],['คนไข้',46,'r'],['ครั้งฟอก',54,'r']].concat(usedSch.map(s=>[SCHEME_LABEL[s]+' (ครั้ง · บาท)',Math.min(130,(P.W-80-170-70-46-54-96)/Math.max(1,usedSch.length)),'r'])).concat([['DF รวม (บาท)',96,'r']]);
  let y=100, x=40; P.g.fillStyle='#e8f1f2'; P.g.fillRect(40,y-14,P.W-80,20); cols.forEach(c=>{ tx(P,c[0],c[2]==='r'?x+c[1]-4:x+4,y,{size:8.5,bold:true,align:c[2]==='r'?'right':undefined}); x+=c[1]; }); y+=20;
  R.list.forEach((D,i)=>{ x=40; if(i%2){ P.g.fillStyle='#f6f8f9'; P.g.fillRect(40,y-13,P.W-80,19); }
    const v=[docLabel(D.doc),D.doc.license||'-',String(D.patients),String(D.n)].concat(usedSch.map(s=>D.byScheme[s]? D.byScheme[s].n+' · '+fmtB(D.byScheme[s].amt) : '-')).concat([fmtB(D.total)]);
    cols.forEach((c,j)=>{ tx(P,v[j],c[2]==='r'?x+c[1]-4:x+4,y,{size:9,bold:j===cols.length-1,align:c[2]==='r'?'right':undefined,maxW:c[1]-8}); x+=c[1]; }); y+=19; });
  hl(P,40,P.W-40,y-12,'#333',0.8); x=40;
  const t=['รวม '+R.list.length+' คน','',String(R.list.reduce((a,D)=>a+D.patients,0)),String(R.n)].concat(usedSch.map(s=>{ const n=R.list.reduce((a,D)=>a+(D.byScheme[s]?D.byScheme[s].n:0),0); return n+' · '+fmtB(r2(R.list.reduce((a,D)=>a+(D.byScheme[s]?D.byScheme[s].amt:0),0))); })).concat([fmtB(R.total)]);
  cols.forEach((c,j)=>{ tx(P,t[j],c[2]==='r'?x+c[1]-4:x+4,y+4,{size:9,bold:true,align:c[2]==='r'?'right':undefined}); x+=c[1]; });
  if(R.noDoc.length) tx(P,'หมายเหตุ: การฟอก '+R.noDoc.length+' ครั้งไม่มีแพทย์ จึงไม่รวมใน DF',40,y+30,{size:8.5,color:'#b42318'});
  footer(P,1,1); return [P];
}
async function dfPdf(kind,id){
  const m=dfui.month, R=computeDF(m); if(!R.list.length){ toast('ไม่มีข้อมูล DF'); return; }
  try{
    toast('กำลังสร้าง PDF…');
    await ensurePdfReady();
    const pages= kind==='sum'? dfSumPages(m,R) : kind==='one'? dfDocPages(m,R.list.find(D=>D.doc.id===id)) : R.list.flatMap(D=>dfDocPages(m,D));
    const doc=await PDFLib.PDFDocument.create();
    for(const P of pages){ const pg=doc.addPage([P.W,P.H]); const img=await doc.embedPng(await canvasBytes(P.c)); pg.drawImage(img,{x:0,y:0,width:P.W,height:P.H}); }
    const ml=monthLabel(m).replace(' ','_');
    const fname= kind==='sum'? 'สรุปDF_'+ml+'.pdf' : kind==='one'? 'DF_'+docLabelId(id).replace(/\s+/g,'_')+'_'+ml+'.pdf' : 'DF_แพทย์ทุกคน_'+ml+'.pdf';
    doc.setTitle(fname.replace('.pdf','')); await saveBytes(await doc.save(),fname,'application/pdf');
  }catch(e){ console.error(e); toast('สร้าง PDF ไม่สำเร็จ: '+(e&&e.message||e)); }
}
const DOCCOLS=['id','ชื่อ','นามสกุล','เลข ว.','เลขบัตรประชาชน'].concat(SCHEMES.map(s=>'DF '+SCHEME_LABEL[s])).concat(['สถานะ','หมายเหตุ']);
function doctorSheet(){ return sheetOf([DOCCOLS].concat((DB.doctors||[]).map(d=>[d.id,d.fname,d.lname||'',d.license||'',d.cid||''].concat(SCHEMES.map(s=>d.rates&&d.rates[s]!=null&&d.rates[s]!==''? +d.rates[s] : '')).concat([d.active===false?'ปิดใช้งาน':'ใช้งาน',d.note||''])))); }
function doctorsFromSheet(ws){
  const a=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''}); const h=(a[0]||[]).map(v=>clean(v)); const ix=n=>h.indexOf(n);
  return a.slice(1).filter(r=>clean(r[ix('ชื่อ')])).map(r=>{ const rates={}; SCHEMES.forEach(s=>{ const v=r[ix('DF '+SCHEME_LABEL[s])]; if(v!==''&&v!=null&&!isNaN(+v)) rates[s]=+v; });
    return {id:clean(r[ix('id')])||uid(), fname:clean(r[ix('ชื่อ')]), lname:clean(r[ix('นามสกุล')]), license:clean(r[ix('เลข ว.')]), cid:String(r[ix('เลขบัตรประชาชน')]||'').replace(/\D/g,''), rates, active:!/ปิด/.test(String(r[ix('สถานะ')])), note:clean(r[ix('หมายเหตุ')]), createdAt:nowIso(), updatedAt:nowIso()}; });
}
