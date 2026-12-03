/* excel-read.js — Reading the hospital "Data" Excel sheets (header detection, column mapping) */
/* ----- Excel ----- */
function findHeader(aoa){
  for(let i=0;i<Math.min(aoa.length,15);i++){
    const r=(aoa[i]||[]).map(v=>clean(v).toLowerCase());
    const hn=r.findIndex(v=>v==='hnno.'||v==='hnno'||v==='hn no.'||v==='hn');
    const dt=r.findIndex(v=>v==='date'||v==='วันที่');
    if(hn>=0 && dt>=0) return i;
  }
  return -1;
}
function colIndex(header){
  const h=header.map(v=>clean(v).toLowerCase());
  const find=(...names)=>{ for(const n of names){ const i=h.indexOf(n.toLowerCase()); if(i>=0) return i; } return -1; };
  return {
    no:find('No.','ลำดับ'), shift:find('Shift','กะ'), seat:find('Seat','เตียง'), date:find('Date','วันที่'), hn:find('HNno.','HNno','HN no.','HN'), name:find('Name-Surname','ชื่อ-สกุล'),
    epoName:find('EPO_Name'), epoNo:find('EPO_no.','EPO_no'), sponsor:find('Sponser_list','Sponsor_list','สิทธิ์'),
    stm:find('STM'), epo:find('EPO'), actual:find('Acutal HD Date','Actual HD Date'),
    outHdStm:find('Statement ที่อนุมัติค่าฟอกเลือด'), outEpo:find('อนุมัติค่ายาหรือไม่'),
    echoDate:h.indexOf('วันที่', Math.max(0,find('IF'))), echoHn:h.lastIndexOf('hn'), echoName:h.lastIndexOf('ชื่อ-สกุล')
  };
}
function excelDate(v){
  if(v==null||v==='') return '';
  if(typeof v==='number'){ const p=XLSX.SSF.parse_date_code(v); return p? ymd(p.y,p.m,p.d):''; }
  if(v instanceof Date) return ymd(v.getFullYear(),v.getMonth()+1,v.getDate());
  const s=String(v).trim();
  let m=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s); if(m){ const y=beYear(m[1]); return isRealDate(y,+m[2],+m[3])? ymd(y,+m[2],+m[3]) : ''; }
  m=RE_D.exec(s); if(m){ const y=beYear(m[3]); return isRealDate(y,+m[2],+m[1])? ymd(y,+m[2],+m[1]) : ''; }
  return '';
}
function schemeOf(s){
  const t=clean(s).toLowerCase();
  if(!t) return '';
  if(/ขรก|ข้าราชการ|กรมบัญชีกลาง|cocd|เบิกได้/.test(t)) return 'COCD';
  if(/ปกส|ประกันสังคม|socd|sso/.test(t)) return 'SOCD';
  if(/จ่ายสด|เงินสด|cash|ชำระเอง/.test(t)) return 'CASH';
  return '';
}
function stmList(v){ return String(v||'').split(/[,\s]+/).filter(x=>/\d{4,6}_(SOCD|COCD)STM_\d{6,8}/i.test(x)); }
function epoGiven(name,no){
  const n=clean(name); const q=clean(no);
  if(n && n!=='0' && !/^(-|ไม่|no|none)/i.test(n)) return true;
  if(q && /^\d+(\.\d+)?$/.test(q) && +q>0) return true;
  return false;
}
