/* unit.js — Page: ตั้งค่าหน่วย (dialysis unit profile for the self-assessment form) */
/* =================================================================== */
/* ======================= UNIT SETTINGS ============================= */
const YN=['มี','ไม่มี'];
const DAYS7=[['mon','จันทร์'],['tue','อังคาร'],['wed','พุธ'],['thu','พฤหัสบดี'],['fri','ศุกร์'],['sat','เสาร์'],['sun','อาทิตย์']];
const DOC_COLS=[['name','ชื่อ-สกุล','text'],['license','เลขที่ใบประกอบวิชาชีพ','text'],['nephro','อายุรแพทย์โรคไต','chk'],['pedNephro','กุมารแพทย์โรคไต','chk'],['hdCert','แพทย์ประกาศนียบัตรไตเทียม','chk'],['otherSpec','แพทย์สาขาอื่น','chk'],['otherDetail','รายละเอียดสาขาอื่น','text']];
const NURSE_COLS=[['name','ชื่อ-สกุล','text'],['license','เลขที่ใบประกอบวิชาชีพ','text'],['specialist','พยาบาลผู้เชี่ยวชาญไตเทียม','chk'],['trained','พยาบาลอบรมไตเทียม','chk'],['rn','พยาบาลวิชาชีพ','chk']];
const UNIT_SECTIONS=[
  {id:'A',title:'ข้อมูลทั่วไปของหน่วยไตเทียม',fields:[
    {k:'unitName',l:'ชื่อหน่วยไตเทียม',w:2},{k:'hospName',l:'ชื่อสถานพยาบาล',w:2},{k:'updatedDate',l:'วันที่ปรับปรุงข้อมูลล่าสุด',t:'date',hint:'ระบบใส่วันที่ให้อัตโนมัติเมื่อกดบันทึก'},
    {h:'ที่ตั้งหน่วยไตเทียมในสถานพยาบาล'},{k:'building',l:'อาคาร'},{k:'floor',l:'ชั้น'},{k:'room',l:'ห้อง'},
    {h:'การติดต่อ'},{k:'phone',l:'โทรศัพท์',t:'tel'},{k:'email',l:'e-mail',t:'email'}]},
  {id:'B',title:'ประเภทการขอรับรอง',fields:[
    {k:'certTypes',l:'ประเภทการขอรับรอง (เลือกได้มากกว่า 1)',t:'checks',w:4,opts:['หน่วยเปิดใหม่','หน่วยย้ายสถานที่','หน่วยเพิ่มศักยภาพ','หน่วยเปลี่ยนผู้ดำเนินการ','ต่ออายุการรับรอง 6 เดือน รอบ 2','ต่ออายุการรับรอง 2 ปี','ต่ออายุการรับรอง 4 ปี']},
    {k:'certExpire',l:'วันที่สิ้นอายุการรับรอง',t:'date'},{k:'startDate',l:'วันที่เริ่มดำเนินการ',t:'date'}]},
  {id:'C',title:'ผู้บริหารและผู้ประสานงาน',fields:[
    {k:'headDoctor',l:'แพทย์หัวหน้าหน่วยไตเทียม',w:2},{k:'advisorDoctor',l:'แพทย์ที่ปรึกษาหัวหน้าหน่วยไตเทียม',w:2},{k:'headNurse',l:'พยาบาลหัวหน้าหน่วยไตเทียม',w:2},
    {k:'trtCoordinator',l:'TRT coordinator',w:2},{k:'trtLiaison',l:'ผู้ประสานงานกับ ตรต.',w:2},{k:'liaisonPhone',l:'โทรศัพท์ผู้ประสานงาน',t:'tel'},{k:'unitEmail',l:'e-mail หน่วยงาน',t:'email'}]},
  {id:'D',title:'รูปแบบการดำเนินงาน',fields:[
    {k:'opMode',l:'ผู้ดำเนินการ',t:'radio',w:4,opts:['สถานพยาบาลเป็นผู้ดำเนินการเอง','หน่วยงานภายนอกเป็นผู้ดำเนินการ']},
    {k:'operatorName',l:'ชื่อบริษัท/หน่วยงานผู้ดำเนินการ',w:3}]},
  {id:'E',title:'ข้อมูลสถานพยาบาล',fields:[
    {k:'hospName',l:'ชื่อสถานพยาบาล',w:2,hint:'ช่องเดียวกับหัวข้อ A'},{k:'hospCode',l:'รหัสสถานพยาบาล'},{k:'address',l:'ที่อยู่',t:'area',w:4},
    {k:'affiliation',l:'สังกัด',t:'radio',w:4,opts:['กระทรวงสาธารณสุข','สำนักงานปลัดฯ','กรมการแพทย์','กรมอื่น','กระทรวงมหาดไทย','กระทรวงกลาโหม','กระทรวงอื่น','กระทรวงการอุดมศึกษาฯ','โรงพยาบาลเอกชน','คลินิก','มูลนิธิ','อื่น ๆ']},
    {k:'affiliationOther',l:'ระบุสังกัด (กรมอื่น / กระทรวงอื่น / อื่น ๆ)',w:2}]},
  {id:'F',title:'ศักยภาพสถานพยาบาล',fields:[
    {k:'hasIPD',l:'แผนกผู้ป่วยใน',t:'radio',opts:YN},{k:'beds',l:'จำนวนเตียงทั้งหมด',t:'num'},{k:'icuBeds',l:'จำนวนเตียง ICU',t:'num'},{k:'referralHosp',l:'โรงพยาบาลรับส่งต่อกรณีฉุกเฉิน',w:3}]},
  {id:'G',title:'วันและเวลาเปิดทำการ',fields:[{k:'schedule',t:'schedule',w:4}]},
  {id:'H',title:'ประเภทการรักษา',fields:[
    {k:'treatments',l:'ประเภทการรักษา (เลือกได้มากกว่า 1)',t:'checks',w:4,opts:['conventional hemodialysis','online hemodiafiltration','acute hemodialysis','plasmapheresis','CRRT','peritoneal dialysis','CAPD','Automated PD','kidney transplantation','double lumen catheter insertion','permanent lumen catheter insertion','tenckhoff catheter insertion','อื่น ๆ']},
    {k:'treatmentsOther',l:'ระบุการรักษาอื่น ๆ',w:3}]},
  {id:'I',title:'บุคลากรของสถานพยาบาล',fields:[
    {k:'nFtDoctors',l:'แพทย์ full time (คน)',t:'num'},{k:'nNephro',l:'อายุรแพทย์โรคไต (คน)',t:'num'},{k:'nPedNephro',l:'กุมารแพทย์โรคไต (คน)',t:'num'},{k:'nHdCert',l:'แพทย์ประกาศนียบัตรไตเทียม (คน)',t:'num'}]},
  {id:'J',title:'แพทย์ Full time',fields:[{k:'ftDocs',t:'table',cols:DOC_COLS,w:4}]},
  {id:'K',title:'แพทย์ Part time',fields:[{k:'ptDocs',t:'table',cols:DOC_COLS,w:4}]},
  {id:'L',title:'แพทย์ที่ปรึกษา',fields:[{k:'consultDocs',t:'table',w:4,cols:[['name','ชื่อ-สกุล','text'],['cid','เลขบัตรประชาชน','text'],['nephro','อายุรแพทย์โรคไต','chk'],['pedNephro','กุมารแพทย์โรคไต','chk']]}]},
  {id:'M',title:'พยาบาล Full time',fields:[{k:'ftNurses',t:'table',cols:NURSE_COLS,w:4}]},
  {id:'N',title:'พยาบาล Part time',fields:[{k:'ptNurses',t:'table',cols:NURSE_COLS,w:4}]},
  {id:'O',title:'บุคลากรต่อรอบ',fields:[
    {k:'perSpec',l:'พยาบาลผู้เชี่ยวชาญไตเทียม (คน/รอบ)',t:'num'},{k:'perTrained',l:'พยาบาลอบรมไตเทียม (คน/รอบ)',t:'num'},{k:'perRn',l:'พยาบาลวิชาชีพ (คน/รอบ)',t:'num'},
    {k:'perAide',l:'ผู้ช่วยพยาบาล/ผู้ช่วยเหลือคนไข้ (คน/รอบ)',t:'num'},{k:'perClerk',l:'ธุรการ/คนงาน (คน/รอบ)',t:'num'},
    {k:'esrdPerNurse',l:'จำนวนผู้ป่วย ESRD ต่อพยาบาลไตเทียม',t:'num'},{k:'esrdPerAide',l:'จำนวนผู้ป่วย ESRD ต่อผู้ช่วย',t:'num'}]},
  {id:'P',title:'ผู้ช่วยพยาบาล/ผู้ช่วยเหลือคนไข้',fields:[
    {h:'Full time'},{k:'ftAides',t:'table',w:4,cols:[['name','ชื่อ-สกุล','text'],['position','ตำแหน่ง','text'],['note','หมายเหตุ','text']]},
    {h:'Part time'},{k:'ptAides',t:'table',w:4,cols:[['name','ชื่อ-สกุล','text'],['position','ตำแหน่ง','text'],['note','หมายเหตุ','text']]}]},
  {id:'Q',title:'พื้นที่หน่วยไตเทียม',fields:[
    {h:'พื้นที่ทั้งหมด'},{k:'totalW',l:'ความกว้างทั้งหมด (ม.)',t:'num'},{k:'totalL',l:'ความยาวทั้งหมด (ม.)',t:'num'},{k:'totalArea',l:'พื้นที่รวม (ตร.ม.)',t:'calc',from:['totalW','totalL']},
    {h:'พื้นที่ฟอกเลือด'},{k:'hdW',l:'ความกว้างพื้นที่ฟอกเลือด (ม.)',t:'num'},{k:'hdL',l:'ความยาวพื้นที่ฟอกเลือด (ม.)',t:'num'},{k:'hdArea',l:'พื้นที่ฟอกเลือด (ตร.ม.)',t:'calc',from:['hdW','hdL']},
    {h:'อื่น ๆ'},{k:'waterOutlets',l:'จำนวนหัวจ่ายน้ำ',t:'num'}]},
  {id:'R',title:'เครื่องไตเทียม',fields:[
    {k:'machinesTotal',l:'จำนวนเครื่องทั้งหมด',t:'num'},{k:'machinesActive',l:'จำนวนเครื่องที่ใช้งาน',t:'num'},{k:'stations',l:'จำนวนตำแหน่งที่สามารถฟอกเลือดได้',t:'num'},
    {h:'รายการเครื่อง (Machine Master)'},
    {k:'machines',t:'table',w:4,seq:true,cols:[['maker','บริษัทผู้ผลิต','text'],['model','รุ่น','text'],['code','รหัสเครื่อง','text'],['year','ปีที่ซื้อ/เช่า','text'],['endotoxin','Endotoxin retentive filter','yn'],['contract','สัญญาบำรุงรักษา','yn'],['contractEnd','วันสิ้นสุดสัญญา','date']]}]},
  {id:'S',title:'ระบบผลิตน้ำบริสุทธิ์',fields:[
    {k:'wInstaller',l:'บริษัทผู้ติดตั้ง',w:2},{k:'wInstallDate',l:'วันที่ติดตั้ง',t:'date'},{k:'wMaintainer',l:'บริษัทผู้ดูแลระบบปัจจุบัน',w:2},{k:'wContractEnd',l:'วันสิ้นสุดสัญญา',t:'date'},
    {k:'rawWater',l:'แหล่งน้ำดิบ',t:'radio',opts:['น้ำประปา','น้ำบาดาล','อื่น ๆ'],w:2},{k:'rawWaterOther',l:'ระบุแหล่งน้ำอื่น ๆ'},
    {h:'Pre-treatment'},{k:'ptChlor',l:'Chlorination unit',t:'radio',opts:YN},{k:'ptAnti',l:'Antiscalant',t:'radio',opts:YN},{k:'ptSoft',l:'Softener',t:'radio',opts:YN},{k:'ptCarbon',l:'Activated carbon 2 ถัง',t:'radio',opts:YN},
    {h:'RO system'},{k:'roType',l:'ระบบ (เลือกได้มากกว่า 1)',t:'checks',w:4,opts:['Reverse osmosis','Deionization','Direct feed','Indirect feed']},
    {k:'roLoops',l:'จำนวน loop',t:'num'},{k:'roOutletsRoom',l:'จำนวนหัวจ่ายในห้องฟอกเลือด',t:'num'},{k:'roOutletsMachine',l:'จำนวนหัวจ่ายที่ต่อกับเครื่อง',t:'num'},
    {k:'roRinseSinks',l:'จำนวนอ่างล้างตัวกรอง',t:'num'},{k:'roPrepSinks',l:'จำนวนอ่างเตรียมตัวกรอง',t:'num'},{k:'roAutoRepro',l:'จำนวนเครื่องล้างตัวกรองอัตโนมัติ',t:'num'},
    {k:'roPipeOut',l:'ต่อท่อน้ำออกนอกหน่วย เช่น ICU',t:'radio',opts:YN},{k:'roConcentrate',l:'ระบบผลิตน้ำยาไตเทียมเข้มข้น',t:'radio',opts:YN},
    {h:'Dialyzer Reprocessing'},{k:'reuse',l:'ใช้ตัวกรองซ้ำ',t:'radio',opts:YN},{k:'reuseAgent',l:'น้ำยาที่ใช้',t:'radio',opts:['formalin','peracetic acid','อื่น ๆ'],w:2},{k:'reuseAgentOther',l:'ระบุน้ำยาอื่น ๆ'},
    {k:'dialysatePrep',l:'การเตรียม dialysate part',t:'radio',opts:['RO water','0.9% NaCl'],w:2},
    {k:'wastewater',l:'ระบบบำบัดน้ำเสีย',t:'radio',opts:YN},{k:'wastewaterDetail',l:'รายละเอียดระบบ',t:'area',w:4}]},
];
const unitUi={sec:'A', draft:null, dirty:false};
function cloneUnit(){ return JSON.parse(JSON.stringify(DB.unit||{})); }
function unitFilled(sec){
  const d=DB.unit||{};
  return sec.fields.some(f=>{ if(!f.k) return false; const v=d[f.k]; if(Array.isArray(v)) return v.length>0; if(v&&typeof v==='object') return Object.values(v).some(x=>x&&(x.rounds>0)); return v!==undefined&&v!==''&&v!==null; });
}
function renderUnit(){
  if(!unitUi.draft) unitUi.draft=cloneUnit();
  const nav=$('unitNav');
  nav.innerHTML=UNIT_SECTIONS.map(s=>'<button type="button" data-sec="'+s.id+'"'+(s.id===unitUi.sec?' aria-current="true"':'')+'><span class="sid">'+s.id+'</span><span class="stt">'+esc(s.title)+'</span>'+(unitFilled(s)?'<span class="sdot" title="มีข้อมูล"></span>':'')+'</button>').join('');
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{ unitUi.sec=b.dataset.sec; renderUnit(); $('unitBody').scrollIntoView({behavior:'smooth',block:'start'}); });
  const sec=UNIT_SECTIONS.find(s=>s.id===unitUi.sec);
  const d=unitUi.draft; const idx=UNIT_SECTIONS.indexOf(sec);
  let h='<h2>'+sec.id+'. '+esc(sec.title)+'</h2><div class="uform">';
  for(const f of sec.fields) h+=unitFieldHtml(f,d);
  h+='</div>';
  $('unitBody').innerHTML=h;
  $('unitNext').textContent = idx<UNIT_SECTIONS.length-1? 'บันทึกและถัดไป ('+UNIT_SECTIONS[idx+1].id+')' : 'บันทึกและกลับไปหัวข้อแรก';
  wireUnitBody();
  renderUnitStatus();
}
function renderUnitStatus(){
  const st=$('unitStatus');
  if(unitUi.dirty){ st.className='savestate unsaved'; st.textContent='มีการแก้ไขที่ยังไม่บันทึก'; }
  else { st.className='savestate saved'; st.textContent= DB.unit&&DB.unit._savedAt? 'บันทึกแล้ว · '+fmtDT(DB.unit._savedAt) : 'ยังไม่มีข้อมูล'; }
  $('unitCancel').disabled=!unitUi.dirty;
}
function unitFieldHtml(f,d){
  if(f.h) return '<div class="ugroup">'+esc(f.h)+'</div>';
  const w=' style="grid-column:span '+(f.w||1)+'"';
  const v=d[f.k];
  const t=f.t||'text';
  if(t==='text'||t==='tel'||t==='email') return '<label class="f"'+w+'>'+esc(f.l)+'<input data-k="'+f.k+'" type="'+(t==='text'?'text':t)+'" value="'+esc(v||'')+'" autocomplete="off">'+(f.hint?'<span class="hint2">'+esc(f.hint)+'</span>':'')+'</label>';
  if(t==='num') return '<label class="f"'+w+'>'+esc(f.l)+'<input data-k="'+f.k+'" type="number" min="0" step="any" value="'+esc(v==null?'':v)+'" class="mono"></label>';
  if(t==='area') return '<label class="f"'+w+'>'+esc(f.l)+'<textarea data-k="'+f.k+'" rows="3">'+esc(v||'')+'</textarea></label>';
  if(t==='date') return '<label class="f"'+w+'>'+esc(f.l)+dateFieldHtml('ud_'+f.k,v,f.l)+(f.hint?'<span class="hint2">'+esc(f.hint)+'</span>':'')+'</label>';
  if(t==='radio') return '<fieldset class="opts"'+w+'><legend>'+esc(f.l)+'</legend><div class="optwrap">'+f.opts.map(o=>'<label class="opt"><input type="radio" name="u_'+f.k+'" data-k="'+f.k+'" value="'+esc(o)+'"'+(v===o?' checked':'')+'> '+esc(o)+'</label>').join('')+'<button type="button" class="link small" data-clear="'+f.k+'">ล้าง</button></div></fieldset>';
  if(t==='checks'){ const arr=Array.isArray(v)?v:[]; return '<fieldset class="opts"'+w+'><legend>'+esc(f.l)+'</legend><div class="optwrap">'+f.opts.map(o=>'<label class="opt"><input type="checkbox" data-kc="'+f.k+'" value="'+esc(o)+'"'+(arr.includes(o)?' checked':'')+'> '+esc(o)+'</label>').join('')+'</div></fieldset>'; }
  if(t==='calc'){ const man=d[f.k+'_manual']; return '<label class="f"'+w+'>'+esc(f.l)+'<input data-k="'+f.k+'" data-calc="'+f.from.join(',')+'" type="number" min="0" step="any" value="'+esc(v==null?'':v)+'" class="mono">'+'<span class="hint2">'+(man?'แก้ค่าเอง · <button type="button" class="link small" data-recalc="'+f.k+'">คำนวณใหม่จาก กว้าง × ยาว</button>':'คำนวณอัตโนมัติจาก กว้าง × ยาว แก้ค่าได้')+'</span></label>'; }
  if(t==='schedule'){
    const s=v||{};
    let h='<div class="tablebox"'+w+'><table class="sched"><thead><tr><th>วัน</th><th>จำนวนรอบ</th><th>รอบที่ 1 เปิด</th><th>รอบที่ 1 ปิด</th><th>รอบที่ 2 เปิด</th><th>รอบที่ 2 ปิด</th><th>รอบที่ 3 เปิด</th><th>รอบที่ 3 ปิด</th></tr></thead><tbody>';
    for(const [dk,dl] of DAYS7){ const r=s[dk]||{}; const n=+r.rounds||0;
      h+='<tr class="'+(n===0?'closed':'')+'"><td><b>'+dl+'</b>'+(n===0?' <span class="muted small">ปิด</span>':'')+'</td><td><select class="sel" data-sd="'+dk+'" data-sf="rounds">'+[0,1,2,3].map(i=>'<option value="'+i+'"'+(i===n?' selected':'')+'>'+i+'</option>').join('')+'</select></td>';
      for(let i=1;i<=3;i++) for(const oc of ['o','c']){ const fk='r'+i+oc; h+='<td><input class="tm mono" data-sd="'+dk+'" data-sf="'+fk+'" value="'+esc(r[fk]||'')+'" placeholder="ชช:นน" inputmode="numeric" autocomplete="off" aria-label="'+dl+' รอบ '+i+(oc==='o'?' เปิด':' ปิด')+'" '+(i>n?'disabled':'')+'></td>'; }
      h+='</tr>'; }
    return h+'</tbody></table></div><p class="muted small"'+w+'>วันที่ไม่เปิดให้เลือก 0 รอบ ช่องเวลาของรอบที่เกินจำนวนรอบจะปิดไว้</p>';
  }
  if(t==='table'){
    const rows=Array.isArray(v)?v:[];
    let h='<div'+w+'><div class="tablebox"><table class="utable"><thead><tr><th class="num">#</th>'+f.cols.map(c=>'<th>'+esc(c[1])+'</th>').join('')+'<th></th></tr></thead><tbody>';
    if(!rows.length) h+='<tr><td colspan="'+(f.cols.length+2)+'" class="empty">ยังไม่มีรายการ กด “+ เพิ่มแถว”</td></tr>';
    rows.forEach((r,i)=>{ h+='<tr><td class="num">'+(i+1)+'</td>'+f.cols.map(c=>{
      const cv=r[c[0]];
      if(c[2]==='chk') return '<td class="ctr"><input type="checkbox" data-tk="'+f.k+'" data-r="'+i+'" data-c="'+c[0]+'"'+(cv?' checked':'')+' aria-label="'+esc(c[1])+'"></td>';
      if(c[2]==='yn') return '<td><select class="sel" data-tk="'+f.k+'" data-r="'+i+'" data-c="'+c[0]+'" aria-label="'+esc(c[1])+'"><option value=""></option>'+YN.map(o=>'<option'+(cv===o?' selected':'')+'>'+o+'</option>').join('')+'</select></td>';
      if(c[2]==='date') return '<td>'+dateFieldHtml('ut_'+f.k+'_'+i+'_'+c[0],cv,c[1])+'</td>';
      return '<td><input class="small-in" data-tk="'+f.k+'" data-r="'+i+'" data-c="'+c[0]+'" value="'+esc(cv||'')+'" aria-label="'+esc(c[1])+'"></td>';
    }).join('')+'<td><button class="link small" type="button" data-trm="'+f.k+'" data-r="'+i+'">ลบ</button></td></tr>'; });
    h+='</tbody></table></div><div class="row" style="margin-top:8px"><button class="btn" type="button" data-tadd="'+f.k+'">+ เพิ่มแถว</button>'+(f.seq?'<button class="btn" type="button" data-tadd10="'+f.k+'">+ เพิ่ม 10 แถว</button>':'')+'<span class="muted small">'+rows.length+' รายการ</span></div></div>';
    return h;
  }
  return '';
}
function unitDirty(){ if(!unitUi.dirty){ unitUi.dirty=true; renderUnitStatus(); } }
function wireUnitBody(){
  const B=$('unitBody'), d=unitUi.draft;
  B.querySelectorAll('[data-k]').forEach(el=>{
    const k=el.dataset.k;
    el.addEventListener(el.type==='radio'?'change':'input',()=>{
      if(el.type==='radio'){ if(el.checked) d[k]=el.value; }
      else if(el.type==='number'){ d[k]= el.value===''? '' : +el.value; if(el.dataset.calc) d[k+'_manual']=true; }
      else d[k]=el.value;
      // keep calc fields in sync
      B.querySelectorAll('[data-calc]').forEach(c=>{ const [a,b]=c.dataset.calc.split(','); if(c.dataset.k!==k && (a===k||b===k) && !d[c.dataset.k+'_manual']){ const x=+d[a], y=+d[b]; const val=(x>0&&y>0)? Math.round(x*y*100)/100 : ''; d[c.dataset.k]=val; c.value=val; } });
      unitDirty();
    });
  });
  B.querySelectorAll('[data-recalc]').forEach(b=>b.onclick=()=>{ const k=b.dataset.recalc; const f=UNIT_SECTIONS.flatMap(s=>s.fields).find(x=>x.k===k); const x=+d[f.from[0]], y=+d[f.from[1]]; d[k]=(x>0&&y>0)?Math.round(x*y*100)/100:''; d[k+'_manual']=false; unitDirty(); renderUnit(); });
  B.querySelectorAll('[data-clear]').forEach(b=>b.onclick=()=>{ d[b.dataset.clear]=''; unitDirty(); renderUnit(); });
  B.querySelectorAll('[data-kc]').forEach(el=>el.addEventListener('change',()=>{ const k=el.dataset.kc; d[k]=[...B.querySelectorAll('[data-kc="'+k+'"]:checked')].map(x=>x.value); unitDirty(); }));
  B.querySelectorAll('input[data-sd]').forEach(el=>el.addEventListener('change',()=>{ const t=normTime(el.value); el.classList.toggle('bad',t===null); if(t!==null){ el.value=t; const s=d.schedule||(d.schedule={}); (s[el.dataset.sd]||(s[el.dataset.sd]={}))[el.dataset.sf]=t; } }));
  B.querySelectorAll('[data-sd]').forEach(el=>el.addEventListener(el.tagName==='SELECT'?'change':'input',()=>{
    const s=d.schedule||(d.schedule={}); const r=s[el.dataset.sd]||(s[el.dataset.sd]={});
    r[el.dataset.sf]= el.dataset.sf==='rounds'? +el.value : el.value; unitDirty(); if(el.dataset.sf==='rounds') renderUnit(); }));
  B.querySelectorAll('[data-tk]').forEach(el=>el.addEventListener(el.type==='checkbox'||el.tagName==='SELECT'?'change':'input',()=>{
    const rows=d[el.dataset.tk]||(d[el.dataset.tk]=[]); const r=rows[+el.dataset.r]; r[el.dataset.c]= el.type==='checkbox'? el.checked : el.value; unitDirty(); }));
  B.querySelectorAll('[data-tadd]').forEach(b=>b.onclick=()=>{ (d[b.dataset.tadd]||(d[b.dataset.tadd]=[])).push({}); unitDirty(); renderUnit(); });
  B.querySelectorAll('[data-tadd10]').forEach(b=>b.onclick=()=>{ const a=d[b.dataset.tadd10]||(d[b.dataset.tadd10]=[]); for(let i=0;i<10;i++) a.push({}); unitDirty(); renderUnit(); });
  B.querySelectorAll('[data-trm]').forEach(b=>b.onclick=()=>{ d[b.dataset.trm].splice(+b.dataset.r,1); unitDirty(); renderUnit(); });
  wireDateFields(B,(id,v)=>{
    if(v===null) return;
    if(id.startsWith('ud_')) d[id.slice(3)]=v||'';
    else if(id.startsWith('ut_')){ const m=/^ut_(\w+?)_(\d+)_(\w+)$/.exec(id); if(m){ d[m[1]][+m[2]][m[3]]=v||''; } }
    unitDirty();
  });
}
function saveUnit(next){
  const bad=$('unitBody').querySelector('.dtext.bad, input.tm.bad'); if(bad){ toast(bad.classList.contains('tm')?'เวลาไม่ถูกต้อง ใช้ ชช:นน แบบ 24 ชั่วโมง เช่น 06:30':'มีวันที่รูปแบบไม่ถูกต้อง ใช้ วว/ดด/ปปปป'); bad.focus(); return; }
  const d=unitUi.draft;
  // drop fully empty table rows
  for(const f of UNIT_SECTIONS.flatMap(s=>s.fields)) if(f.t==='table' && Array.isArray(d[f.k])) d[f.k]=d[f.k].filter(r=>Object.values(r).some(v=>v!==''&&v!==false&&v!=null));
  d.updatedDate=todayYmd(); d._savedAt=nowIso();
  DB.unit=JSON.parse(JSON.stringify(d)); unitUi.dirty=false; persist();
  if(next){ const i=UNIT_SECTIONS.findIndex(s=>s.id===unitUi.sec); unitUi.sec=UNIT_SECTIONS[(i+1)%UNIT_SECTIONS.length].id; }
  unitUi.draft=cloneUnit(); renderUnit(); if(next) $('unitBody').scrollIntoView({behavior:'smooth',block:'start'});
  toast('บันทึกข้อมูลหน่วยแล้ว');
}
async function cancelUnit(){
  if(!unitUi.dirty) return;
  if(!(await confirmBox('ยกเลิกการแก้ไข','<p>การแก้ไขข้อมูลหน่วยที่ยังไม่บันทึกจะถูกยกเลิก และกลับไปใช้ข้อมูลที่บันทึกไว้ล่าสุด</p>','ยกเลิกการแก้ไข','danger'))) return;
  unitUi.draft=cloneUnit(); unitUi.dirty=false; renderUnit(); toast('ยกเลิกการแก้ไขแล้ว');
}
function unitAoa(){
  const d=DB.unit||{};
  const aoa=[['หัวข้อ','รายการ','ข้อมูล']];
  for(const s of UNIT_SECTIONS) for(const f of s.fields){
    if(!f.k) continue; const v=d[f.k];
    if(f.t==='table'){ (v||[]).forEach((r,i)=>aoa.push([s.id+'. '+s.title,'#'+(i+1),f.cols.map(c=>c[1]+': '+(c[2]==='chk'?(r[c[0]]?'✓':''):c[2]==='date'?fmtDate(r[c[0]]):(r[c[0]]||''))).join(' | ')])); continue; }
    if(f.t==='schedule'){ for(const [dk,dl] of DAYS7){ const r=(v||{})[dk]||{}; const n=+r.rounds||0; aoa.push([s.id+'. '+s.title,dl, n? n+' รอบ: '+[1,2,3].slice(0,n).map(i=>(r['r'+i+'o']||'?')+'-'+(r['r'+i+'c']||'?')).join(', ') : 'ปิด']); } continue; }
    aoa.push([s.id+'. '+s.title,f.l, f.t==='date'? fmtDate(v) : Array.isArray(v)? v.join(', ') : (v==null?'':v)]);
  }
  return aoa;
}
function unitSheet(){ const ws=XLSX.utils.aoa_to_sheet(unitAoa()); ws['!cols']=[{wch:34},{wch:42},{wch:80}]; return ws; }
