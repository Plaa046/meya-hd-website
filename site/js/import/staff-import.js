/* staff-import.js — Import staff list from Excel */
/* ---------- import: staff ---------- */
const BANK_LIST=['ธนาคารกรุงเทพ','ธนาคารกสิกรไทย','ธนาคารกรุงไทย','ธนาคารไทยพาณิชย์','ธนาคารกรุงศรีอยุธยา','ธนาคารทหารไทยธนชาต (ttb)','ธนาคารออมสิน','ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร (ธ.ก.ส.)','ธนาคารอาคารสงเคราะห์','ธนาคารยูโอบี','ธนาคารซีไอเอ็มบี ไทย','ธนาคารเกียรตินาคินภัทร','ธนาคารแลนด์ แอนด์ เฮ้าส์','ธนาคารอิสลามแห่งประเทศไทย'];
function bankFull(s){ s=clean(s); if(!s) return ''; const t=s.replace(/^ธนาคาร|^ธ\./,'').trim().toLowerCase(); const alias={scb:'ไทยพาณิชย์',kbank:'กสิกรไทย',ktb:'กรุงไทย',bbl:'กรุงเทพ',bay:'กรุงศรีอยุธยา',ttb:'ทหารไทยธนชาต',gsb:'ออมสิน','ธกส':'ธ.ก.ส.',ghb:'อาคารสงเคราะห์'};
  const q=alias[t]||t; return BANK_LIST.find(b=>b.toLowerCase().includes(q)) || s; }
function parsePosition(s){ s=clean(s).replace(/\s+/g,' '); const m=/^(FT|Full ?time|ประจำ|PartT|Part ?time|PT|พาร์ทไทม์|พาร์ทไทม์)\s*(.*)$/i.exec(s);
  const empType= m && /^(PartT|Part ?time|PT|พาร์ท)/i.test(m[1]) ? 'PT' : 'FT'; const label=(m?m[2]:s).trim()||s;
  const role=/ผู้ช่วย|aide|\bPN\b|\bNA\b/i.test(label)? 'aide' : 'nurse'; return {empType: m? empType : 'PT', label, role, known:!!m}; }
