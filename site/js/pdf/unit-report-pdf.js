/* unit-report-pdf.js — Fills the self-assessment PDF form (pdf-lib + canvas text) */
/* =================================================================== */
/* ============ EXPORT: รายงานการประเมินตนเอง 2568 (PDF) ============== */
const PDF_W=595.32, PDF_H=841.92, PDF_SC=3;
const PDF_FONT='"Sarabun","IBM Plex Sans Thai","Leelawadee UI","Tahoma",sans-serif';
const INK='#0b2a6b';
const TH_MONTH_FULL=['','มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
function thLongDate(k){ if(!k) return ''; const [y,m,d]=k.split('-').map(Number); return d+' '+TH_MONTH_FULL[m]+' '+(y+543); }
function loadScriptOnce(srcs){
  return new Promise((res,rej)=>{
    if(window.PDFLib) return res();
    const tryAt=i=>{ if(i>=srcs.length) return rej(new Error('โหลดไลบรารี PDF ไม่สำเร็จ ตรวจสอบอินเทอร์เน็ต'));
      const s=document.createElement('script'); s.src=srcs[i]; s.onload=()=>window.PDFLib?res():tryAt(i+1); s.onerror=()=>tryAt(i+1); document.head.appendChild(s); };
    tryAt(0);
  });
}

/* Shared by every PDF export (unit report, doctor fee, payroll):
   load pdf-lib (local copy first, CDN as fallback) and make sure the Thai font is ready for canvas text. */
const PDF_LIB_SOURCES=['vendor/pdf-lib.min.js','https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js','https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'];
async function ensurePdfReady(){
  await loadScriptOnce(PDF_LIB_SOURCES);
  try{ await Promise.all(['400','600'].map(w=>document.fonts.load(w+' 16px Sarabun','กขค'))); }catch(e){}
}
function newLayer(){ const c=document.createElement('canvas'); c.width=Math.round(PDF_W*PDF_SC); c.height=Math.round(PDF_H*PDF_SC); const g=c.getContext('2d'); g.scale(PDF_SC,PDF_SC); return {c,g,used:false}; }
function lfont(g,size,bold){ g.font=(bold?'600 ':'')+size+'px '+PDF_FONT; }
/* text inside box [x0,x1] x [y0,y1] (PDF points, top-based) */
function pText(L,text,x0,x1,y0,y1,o){
  text=String(text==null?'':text).replace(/\s+/g,' ').trim(); if(!text) return; o=o||{};
  const g=L.g, w=x1-x0-(o.pad==null?4:o.pad*2);
  let size=o.size||11; const min=o.min||6.5;
  lfont(g,size,o.bold); while(g.measureText(text).width>w && size>min){ size-=0.25; lfont(g,size,o.bold); }
  let t=text; while(g.measureText(t).width>w && t.length>2) t=t.slice(0,-2)+'…';
  if(o.white){ g.fillStyle='#ffffff'; g.fillRect(x0-1,y0+1,x1-x0+3,y1-y0-1); }
  g.fillStyle=INK;
  const tw=g.measureText(t).width;
  const tx= o.align==='center'? x0+(x1-x0-tw)/2 : x0+(o.pad==null?2:o.pad);
  const ty= o.mid? (y0+y1)/2+size*0.36 : y1-(o.lift==null?3.2:o.lift);
  g.fillText(t,tx,ty); L.used=true;
}
/* text on a dotted leader: white-out the dots, then write */
function pDots(L,d,text,o){ if(text==null||String(text).trim()==='') return; pText(L,text,d[0],d[1],d[2],d[3],Object.assign({white:true,lift:3.6},o||{})); }
/* tick inside a Wingdings box glyph [x0,x1,top,bottom] */
function pTick(L,b){
  const g=L.g; const cx=b[0]+6.4, cy=b[2]+7.6, s=4.1; // centre of the visible square
  g.strokeStyle=INK; g.lineWidth=1.7; g.lineCap='round'; g.lineJoin='round';
  g.beginPath(); g.moveTo(cx-s*0.85,cy+s*0.05); g.lineTo(cx-s*0.2,cy+s*0.8); g.lineTo(cx+s*1.05,cy-s*0.95); g.stroke(); L.used=true;
}
/* tick centred in a table cell */
function pTickCell(L,x0,x1,y0,y1){ pTick(L,[(x0+x1)/2-6.4,0,(y0+y1)/2-7.6,0]); }
const on=v=>v===true||v==='มี'||v==='true';
const nz=v=>v===0||v==='0'? '0' : (v==null||v===''? '' : String(v));

/* form geometry (points, top-based) extracted from the template */
const F={
  p1:{unit:[176.7,508.9,221.8,249.8], hosp:[182.3,504.8,269.5,297.4], upd:[195.4,320.5,750.9,768.9]},
  p2:{unit:[189.9,516.5,48.0,64.0], loc:[77.4,553.7,90.0,106.0], phone:[155.2,270.2,110.9,126.9], email:[358.3,555.3,110.9,126.9],
      bNew:[98.4,112.6,152.2,168.2], bR6:[309.1,323.3,152.2,168.2], bMove:[98.4,112.6,173.1,189.1], bR2:[309.1,323.3,173.1,189.1], bCap:[98.4,112.6,194.1,210.1], bR4:[309.1,323.3,194.1,210.1],
      certExp:[477.9,552.8,194.8,210.8], bOp:[98.4,112.6,215.1,231.1], start:[328.0,405.4,215.8,231.8],
      head:[234.9,521.2,257.7,273.7], adv:[234.9,552.1,299.6,315.6], nurse:[234.9,521.2,320.6,336.6], trt:[234.9,552.1,341.6,357.6], liaison:[234.9,353.6,362.5,378.4], lPhone:[414.9,536.2,362.5,378.4], uEmail:[365.5,551.8,383.5,399.5],
      bSelf:[98.4,112.6,424.7,440.6], bExt:[98.4,112.6,445.7,461.6], operator:[204.9,458.4,467.4,483.3],
      hName:[183.1,353.3,509.3,525.2], hCode:[477.9,552.8,509.3,525.2], addr:[221.4,541.3,530.3,546.2],
      aMoph:[98.4,112.6,571.5,587.4], aOps:[122.4,136.6,592.5,608.4], aDms:[284.4,298.7,592.5,608.4], aDept:[122.4,136.6,613.3,629.3], aDeptT:[234.9,511.7,614.0,630.0],
      aMoi:[98.4,112.6,634.3,650.3], aMod:[234.9,249.1,634.3,650.3], aMin:[338.5,352.7,634.3,650.3], aMinT:[442.5,548.4,635.0,651.0],
      aMhe:[98.4,112.6,655.3,671.3], aMheT:[329.1,512.5,656.0,672.0], aPriv:[98.4,112.6,676.2,692.2], aClin:[234.9,249.1,676.2,692.2], aFound:[297.9,312.1,676.2,692.2], aOth:[369.9,384.1,676.2,692.2], aOthT:[434.9,551.1,676.9,692.9],
      ipdY:[98.4,112.6,718.2,734.2], beds:[341.8,378.1,718.9,734.9], icu:[492.7,528.8,718.9,734.9], ipdN:[98.4,112.6,739.1,755.1], refer:[263.0,541.8,760.8,776.8]},
  p3:{schedX:[151.5,231.0,287.3,343.8,400.0,456.5,512.9,569.3], schedY:[161.2,182.7,204.1,225.6,247.1,268.6,290.0,311.5],
      tBoxes:{'conventional hemodialysis':[122.1,136.3,370.9,386.8],'online hemodiafiltration':[122.1,136.3,391.8,407.7],'acute hemodialysis':[122.1,136.3,412.8,428.7],'plasmapheresis':[122.1,136.3,433.8,449.7],'CRRT':[122.1,136.3,454.7,470.6],'peritoneal dialysis':[122.1,136.3,475.7,491.6],'CAPD':[298.3,312.5,475.7,491.6],'Automated PD':[413.1,427.4,475.7,491.6],'kidney transplantation':[122.1,136.3,496.7,512.6],'double lumen catheter insertion':[122.1,136.3,517.5,533.5],'permanent lumen catheter insertion':[122.1,136.3,538.6,554.5],'tenckhoff catheter insertion':[122.1,136.3,559.6,575.5],'อื่น ๆ':[122.1,136.3,580.5,596.4]},
      tOther:[183.6,523.1,581.2,597.1], nFt:[489.8,538.8,641.4,657.4], nNeph:[473.5,522.5,662.4,678.4], nPed:[473.5,522.5,683.4,699.4], nCert:[473.5,522.5,704.3,720.3]},
  doc4:{x:[72.3,99.0,220.6,283.9,339.3,394.9,459.1,486.3,569.3], y:[159.6,181.1,202.6,223.9,245.5,266.9,288.4,309.9,331.4,352.7,374.2,395.7,417.2,438.7,460.2,481.5,503.0,524.5,546.0,567.5,588.9,610.3,631.8,653.3,674.7,696.2]},
  doc5:{x:[72.3,94.7,224.2,292.3,341.6,395.4,462.1,487.2,568.3], y:[160.2,181.7,203.2,224.5,246.0,267.5,289.0,310.5,332.0,353.3,374.8,396.3,417.8,439.3,460.7,482.1,503.6,525.1,546.6,568.1,589.5,610.9,632.4,653.9,675.3,696.8]},
  con6:{x:[72.3,94.7,213.7,342.7,463.7,568.3], y:[130.3,151.8,173.3,194.8,216.3]},
  nur7:{x:[72.3,94.7,248.2,342.4,415.4,488.3,561.2], y:[161.8,183.3,204.6,226.1,247.6,269.1,290.6,312.1,333.4,354.9,376.4,397.9,419.3,440.8,462.2,483.7,505.2,526.6,548.1,569.6,591.0,612.5,633.9,655.4,676.9,698.4]},
  nur8:{x:[72.3,94.7,261.0,346.9,418.4,489.8,561.2], y:[190.7,212.2,233.7,255.0,276.5,298.0,319.5,341.0,362.5,383.8,405.3,426.8,448.3,469.7,491.2,512.6,534.1,555.6,577.1,598.5,620.0,641.4,662.9,684.3,705.8,727.3]},
  aide9:{x:[72.3,94.2,313.3,335.6,559.1], y:[120.5,142.0,163.5,184.9,206.3,227.8,249.3,270.8,292.2,313.7,335.1,356.6,378.1,399.6,421.0,442.5]},
  per9:[[248.0,289.3,488.9,504.8],[248.0,289.3,510.3,526.3],[248.0,289.3,531.8,547.8],[248.0,289.3,553.2,569.2],[248.0,289.3,574.7,590.6],[259.6,295.8,596.2,612.1],[259.6,295.8,659.5,675.5]],
  p10:{tW:[151.7,181.3,94.2,108.3], tL:[256.5,286.1,94.2,108.3], tA:[370.4,418.1,94.2,108.3], hW:[151.7,181.3,149.3,163.4], hL:[256.5,286.1,149.3,163.4], hA:[370.4,418.1,149.3,163.4], outlets:[357.1,400.2,167.7,181.7]},
  p11:{tot:[211.8,253.2,77.3,93.3], act:[473.5,507.1,77.3,93.3], st:[473.5,504.5,98.8,114.8], x:[72.3,103.1,206.4,270.7,327.4,377.2,438.6,495.1,559.6],
       y:[224.5,243.4,262.2,281.1,299.9,318.8,337.6,356.5,375.3,394.2,413.0,431.8,450.7,469.5,488.3,507.2,526.0,544.9,563.7,582.6,601.4,620.3,639.1,657.9,676.8,695.6,714.5,733.3,752.2]},
  p12:{inst:[198.7,353.5,74.1,90.0], instD:[464.4,547.0,74.1,90.0], maint:[89.2,353.2,137.0,152.9], cEnd:[464.4,529.2,137.0,152.9],
       rTap:[248.1,262.3,178.0,194.0], rWell:[306.7,320.9,178.1,194.1], rOth:[378.7,392.9,178.1,194.1], rOthT:[443.7,541.9,178.8,194.8],
       chl:[[248.1,262.3,257.8,273.8],[306.7,320.9,257.8,273.8]], anti:[[248.1,262.3,278.8,294.8],[306.7,320.9,278.8,294.8]], soft:[[248.1,262.3,299.8,315.8],[306.7,320.9,299.8,315.8]], carb:[[248.1,262.3,320.7,336.7],[306.7,320.9,320.7,336.7]],
       ro:{'Reverse osmosis':[275.3,289.6,362.7,378.7],'Deionization':[396.9,411.1,362.7,378.7],'Direct feed':[275.3,289.6,383.7,399.7],'Indirect feed':[396.9,411.1,383.7,399.7]},
       loops:[275.3,306.0,405.3,421.3], oRoom:[365.4,396.0,426.3,442.3], oMach:[365.4,396.0,447.3,463.3], rinse:[275.3,306.0,468.2,484.2], prep:[275.3,306.0,489.2,505.2], auto:[275.3,306.0,510.2,526.2],
       pipe:[[396.9,411.1,530.4,546.3],[464.4,478.6,530.4,546.3]], conc:[[396.9,411.1,551.4,567.4],[464.4,478.6,551.4,567.4]], reuse:[[261.9,276.1,593.3,609.3],[365.4,379.6,593.3,609.3]],
       agF:[190.2,204.5,614.3,630.3], agP:[306.7,320.9,614.3,630.3], agO:[438.3,452.6,614.3,630.3], agOT:[482.2,551.9,615.0,631.0], prepRO:[365.4,379.6,635.3,651.3], prepNa:[464.4,478.6,635.3,651.3],
       wwY:[198.7,212.9,656.2,672.1], wwT:[250.7,323.1,656.9,672.8], wwN:[365.4,379.6,656.2,672.1]},
  p13:{yHead:[[363.8,417.5,93.0,107.1],[426.8,480.5,93.0,107.1],[491.5,541.9,93.0,107.1]], yCol:[[358.4,419.9],[419.9,484.4],[484.4,549.1]], tCol:[296.6,358.4],
       rows:[[110.2,152.7],[152.7,174.1],[174.1,216.6],[216.6,259.0],[259.0,301.5],[301.5,343.8],[343.8,386.3],[386.3,407.8]], other:[94.1,290.1,282.0,297.9]}
};
/* fill a form table; cols: [{c:index of left x edge, k:key, t:'text'|'chk'|'date'}] */
function pTable(L,T,rows,cols,o){
  o=o||{}; const n=Math.min(rows.length,T.y.length-1);
  for(let i=0;i<n;i++){ const r=rows[i], y0=T.y[i], y1=T.y[i+1];
    for(const c of cols){ const x0=T.x[c.c], x1=T.x[c.c+1]; const v=typeof c.k==='function'? c.k(r,i) : r[c.k];
      if(c.t==='chk'){ if(on(v)) pTick(L,[(x0+x1)/2-0.8-6.4,0,y0+1.1,0]); }
      else pText(L,c.t==='date'?fmtDate(v):v,x0,x1,y0,y1,{mid:true,size:o.size||10,min:5.5,align:c.align}); } }
  return rows.slice(n);
}
/* continuation page for rows that do not fit the form */
function contPages(title,headers,widths,rows){
  const out=[]; const per=30; const X0=60, top=90, rh=20, hh=34;
  for(let s=0;s<rows.length;s+=per){
    const L=newLayer(), g=L.g; L.used=true;
    lfont(g,14,true); g.fillStyle='#000'; g.fillText(title+' (ต่อ)',X0,62);
    lfont(g,9); g.fillStyle='#555'; g.fillText('แนบท้ายรายงานการประเมินตนเอง · รายการที่ '+(s+1)+'–'+Math.min(rows.length,s+per),X0,76);
    const xs=[X0]; widths.forEach(w=>xs.push(xs[xs.length-1]+w));
    const chunk=rows.slice(s,s+per); const yEnd=top+hh+chunk.length*rh;
    g.strokeStyle='#000'; g.lineWidth=0.6;
    const hl=y=>{ g.beginPath(); g.moveTo(xs[0],y); g.lineTo(xs[xs.length-1],y); g.stroke(); };
    hl(top); for(let i=0;i<=chunk.length;i++) hl(top+hh+i*rh);
    for(const x of xs){ g.beginPath(); g.moveTo(x,top); g.lineTo(x,yEnd); g.stroke(); }
    headers.forEach((h,j)=>{ const cw=xs[j+1]-xs[j]-4; g.fillStyle='#000'; lfont(g,8.5,true);
      let lines=[h]; if(g.measureText(h).width>cw){ const ws=h.split(' '); if(ws.length>1){ let best=null; for(let k=1;k<ws.length;k++){ const a=ws.slice(0,k).join(' '), b2=ws.slice(k).join(' '); const m=Math.max(g.measureText(a).width,g.measureText(b2).width); if(!best||m<best.m) best={m,l:[a,b2]}; } lines=best.l; } }
      let fs=8.5; while(lines.some(t=>g.measureText(t).width>cw) && fs>5.5){ fs-=0.25; lfont(g,fs,true); }
      lines.forEach((t,li)=>{ const tw=g.measureText(t).width; g.fillText(t,xs[j]+2+Math.max(0,(cw-tw)/2),top+hh/2+(li-(lines.length-1)/2)*(fs+2)+fs*0.36); }); });
    chunk.forEach((r,i)=>r.forEach((v,j)=>{ const y0=top+hh+i*rh;
      if(v===true) pTickCell(L,xs[j],xs[j+1],y0,y0+rh); else if(v!==false) pText(L,v,xs[j],xs[j+1],y0,y0+rh,{mid:true,size:9.5,min:5.5,align:j===0?'center':undefined}); }));
    out.push(L);
  }
  return out;
}
function qiYearStats(y){
  const ns=DB.sessions.filter(s=>s.date.startsWith(y)).length; const recs=DB.qi.filter(r=>r.date.startsWith(y));
  return {ns, recs, cnt:n=>recs.filter(r=>r.items.includes(n)).length};
}
function fillForm(Ls,u){
  const [p1,p2,p3,p4,p5,p6,p7,p8,p9,p10,p11,p12,p13]=Ls; const extra=[];
  const hosp=u.hospName||'';
  // page 1
  pDots(p1,F.p1.unit,u.unitName,{size:16,bold:true}); pDots(p1,F.p1.hosp,hosp,{size:16,bold:true}); pDots(p1,F.p1.upd,thLongDate(u.updatedDate||todayYmd()),{size:13});
  // page 2
  const P=F.p2;
  const pre=(w,v)=> v? (String(v).trim().startsWith(w)? String(v).trim() : w+' '+String(v).trim()) : '';
  pDots(p2,P.unit,u.unitName,{size:12}); pDots(p2,P.loc,[pre('อาคาร',u.building),pre('ชั้น',u.floor),pre('ห้อง',u.room)].filter(Boolean).join('  '),{size:12});
  pDots(p2,P.phone,u.phone); pDots(p2,P.email,u.email);
  const ct=u.certTypes||[]; const cb={'หน่วยเปิดใหม่':'bNew','หน่วยย้ายสถานที่':'bMove','หน่วยเพิ่มศักยภาพ':'bCap','หน่วยเปลี่ยนผู้ดำเนินการ':'bOp','ต่ออายุการรับรอง 6 เดือน รอบ 2':'bR6','ต่ออายุการรับรอง 2 ปี':'bR2','ต่ออายุการรับรอง 4 ปี':'bR4'};
  ct.forEach(t=>{ if(cb[t]) pTick(p2,P[cb[t]]); });
  pDots(p2,P.certExp,fmtDate(u.certExpire),{size:10}); pDots(p2,P.start,fmtDate(u.startDate),{size:10});
  pDots(p2,P.head,u.headDoctor); pDots(p2,P.adv,u.advisorDoctor); pDots(p2,P.nurse,u.headNurse); pDots(p2,P.trt,u.trtCoordinator);
  pDots(p2,P.liaison,u.trtLiaison); pDots(p2,P.lPhone,u.liaisonPhone); pDots(p2,P.uEmail,u.unitEmail);
  if(u.opMode==='สถานพยาบาลเป็นผู้ดำเนินการเอง') pTick(p2,P.bSelf); if(u.opMode==='หน่วยงานภายนอกเป็นผู้ดำเนินการ') pTick(p2,P.bExt);
  pDots(p2,P.operator,u.operatorName);
  pDots(p2,P.hName,hosp); pDots(p2,P.hCode,u.hospCode); pDots(p2,P.addr,u.address);
  const af=u.affiliation, ao=u.affiliationOther;
  const moph=['กระทรวงสาธารณสุข','สำนักงานปลัดฯ','กรมการแพทย์','กรมอื่น'];
  if(moph.includes(af)) pTick(p2,P.aMoph);
  if(af==='สำนักงานปลัดฯ') pTick(p2,P.aOps); if(af==='กรมการแพทย์') pTick(p2,P.aDms); if(af==='กรมอื่น'){ pTick(p2,P.aDept); pDots(p2,P.aDeptT,ao); }
  if(af==='กระทรวงมหาดไทย') pTick(p2,P.aMoi); if(af==='กระทรวงกลาโหม') pTick(p2,P.aMod); if(af==='กระทรวงอื่น'){ pTick(p2,P.aMin); pDots(p2,P.aMinT,ao); }
  if(af==='กระทรวงการอุดมศึกษาฯ'){ pTick(p2,P.aMhe); pDots(p2,P.aMheT,ao); }
  if(af==='โรงพยาบาลเอกชน') pTick(p2,P.aPriv); if(af==='คลินิก') pTick(p2,P.aClin); if(af==='มูลนิธิ') pTick(p2,P.aFound); if(af==='อื่น ๆ'){ pTick(p2,P.aOth); pDots(p2,P.aOthT,ao); }
  if(u.hasIPD==='มี'){ pTick(p2,P.ipdY); pDots(p2,P.beds,nz(u.beds),{align:'center'}); pDots(p2,P.icu,nz(u.icuBeds),{align:'center'}); }
  if(u.hasIPD==='ไม่มี') pTick(p2,P.ipdN);
  pDots(p2,P.refer,u.referralHosp);
  // page 3 schedule + treatments + staff counts
  const S=F.p3, sch=u.schedule||{};
  DAYS7.forEach(([dk],i)=>{ const r=sch[dk]; if(!r) return; const n=+r.rounds||0; const y0=S.schedY[i], y1=S.schedY[i+1];
    pText(p3,String(n),S.schedX[0],S.schedX[1],y0,y1,{mid:true,align:'center',size:11});
    for(let k=1;k<=Math.min(3,n);k++){ const a=S.schedX[1+(k-1)*2], b=S.schedX[2+(k-1)*2], c2=S.schedX[3+(k-1)*2];
      pText(p3,r['r'+k+'o'],a,b,y0,y1,{mid:true,align:'center',size:10.5}); pText(p3,r['r'+k+'c'],b,c2,y0,y1,{mid:true,align:'center',size:10.5}); } });
  (u.treatments||[]).forEach(t=>{ const b=S.tBoxes[t]; if(b) pTick(p3,b); });
  if((u.treatments||[]).includes('อื่น ๆ')) pDots(p3,S.tOther,u.treatmentsOther);
  pDots(p3,S.nFt,nz(u.nFtDoctors),{align:'center'}); pDots(p3,S.nNeph,nz(u.nNephro),{align:'center'}); pDots(p3,S.nPed,nz(u.nPedNephro),{align:'center'}); pDots(p3,S.nCert,nz(u.nHdCert),{align:'center'});
  // doctors
  const dcols=[{c:1,k:'name'},{c:2,k:'license'},{c:3,k:'nephro',t:'chk'},{c:4,k:'pedNephro',t:'chk'},{c:5,k:'hdCert',t:'chk'},{c:6,k:'otherSpec',t:'chk'},{c:7,k:'otherDetail'}];
  const dHead=['#','ชื่อ-สกุล','เลขที่ใบประกอบ วิชาชีพ','อายุรแพทย์ โรคไต','กุมารแพทย์ โรคไต','ประกาศนียบัตร ไตเทียม','สาขา อื่น','ระบุสาขาอื่น'], dW=[24,120,76,54,54,62,34,72];
  const dRow=(r,i)=>[String(i),r.name||'',r.license||'',on(r.nephro),on(r.pedNephro),on(r.hdCert),on(r.otherSpec),r.otherDetail||''];
  let left=pTable(p4,F.doc4,u.ftDocs||[],dcols); if(left.length) extra.push(...contPages('แพทย์ที่ปฏิบัติหน้าที่ดูแลรักษาผู้ป่วยในหน่วยไตเทียม (full time)',dHead,dW,left.map((r,i)=>dRow(r,i+26))));
  left=pTable(p5,F.doc5,u.ptDocs||[],dcols); if(left.length) extra.push(...contPages('แพทย์ที่ปฏิบัติหน้าที่ดูแลรักษาผู้ป่วยในหน่วยไตเทียม (part time)',dHead,dW,left.map((r,i)=>dRow(r,i+26))));
  left=pTable(p6,F.con6,u.consultDocs||[],[{c:1,k:'name'},{c:2,k:'cid'},{c:3,k:'nephro',t:'chk'},{c:4,k:'pedNephro',t:'chk'}]);
  if(left.length) extra.push(...contPages('แพทย์ที่ปรึกษาของหน่วยไตเทียม',['#','ชื่อ-สกุล','เลขบัตรประจำตัว ประชาชน','อายุรแพทย์ โรคไต','กุมารแพทย์ โรคไต'],[24,170,120,80,80],left.map((r,i)=>[String(i+5),r.name||'',r.cid||'',on(r.nephro),on(r.pedNephro)])));
  // nurses
  const ncols=[{c:1,k:'name'},{c:2,k:'license'},{c:3,k:'specialist',t:'chk'},{c:4,k:'trained',t:'chk'},{c:5,k:'rn',t:'chk'}];
  const nHead=['#','ชื่อ-สกุล','เลขที่ใบประกอบ วิชาชีพ','ผู้เชี่ยวชาญ ไตเทียม','อบรม ไตเทียม','พยาบาล วิชาชีพ'], nW=[24,170,100,70,70,70];
  const nRow=(r,i)=>[String(i),r.name||'',r.license||'',on(r.specialist),on(r.trained),on(r.rn)];
  left=pTable(p7,F.nur7,u.ftNurses||[],ncols); if(left.length) extra.push(...contPages('พยาบาลที่ปฏิบัติหน้าที่ดูแลรักษาผู้ป่วยในหน่วยไตเทียม (full time)',nHead,nW,left.map((r,i)=>nRow(r,i+26))));
  left=pTable(p8,F.nur8,u.ptNurses||[],ncols); if(left.length) extra.push(...contPages('พยาบาลที่ปฏิบัติหน้าที่ดูแลรักษาผู้ป่วยในหน่วยไตเทียม (part time)',nHead,nW,left.map((r,i)=>nRow(r,i+26))));
  // aides + per round
  const aName=r=>[r.name,r.position&&'('+r.position+')'].filter(Boolean).join(' ');
  left=pTable(p9,F.aide9,u.ftAides||[],[{c:1,k:aName}]); if(left.length) extra.push(...contPages('ผู้ช่วยพยาบาล / ผู้ช่วยเหลือคนไข้ (full time)',['#','ชื่อ-สกุล','หมายเหตุ'],[30,260,180],left.map((r,i)=>[String(i+16),aName(r),r.note||''])));
  left=pTable(p9,F.aide9,u.ptAides||[],[{c:3,k:aName}]); if(left.length) extra.push(...contPages('ผู้ช่วยพยาบาล / ผู้ช่วยเหลือคนไข้ (part time)',['#','ชื่อ-สกุล','หมายเหตุ'],[30,260,180],left.map((r,i)=>[String(i+16),aName(r),r.note||''])));
  ['perSpec','perTrained','perRn','perAide','perClerk','esrdPerNurse','esrdPerAide'].forEach((k,i)=>pDots(p9,F.per9[i],nz(u[k]),{align:'center'}));
  // area
  const Q=F.p10; pDots(p10,Q.tW,nz(u.totalW),{align:'center'}); pDots(p10,Q.tL,nz(u.totalL),{align:'center'}); pDots(p10,Q.tA,nz(u.totalArea),{align:'center'});
  pDots(p10,Q.hW,nz(u.hdW),{align:'center'}); pDots(p10,Q.hL,nz(u.hdL),{align:'center'}); pDots(p10,Q.hA,nz(u.hdArea),{align:'center'}); pDots(p10,Q.outlets,nz(u.waterOutlets),{align:'center'});
  // machines
  const R=F.p11; pDots(p11,R.tot,nz(u.machinesTotal),{align:'center'}); pDots(p11,R.act,nz(u.machinesActive),{align:'center'}); pDots(p11,R.st,nz(u.stations),{align:'center'});
  const mcols=[{c:1,k:'maker'},{c:2,k:'model'},{c:3,k:'code'},{c:4,k:'year',align:'center'},{c:5,k:r=>r.endotoxin==='มี',t:'chk'},{c:6,k:r=>r.contract==='มี'?(fmtDate(r.contractEnd)||'มี'):'',align:'center'},{c:7,k:r=>r.contract==='ไม่มี',t:'chk'}];
  left=pTable(p11,{x:R.x,y:R.y},u.machines||[],mcols,{size:9.5});
  if(left.length) extra.push(...contPages('รายละเอียดของเครื่องไตเทียม',['ลำดับ','บริษัท ผู้ผลิต','รุ่น','รหัส เครื่อง','ปีที่ ซื้อ/เช่า','Endotoxin filter','สิ้นสุด สัญญา','ไม่มี สัญญา'],[34,96,62,56,50,58,60,52],
     left.map((r,i)=>[String(i+29),r.maker||'',r.model||'',r.code||'',r.year||'',r.endotoxin==='มี',r.contract==='มี'?(fmtDate(r.contractEnd)||'มี'):'',r.contract==='ไม่มี'])));
  // water
  const W=F.p12; pDots(p12,W.inst,u.wInstaller); pDots(p12,W.instD,fmtDate(u.wInstallDate),{size:10}); pDots(p12,W.maint,u.wMaintainer); pDots(p12,W.cEnd,fmtDate(u.wContractEnd),{size:10});
  if(u.rawWater==='น้ำประปา') pTick(p12,W.rTap); if(u.rawWater==='น้ำบาดาล') pTick(p12,W.rWell); if(u.rawWater==='อื่น ๆ'){ pTick(p12,W.rOth); pDots(p12,W.rOthT,u.rawWaterOther); }
  const yn=(v,pair)=>{ if(v==='มี') pTick(p12,pair[0]); if(v==='ไม่มี') pTick(p12,pair[1]); };
  yn(u.ptChlor,W.chl); yn(u.ptAnti,W.anti); yn(u.ptSoft,W.soft); yn(u.ptCarbon,W.carb);
  (u.roType||[]).forEach(t=>{ if(W.ro[t]) pTick(p12,W.ro[t]); });
  pDots(p12,W.loops,nz(u.roLoops),{align:'center'}); pDots(p12,W.oRoom,nz(u.roOutletsRoom),{align:'center'}); pDots(p12,W.oMach,nz(u.roOutletsMachine),{align:'center'});
  pDots(p12,W.rinse,nz(u.roRinseSinks),{align:'center'}); pDots(p12,W.prep,nz(u.roPrepSinks),{align:'center'}); pDots(p12,W.auto,nz(u.roAutoRepro),{align:'center'});
  yn(u.roPipeOut,W.pipe); yn(u.roConcentrate,W.conc); yn(u.reuse,W.reuse);
  if(u.reuseAgent==='formalin') pTick(p12,W.agF); if(u.reuseAgent==='peracetic acid') pTick(p12,W.agP); if(u.reuseAgent==='อื่น ๆ'){ pTick(p12,W.agO); pDots(p12,W.agOT,u.reuseAgentOther); }
  if(u.dialysatePrep==='RO water') pTick(p12,W.prepRO); if(u.dialysatePrep==='0.9% NaCl') pTick(p12,W.prepNa);
  if(u.wastewater==='มี'){ pTick(p12,W.wwY); pDots(p12,W.wwT,u.wastewaterDetail); } if(u.wastewater==='ไม่มี') pTick(p12,W.wwN);
  // page 13: quality indicators, last 3 years
  const T=F.p13, cy=new Date().getFullYear(); const years=[cy-2,cy-1,cy].map(String);
  years.forEach((y,j)=>{ pDots(p13,T.yHead[j],String(+y+543),{align:'center',size:10,bold:true});
    const st=qiYearStats(y); if(!st.ns && !st.recs.length) return;
    [1,2,3,4,5,6,7,8].forEach((n,i)=>{ const c=st.cnt(n); const [y0,y1]=T.rows[i]; const [x0,x1]=T.yCol[j];
      const txt = (n===6||n===7)? c+' ราย' : (st.ns? c+' ('+(c/st.ns*100).toFixed(2)+'%)' : String(c));
      pText(p13,txt,x0,x1,y0,y1,{mid:true,align:'center',size:9.5,min:6}); }); });
  const others=[...new Set(DB.qi.filter(r=>r.items.includes(5)&&r.otherDetail&&years.some(y=>r.date.startsWith(y))).map(r=>r.otherDetail))];
  if(others.length) pDots(p13,T.other,others.join(', '),{size:9.5});
  return extra;
}
async function canvasBytes(c){ const b=await new Promise(r=>c.toBlob(r,'image/png')); return new Uint8Array(await b.arrayBuffer()); }
async function saveBytes(bytes,fname,mime){
  let dl=null; try{ dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; }catch(e){ dl=null; }
  if(dl){ try{ await dl.save({filename:fname,data:new Blob([bytes],{type:mime})}); toast('บันทึกไฟล์ '+fname+' แล้ว'); return true; }
    catch(e){ toast(e&&e.code==='declined'?'ยกเลิกการบันทึกไฟล์':'บันทึกไฟล์ไม่สำเร็จ ('+(e&&e.code||'error')+')'); return false; } }
  try{ const url=URL.createObjectURL(new Blob([bytes],{type:mime})); const a=document.createElement('a'); a.href=url; a.download=fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),4000); toast('ดาวน์โหลด '+fname+' แล้ว'); return true; }
  catch(e){ toast('ดาวน์โหลดไม่ได้ในหน้านี้'); return false; }
}
async function buildUnitPdf(){
  await ensurePdfReady();
  const doc=await PDFLib.PDFDocument.load(Uint8Array.from(atob(FORM_PDF_B64),c=>c.charCodeAt(0)));
  const pages=doc.getPages(); const Ls=pages.map(()=>newLayer());
  const extra=fillForm(Ls, DB.unit||{});
  for(let i=0;i<pages.length;i++) if(Ls[i].used){ const img=await doc.embedPng(await canvasBytes(Ls[i].c)); pages[i].drawImage(img,{x:0,y:0,width:PDF_W,height:PDF_H}); }
  for(const L of extra){ const pg=doc.addPage([PDF_W,PDF_H]); const img=await doc.embedPng(await canvasBytes(L.c)); pg.drawImage(img,{x:0,y:0,width:PDF_W,height:PDF_H}); }
  doc.setTitle('รายงานการประเมินตนเอง '+((DB.unit||{}).unitName||'')); doc.setCreator('ระบบบันทึกฟอกเลือด');
  return {bytes:await doc.save(), extra:extra.length};
}
async function exportUnitPdf(){
  if(unitUi.dirty && !(await confirmBox('ยังไม่ได้บันทึก','<p>มีการแก้ไขข้อมูลหน่วยที่ยังไม่บันทึก PDF จะใช้ข้อมูลที่บันทึกไว้ล่าสุด</p>','สร้าง PDF ต่อ'))) return;
  const b=$('unitExport'); b.disabled=true; const old=b.textContent; b.textContent='กำลังสร้าง PDF…';
  try{
    const {bytes,extra}=await buildUnitPdf();
    const nm=((DB.unit||{}).unitName||'หน่วยไตเทียม').replace(/[\\/:*?"<>|]/g,'').slice(0,60);
    await saveBytes(bytes,'รายงานการประเมินตนเอง_2568_'+nm+'.pdf','application/pdf');
    if(extra) toast('เพิ่มหน้าแนบท้าย '+extra+' หน้า สำหรับรายการที่เกินจำนวนแถวในแบบฟอร์ม');
  }catch(e){ console.error(e); toast('สร้าง PDF ไม่สำเร็จ: '+(e&&e.message||e)); }
  finally{ b.disabled=false; b.textContent=old; }
}
