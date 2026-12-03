/* backup.js — Page: สำรองข้อมูล (backup/restore, patient template import/export) */
/* =================================================================== */
/* ======================= BACKUP / TEMPLATE ========================= */
const PCOLS=[['HN','hn'],['เลขบัตรประชาชน','cid'],['คำนำหน้า','prefix'],['ชื่อ','fname'],['นามสกุล','lname'],['วันเกิด','dob','date'],['สิทธิ์','scheme','scheme'],['สิทธิ์อื่นๆ (ระบุ)','schemeOther'],['ยา EPO','drugId','drug'],['รหัสแพทย์ประจำตัว','docId'],['แพทย์ประจำตัว (ชื่อ)','docFname'],['แพทย์ประจำตัว (นามสกุล)','docLname'],['เลข ว. แพทย์','docLicense'],
  ['เบอร์ติดต่อคนไข้','phone'],['ผู้ติดต่อฉุกเฉิน 1','ec1Name'],['ความสัมพันธ์ 1','ec1Rel'],['เบอร์โทร 1','ec1Phone'],['ผู้ติดต่อฉุกเฉิน 2','ec2Name'],['ความสัมพันธ์ 2','ec2Rel'],['เบอร์โทร 2','ec2Phone'],['หมายเหตุ','note'],['วันที่เสียชีวิต','deathDate','date'],['สาเหตุการเสียชีวิต','deathCause'],['สถานที่เสียชีวิต','deathPlace'],['สถานะ','active','active']];
const SCOLS=[['id','id'],['วันที่','date','date'],['รอบ','round','int'],['ที่นั่ง','seat','int'],['HN','hn'],['ชื่อ-สกุล','name'],['สิทธิ์','scheme','scheme'],['สิทธิ์อื่นๆ (ระบุ)','schemeOther'],['รหัสแพทย์','doctorId'],['แพทย์','doctor'],['ยา EPO','drug'],['จำนวนที่ฉีด','qty','numOrBlank'],['หมายเหตุ','note'],
  ['STM ฟอกเลือด','stmHd'],['STM ฉีดยา','stmEpo'],['ผลตรวจ STM','stmResult'],['รายละเอียดผลตรวจ','stmNote'],['ตรวจ STM เมื่อ','stmCheckedAt'],['สร้างเมื่อ','createdAt'],['บันทึกเมื่อ','savedAt']];
