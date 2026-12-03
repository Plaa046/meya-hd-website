/* init.js — Startup: load DB, wire all buttons, open first page */
/* =================================================================== */
/* ======================= INIT ===================================== */
function wireDrop(zone, input, pick, handler){
  pick.onclick=()=>input.click();
  input.onchange=()=>{ handler(input.files); input.value=''; };
  zone.addEventListener('dragover',e=>{e.preventDefault(); zone.classList.add('over');});
  zone.addEventListener('dragleave',()=>zone.classList.remove('over'));
  zone.addEventListener('drop',e=>{e.preventDefault(); zone.classList.remove('over'); handler(e.dataTransfer.files);});
}
async function init(){
  if(typeof XLSX==='undefined') toast('โหลดไลบรารี Excel ไม่สำเร็จ ตรวจสอบอินเทอร์เน็ต (ต้องใช้ตอนเปิดโปรแกรมครั้งแรก)');
  await loadDB();
  refreshPatientList(); renderNag();
  document.querySelectorAll('.apptabs button').forEach(b=>b.onclick=async()=>{ if(ui.page==='unit' && b.dataset.page!=='unit' && unitUi.dirty && !(await confirmBox('ข้อมูลหน่วยยังไม่ได้บันทึก','<p>ถ้าออกจากหน้านี้ การแก้ไขที่ยังไม่บันทึกจะยังค้างอยู่ในฟอร์ม กลับมาบันทึกได้ภายหลัง แต่ถ้าปิดโปรแกรมจะหาย</p>','ออกจากหน้า'))) return; if(ui.page==='sessions' && b.dataset.page!=='sessions' && day.dirty && !(await guardDirty())) return; if(ui.page==='sessions'&&b.dataset.page!=='sessions'&&day.dirty){ loadDay(day.date); } goPage(b.dataset.page); });
  // sessions
  $('dDateBox').innerHTML=dateFieldHtml('dDate','','วันที่ฟอก');
  wireDateFields($('dDateBox'),(id,v)=>{ if(v) changeDate(v); else if(v===null) toast('รูปแบบวันที่ไม่ถูกต้อง ใช้ วว/ดด/ปปปป'); });
  $('dPrev').onclick=()=>changeDate(addDays(day.date,-1));
  $('dNext').onclick=()=>changeDate(addDays(day.date,1));
  $('dToday').onclick=()=>changeDate(todayYmd());
  window.addEventListener('beforeunload',e=>{ if(day.dirty||unitUi.dirty){ e.preventDefault(); e.returnValue=''; } });
  // patients
  $('f_scheme').innerHTML='<option value="">— เลือกสิทธิ์ —</option>'+schemeSelectOptions(false);
  $('pFScheme').innerHTML=schemeSelectOptions(true);
  $('pSearch').oninput=renderPatients; $('pFScheme').onchange=renderPatients; $('pFActive').onchange=renderPatients;
  $('pNew').onclick=async()=>{ await openPatient(null); if(pui.mode==='new') $('f_hn').focus(); };
  $('pCancel').onclick=()=>openPatient(pui.editing,'view',true);
  $('pEdit').onclick=()=>{ pui.mode='edit'; pui.dirty=false; setFormMode(); $('f_fname').focus(); };
  $('pForm').addEventListener('input',()=>{ pui.dirty=true; });
  wireForm($('pForm'),savePatient);
  $('pDelete').onclick=deletePatient;
  $('f_scheme').onchange=()=>{ $('f_otherBox').hidden=$('f_scheme').value!=='OTHER'; const cur=$('f_drug').value; fillDrugSelect($('f_scheme').value, drugsFor($('f_scheme').value).some(d=>d.id===cur)?cur:''); };
  $('f_drug').onchange=()=>{ if($('f_drug').value==='__new') newDrugInline(); };
  $('f_dob').oninput=updAge;
  $('f_cid').addEventListener('blur',()=>{ const d=$('f_cid').value.replace(/\D/g,''); if(d.length===13) $('f_cid').value=fmtCid(d); });
  wireForm($('drugForm'),addDrug);
  openPatient(null,null,true);
  // death date field on patient form
  $('f_deathDateBox').innerHTML=dateFieldHtml('f_deathDate','','วันที่เสียชีวิต'); wireDateFields($('f_deathDateBox'),()=>{ pui.dirty=true; });
  // QI
  $('qDateBox').innerHTML=dateFieldHtml('qDate',todayYmd(),'วันที่');
  ['deathDate','admitDate','dischargeDate','infectionDate'].forEach(f=>{ $('q_'+f+'Box').innerHTML=dateFieldHtml('q_'+f,'',f); });
  $('q_recDateBox').innerHTML=dateFieldHtml('q_recDate',todayYmd(),'วันที่บันทึก');
  $('q_recTime').addEventListener('change',()=>{ const t=normTime($('q_recTime').value); $('q_recTime').classList.toggle('bad',t===null); if(t) $('q_recTime').value=t; });
  wireDateFields($('page-qi'),(id,v)=>{ if(id==='qDate' && v){ qiFillPatientLists(); qiFillSessions(); } });
  $('qItems').innerHTML=QI.map(([n,l])=>'<label class="qitem"><input type="checkbox" id="qi'+n+'"><span class="qn">'+n+'</span><span>'+esc(l)+'</span></label>').join('');
  QI.forEach(([n])=>$('qi'+n).addEventListener('change',qiToggleBlocks));
  $('qHn').addEventListener('change',qiOnHn); $('qName').addEventListener('change',qiOnName);
  $('qSave').onclick=qiSave; $('qReset').onclick=()=>{ qiReset(null); renderQiList(); }; $('qDelete').onclick=qiDelete;
  $('qYear').onchange=()=>{ qui.year=$('qYear').value; qui.month=''; renderQiList(); };
  $('qSearch').oninput=()=>{ qui.q=$('qSearch').value.trim(); renderQiList(); };
  $('qExport').onclick=exportQi;
  // unit
  $('unitSave').onclick=()=>saveUnit(false); $('unitNext').onclick=()=>saveUnit(true); $('unitCancel').onclick=cancelUnit; $('unitExport').onclick=exportUnitPdf;
  // report
  $('repYear').onchange=()=>{ rep.month=null; rh.page=0; renderReport(); }; $('repExport').onclick=exportReport;
  $('rhMonth').onchange=()=>{ rh.page=0; renderRepHistory(); }; $('rhScheme').onchange=()=>{ rh.page=0; renderRepHistory(); }; $('rhSearch').oninput=()=>{ rh.page=0; renderRepHistory(); };
  // stm
  wireDrop($('dropS'),$('fileS'),$('pickS'),onStm);
  document.querySelectorAll('.substeps button').forEach(b=>b.onclick=()=>goSStep(+b.dataset.sstep));
  $('runBtn').onclick=run; $('exportBtn').onclick=exportStm;
  $('stmClear').onclick=()=>{ stm.stms=[]; stm.result=null; renderStms(); };
  $('stmHistSearch').oninput=renderStmHistory;
  wirePay();
  $('f_docId').onchange=docHint; $('docNew').onclick=()=>editDoctor(null);
  ['rMonth','rScheme'].forEach(id=>$(id).onchange=()=>{stm.rPage=0;renderResults();});
  $('rSearch').oninput=()=>{stm.rPage=0;renderResults();};
  $('cocdBase').onchange=()=>renderStms();
  // backup
  $('bkDownload').onclick=downloadBackup;
  $('bkRestorePick').onclick=()=>$('bkRestoreFile').click(); $('bkRestoreFile').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; if(f) restoreBackup(f); };
  $('tplDownload').onclick=downloadTemplate;
  $('tplPick').onclick=()=>$('tplFile').click(); $('tplFile').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; if(f) importTemplate(f); };
  $('exPatients').onclick=exportPatients; $('exSessions').onclick=exportSessions;
  loadDay(todayYmd());
  goPage(Object.keys(DB.patients).length? 'report' : 'patients');
  if(REPAIR_INFO){ const r=REPAIR_INFO; setTimeout(()=>modal('เติมข้อมูลเวชระเบียนจากบันทึกการฟอกแล้ว','<p>ระบบพบคนไข้ที่ข้อมูลยังว่าง และเติมจากบันทึกการฟอกล่าสุดของคนไข้คนนั้นให้แล้ว</p><ul>'+(r.n?'<li>ชื่อ-สกุล '+r.n+' คน</li>':'')+(r.scheme?'<li>สิทธิ์ '+r.scheme+' คน</li>':'')+(r.drug?'<li>ยา EPO '+r.drug+' คน'+(r.newDrugs?' (เพิ่มยาในรายการยา '+r.newDrugs+' รายการ)':'')+'</li>':'')+(r.doc?'<li>แพทย์ประจำตัว '+r.doc+' คน (ใช้แพทย์ที่ดูแลบ่อยที่สุด)</li>':'')+'</ul><p class="small muted">ตรวจได้ที่หน้าเวชระเบียน คนไข้ที่ไม่มีบันทึกการฟอกเลยจะยังว่างอยู่ ต้องเติมเอง</p>',[{label:'ตกลง',value:true,cls:'primary'}]),300); }
}
init();
