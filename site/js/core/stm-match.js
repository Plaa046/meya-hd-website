/* stm-match.js — Matching Statement (STM) rows against dialysis sessions */
/* ----- matching ----- */
function reconcile(rows, stms, opts){
  const base = +opts.cocdBase || 0;
  const hdIdx=new Map(), epIdx=new Map(), allHd=[], allEp=[];
  const push=(map,k,v)=>{ if(!map.has(k)) map.set(k,[]); map.get(k).push(v); };
  const windows={SOCD:[],COCD:[]};
  for(const s of stms){
    if(s.period && windows[s.scheme]) windows[s.scheme].push(s.period);
    for(const h of s.hd){
      h.used=false; h.key=hnKey(h.hn)+'|'+h.date; push(hdIdx,h.key,h); allHd.push(h);
      if(s.scheme==='COCD' && base>0 && h.amount>base+0.001){
        const e={scheme:'COCD', stm:s.stm, hn:h.hn, name:h.name, date:h.date, stat:'1', amount:h.amount-base, paid:h.amount-base, fromHd:true, used:false, key:h.key};
        push(epIdx,e.key,e); allEp.push(e);
      }
    }
    for(const e of s.epo){ e.used=false; e.key=hnKey(e.hn)+'|'+e.date; push(epIdx,e.key,e); allEp.push(e); }
  }
  const inWin=(sc,d)=> (windows[sc]||[]).some(w=>d>=w.from && d<=w.to);
  const uniq=a=>[...new Set(a)];
  const uploaded=new Set(stms.map(x=>x.stm));
  const byHnStm=new Map(); for(const h of allHd){ const k=hnKey(h.hn); if(!byHnStm.has(k)) byHnStm.set(k,[]); byHnStm.get(k).push(h); }
  const winEdge=sc=>{ const w=windows[sc]||[]; if(!w.length) return null; return {from:w.map(x=>x.from).sort()[0], to:w.map(x=>x.to).sort().slice(-1)[0]}; };
  const shortD=k=>{ const [y,m,d]=k.split('-'); return d+'/'+m; };
  const seenIn=(hk,sc)=>{
    const recs=(byHnStm.get(hk)||[]).filter(h=>!sc||h.scheme===sc); if(!recs.length) return '';
    const per={}; recs.forEach(h=>{ (per[h.stm]=per[h.stm]||[]).push(h.date); });
    return Object.entries(per).map(([stm,ds])=>{ ds.sort(); return stm+' (วันที่ '+ds.map(shortD).join(', ')+')'; }).join(' · ');
  };
  const results = rows.map(row=>{
    row.needStm='';
    const k=row.hnKey+'|'+row.date;
    const hd=hdIdx.get(k)||[]; const ep=epIdx.get(k)||[];
    hd.forEach(h=>h.used=true); ep.forEach(e=>e.used=true);
    const epOk=ep.filter(e=>String(e.stat).trim()==='1' && !/^x$/i.test(e.status||''));
    const issues=[]; let status;
    const add=(level,code,text,fix)=>issues.push({level,code,text,fix});
    if(!hd.length){
      if(ep.length) add('error','epo-only','พบการเบิกยาใน '+uniq(ep.map(e=>e.stm)).join(', ')+' แต่ไม่พบค่าฟอกเลือดวันเดียวกัน','ตรวจสอบว่าค่าฟอกเลือดวันนี้ถูกส่งเบิกหรือไม่ แล้วส่งเบิกเพิ่ม');
      const oldL=stmList(row.oldStm); const prevOk = oldL.length>0 && oldL.every(x=>!uploaded.has(x)) && ['ok','warn','prev'].includes(row.prevResult);
      if(prevOk && !issues.length){ status='prev'; add('info','prev','ยืนยันแล้วว่าเบิกใน '+row.oldStm+(row.oldEpo?' · ยาใน '+row.oldEpo:'')+' จากการตรวจครั้งก่อน','ไม่ต้องทำอะไร'); }
      else if(row.scheme && row.scheme!=='SOCD' && row.scheme!=='COCD') status= issues.length?'error':'skip';
      else if(!row.scheme){ status= issues.length?'error':'skip'; }
      else if(inWin(row.scheme,row.date)){
        const where=seenIn(row.hnKey,row.scheme);
        add('error','missing','ไม่พบวันที่ '+fmtDate(row.date)+' ใน Statement '+row.scheme+' งวดที่อัพโหลด'+(where?' · HN นี้พบใน '+where:' · ไม่พบ HN นี้ในงวดที่อัพโหลดเลย'),'ตรวจสอบว่าส่งเบิกแล้วหรือยัง ถ้ายังให้ส่งเบิกเพิ่ม ถ้าส่งแล้วให้ตรวจ HN/วันที่ในระบบเบิก');
        status='error';
      } else {
        const e=winEdge(row.scheme); const where=seenIn(row.hnKey,row.scheme);
        const need = stmList(row.oldStm).filter(x=>!uploaded.has(x)).join(', ');
        row.needStm = need;
        const hint = need? ' · เคยบันทึกว่าเบิกใน '+need+' ซึ่งไม่ได้อัพโหลดรอบนี้' : '';
        const fix = need? 'อัพโหลด '+need+' แล้วกดประมวลผลใหม่ เพื่อยืนยันรายการนี้' : 'อัพโหลด Statement '+row.scheme+' งวดที่ครอบคลุมวันที่ '+fmtDate(row.date)+' แล้วกดประมวลผลใหม่ (ถ้ายังไม่ออก ให้รอ STM งวดถัดไป)';
        if(!e){
          status= issues.length?'error':'nostm';
          add('info','nostm','ยังไม่ได้อัพโหลด Statement '+row.scheme+' เลย จึงยังตรวจรายการนี้ไม่ได้'+hint, fix);
        } else if(row.date<e.from){
          status= issues.length?'error':'before';
          add('info','before','วันที่ '+fmtDate(row.date)+' อยู่ก่อนงวด '+row.scheme+' ที่อัพโหลด (งวดที่อัพโหลดเริ่ม '+fmtDate(e.from)+')'+hint+(where&&!need?' · HN นี้พบใน '+where:''), fix);
        } else {
          status= issues.length?'error':'pending';
          add('info','after','วันที่ '+fmtDate(row.date)+' อยู่หลังงวด '+row.scheme+' ที่อัพโหลด (งวดที่อัพโหลดถึง '+fmtDate(e.to)+')'+hint+(where&&!need?' · HN นี้พบใน '+where+' แต่ไม่มีวันที่ '+shortD(row.date):''), fix);
        }
      }
    } else {
      const schemes=uniq(hd.map(h=>h.scheme));
      if(row.scheme && !schemes.includes(row.scheme)){
        add('error','scheme','สิทธิ์ที่บันทึกเป็น '+(SCHEME_LABEL[row.scheme]||row.sponsor)+' แต่ Statement เบิกในสิทธิ์ '+schemes.map(s=>SCHEME_LABEL[s]).join(', '),'ตรวจสอบสิทธิ์ผู้ป่วยวันนั้น แล้วแก้สิทธิ์ของการฟอกครั้งนั้นให้ตรงกับที่เบิกจริง');
      } else if(!row.scheme){
        add('warn','noscheme','ไม่ได้ระบุสิทธิ์','เลือกสิทธิ์ = '+schemes.map(s=>SCHEME_LABEL[s]).join('/'));
      }
      const paidHd=hd.filter(h=>h.scheme==='COCD'? !/^x$/i.test(h.status||'') : h.paid>0);
      if(hd.length>1 && paidHd.length<=1) add('warn','repeat','รายการนี้ปรากฏใน '+hd.length+' Statement ('+uniq(hd.map(h=>h.stm)).join(', ')+') แต่ได้รับชำระไม่เกิน 1 ครั้ง','ตรวจว่าเป็นรายการค้างที่ส่งซ้ำหรือยกมา ไม่ต้องแก้ถ้ารับเงินครั้งเดียว');
      if(paidHd.length>1) add('error','dup-claim','พบค่าฟอกเลือดวันเดียวกัน '+hd.length+' รายการ ('+hd.map(h=>h.stm+(h.inv?' #'+h.inv:'')).join(', ')+')','ตรวจสอบการเบิกซ้ำ และแจ้งยกเลิกรายการที่ซ้ำ');
      for(const h of hd){
        const st=String(h.status||'').trim();
        if(h.scheme==='COCD'){
          if(/^x$/i.test(st)) add('error','cancel','รายการถูกยกเลิกใน '+h.stm+' (สถานะ X)','ตรวจสอบเหตุผลการยกเลิก แล้วส่งเบิกใหม่ถ้าจำเป็น');
          else if(/^h$/i.test(st)) add('warn','hold','รายการกันไว้ใน '+h.stm+' (สถานะ H ยอดต่ำกว่าเกณฑ์ GFMIS)','รอรับเงินในงวดถัดไป');
          else if(/^\d{6}$/.test(st)) add('warn','carry','รายการค้างเบิกยกมาจากงวด '+st,'ตรวจสอบว่าไม่ได้บันทึกซ้ำกับงวดเดิม');
        } else {
          if(h.paid<=0) add('warn','unpaid','อยู่ใน '+h.stm+' แต่ยอดจ่าย 0 บาท'+(st?' (Stat '+st+')':''),'ตรวจสอบโควต้าสัปดาห์ (เกิน 3 ครั้ง) หรือรายการที่ถูกกันไว้ พิจารณาอุทธรณ์');
          else if(st) add('warn','stat','สถานะใน '+h.stm+' = '+st,'ตรวจสอบความหมายสถานะใน Statement');
        }
      }
      if(row.epo && !epOk.length){
        if(ep.length) add('error','epo-rejected','บันทึกว่าฉีดยา แต่ STM ไม่อนุมัติค่ายา (Stat '+ep.map(e=>e.stat).join(',')+')','ตรวจสอบค่า Hct/เงื่อนไขการเบิกยา แล้วอุทธรณ์ หรือลบชื่อยาถ้าไม่ได้ฉีดจริง');
        else add('error','epo-missing','บันทึกว่าฉีดยา ('+(row.epoName||row.epoNo)+') แต่ไม่พบการเบิกยาใน Statement','ส่งเบิกค่ายาเพิ่ม หรือลบชื่อยาในหน้าบันทึกการฟอกถ้าไม่ได้ฉีดจริง');
      }
      if(!row.epo && epOk.length){
        add('error','epo-extra','Statement เบิกค่ายาใน '+uniq(epOk.map(e=>e.stm)).join(', ')+' แต่ไม่ได้บันทึกการฉีดยา','ถ้าฉีดจริงให้เพิ่มชื่อยาในหน้าบันทึกการฟอก ถ้าไม่ได้ฉีดต้องแจ้งคืนเงินค่ายา');
      }
      const hdStms=uniq(hd.map(h=>h.stm));
      { const ol=stmList(row.oldStm); if(ol.length && ol.some(x=>!hdStms.includes(x))) add('warn','old-stm','เคยยืนยันกับ '+ol.join(', ')+' แต่รอบนี้ตรวจพบใน '+hdStms.join(', '),'ตรวจว่าไม่ได้เบิกซ้ำสองงวด'); }
      const epStms=uniq(epOk.map(e=>e.stm));
      { const ol=stmList(row.oldEpo); if(ol.length && epStms.length && ol.some(x=>!epStms.includes(x))) add('warn','old-epo','ยาเคยยืนยันกับ '+ol.join(', ')+' แต่รอบนี้ตรวจพบใน '+epStms.join(', '),'ตรวจว่าไม่ได้เบิกยาซ้ำ'); }
      status = issues.some(i=>i.level==='error')?'error':(issues.some(i=>i.level==='warn')?'warn':'ok');
    }
    return {row, hd, ep, epOk, hdStm:uniq(hd.map(h=>h.stm)).join(', '), epStm:uniq(epOk.map(e=>e.stm)).join(', '), issues, status};
  });
  // records in statements not found in Data
  const stmOnly=[];
  for(const h of allHd) if(!h.used) stmOnly.push({type:'ฟอกเลือด', rec:h, issues:[]});
  for(const e of allEp) if(!e.used && !e.fromHd) stmOnly.push({type:'ฉีดยา', rec:e, issues:[]});
  const byHn=new Map(); for(const r of results){ if(!byHn.has(r.row.hnKey)) byHn.set(r.row.hnKey,[]); byHn.get(r.row.hnKey).push(r); }
  const byDate=new Map(); for(const r of results){ if(!byDate.has(r.row.date)) byDate.set(r.row.date,[]); byDate.get(r.row.date).push(r); }
  for(const s of stmOnly){
    const rec=s.rec; const k=hnKey(rec.hn);
    const same=byHn.get(k)||[];
    const near=same.filter(r=>!r.hd.length && Math.abs(dayDiff(r.row.date,rec.date))<=3);
    let text='มีใน '+rec.stm+' แต่ไม่ได้บันทึกการฟอก', fix='บันทึกการฟอกวันนั้นเพิ่ม หรือตรวจว่าบันทึก HN/วันที่ผิด';
    if(near.length){ fix='บันทึก HN นี้ไว้วันที่ '+near.map(r=>fmtDate(r.row.date)+' (รอบ-ที่นั่ง '+r.row.rowNo+')').join(', ')+' ที่ยังไม่ตรงกับ STM: วันที่ที่บันทึกหรือในระบบเบิกอาจผิด'; near.forEach(r=>r.issues.push({level:'error',code:'near',text:'STM มี HN นี้วันที่ '+fmtDate(rec.date)+' ('+rec.stm+')',fix:'ตรวจว่าวันที่ที่บันทึกถูกต้องหรือไม่'})); }
    else if(!same.length){
      const nm=normName(rec.name); const sameName=(byDate.get(rec.date)||[]).filter(r=>nm && normName(r.row.name)===nm);
      if(sameName.length){ fix='บันทึกชื่อเดียวกันวันเดียวกันแต่ HN '+sameName[0].row.hn+' : HN ที่บันทึกหรือในระบบเบิกอาจผิด'; sameName.forEach(r=>r.issues.push({level:'error',code:'hn',text:'STM มีชื่อเดียวกันวันเดียวกันด้วย HN '+hnShow(rec.hn),fix:'ตรวจ HN ให้ตรงกัน'})); }
      else fix='ไม่พบ HN นี้ในการฟอกที่บันทึกเลย: ตรวจว่าเป็นคนไข้ของหน่วย หรือบันทึกตกหล่น';
    }
    s.text=text; s.fix=fix;
  }
  for(const r of results){ if(r.issues.some(i=>i.level==='error')) r.status='error'; }
  return {results, stmOnly, windows};
}
