/* storage.js — Database in the browser (IndexedDB, falls back to localStorage) and auto-save */
/* ---------- storage ---------- */
const IDB_NAME='hd-clinic-v1', IDB_STORE='kv';
let DB=null, idb=null, storageMode='idb';
function emptyDB(){ return {app:'HD-CLINIC', version:1, patients:{}, drugs:[], sessions:[], stmLog:[], qi:[], unit:{}, doctors:[], pay:payDefaults(), meta:{createdAt:nowIso(), backupAt:null, changedAt:null}}; }
function normalizeDB(){
  DB.qi=DB.qi||[]; DB.unit=DB.unit||{}; normalizePay(); normalizeAuth();
  DB.patients=DB.patients||{}; DB.sessions=DB.sessions||[]; migrateDoctors(); try{ const n=repairNames(); const r=repairFromSessions(); if(n||r.scheme||r.drug||r.doc){ REPAIR_INFO={n,...r}; setTimeout(()=>persist(),0); } }catch(e){ console.error(e); }
  DB.patients=DB.patients||{}; DB.drugs=DB.drugs||[]; DB.sessions=DB.sessions||[]; DB.stmLog=DB.stmLog||[]; DB.meta=DB.meta||{};
}
function idbOpen(){ return new Promise((res,rej)=>{ const r=indexedDB.open(IDB_NAME,1); r.onupgradeneeded=()=>r.result.createObjectStore(IDB_STORE); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
async function loadDB(){
  try{
    idb=await idbOpen();
    const v=await new Promise((res,rej)=>{ const q=idb.transaction(IDB_STORE).objectStore(IDB_STORE).get('db'); q.onsuccess=()=>res(q.result); q.onerror=()=>rej(q.error); });
    DB=v||emptyDB(); storageMode='idb';
  }catch(e){
    try{ const s=localStorage.getItem('hd-clinic-db'); DB=s?JSON.parse(s):emptyDB(); storageMode='local'; }
    catch(e2){ DB=emptyDB(); storageMode='memory'; }
  }
  normalizeDB();
  try{ if(navigator.storage && navigator.storage.persist) navigator.storage.persist(); }catch(e){}
}
let saveTimer=null;
function persist(){ DB.meta.changedAt=nowIso(); clearTimeout(saveTimer); saveTimer=setTimeout(flush,120); renderNag(); }
async function flush(){
  saveTimer=null;
  try{
    if(storageMode==='idb') await new Promise((res,rej)=>{ const t=idb.transaction(IDB_STORE,'readwrite'); t.objectStore(IDB_STORE).put(DB,'db'); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error); });
    else if(storageMode==='local') localStorage.setItem('hd-clinic-db', JSON.stringify(DB));
  }catch(e){ toast('บันทึกลงเครื่องไม่สำเร็จ ('+(e&&e.message||e)+') กรุณาดาวน์โหลด Backup ทันที'); }
}
/* Save right away when the tab is hidden or closed, so the last edit (still waiting in the 120 ms save timer) is not lost. */
function flushPendingSave(){ if(saveTimer){ clearTimeout(saveTimer); saveTimer=null; flush(); } }
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='hidden') flushPendingSave(); });
window.addEventListener('pagehide',flushPendingSave);
