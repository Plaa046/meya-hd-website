/* helpers.js — App-wide constants and small UI/format helpers */
/* ============ APP ============ */
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const SCHEMES=['SOCD','COCD','CASH','UC','OTHER'];
const SCHEME_FULL={SOCD:'ประกันสังคม',COCD:'ข้าราชการ (กรมบัญชีกลาง)',CASH:'เงินสด',UC:'สปสช. (บัตรทอง)',OTHER:'อื่นๆ'};
const ROUNDS=[1,2,3,4], MAXSEAT=16, PAGE=100;
const nowIso=()=>new Date().toISOString();
const todayYmd=()=>{ const d=new Date(); return ymd(d.getFullYear(),d.getMonth()+1,d.getDate()); };
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const TH_DAYS=['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'];
function addDays(k,n){ const [y,m,d]=k.split('-').map(Number); const t=new Date(Date.UTC(y,m-1,d+n)); return ymd(t.getUTCFullYear(),t.getUTCMonth()+1,t.getUTCDate()); }
function weekday(k){ const [y,m,d]=k.split('-').map(Number); return new Date(Date.UTC(y,m-1,d)).getUTCDay(); }
function fmtDT(iso){ if(!iso) return '-'; const d=new Date(iso); return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+(d.getFullYear()+543)+' '+pad(d.getHours())+':'+pad(d.getMinutes()); }
function toast(msg){ const t=$('toast'); t.textContent=msg; t.hidden=false; clearTimeout(toast._t); toast._t=setTimeout(()=>t.hidden=true,3500); }
function schemePill(sc,label){ const c={SOCD:'socd',COCD:'cocd',UC:'uc',OTHER:'other'}[sc]||'cash'; return '<span class="pill '+c+'">'+esc(label||SCHEME_LABEL[sc]||'-')+'</span>'; }
function schemeText(sc,other){ return sc==='OTHER' && other ? 'อื่นๆ: '+other : (SCHEME_LABEL[sc]||'-'); }
function parseDobInput(s){
  s=String(s||'').trim(); if(!s) return '';
  let m=/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/.exec(s); if(m){ const y=beYear(m[3].length===2? '25'+m[3] : m[3]); const mo=+m[2], d=+m[1]; if(!isRealDate(y,mo,d)) return null; return ymd(y,mo,d); }
  m=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s); if(m){ const y=beYear(m[1]); return isRealDate(y,+m[2],+m[3])? ymd(y,+m[2],+m[3]) : null; }
  return null;
}
function ageOf(dob){ if(!dob) return ''; const [y,m,d]=dob.split('-').map(Number); const n=new Date(); let a=n.getFullYear()-y; if(n.getMonth()+1<m || (n.getMonth()+1===m && n.getDate()<d)) a--; return a>=0&&a<130? a : ''; }
function cidValid(c){ if(!/^\d{13}$/.test(c)) return false; let s=0; for(let i=0;i<12;i++) s+=(+c[i])*(13-i); return ((11-(s%11))%10)===+c[12]; }
function fmtCid(c){ const d=String(c||'').replace(/\D/g,''); return d.length===13? d[0]+'-'+d.slice(1,5)+'-'+d.slice(5,10)+'-'+d.slice(10,12)+'-'+d[12] : d; }