async function importStaffFile(file){
  let wb; try{ wb=XLSX.read(new Uint8Array(await file.arrayBuffer()),{type:'array'}); }catch(e){ toast('อ่านไฟล์ไม่ได้'); return; }
  let aoa=null, hi=-1, sname='';
  const isHead=r=>{ const h=r.map(v=>clean(v).toLowerCase()); return h.some(v=>v==='staff name'||v==='ชื่อ-สกุล'||v==='ชื่อพนักงาน') && h.some(v=>v==='ตำแหน่ง'||v==='position'); };
  for(const n of wb.SheetNames){ const a=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:''}); const i=a.slice(0,10).findIndex(isHead); if(i>=0){ aoa=a; hi=i; sname=n; break; } }
  if(!aoa){ await modal('ไม่พบรายชื่อพนักงาน','<p>ไม่พบชีตที่มีหัวคอลัมน์ <b>Staff Name</b> และ <b>ตำแหน่ง</b></p><p class="small muted">ดาวน์โหลด Template เพื่อดูรูปแบบที่รับ</p>',[{label:'ตกลง',value:true,cls:'primary'}]); return; }
  const h=aoa[hi].map(v=>clean(v).toLowerCase()); const col=(...ns)=>{ for(const n of ns){ const i=h.indexOf(n.toLowerCase()); if(i>=0) return i; } return -1; };
  const C={name:col('Staff Name','ชื่อ-สกุล','ชื่อพนักงาน'), pos:col('ตำแหน่ง','Position'), salary:col('Salary','เงินเดือน'), allow:col('Allowance','ค่าวิชาชีพ'), hire:col('Hired date','Hire date','วันเริ่มงาน'), dob:col('Birthdate','วันเกิด'), cid:col('ID','เลขบัตรประชาชน'), bank:col('Bank','ธนาคาร'), branch:col('รหัสสาขา','Branch'), acc:col('Bookbank','เลขที่บัญชี','Account'), phone:col('Phone','เบอร์โทร'), email:col('Email','อีเมล')};
  const items=[], skip=[], newLevels=new Map(), warn=[];
  for(let i=hi+1;i<aoa.length;i++){
    const r=aoa[i], rowNo=i+1, g=c=>c>=0? r[c] : '';
    const rawName=clean(g(C.name)); if(!rawName){ if(r.some(v=>clean(v))) skip.push({rowNo,why:'ไม่มีชื่อ'}); continue; }
    const pos=parsePosition(g(C.pos));
    if(!clean(g(C.pos))){ skip.push({rowNo,name:rawName,why:'ไม่มีตำแหน่ง'}); continue; }
    const nm=splitThaiName(rawName.replace(/\s+(PT|FT|PartT)$/i,'')); const name=[nm.fname,nm.lname].filter(Boolean).join(' ');
    let lv=PY().levels.find(l=>l.name===pos.label) || newLevels.get(pos.label);
    if(!lv){ lv={id:uid(),name:pos.label,role:pos.role,rate:0}; newLevels.set(pos.label,lv); }
    const cid=String(g(C.cid)).replace(/\D/g,''); if(cid && cid.length!==13) warn.push('แถว '+rowNo+' '+name+': เลขบัตรมี '+cid.length+' หลัก (ควรเป็น 13) นำเข้าตามไฟล์ ตรวจและแก้ภายหลัง');
    let acc=String(g(C.acc)).replace(/\D/g,''); if(typeof g(C.acc)==='number' && acc.length===9){ acc='0'+acc; warn.push('แถว '+rowNo+' '+name+': เลขบัญชีมี 9 หลัก (Excel ตัดเลข 0 หน้า) เติม 0 เป็น '+acc); }
    const sal=parseFloat(g(C.salary)); const allow=parseFloat(g(C.allow));
    const rec={cid, prefix:nm.prefix, fname:name, lname:'', role:lv.role, levelId:lv.id, empType:pos.empType,
      hireDate:excelDate(g(C.hire))||'', dob:excelDate(g(C.dob))||'', bank:bankFull(g(C.bank)), bankBranch:clean(g(C.branch)), accNo:acc, payMethod:'transfer', phone:clean(g(C.phone)), email:clean(g(C.email))};
    if(pos.empType==='FT'){ rec.salary=sal>0?sal:0; if(allow>0) rec.allowance=allow; if(!(sal>0)) warn.push('แถว '+rowNo+' '+name+': พนักงานประจำแต่ไม่มีเงินเดือน'); }
    const ex=PY().staff.find(s=>s.empType===pos.empType && ((cid && s.cid===cid) || staffName(s).replace(/\s/g,'')===(nm.prefix+name).replace(/\s/g,'') || [s.fname,s.lname].filter(Boolean).join(' ')===name));
    items.push({rowNo, rec, ex, pos, lv});
  }
  const add=items.filter(x=>!x.ex), upd=items.filter(x=>x.ex);
  const tbl=(rows,cols)=>'<div class="tablebox" style="max-height:230px;overflow:auto"><table><thead><tr>'+cols.map(c=>'<th>'+c[0]+'</th>').join('')+'</tr></thead><tbody>'+rows.map(x=>'<tr>'+cols.map(c=>'<td>'+c[1](x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const cols=[['แถว',x=>x.rowNo],['ชื่อ-สกุล',x=>esc((x.rec.prefix||'')+x.rec.fname)],['ประเภท',x=>x.rec.empType==='FT'?'ประจำ':'พาร์ทไทม์'],['ตำแหน่ง/ระดับ',x=>PAY_ROLES[x.rec.role]+' · '+esc(x.lv.name)],['เงินเดือน',x=>x.rec.empType==='FT'?fmtB(x.rec.salary):'-'],['ธนาคาร',x=>esc((x.rec.bank||'').replace('ธนาคาร',''))+(x.rec.accNo?' <span class="mono small">'+esc(maskAcc(x.rec.accNo))+'</span>':'')]];
  const html='<p>ชีต <b>'+esc(sname)+'</b> · เพิ่มใหม่ <b>'+add.length+'</b> คน · อัปเดตคนเดิม <b>'+upd.length+'</b> คน'+(skip.length?' · ข้าม '+skip.length+' แถว':'')+'</p>'+
    (newLevels.size?'<div class="cover gap"><h3>ระดับใหม่ที่จะสร้าง '+newLevels.size+' ระดับ (ค่าเคส = 0)</h3><div class="ln small">'+[...newLevels.values()].map(l=>esc(l.name)+' ('+PAY_ROLES[l.role]+')').join(' · ')+'</div><div class="ln small">หลังนำเข้า ไปใส่ค่าบาท/เคสที่ ตั้งค่าค่าแรง &gt; ระดับและค่าเคส</div></div>':'')+
    (warn.length?'<div class="cover gap"><h3>ข้อควรตรวจ ('+warn.length+')</h3>'+warn.map(w=>'<div class="ln small">'+esc(w)+'</div>').join('')+'</div>':'')+
    (add.length?'<h3>เพิ่มใหม่</h3>'+tbl(add,cols):'')+(upd.length?'<h3>อัปเดต (เฉพาะช่องที่มีข้อมูลในไฟล์)</h3>'+tbl(upd,cols):'')+
    (skip.length?'<p class="small err">ข้าม: '+skip.map(x=>'แถว '+x.rowNo+(x.name?' '+esc(x.name):'')+' ('+x.why+')').join(', ')+'</p>':'')+
    '<p class="small muted">คนเดียวกันที่มีทั้งแบบประจำและพาร์ทไทม์ จะแยกเป็น 2 รายการตามประเภท</p>';
  if(!items.length){ await modal('ไม่มีรายการที่นำเข้าได้',html,[{label:'ตกลง',value:true,cls:'primary'}]); return; }
  if(!(await confirmBox('นำเข้ารายชื่อพนักงาน',html,'นำเข้า '+items.length+' คน'))) return;
  newLevels.forEach(l=>PY().levels.push(l));
  const now=nowIso();
  add.forEach(x=>PY().staff.push({id:uid(), ...x.rec, quota:x.rec.empType==='FT'?176:'', ssoPct:x.rec.empType==='FT'?5:'', allowance:x.rec.allowance||(x.rec.empType==='FT'?0:''), salary:x.rec.empType==='FT'?x.rec.salary:'', guarantee:'', active:true, ecName:'', ecRel:'', ecPhone:'', note:'', accName:'', createdAt:now, updatedAt:now}));
  upd.forEach(x=>{ for(const [k,v] of Object.entries(x.rec)) if(v!==''&&v!=null) x.ex[k]=v; x.ex.updatedAt=now; });
  persist(); renderStaff(); toast('นำเข้าพนักงาน '+items.length+' คนแล้ว'+(newLevels.size?' · อย่าลืมใส่ค่าเคสของระดับใหม่':''));
}
function staffTemplate(){
  const wb=XLSX.utils.book_new(); const ws=XLSX.utils.aoa_to_sheet([['Staff Name','ตำแหน่ง','Salary','Hired date','Birthdate','ID','Bank','รหัสสาขา','Bookbank','Allowance','Phone','Email'],['นางสาวตัวอย่าง ทดสอบ','FT ผู้ช่วย 1',17000,'02/01/2569','','1101700203451','กรุงไทย','','0123456789',0,'080-000-0000',''],['ตัวอย่าง สอง','PartT ผู้เชี่ยว 4','','02/01/2569','','','ไทยพาณิชย์','','0123456789','','','']]);
  ws['!cols']=[26,18,10,12,12,16,14,10,14,10,14,22].map(w=>({wch:w})); XLSX.utils.book_append_sheet(wb,ws,'พนักงาน');
  const help=XLSX.utils.aoa_to_sheet([['คอลัมน์','วิธีกรอก'],['Staff Name','ชื่อ-สกุล มีคำนำหน้าหรือไม่ก็ได้'],['ตำแหน่ง','ขึ้นต้นด้วย FT (ประจำ) หรือ PartT (พาร์ทไทม์) ตามด้วยชื่อระดับ เช่น FT ผู้ช่วย 1, PartT ผู้เชี่ยว 4 · ถ้ามีคำว่า "ผู้ช่วย" = ผู้ช่วย นอกนั้น = พยาบาล · ชื่อระดับที่ยังไม่มีจะถูกสร้างให้ (ค่าเคส 0)'],['Salary','เงินเดือน (เฉพาะประจำ)'],['Hired date / Birthdate','วว/ดด/ปปปป หรือเซลล์วันที่ของ Excel'],['ID','เลขบัตรประชาชน 13 หลัก (ใส่เป็นข้อความ)'],['Bank','ชื่อธนาคาร เช่น กรุงไทย, ไทยพาณิชย์, กสิกรไทย'],['Bookbank','เลขที่บัญชี (ใส่เป็นข้อความเพื่อไม่ให้เลข 0 หาย)'],[],['คนเดิม (เลขบัตรหรือชื่อเดียวกัน และประเภทเดียวกัน) จะถูกอัปเดตเฉพาะช่องที่กรอก']]);
  help['!cols']=[{wch:22},{wch:100}]; XLSX.utils.book_append_sheet(wb,help,'วิธีกรอก'); saveWorkbook(wb,'Template_พนักงาน.xlsx');
}