const LCOLS=[['เลขที่ STM','stm'],['สิทธิ์','scheme'],['งวดเริ่ม','from','date'],['งวดสิ้นสุด','to','date'],['ไฟล์','fname'],['ไฟล์ทั้งหมด','fnames','list'],['รายการฟอก','hd','int'],['รายการยา','epo','int'],['ประมวลผลครั้งแรก','firstAt'],['ประมวลผลล่าสุด','lastAt'],['จำนวนครั้งที่ประมวลผล','runs','int']];
function encodeVal(v,type){
  if(type==='list') return Array.isArray(v)? v.join(' | ') : (v||'');
  if(type==='date') return v? toCellDate(v) : null;
  if(type==='scheme') return v? SCHEME_FULL[v]||v : '';
  if(type==='drug'){ const d=drugById(v); return d?d.name:''; }
  if(type==='active') return v===false?'ปิดใช้งาน':'ใช้งาน';
  return v==null?'':v;
}
function decodeVal(v,type){
  if(type==='list') return String(v||'').split('|').map(x=>x.trim()).filter(Boolean);
  if(type==='date') return v==null||v===''? '' : (excelDate(v)||parseDobInput(String(v))||'');
  if(type==='scheme'){ const s=clean(v); if(!s) return ''; const hit=SCHEMES.find(k=>SCHEME_FULL[k]===s||SCHEME_LABEL[k]===s||k===s.toUpperCase()); return hit||schemeCode(s); }
  if(type==='active') return !/ปิด|inactive|false|0/i.test(String(v||''));
  if(type==='int') return v===''||v==null? '' : parseInt(v,10)||0;
  if(type==='numOrBlank') return v===''||v==null? '' : +v;
  return v==null? '' : String(v).trim();
}
function schemeCode(s){ const t=clean(s).toLowerCase(); if(!t) return ''; if(/สปสช|บัตรทอง|\buc\b|30 ?บาท/.test(t)) return 'UC'; const c=schemeOf(t); if(c) return c; return 'OTHER'; }
function sheetFromObjs(cols, objs){ return sheetOf([cols.map(c=>c[0])].concat(objs.map(o=>cols.map(c=>encodeVal(o[c[1]],c[2]))))); }
function objsFromSheet(ws, cols){
  const aoa=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''}); if(!aoa.length) return [];
  const head=aoa[0].map(h=>clean(h)); const idx=cols.map(c=>head.indexOf(c[0]));
  return aoa.slice(1).filter(r=>r.some(v=>v!==''&&v!=null)).map(r=>{ const o={}; cols.forEach((c,i)=>{ if(idx[i]>=0) o[c[1]]=decodeVal(r[idx[i]],c[2]); }); return o; });
}
function buildBackup(){
  const wb=XLSX.utils.book_new();
  const pats=Object.values(DB.patients).sort((a,b)=>a.hn<b.hn?-1:1).map(p=>{ const d=docById(p.docId); return {...p, docFname:d?d.fname:'', docLname:d?d.lname||'':'', docLicense:d?d.license||'':''}; });
  XLSX.utils.book_append_sheet(wb,sheetFromObjs(PCOLS,pats),'ทะเบียนคนไข้');
  XLSX.utils.book_append_sheet(wb,sheetOf([['id','ชื่อยา','ใช้กับสิทธิ์','สถานะ']].concat(DB.drugs.map(d=>[d.id,d.name,(d.schemes||[]).join(','),d.active===false?'ปิดใช้งาน':'ใช้งาน']))),'รายการยา');
  const ses=DB.sessions.slice().sort((a,b)=>a.date===b.date?(a.round-b.round||a.seat-b.seat):(a.date<b.date?-1:1));
  XLSX.utils.book_append_sheet(wb,sheetFromObjs(SCOLS,ses.map(x=>({...x,doctor:docLabelId(x.doctorId)}))),'การฟอกเลือด');
  XLSX.utils.book_append_sheet(wb,doctorSheet(),'แพทย์');
  normalizeAuth(); XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['json'],[JSON.stringify(DB.auth)]]),'ผู้ใช้ระบบ');
  XLSX.utils.book_append_sheet(wb,sheetFromObjs(LCOLS,DB.stmLog),'ประวัติ STM');
  const qa=[QCOLS.map(c=>c[0])].concat(DB.qi.slice().sort((a,b)=>a.date<b.date?-1:1).map(r=>QCOLS.map(c=>encodeQi(r,c))));
  XLSX.utils.book_append_sheet(wb,sheetOf(qa),'ตัวชี้วัดคุณภาพ');
  const uj=JSON.stringify(DB.unit||{}); const ua=[['part','json']]; for(let i=0;i<uj.length;i+=30000) ua.push([ua.length,uj.slice(i,i+30000)]);
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(ua),'ตั้งค่าหน่วย');
  XLSX.utils.book_append_sheet(wb,unitSheet(),'ข้อมูลหน่วย (อ่าน)');
  normalizePay(); const pj=JSON.stringify(DB.pay); const pa=[['part','json']]; for(let i=0;i<pj.length;i+=30000) pa.push([pa.length,pj.slice(i,i+30000)]);
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(pa),'ค่าแรง');
  XLSX.utils.book_append_sheet(wb,sheetOf([['เลขบัตรประชาชน','คำนำหน้า','ชื่อ-สกุล','วันเกิด','ตำแหน่ง','ระดับ','บาท/เคส','ประเภท','เงินเดือน','ค่าวิชาชีพ','โควตาเคส','ประกันสังคม %','การันตี','เบอร์โทร','อีเมล','ผู้ติดต่อฉุกเฉิน','ความสัมพันธ์','เบอร์ฉุกเฉิน','สถานะ','หมายเหตุ','วิธีจ่าย','ธนาคาร','เลขที่บัญชี/พร้อมเพย์','ชื่อบัญชี','รหัสสาขา','วันเริ่มงาน']].concat(DB.pay.staff.map(st=>{ const lv=levelById(st.levelId); return [st.cid||'',st.prefix||'',[st.fname,st.lname].filter(Boolean).join(' '),toCellDate(st.dob),PAY_ROLES[st.role]||'',lv?lv.name:'',lv?lv.rate:'',st.empType==='FT'?'ประจำ':'พาร์ทไทม์',st.salary,st.allowance,st.quota,st.ssoPct,st.guarantee?GUAR[st.guarantee]:'ตามหน่วย',st.phone||'',st.email||'',st.ecName||'',st.ecRel||'',st.ecPhone||'',st.active===false?'ปิดใช้งาน':'ใช้งาน',st.note||'',PAY_METHOD[st.payMethod||'transfer'],st.bank||'',st.accNo||'',st.accName||'',st.bankBranch||'',toCellDate(st.hireDate)]; }))),'พนักงาน (อ่าน)');
  XLSX.utils.book_append_sheet(wb,sheetOf([['วันที่','ชื่อวันหยุด']].concat(DB.pay.holidays.slice().sort((a,b)=>a.date<b.date?-1:1).map(h=>[toCellDate(h.date),h.name]))),'วันหยุด (อ่าน)');
  const at=nowIso();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['key','value'],['app','HD-CLINIC-BACKUP'],['version',1],['backupAt',at],['createdAt',DB.meta.createdAt||''],['patients',pats.length],['sessions',ses.length],['drugs',DB.drugs.length],['stmLog',DB.stmLog.length],['qi',DB.qi.length],['doctors',(DB.doctors||[]).length],['unitSavedAt',(DB.unit&&DB.unit._savedAt)||''],['staff',DB.pay.staff.length],['rosterDays',Object.keys(DB.pay.roster).length],['holidays',DB.pay.holidays.length]]),'ข้อมูลระบบ');
  return {wb,at};
}
async function downloadBackup(){
  const {wb,at}=buildBackup(); const d=new Date();
  const ok=await saveWorkbook(wb,'Backup_ไตเทียม_'+(d.getFullYear()+543)+pad(d.getMonth()+1)+pad(d.getDate())+'_'+pad(d.getHours())+pad(d.getMinutes())+'.xlsx');
  if(ok){ DB.meta.backupAt=at; await flush(); renderNag(); if(ui.page==='backup') renderBackup(); }
}
async function restoreBackup(file){
  let wb; try{ wb=XLSX.read(new Uint8Array(await file.arrayBuffer()),{type:'array'}); }catch(e){ toast('อ่านไฟล์ไม่ได้'); return; }
  const meta=wb.Sheets['ข้อมูลระบบ']; const kv=meta? Object.fromEntries(XLSX.utils.sheet_to_json(meta,{header:1}).map(r=>[r[0],r[1]])) : {};
  if(kv.app!=='HD-CLINIC-BACKUP' || !wb.Sheets['ทะเบียนคนไข้'] || !wb.Sheets['การฟอกเลือด']){ await modal('ไม่ใช่ไฟล์ Backup','<p>ไฟล์นี้ไม่ใช่ไฟล์ Backup ของโปรแกรม ถ้าเป็นทะเบียนคนไข้ ให้ใช้ “อัพโหลด Template” แทน</p>',[{label:'ตกลง',value:true,cls:'primary'}]); return; }
  const drugsRows=XLSX.utils.sheet_to_json(wb.Sheets['รายการยา']||XLSX.utils.aoa_to_sheet([[]]),{header:1,defval:''}).slice(1).filter(r=>r[1]);
  const drugs=drugsRows.map(r=>({id:String(r[0]||uid()), name:String(r[1]).trim(), schemes:String(r[2]||'').split(',').map(s=>s.trim()).filter(Boolean), active:!/ปิด/.test(String(r[3]))}));
  const nameToId=Object.fromEntries(drugs.map(d=>[d.name.toLowerCase(),d.id]));
  const pRows=objsFromSheet(wb.Sheets['ทะเบียนคนไข้'],PCOLS.map(c=>c[2]==='drug'?[c[0],c[1]]:c));
  const patients={}; for(const p of pRows){ if(!hnKey(p.hn)) continue; p.hn=String(p.hn); p.cid=String(p.cid||'').replace(/\D/g,''); p.drugId=p.drugId? (nameToId[String(p.drugId).toLowerCase()]||'') : ''; patients[hnKey(p.hn)]=p; }
  const sessions=objsFromSheet(wb.Sheets['การฟอกเลือด'],SCOLS).filter(s=>s.date&&hnKey(s.hn)).map(s=>({...s, id:s.id||uid(), hn:String(s.hn), hnKey:hnKey(s.hn)}));
  const stmLog=wb.Sheets['ประวัติ STM']? objsFromSheet(wb.Sheets['ประวัติ STM'],LCOLS) : [];
  const qi=wb.Sheets['ตัวชี้วัดคุณภาพ']? objsFromSheet(wb.Sheets['ตัวชี้วัดคุณภาพ'],QCOLS.filter(c=>c[1]!=='_seat').map(c=>c[2]==='items'?[c[0],c[1]]:c)).filter(r=>r.date&&hnKey(r.hn)).map(r=>({...r, id:r.id||uid(), hn:String(r.hn), hnKey:hnKey(r.hn), items:String(r.items||'').split(',').map(x=>parseInt(x,10)).filter(n=>n>=1&&n<=8)})) : [];
  let unit={}; if(wb.Sheets['ตั้งค่าหน่วย']){ try{ const rows=XLSX.utils.sheet_to_json(wb.Sheets['ตั้งค่าหน่วย'],{header:1,defval:''}).slice(1); const j=rows.map(r=>String(r[1]||'')).join(''); unit=j?JSON.parse(j):{}; }catch(e){ unit={}; } }
  const doctors=wb.Sheets['แพทย์']? doctorsFromSheet(wb.Sheets['แพทย์']) : [];
  let auth=DB.auth; if(wb.Sheets['ผู้ใช้ระบบ']){ try{ const a=JSON.parse(String((XLSX.utils.sheet_to_json(wb.Sheets['ผู้ใช้ระบบ'],{header:1})[1]||[])[0]||'')); if(a&&Array.isArray(a.users)&&a.users.some(u=>u.role==='god')) auth=a; }catch(e){} }
  let pay=null; if(wb.Sheets['ค่าแรง']){ try{ const rows=XLSX.utils.sheet_to_json(wb.Sheets['ค่าแรง'],{header:1,defval:''}).slice(1); const j=rows.map(r=>String(r[1]||'')).join(''); pay=j?JSON.parse(j):null; }catch(e){ pay=null; } }
  const cur={p:Object.keys(DB.patients).length, s:DB.sessions.length};
  const ok=await confirmBox('กู้คืนจาก Backup','<p>ไฟล์ Backup เมื่อ <b>'+esc(fmtDT(kv.backupAt))+'</b> มีคนไข้ <b>'+Object.keys(patients).length+'</b> คน · การฟอก <b>'+sessions.length+'</b> ครั้ง · ยา '+drugs.length+' รายการ · ประวัติ STM '+stmLog.length+' รายการ · ตัวชี้วัด '+qi.length+' รายการ · ข้อมูลตั้งค่าหน่วย '+(Object.keys(unit).filter(k=>!k.startsWith('_')).length? 'มี'+(unit.unitName?' ('+esc(unit.unitName)+')':'') : 'ไม่มี')+' · แพทย์ '+doctors.length+' คน · ค่าแรง: '+(pay? 'พนักงาน '+(pay.staff||[]).length+' คน · ตารางเวร '+Object.keys(pay.roster||{}).length+' วัน · วันหยุด '+(pay.holidays||[]).length+' วัน' : 'ไม่มี (ไฟล์รุ่นเก่า)')+'</p><p class="err">ข้อมูลปัจจุบัน (คนไข้ '+cur.p+' คน · การฟอก '+cur.s+' ครั้ง) จะถูกลบทั้งหมด และใช้ข้อมูลจาก Backup แทน</p>','ลบข้อมูลเดิมและกู้คืน','danger');
  if(!ok) return;
  DB={app:'HD-CLINIC',version:1,patients,drugs,sessions,stmLog,qi,unit,doctors,auth,pay:pay||payDefaults(),meta:{createdAt:kv.createdAt||nowIso(),backupAt:kv.backupAt||null,changedAt:null,restoredAt:nowIso()}};
  await flush(); refreshPatientList(); day.date=null; day.dirty=false; stm.result=null; unitUi.draft=null; unitUi.dirty=false; qui.editing=null; normalizePay(); migrateDoctors(); dfui.doc=null; normalizeAuth(); authUser=null; if(pyui.tab!=='roster') pyui.tab='roster'; pyui.staffEdit=null; pyui.staffDirty=false; pyui.month=null;
  renderNag(); renderBackup(); toast('กู้คืนข้อมูลจาก Backup แล้ว');
}
function renderBackup(){
  const ms=[...new Set(DB.sessions.map(s=>s.date.slice(0,7)))].sort().reverse();
  $('exMonth').innerHTML='<option value="">ทุกเดือน</option>'+ms.map(m=>'<option value="'+m+'">'+monthLabel(m)+'</option>').join('');
  const range=DB.sessions.length? fmtDate(DB.sessions.reduce((a,s)=>s.date<a?s.date:a,'9999'))+' – '+fmtDate(DB.sessions.reduce((a,s)=>s.date>a?s.date:a,'0')) : '-';
  $('bkStats').innerHTML=[[Object.values(DB.patients).filter(p=>p.active!==false).length,'คนไข้ที่ใช้งาน'],[DB.sessions.length,'การฟอกที่บันทึก'],[DB.drugs.length,'รายการยา'],[DB.stmLog.length,'STM ที่เคยประมวลผล'],[DB.qi.length,'บันทึกตัวชี้วัด'],[(DB.doctors||[]).length,'แพทย์'],[(DB.pay?DB.pay.staff.length:0),'พนักงาน (ค่าแรง)'],[(DB.pay?Object.keys(DB.pay.roster).length:0),'วันที่ลงเวร']]
    .map(([v,l])=>'<div class="kpi"><div class="v">'+v.toLocaleString()+'</div><div class="l">'+l+'</div></div>').join('')+
    '<div class="kpi"><div class="v small2">'+(DB.unit&&DB.unit._savedAt? esc(DB.unit.unitName||'บันทึกแล้ว') : 'ยังไม่มี')+'</div><div class="l">ข้อมูลตั้งค่าหน่วย'+(DB.unit&&DB.unit._savedAt?' · บันทึก '+fmtDT(DB.unit._savedAt):'')+'</div></div>'+
    '<div class="kpi '+(DB.meta.backupAt?'':'warn')+'"><div class="v small2">'+(DB.meta.backupAt?fmtDT(DB.meta.backupAt):'ยังไม่เคย')+'</div><div class="l">Backup ล่าสุด · ข้อมูลฟอก '+range+'</div></div>';
}
function exportPatients(){ const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,sheetFromObjs(PCOLS,Object.values(DB.patients).sort((a,b)=>a.hn<b.hn?-1:1)),'ทะเบียนคนไข้'); saveWorkbook(wb,'เวชระเบียน.xlsx'); }
function exportSessions(){ const m=$('exMonth').value; const list=DB.sessions.filter(s=>!m||s.date.startsWith(m)).sort((a,b)=>a.date===b.date?(a.round-b.round||a.seat-b.seat):(a.date<b.date?-1:1)).map(s=>{ const p=patientOf(s.hn); return {...s,name:p?fullName(p):s.name,doctor:docLabelId(s.doctorId)}; });
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,sheetFromObjs(SCOLS.filter(c=>!['id','createdAt'].includes(c[1])),list),'รายการฟอก'); saveWorkbook(wb,'รายการฟอก_'+(m?monthLabel(m).replace(' ','_'):'ทั้งหมด')+'.xlsx'); }
const TCOLS=PCOLS.filter(c=>c[1]!=='active'&&c[1]!=='docId');
function downloadTemplate(){
  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.aoa_to_sheet([TCOLS.map(c=>c[0])]);
  ws['!cols']=TCOLS.map(c=>({wch:Math.max(12,c[0].length+4)}));
  XLSX.utils.book_append_sheet(wb,ws,'ทะเบียนคนไข้');
  const help=[['คอลัมน์','จำเป็น','วิธีกรอก','ตัวอย่าง'],
    ['HN','ใช่','ตัวเลข HN ของโรงพยาบาล ใส่เป็นข้อความเพื่อไม่ให้เลข 0 ด้านหน้าหาย (พิมพ์ \' นำหน้า หรือจัดรูปแบบเซลล์เป็น Text)',"'990000011"],
    ['เลขบัตรประชาชน','','13 หลัก มีหรือไม่มีขีดก็ได้','1-1234-56789-01-2'],
    ['คำนำหน้า','','นาย / นาง / นางสาว','นาย'],
    ['ชื่อ','ใช่','ชื่อจริง (ถ้ามีเฉพาะชื่อเต็มในช่องเดียว ใส่ในช่องนี้ได้)','สมชาย'],
    ['นามสกุล','','','ตัวอย่าง'],
    ['วันเกิด','','วว/ดด/ปปปป เป็น พ.ศ. หรือ ค.ศ. ก็ได้ หรือใช้เซลล์วันที่ของ Excel','15/03/2501'],
    ['สิทธิ์','ใช่','ประกันสังคม, ข้าราชการ (กรมบัญชีกลาง), เงินสด, สปสช. (บัตรทอง), อื่นๆ (หรือพิมพ์ ปกส. / ขรก. / เงินสด / สปสช.)','ประกันสังคม'],
    ['สิทธิ์อื่นๆ (ระบุ)','ถ้าสิทธิ์ = อื่นๆ','ชื่อสิทธิ์','ประกันชีวิต ABC'],
    ['ยา EPO','','ชื่อยา ถ้ายังไม่มีในระบบจะสร้างให้อัตโนมัติ','Hemax 4000'],
    ['แพทย์ประจำตัว (ชื่อ) / (นามสกุล) / เลข ว. แพทย์','','ชื่อ นามสกุล และเลขใบอนุญาตประกอบวิชาชีพของแพทย์ประจำตัว','สมชาย / ใจดี / 12345'],
    ['เบอร์ติดต่อคนไข้','','','080-000-0000'],
    ['ผู้ติดต่อฉุกเฉิน 1 / ความสัมพันธ์ 1 / เบอร์โทร 1','','','สมหญิง / ภรรยา / 089-111-2222'],
    ['ผู้ติดต่อฉุกเฉิน 2 / ความสัมพันธ์ 2 / เบอร์โทร 2','','',''],
    ['หมายเหตุ','','',''],
    [],['การนำเข้า: HN ที่มีอยู่แล้วจะถูกอัพเดตเฉพาะช่องที่กรอก ช่องที่เว้นว่างจะคงค่าเดิม']];
  const hs=XLSX.utils.aoa_to_sheet(help); hs['!cols']=[{wch:40},{wch:14},{wch:80},{wch:28}];
  XLSX.utils.book_append_sheet(wb,hs,'วิธีกรอก');
  saveWorkbook(wb,'Template_เวชระเบียน.xlsx');
}
async function importTemplate(file){
  let wb; try{ wb=XLSX.read(new Uint8Array(await file.arrayBuffer()),{type:'array'}); }catch(e){ toast('อ่านไฟล์ไม่ได้'); return; }
  const sn=wb.SheetNames.find(n=>n.includes('ทะเบียน'))||wb.SheetNames[0];
  const aoa=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:true,defval:''});
  if(!aoa.length){ toast('ไฟล์ว่าง'); return; }
  const head=aoa[0].map(h=>clean(h));
  const colsExt=TCOLS.concat([['ชื่อ-สกุล','fullname'],['ชื่อ-นามสกุล','fullname'],['Name-Surname','fullname'],['HNno.','hn'],['Sponser_list','scheme','scheme'],['EPO_Name','drugId','drug']]);
  const map=colsExt.map(c=>[head.indexOf(c[0]),c]).filter(x=>x[0]>=0);
  if(!map.some(x=>x[1][1]==='hn')){ await modal('ไม่พบคอลัมน์ HN','<p>แถวแรกของชีต “'+esc(sn)+'” ต้องเป็นหัวคอลัมน์ตาม Template (อย่างน้อยต้องมี HN และ ชื่อ)</p>',[{label:'ตกลง',value:true,cls:'primary'}]); return; }
  const errs=[]; const newDrugs=new Map(); const parsed=new Map(); const inFile=[];
  aoa.slice(1).forEach((r,i)=>{
    if(!r.some(v=>v!==''&&v!=null)) return;
    const o={}; for(const [ix,c] of map){ const raw=r[ix]; if(raw===''||raw==null) continue; if(c[2]==='drug'){ o.drugName=String(raw).trim(); continue; } if(c[1]==='fullname'){ o.fullname=clean(raw); continue; } o[c[1]]=decodeVal(raw,c[2]); }
    if(o.fullname && !o.fname){ const t=o.fullname.match(/^(นางสาว|นาย|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.)?\s*(\S+)\s*(.*)$/); if(t){ if(t[1]&&!o.prefix) o.prefix=t[1]; o.fname=t[2]; if(t[3]&&!o.lname) o.lname=t[3]; } }
    delete o.fullname;
    const rowNo=i+2; const hn=String(o.hn||'').replace(/\s/g,''); const k=hnKey(hn);
    if(!k){ errs.push('แถว '+rowNo+': ไม่มี HN (ข้าม)'); return; }
    if(o.cid){ o.cid=String(o.cid).replace(/\D/g,''); if(o.cid.length!==13){ errs.push('แถว '+rowNo+' HN '+hn+': เลขบัตรไม่ครบ 13 หลัก (ไม่นำเข้าช่องนี้)'); delete o.cid; } }
    const dobIx=map.find(x=>x[1][1]==='dob'); if(dobIx && r[dobIx[0]]!=='' && r[dobIx[0]]!=null && !o.dob) errs.push('แถว '+rowNo+' HN '+hn+': อ่านวันเกิดไม่ได้ (ไม่นำเข้าช่องนี้)');
    o.hn=/^\d+$/.test(hn)&&hn.length<9? hn.padStart(9,'0') : hn;
    if(parsed.has(k)) inFile.push({hn:o.hn, rowNo, prev:parsed.get(k).rowNo});
    parsed.set(k,{k,o,rowNo});
  });
  const exist=Object.values(DB.patients);
  const nameKey=o=>normName((o.fname||'')+(o.lname||''));
  const byCid=new Map(exist.filter(p=>p.cid).map(p=>[p.cid,p]));
  const byName=new Map(exist.map(p=>[nameKey(p),p]).filter(x=>x[0]));
  const add=[], dupHN=[], dupCID=[], sameName=[];
  const newCids=new Map(), newNames=new Map();
  for(const it of parsed.values()){
    const {k,o}=it; const ex=DB.patients[k];
    if(ex){ dupHN.push({...it,ex}); continue; }
    if(!o.fname){ errs.push('แถว '+it.rowNo+' HN '+o.hn+': ไม่มีชื่อ (ข้าม)'); continue; }
    const c=o.cid && (byCid.get(o.cid) || newCids.get(o.cid));
    if(c){ dupCID.push({...it,ex:c}); continue; }
    const nk=nameKey(o); const n=nk && (byName.get(nk) || newNames.get(nk));
    if(n){ sameName.push({...it,ex:n}); continue; }
    add.push(it); if(o.cid) newCids.set(o.cid,{hn:o.hn,fname:o.fname,lname:o.lname,prefix:o.prefix}); if(nk) newNames.set(nk,{hn:o.hn,fname:o.fname,lname:o.lname,prefix:o.prefix});
  }
  const nm=o=>esc([o.prefix,o.fname].filter(Boolean).join('')+(o.lname?' '+o.lname:''));
  const diffName=x=>{ const a=nameKey(x.o), b=nameKey(x.ex); return a && b && a!==b; };
  const tbl=(title,list,cols,cls)=> list.length? '<h3 class="imh '+(cls||'')+'">'+title+' ('+list.length+')</h3><div class="tablebox" style="max-height:200px;overflow:auto"><table><thead><tr>'+cols.map(c=>'<th>'+c[0]+'</th>').join('')+'</tr></thead><tbody>'+list.map(x=>'<tr>'+cols.map(c=>'<td>'+c[1](x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>' : '';
  const html='<p>ชีต “'+esc(sn)+'” · อ่านได้ '+parsed.size+' คน · ในระบบตอนนี้ '+exist.length+' คน</p>'+
    '<div class="chips" style="margin-bottom:10px"><span class="chip">เพิ่มใหม่ <b>'+add.length+'</b></span><span class="chip">HN ซ้ำในระบบ <b>'+dupHN.length+'</b></span><span class="chip">เลขบัตรซ้ำ <b>'+dupCID.length+'</b></span><span class="chip">ชื่อ-สกุลซ้ำ <b>'+sameName.length+'</b></span>'+(inFile.length?'<span class="chip">HN ซ้ำกันในไฟล์ <b>'+inFile.length+'</b></span>':'')+'</div>'+
    tbl('คนไข้ใหม่ที่จะเพิ่ม',add,[['แถว',x=>x.rowNo],['HN',x=>'<span class="mono">'+esc(x.o.hn)+'</span>'],['ชื่อ-สกุล',x=>nm(x.o)],['สิทธิ์',x=>esc(SCHEME_LABEL[x.o.scheme]||'ปกส. (ค่าเริ่มต้น)')]])+
    tbl('HN ซ้ำกับคนไข้ในระบบ',dupHN,[['แถว',x=>x.rowNo],['HN',x=>'<span class="mono">'+esc(x.o.hn)+'</span>'],['ชื่อในไฟล์',x=>nm(x.o)],['ชื่อในระบบ',x=>esc(fullName(x.ex))+(diffName(x)?' <span class="err small">ชื่อไม่ตรงกัน</span>':'')]],'warn')+
    tbl('เลขบัตรประชาชนซ้ำกับคนไข้คนอื่น (ไม่นำเข้า)',dupCID,[['แถว',x=>x.rowNo],['HN ในไฟล์',x=>'<span class="mono">'+esc(x.o.hn)+'</span>'],['ชื่อในไฟล์',x=>nm(x.o)],['เลขบัตร',x=>'<span class="mono">'+fmtCid(x.o.cid)+'</span>'],['ซ้ำกับ',x=>'<span class="mono">'+esc(x.ex.hn)+'</span> '+nm(x.ex)]],'bad')+
    tbl('ชื่อ-สกุลเหมือนคนไข้ที่มีอยู่ แต่ HN ต่างกัน',sameName,[['แถว',x=>x.rowNo],['HN ในไฟล์',x=>'<span class="mono">'+esc(x.o.hn)+'</span>'],['ชื่อ-สกุล',x=>nm(x.o)],['คนที่มีอยู่',x=>'<span class="mono">'+esc(x.ex.hn)+'</span> '+nm(x.ex)]],'warn')+
    tbl('HN ซ้ำกันเองในไฟล์ (ใช้แถวล่างสุด)',inFile,[['HN',x=>'<span class="mono">'+esc(x.hn)+'</span>'],['แถวที่ซ้ำ',x=>x.prev+' และ '+x.rowNo]],'warn')+
    (errs.length?'<h3 class="imh bad">ข้อผิดพลาด ('+errs.length+')</h3><div class="err small" style="max-height:140px;overflow:auto">'+errs.map(esc).join('<br>')+'</div>':'')+
    '<div class="imopts">'+(dupHN.length?'<label class="f chk"><input type="checkbox" id="imUpd"> อัพเดตข้อมูลคนไข้ที่ HN ซ้ำ (แก้เฉพาะช่องที่กรอกในไฟล์) ถ้าไม่เลือกจะข้าม</label>':'')+
    (sameName.length?'<label class="f chk"><input type="checkbox" id="imName"> เพิ่มคนไข้ที่ชื่อ-สกุลซ้ำด้วย (ยืนยันว่าเป็นคนละคน) ถ้าไม่เลือกจะข้าม</label>':'')+'</div>';
  const ok=await modal('ตรวจสอบก่อนนำเข้าเวชระเบียน',html,[{label:'ยกเลิก',value:false},{label:'นำเข้า',value:true,cls:'primary'}]);
  if(!ok) return;
  const doUpd=!!document.getElementById('imUpd')?.checked, doName=!!document.getElementById('imName')?.checked;
  const now=nowIso();
  const drugFor=(name,sc)=>{ if(!name) return ''; let d=drugByName(name); if(!d){ d={id:uid(),name,schemes:sc?[sc]:[],active:true}; DB.drugs.push(d); newDrugs.set(d.id,d); } else if(sc && d.schemes&&d.schemes.length && !d.schemes.includes(sc) && newDrugs.has(d.id)) d.schemes.push(sc); return d.id; };
  const apply=({k,o},ex)=>{
    const base=ex? {...ex} : {hn:o.hn,cid:'',prefix:'',fname:'',lname:'',dob:'',scheme:'',schemeOther:'',drugId:'',phone:'',ec1Name:'',ec1Rel:'',ec1Phone:'',ec2Name:'',ec2Rel:'',ec2Phone:'',note:'',active:true,createdAt:now};
    for(const [kk,vv] of Object.entries(o)){
      if(kk==='drugName'||kk==='hn') continue;
      if(kk==='cid' && vv && Object.values(DB.patients).some(p=>p.cid===vv && hnKey(p.hn)!==k)) continue;
      if(vv!==''&&vv!=null) base[kk]=vv;
    }
    if(!base.scheme) base.scheme='SOCD';
    if(o.drugName) base.drugId=drugFor(o.drugName, base.scheme);
    base.updatedAt=now; DB.patients[k]=base;
  };
  add.forEach(it=>apply(it,null));
  if(doName) sameName.forEach(it=>apply(it,null));
  if(doUpd) dupHN.forEach(it=>apply(it,it.ex));
  const nAdd=add.length+(doName?sameName.length:0), nUpd=doUpd?dupHN.length:0, nSkip=dupCID.length+(doName?0:sameName.length)+(doUpd?0:dupHN.length);
  migrateDoctors(); persist(); refreshPatientList(); if(ui.page==='patients'){ renderPatients(); renderDrugs(); renderDoctors(); }
  await modal('นำเข้าเสร็จแล้ว','<p>เพิ่มคนไข้ใหม่ <b>'+nAdd+'</b> คน · อัพเดต <b>'+nUpd+'</b> คน · ข้าม <b>'+nSkip+'</b> คน'+(newDrugs.size?' · เพิ่มยาใหม่ '+newDrugs.size+' รายการ':'')+'</p><p class="muted small">รวมคนไข้ในระบบ '+Object.keys(DB.patients).length+' คน</p>',[{label:'ตกลง',value:true,cls:'primary'}]);
}
async function saveWorkbook(wb,fname){
  const out=XLSX.write(wb,{bookType:'xlsx',type:'array'});
  let dl=null;
  try{ dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; }catch(e){ dl=null; }
  if(dl){
    try{ await dl.save({filename:fname, data:new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}); toast('บันทึกไฟล์ '+fname+' แล้ว'); return true; }
    catch(e){ toast(e && e.code==='declined' ? 'ยกเลิกการบันทึกไฟล์' : 'บันทึกไฟล์ไม่สำเร็จ ('+(e&&e.code||'error')+')'); return false; }
  }
  try{ XLSX.writeFile(wb,fname); toast('ดาวน์โหลด '+fname+' แล้ว'); return true; }catch(e){ toast('ดาวน์โหลดไม่ได้ในหน้านี้'); return false; }
}
