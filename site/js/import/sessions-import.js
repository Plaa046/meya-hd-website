/* sessions-import.js — Import dialysis sessions from a hospital "Data" Excel file */
/* ---------- import: sessions from Data excel ---------- */
const TH_PREFIX=/^(นางสาว|น\.ส\.|นาง|นาย|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง)\s*/;
function splitThaiName(s){ s=clean(s).replace(/\s+/g,' '); const m=TH_PREFIX.exec(s); const prefix=m?m[1]:''; const rest=m? s.slice(m[0].length).trim() : s; const i=rest.indexOf(' '); return {prefix, fname:i<0?rest:rest.slice(0,i), lname:i<0?'':rest.slice(i+1)}; }
async function importSessionsFile(file){
  let wb; try{ wb=XLSX.read(new Uint8Array(await file.arrayBuffer()),{type:'array'}); }catch(e){ toast('อ่านไฟล์ไม่ได้'); return; }
  let aoa=null, hi=-1, sname='';
  for(const n of wb.SheetNames){ const a=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:''}); const h=findHeader(a); if(h>=0){ aoa=a; hi=h; sname=n; break; } }
  if(!aoa){ await modal('ไม่พบข้อมูลการฟอก','<p>ไม่พบชีตที่มีหัวคอลัมน์ <b>Date</b> และ <b>HNno.</b> ในไฟล์นี้</p><p class="small muted">รูปแบบที่รับ: No., Date, Shift, Seat, HNno., Name-Surname, EPO_Name, EPO_no., Nephologist, Sponser_list</p>',[{label:'ตกลง',value:true,cls:'primary'}]); return; }
  const H=aoa[hi].map(v=>clean(v).toLowerCase()); const C=colIndex(aoa[hi]);
  const docCol=H.findIndex(v=>/nephrologist|nephologist|แพทย์/.test(v));
  let nameCol=C.name; if(nameCol<0) nameCol=H.findIndex(v=>/name|ชื่อ/.test(v) && !/epo|neph|แพทย์|ยา|ไฟล์|file/.test(v));
  const fillName=new Map(), fillDrug=new Map();
  const existing=new Set(DB.sessions.map(s=>s.date+'|'+s.hnKey)); const seatUsed=new Set(DB.sessions.map(s=>s.date+'|'+s.round+'|'+s.seat));
  const ok=[], skip=[], newPats=new Map(), fillDoc=new Map(), newDocs=new Map(), unknownDrug=new Set();
  const drugByName=n=>DB.drugs.find(d=>d.name.toLowerCase().replace(/\s/g,'')===String(n).toLowerCase().replace(/\s/g,''));
  for(let i=hi+1;i<aoa.length;i++){
    const r=aoa[i]; const rowNo=i+1; const g=c=>c>=0? r[c] : '';
    if(!r.some(v=>clean(v))) continue;
    const date=excelDate(g(C.date)); const rawHn=g(C.hn); const hn=hnShow(rawHn); const k=hnKey(rawHn);
    const round=parseInt(clean(g(C.shift)),10), seat=parseInt(clean(g(C.seat)),10);
    const why=[];
    if(!date) why.push('วันที่ไม่ถูกต้อง'); if(!k) why.push('ไม่มี HN');
    if(!(round>=1&&round<=4)) why.push('รอบ (Shift) ต้องเป็น 1–4'); if(!(seat>=1&&seat<=MAXSEAT)) why.push('ที่นั่งต้องเป็น 1–'+MAXSEAT);
    const name=clean(g(nameCol));
    if(why.length){ skip.push({rowNo,date,hn,name,why:why.join(', ')}); continue; }
    if(existing.has(date+'|'+k)){ skip.push({rowNo,date,hn,name,why:'มีการฟอกของคนไข้นี้ในวันนี้อยู่แล้ว'}); continue; }
    if(seatUsed.has(date+'|'+round+'|'+seat)){ skip.push({rowNo,date,hn,name,why:'รอบ '+round+' ที่นั่ง '+seat+' มีคนไข้อื่นอยู่แล้ว'}); continue; }
    const scheme=schemeCode(g(C.sponsor)) || '';
    if(!name && noName(DB.patients[k]) && !newPats.get(k)){ skip.push({rowNo,date,hn,name:'',why:'ไม่มีชื่อคนไข้ในไฟล์ และยังไม่มีชื่อในเวชระเบียน'}); continue; }
    let p=DB.patients[k] || (newPats.get(k)||{}).p;
    if(DB.patients[k] && noName(DB.patients[k]) && name && !fillName.has(k)) fillName.set(k,name);
    if(!p){ const nm=splitThaiName(name); p={hn, cid:'', ...nm, dob:'', scheme:scheme||'SOCD', schemeOther:'', drugId:'', phone:'', active:true, createdAt:nowIso(), updatedAt:nowIso(), docId:''}; newPats.set(k,{p,rowNo}); }
    const drugRaw=clean(g(C.epoName)); const given=epoGiven(g(C.epoName),g(C.epoNo));
    let drug=''; if(given && drugRaw){ const d=drugByName(drugRaw); drug=d? d.name : drugRaw; if(!d) unknownDrug.add(drugRaw); if(d && !drugById(p.drugId) && !fillDrug.has(k)) fillDrug.set(k,d.id); }
    const qn=parseFloat(clean(g(C.epoNo))); const qty= drug? (qn>0? qn : 1) : '';
    const rawDoc=docCol>=0? clean(r[docCol]) : '';
    let doctorId='';
    if(rawDoc){ const t=stripDocPrefix(rawDoc); let d=findDoctorByText(t)||newDocs.get(t); if(!d){ d={id:uid(),fname:t,lname:'',license:'',cid:'',rates:{},active:true,note:'',createdAt:nowIso(),updatedAt:nowIso()}; newDocs.set(t,d); } doctorId=d.id; if(!p.docId && !fillDoc.has(k)) fillDoc.set(k,d.id); }
    else doctorId=p.docId||'';
    existing.add(date+'|'+k); seatUsed.add(date+'|'+round+'|'+seat);
    ok.push({rowNo, s:{id:uid(), date, round, seat, hn:p.hn||hn, hnKey:k, name:fullName(p)||name, scheme:scheme||p.scheme||'', schemeOther:'', doctorId, drug, qty, note:'', stmHd:'', stmEpo:'', stmResult:'', stmNote:'', stmCheckedAt:'', createdAt:nowIso(), savedAt:nowIso()}});
  }
  const dates=ok.map(x=>x.s.date).sort();
  const tbl=(rows,cols)=>'<div class="tablebox" style="max-height:220px;overflow:auto"><table><thead><tr>'+cols.map(c=>'<th>'+c[0]+'</th>').join('')+'</tr></thead><tbody>'+rows.map(x=>'<tr>'+cols.map(c=>'<td>'+c[1](x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const html='<p>ชีต <b>'+esc(sname)+'</b> · พร้อมนำเข้า <b>'+ok.length+'</b> รายการ'+(dates.length?' (วันที่ '+fmtDate(dates[0])+' – '+fmtDate(dates[dates.length-1])+')':'')+' · ข้าม <b>'+skip.length+'</b> รายการ</p>'+
    (newPats.size?'<h3>คนไข้ที่ยังไม่มีในเวชระเบียน '+newPats.size+' คน (จะเพิ่มให้อัตโนมัติ)</h3>'+tbl([...newPats.values()],[['HN',x=>'<span class="mono">'+esc(x.p.hn)+'</span>'],['ชื่อ-สกุล',x=>esc(fullName(x.p))],['สิทธิ์',x=>esc(SCHEME_LABEL[x.p.scheme]||'')]]):'')+
    (newDocs.size?'<p class="small">แพทย์ที่ยังไม่มีในรายชื่อ <b>'+newDocs.size+'</b> คน จะลงทะเบียนให้: '+[...newDocs.keys()].map(esc).join(', ')+' (เติมนามสกุล เลข ว. และ DF ได้ที่ เวชระเบียน &gt; รายชื่อแพทย์)</p>':'')+
    (fillDoc.size?'<p class="small">เติม<b>แพทย์ประจำตัว</b>ให้คนไข้ที่ยังไม่ได้ระบุ '+fillDoc.size+' คน จากคอลัมน์ Nephologist</p>':'')+
    (unknownDrug.size?'<p class="small">ยาที่ยังไม่มีในรายการยา: '+[...unknownDrug].map(esc).join(', ')+' (บันทึกชื่อตามไฟล์)</p>':'')+
    (skip.length?'<h3>รายการที่ข้าม</h3>'+tbl(skip,[['แถว',x=>x.rowNo],['วันที่',x=>x.date?fmtDate(x.date):'-'],['HN',x=>'<span class="mono">'+esc(x.hn||'')+'</span>'],['ชื่อ',x=>esc(x.name)],['เหตุผล',x=>'<span class="err">'+esc(x.why)+'</span>']]):'');
  if(!ok.length){ await modal('ไม่มีรายการที่นำเข้าได้',html,[{label:'ตกลง',value:true,cls:'primary'}]); return; }
  if(!(await confirmBox('นำเข้าการฟอกจาก Excel',html,'นำเข้า '+ok.length+' รายการ'))) return;
  for(const [k,{p}] of newPats) DB.patients[k]=p;
  newDocs.forEach(d=>DB.doctors.push(d));
  for(const [k,id] of fillDrug){ const pp=DB.patients[k]; if(pp && !drugById(pp.drugId)) pp.drugId=id; }
  for(const [k,n] of fillName){ const pp=DB.patients[k]; const t=splitThaiName(n); pp.prefix=pp.prefix||t.prefix; pp.fname=t.fname; pp.lname=pp.lname||t.lname; ok.forEach(x=>{ if(x.s.hnKey===k) x.s.name=fullName(pp); }); }
  for(const [k,id] of fillDoc){ const p=DB.patients[k]; if(p && !p.docId){ p.docId=id; p.updatedAt=nowIso(); } }
  ok.forEach(x=>{ const p=DB.patients[x.s.hnKey]; if(!x.s.doctorId && p) x.s.doctorId=p.docId||''; DB.sessions.push(x.s); });
  persist(); refreshPatientList(); refreshDoctorLists();
  if(dates.length){ loadDay(dates[dates.length-1]); renderDay(); }
  toast('นำเข้าการฟอก '+ok.length+' รายการแล้ว');
}
function sessionTemplate(){
  const wb=XLSX.utils.book_new(); const ws=XLSX.utils.aoa_to_sheet([['No.','Date','Shift','Seat','HNno.','Name-Surname','EPO_Name','EPO_no.','Nephologist','Sponser_list'],[1,'01/10/2569',1,1,'000000001','นายตัวอย่าง ทดสอบ','Hemax4000',1,'พ.ตัวอย่าง','ปกส.']]);
  ws['!cols']=[6,12,6,6,12,26,12,8,14,12].map(w=>({wch:w})); XLSX.utils.book_append_sheet(wb,ws,'Data');
  const help=XLSX.utils.aoa_to_sheet([['คอลัมน์','วิธีกรอก'],['Date','วว/ดด/ปปปป (พ.ศ. หรือ ค.ศ.) หรือเซลล์วันที่ของ Excel'],['Shift','รอบ 1–4'],['Seat','ที่นั่ง 1–'+MAXSEAT],['HNno.','HN (ใส่เป็นข้อความเพื่อไม่ให้เลข 0 หาย)'],['Name-Surname','ใช้ตอนเพิ่มคนไข้ที่ยังไม่มีในเวชระเบียน'],['EPO_Name / EPO_no.','ชื่อยาและจำนวน เว้นว่างถ้าไม่ฉีด (ถ้ามีชื่อยาแต่ไม่มีจำนวน = 1)'],['Nephologist','ชื่อแพทย์ เช่น พ.สมชาย (เว้นว่าง = ใช้แพทย์ประจำตัวในเวชระเบียน)'],['Sponser_list','ปกส. / ขรก. / จ่ายสด / สปสช.'],[],['ข้ามอัตโนมัติ: คนไข้ที่มีการฟอกในวันเดียวกันแล้ว และที่นั่งที่มีคนอื่นอยู่แล้ว']]);
  help['!cols']=[{wch:22},{wch:80}]; XLSX.utils.book_append_sheet(wb,help,'วิธีกรอก'); saveWorkbook(wb,'Template_บันทึกการฟอก.xlsx');
}
