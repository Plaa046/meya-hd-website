/* text-date-utils.js — Text cleanup, Thai encoding repair, number/date/HN helpers, HTML table parsing */
/* ============ CORE: parsing + matching ============ */
const TH_MONTH = {'มกราคม':1,'กุมภาพันธ์':2,'มีนาคม':3,'เมษายน':4,'พฤษภาคม':5,'มิถุนายน':6,'กรกฎาคม':7,'สิงหาคม':8,'กันยายน':9,'ตุลาคม':10,'พฤศจิกายน':11,'ธันวาคม':12,
  'ม.ค.':1,'ก.พ.':2,'มี.ค.':3,'เม.ย.':4,'พ.ค.':5,'มิ.ย.':6,'ก.ค.':7,'ส.ค.':8,'ก.ย.':9,'ต.ค.':10,'พ.ย.':11,'ธ.ค.':12};
const SCHEME_LABEL = {SOCD:'ปกส.',COCD:'ขรก.',CASH:'เงินสด',UC:'สปสช.',OTHER:'อื่นๆ','':'ไม่ระบุ'};

/* A Windows-874 (Thai) file that some program opened as UTF-8 and re-saved:
   invalid bytes became U+FFFD (lost for good), valid byte pairs became odd
   Latin/Cyrillic letters. Map those letters back to their Thai bytes. */
function damageInfo(t){
  const bad=(t.match(/\ufffd/g)||[]).length, thai=(t.match(/[\u0e01-\u0e5b]/g)||[]).length;
  return {bad, thai, damaged: bad>20 && bad>thai};
}
function recoverThai(t){
  const enc=new TextEncoder(), dec=new TextDecoder('windows-874');
  return t.replace(/[\u0080-\u0dff\u0e80-\ufffc]+/g, run=>dec.decode(enc.encode(run)));
}
function decodeBytes(buf){
  try { return new TextDecoder('utf-8',{fatal:true}).decode(buf); }
  catch(e){ try { return new TextDecoder('windows-874').decode(buf); } catch(e2){ return new TextDecoder('iso-8859-1').decode(buf); } }
}
function clean(s){
  return String(s==null?'':s).replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
    .replace(/[\u00a0\ufffd\u200b\ufeff]/g,' ').replace(/\s+/g,' ').trim();
}
function num(s){ const t=String(s==null?'':s).replace(/[^\d.\-]/g,''); const v=parseFloat(t); return isFinite(v)?v:0; }
function pad(n){ return String(n).padStart(2,'0'); }
function ymd(y,m,d){ return y+'-'+pad(m)+'-'+pad(d); }
/* true only for a real calendar day (rejects 32/10, 31/02, month 13 …) */
function isRealDate(y,m,d){ if(!(m>=1&&m<=12&&d>=1)) return false; return d<=new Date(Date.UTC(y,m,0)).getUTCDate(); }
function beYear(y){ y=+y; if(y<100) y+=2500; if(y>2400) y-=543; return y; }
function hnKey(h){ const d=String(h==null?'':h).replace(/\D/g,''); return d.replace(/^0+/,'') || ''; }
function hnShow(h){ const d=String(h==null?'':h).replace(/\D/g,''); return d.length && d.length<9 ? d.padStart(9,'0') : d; }
function fmtDate(k){ if(!k) return ''; const [y,m,d]=k.split('-'); return d+'/'+m+'/'+(+y+543); }
function monthOf(k){ return k? k.slice(0,7):''; }
function monthLabel(m){ const names=['','ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.']; const [y,mm]=m.split('-'); return names[+mm]+' '+(+y+543); }
function dayDiff(a,b){ return Math.round((Date.UTC(...a.split('-').map((v,i)=>i==1?v-1:+v)) - Date.UTC(...b.split('-').map((v,i)=>i==1?v-1:+v)))/864e5); }
function normName(n){ return clean(n).replace(/^(นางสาว|นาย|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.|พระ|mr\.?|mrs\.?|ms\.?|miss)\s*/i,'').replace(/\s+/g,''); }
function fmtMoney(v){ return (v||0).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2}); }
const RE_DT = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*(\d{1,2})[.:](\d{2})/;
const RE_D = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/;
function parseDMY(s){ const m=RE_D.exec(s||''); if(!m) return ''; const y=beYear(m[3]); return isRealDate(y,+m[2],+m[1])? ymd(y,+m[2],+m[1]) : ''; }

function htmlRows(html){
  html = html.replace(/<(td|th)\b([^>]*?)\/>/gi,'<$1$2></$1>');
  const out=[]; const re=/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi; let m;
  while((m=re.exec(html))){
    const cells=[]; const cre=/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi; let c;
    while((c=cre.exec(m[2]))) cells.push({attr:c[1], text:clean(c[2])});
    out.push({attr:m[1], raw:m[2], cells, pos:m.index});
  }
  return out;
}

function parsePeriod(plain){
  const re=/งวดวันที่\s*(\d{1,2})\s*([ก-๙.]+)\s*(\d{4})\s*ถึงวันที่\s*(\d{1,2})\s*([ก-๙.]+)\s*(\d{4})/;
  const m=re.exec(plain); if(!m) return null;
  const m1=TH_MONTH[m[2]], m2=TH_MONTH[m[5]]; if(!m1||!m2) return null;
  return {from:ymd(beYear(m[3]),m1,+m[1]), to:ymd(beYear(m[6]),m2,+m[4])};
}

