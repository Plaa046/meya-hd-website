/* date-field.js — Thai dd/mm/yyyy (B.E.) date input fields */
/* =================================================================== */
/* ======================= DATE FIELD (dd/mm/yyyy) =================== */
/* forms: some embedded viewers block form submit events, so submit buttons and Enter are wired directly (works the same in a normal browser) */
function wireForm(form, handler){
  if(!form || form._wired) return; form._wired=true;
  let busy=false;
  const fire=async ()=>{ if(busy) return; busy=true; try{ await handler({preventDefault(){}, target:form, currentTarget:form}); } finally{ busy=false; } };
  form.querySelectorAll('button[type="submit"]').forEach(b=>{ b.type='button'; b.dataset.submit='1'; b.addEventListener('click',fire); });
  form.addEventListener('keydown',e=>{ if(e.key==='Enter' && e.target.matches('input:not([type=checkbox]):not([type=radio])') && !e.target.closest('.datef') && !e.isComposing){ e.preventDefault(); fire(); } });
  form.addEventListener('submit',e=>{ e.preventDefault(); fire(); });
}
function dateFieldHtml(id, val, label){
  return '<span class="datef"><input class="sel mono dtext" id="'+id+'" value="'+(val?fmtDate(val):'')+'" placeholder="วว/ดด/ปปปป" inputmode="numeric" autocomplete="off" aria-label="'+esc(label||'วันที่')+' (วว/ดด/ปปปป พ.ศ.)">'+
    '<button type="button" class="btn calbtn" data-cal="'+id+'" aria-label="เปิดปฏิทิน" title="เปิดปฏิทิน"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 8.5h14M7 3v3M13 3v3" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg></button>'+
    '<input type="date" class="dnative" data-for="'+id+'" tabindex="-1" aria-hidden="true" value="'+(val||'')+'"></span>';
}
/* read a text date field -> ymd | '' | null(invalid) */
function normTime(v){ v=String(v||'').trim(); if(!v) return ''; let m=/^(\d{1,2})[:.](\d{2})$/.exec(v)||/^(\d{1,2})(\d{2})$/.exec(v); if(!m){ m=/^(\d{1,2})$/.exec(v); if(m) m=[m[0],m[1],'00']; } if(!m) return null; const h=+m[1], mi=+m[2]; if(h>23||mi>59) return null; return pad(h)+':'+pad(mi); }
function readDate(id){ const el=document.getElementById(id); if(!el) return ''; return parseDobInput(el.value); }
function setDate(id, k){ const el=document.getElementById(id); if(!el) return; el.value=k?fmtDate(k):''; const n=el.parentNode.querySelector('.dnative'); if(n) n.value=k||''; }
function wireDateFields(root, onChange){
  root.querySelectorAll('.datef').forEach(w=>{
    const t=w.querySelector('.dtext'), n=w.querySelector('.dnative'), b=w.querySelector('.calbtn');
    if(!t||t._wired) return; t._wired=true;
    const commit=()=>{ const v=parseDobInput(t.value); t.classList.toggle('bad', v===null); if(v){ t.value=fmtDate(v); n.value=v; } if(onChange) onChange(t.id, v); };
    t.addEventListener('change',commit);
    t.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); commit(); } });
    n.addEventListener('change',()=>{ if(n.value){ t.value=fmtDate(n.value); t.classList.remove('bad'); if(onChange) onChange(t.id, n.value); } });
    b.addEventListener('click',()=>{ try{ if(n.showPicker){ n.showPicker(); return; } }catch(e){} n.style.pointerEvents='auto'; n.focus(); n.click(); });
  });
}