function monthFromToken(tok){
  const re=new RegExp('^'+[...tok].map(c=>c==='\ufffd'?'.{1,2}':c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('')+'$');
  const hits=[...new Set(Object.keys(TH_MONTH).filter(n=>re.test(n)).map(n=>TH_MONTH[n]))];
  return hits.length===1? hits[0] : 0;
}
function parsePeriodDamaged(html){
  const t=html.replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/\u00a0/g,' ');
  const re=/(\d{1,2})\s*([^\s\d]{2,14})\s*(25\d\d)/g; const found=[]; let m;
  while((m=re.exec(t)) && found.length<2){ const mo=monthFromToken(m[2]); if(mo) found.push(ymd(beYear(m[3]),mo,+m[1])); else return null; }
  if(found.length<2 || found[0]>found[1]) return null;
  return {from:found[0], to:found[1], recovered:true};
}
function parseStatement(text, fname){
  const idm = text.match(/\b\d{4,6}_(SOCD|COCD)STM_\d{6,8}\b/i) || String(fname).match(/\d{4,6}_(SOCD|COCD)STM_\d{6,8}/i);
  let scheme = idm ? idm[1].toUpperCase() : (/COCD/i.test(fname)?'COCD':(/SOCD/i.test(fname)?'SOCD':null));
  const stm = idm ? idm[0].replace(/socd|cocd/i,x=>x.toUpperCase()) : String(fname).replace(/\.[^.]+$/,'');
  const dmg = damageInfo(text);
  if(dmg.damaged) text = recoverThai(text);
  const plain = clean(text.slice(0, 20000));
  let period = parsePeriod(plain);
  if(!period && dmg.damaged) period = parsePeriodDamaged(text.slice(0, 20000));
  const totalM = plain.match(/รวมยอดเบิกทั้งสิ้น\s*([\d,]+\.\d\d)/) || plain.match(/ยอดเบิกทั้งสิ้น\s*([\d,]+\.\d\d)/);
  const res = {stm, scheme, fname, period, total: totalM? num(totalM[1]) : null, hd:[], epo:[], other:0, warnings:[], damaged: dmg.damaged? dmg.bad : 0};
  if(dmg.damaged) res.warnings.push('ภาษาไทยในไฟล์นี้เสียหาย (อักขระ \ufffd '+dmg.bad.toLocaleString()+' ตัว) ชื่อคนไข้อาจอ่านไม่ออก แต่ HN วันที่ และยอดเงินอ่านได้ครบ'+(period?' งวดวันที่กู้คืนจากหัวเอกสารได้':''));
  const rows = htmlRows(text);
  if(!scheme){ scheme = rows.some(r=>r.cells.length>=12 && RE_DT.test(r.cells[4]?.text||'')) ? 'SOCD' : 'COCD'; res.scheme=scheme; }

  if(scheme==='COCD'){
    for(const r of rows){
      const c=r.cells.map(x=>x.text);
      if(c.length<10 || !/^\d+$/.test(c[0]) || !RE_D.test(c[5]) || !/\d{5,}/.test(c[2])) continue;
      const m=RE_DT.exec(c[5]);
      res.hd.push({scheme, stm, hn:c[2].replace(/\D/g,''), inv:c[3], name:c[4], date:parseDMY(c[5]), time: m? pad(m[4])+'.'+m[5] : '',
        doc:c[6], amount:num(c[7]), paid:num(c[7]), status:c[8]||'', flag:c[9]||''});
    }
  } else {
    let cur=null, week='';
    for(const r of rows){
      const c=r.cells.map(x=>x.text);
      if(/99CCFF/i.test(r.attr) && c.length>=2 && c.length<=5 && /\d{5,}/.test(c[1])){
        cur={hn:c[1].replace(/\D/g,''), name:c[2]||''}; week=''; continue;
      }
      if(c.length>=2 && /^\d{4}(\s|\(|$)/.test(c[1]) && /CEE7FF|B9DCFF/i.test(r.raw)){ week=c[1].slice(0,4); continue; }
      if(!cur) continue;
      if(c.length>=12 && RE_DT.test(c[4])){
        const other = /\[\s*\d+\s*\]/.test(c[0]) || /class\s*=\s*"?oth/i.test(r.raw);
        if(other){ res.other++; continue; }
        const m=RE_DT.exec(c[4]);
        res.hd.push({scheme, stm, hn:cur.hn, name:cur.name, week, inv:c[3], date:parseDMY(c[4]), time:pad(m[4])+'.'+m[5],
          rep:c[5], flag:c[6], clm:c[7], rate:num(c[8]), amount:num(c[9]), paid:num(c[10]), ext:c[11]||'', status:c[12]||''});
        continue;
      }
      if(c.length>=14 && RE_D.test(c[3]) && !RE_DT.test(c[3]) && !/^\d{6,}$/.test(c[3])){
        res.epo.push({scheme, stm, hn:cur.hn, name:cur.name, week, date:parseDMY(c[3]), stat:c[2], hct:c[4], clm:c[5], drug:c[6],
          qty:num(c[7]), amount:num(c[8]), pitem:num(c[10]), paid:num(c[11]), fee:num(c[13])});
      }
    }
  }
  if(!res.period){
    let pool=res.hd.filter(r=>r.date);
    if(scheme==='SOCD'){
      const wc={}; pool.forEach(r=>{ wc[r.week]=(wc[r.week]||0)+1; });
      const mx=Math.max(0,...Object.values(wc));
      const main=pool.filter(r=>wc[r.week]>=mx*0.3);
      if(main.length) pool=main;
    }
    const ds=pool.map(r=>r.date).sort();
    if(ds.length) res.period={from:ds[0], to:ds[ds.length-1], guessed:true};
    res.warnings.push('อ่านงวดวันที่จากหัวเอกสารไม่ได้ ใช้ช่วงวันที่ของรายการแทน');
  }
  if(!res.hd.length) res.warnings.push('ไม่พบรายการฟอกเลือดในไฟล์นี้ ตรวจสอบว่าเป็นไฟล์ Statement ถูกต้อง');
  return res;
}
