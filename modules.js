/* Salat PWA v3.5 — Coran / Hadiths / Invocations / Plus (web, iPhone) */
(function(){
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const toastM=m=>{ if(window.toast) toast(m); };
const arNum=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
async function fetchJSON(url){ const r=await fetch(url); if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); }

/* ---------- Onglets ---------- */
const VIEWS=['priere','coran','hadiths','invocations','plus'];
let curView='priere';
function showView(v){
  curView=v;
  VIEWS.forEach(x=>{ const el=$('#view-'+x); if(el) el.classList.toggle('hidden',x!==v); });
  $$('.tabbar button').forEach(b=>b.classList.toggle('on',b.dataset.view===v));
  window.scrollTo(0,0);
  try{
    if(v==='coran') initQuran();
    if(v==='hadiths') initHadiths();
    if(v==='invocations') initHisn();
    if(v==='plus'){ initPlus(); if(window.__zakatRefresh) window.__zakatRefresh(false); }
  }catch(e){ console.warn(e); }
}
$$('.tabbar button').forEach(b=>b.onclick=()=>showView(b.dataset.view));
window.__showView=showView;

/* ---------- Coran ---------- */
const RECITERS=[
 {id:'ar.alafasy',name:'Mishary Alafasy',br:128},
 {id:'ar.abdurrahmaansudais',name:'Abdurrahmaan As-Sudais',br:64},
 {id:'ar.husary',name:'Mahmoud Khalil Al-Husary',br:128},
 {id:'ar.minshawi',name:'Mohamed Siddiq El-Minshawi',br:128},
 {id:'ar.abdulbasitmurattal',name:'Abdul Basit (Murattal)',br:64},
 {id:'ar.mahermuaiqly',name:'Maher Al Muaiqly',br:128},
 {id:'ar.ahmedajamy',name:'Ahmed ibn Ali al-Ajamy',br:128},
 {id:'ar.hanirifai',name:'Hani ar-Rifai',br:192},
];
const BISMALA='بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
let Q=null,qLoading=null,curSurah=1,mushafPage=1,readerMode=store.get('salat.quran.mode','mushaf');
const audio=new Audio(); audio.preload='auto';
let playingG=0,playing=false;
function reciter(){ const id=store.get('salat.reciter','ar.alafasy'); return RECITERS.find(r=>r.id===id)||RECITERS[0]; }
async function loadQuran(){
  if(Q) return Q;
  if(!qLoading) qLoading=fetchJSON('./data/quran.json').then(d=>{
    Q=d; Q.starts=[]; let acc=0;
    d.surahs.forEach(s=>{ Q.starts.push(acc); acc+=s[5]; });
    Q.total=acc; return Q;
  }).catch(e=>{ qLoading=null; throw e; });
  return qLoading;
}
function surahOf(g){ let n=1; for(let i=0;i<114;i++){ if(g>Q.starts[i]) n=i+1; } return n; }
function pageRange(p){ let a=Q.page.indexOf(p)+1; if(a<1)a=1; let b=a; while(b<6236&&Q.page[b]===p)b++; return [a,b]; }
async function initQuran(){
  const list=$('#surahList'); if(!list||list.dataset.done) { updateResume(); return; }
  list.innerHTML='<p class="hint">Chargement du Coran…</p>';
  try{ await loadQuran(); }catch(e){ list.innerHTML='<p class="hint">Impossible de charger le Coran (connexion requise la première fois). <button class="btn small" onclick="location.reload()">Réessayer</button></p>'; return; }
  list.dataset.done='1';
  const sel=$('#reciterSel');
  sel.innerHTML=RECITERS.map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join('');
  sel.value=reciter().id;
  sel.onchange=()=>{ store.set('salat.reciter',sel.value); toastM('Récitateur : '+reciter().name); };
  $('#surahSearch').oninput=e=>renderSurahList(e.target.value);
  renderSurahList(''); updateResume();
}
function updateResume(){
  const el=$('#quranResume'); if(!el) return;
  const bm=store.get('salat.quran.bookmark',null);
  el.innerHTML=bm?`<button class="btn small" id="resumeBtn">🔖 Reprendre page ${bm.page} — ${esc(bm.name||'')}</button>`:'';
  const b=$('#resumeBtn'); if(b) b.onclick=async()=>{ await loadQuran(); openReader(bm.surah||1,bm.page); };
}
function renderSurahList(q){
  q=(q||'').trim().toLowerCase();
  $('#surahList').innerHTML=Q.surahs.filter(s=>!q||s[2].toLowerCase().includes(q)||String(s[0])===q||s[1].includes(q)).map(s=>`
   <button class="srow" data-surah="${s[0]}"><span class="snum">${s[0]}</span>
   <span class="smain"><span class="sname">${esc(s[2])}</span><span class="smeta">${s[5]} versets · ${s[4]==='Meccan'?'Mecquoise':'Médinoise'} · page ${Q.page[Q.starts[s[0]-1]]}</span></span>
   <span class="sar" dir="rtl" lang="ar">${esc(s[1].replace('سُورَةُ ',''))}</span></button>`).join('')||'<p class="hint">Aucune sourate trouvée.</p>';
  $$('#surahList .srow').forEach(r=>r.onclick=()=>openReader(+r.dataset.surah));
}
function openReader(n,page){
  curSurah=n;
  $('#quranHome').classList.add('hidden'); $('#quranReader').classList.remove('hidden');
  const s=Q.surahs[n-1];
  $('#readerTitle').textContent=n+'. '+s[2];
  mushafPage=page||Q.page[Q.starts[n-1]];
  applyMode(); window.scrollTo(0,0);
}
function closeReader(){ $('#quranReader').classList.add('hidden'); $('#quranHome').classList.remove('hidden'); updateResume(); window.scrollTo(0,0); }
function applyMode(){
  $('#modeMushafBtn').classList.toggle('on',readerMode==='mushaf');
  $('#modeVersesBtn').classList.toggle('on',readerMode==='verses');
  $('#mushafBox').classList.toggle('hidden',readerMode!=='mushaf');
  $('#versesBox').classList.toggle('hidden',readerMode!=='verses');
  if(readerMode==='mushaf') renderMushaf(mushafPage,playingG);
  else renderVerses(curSurah);
}
function setMode(m){ readerMode=m; store.set('salat.quran.mode',m); applyMode(); }
function verseInSurah(g){ return g-Q.starts[surahOf(g)-1]; }
function renderMushaf(p,highlightG){
  mushafPage=Math.min(604,Math.max(1,p));
  const [a,b]=pageRange(mushafPage);
  const firstSurah=surahOf(a), juz=Q.juz[a-1];
  let html=`<div class="mushaf-frame"><div class="mushaf-band"></div>
    <div class="mushaf-head"><span class="mushaf-cart" dir="rtl" lang="ar">${esc(Q.surahs[firstSurah-1][1])}</span>
    <span class="mushaf-cart" dir="rtl" lang="ar">الجزء ${arNum(juz)}</span></div><div class="mushaf-text" dir="rtl" lang="ar">`;
  let prevSurah=0;
  for(let g=a;g<=b;g++){
    const sn=surahOf(g), v=verseInSurah(g);
    if(sn!==prevSurah&&v===1){
      html+=`<span class="mushaf-surah-title" dir="rtl" lang="ar">✦ ${esc(Q.surahs[sn-1][1])} ✦</span>`;
      if(sn!==1&&sn!==9) html+=`<span class="mushaf-bismala" dir="rtl" lang="ar">${BISMALA}</span>`;
    }
    prevSurah=sn;
    const txt=Q.ar[g-1];
    if(sn===1){
      // Règle de Dou : basmala SANS numéro, puis ١ الحمد لله ... ٦ صراط الذين أنعمت عليهم ٧ غير المغضوب عليهم ولا الضالين
      if(v===1){
        html+=`<span class="mv${g===highlightG?' playing':''}" data-g="${g}">${esc(txt)}</span> `;
      }else if(v===7){
        const parts=txt.split(' غَيْرِ');
        html+=`<span class="mv${g===highlightG?' playing':''}" data-g="${g}">${esc(parts[0])} <span class="medal">${arNum(6)}</span></span> `;
        html+=`<span class="mv${g===highlightG?' playing':''}" data-g="${g}">${esc('غَيْرِ'+(parts[1]||''))} <span class="medal">${arNum(7)}</span></span> `;
      }else{
        html+=`<span class="mv${g===highlightG?' playing':''}" data-g="${g}">${esc(txt)} <span class="medal">${arNum(v-1)}</span></span> `;
      }
    }else{
      html+=`<span class="mv${g===highlightG?' playing':''}" data-g="${g}">${esc(txt)} <span class="medal">${arNum(v)}</span></span> `;
    }
  }
  html+=`</div><div class="mushaf-band"></div><div class="mushaf-pagenum">${arNum(mushafPage)}</div></div>`;
  $('#mushafPage').innerHTML=html;
  $('#mushafPageLabel').textContent='Page '+mushafPage+' / 604';
  $$('#mushafPage .mv').forEach(el=>el.onclick=()=>playAyah(+el.dataset.g));
}
function renderVerses(n){
  const s=Q.surahs[n-1], start=Q.starts[n-1];
  let html='';
  if(n!==1&&n!==9) html+=`<p class="bismala" dir="rtl" lang="ar">${BISMALA}</p>`;
  const row=(g,num,ar,fr)=>`<div class="verse${g===playingG?' playing':''}" data-g="${g}">
      <div class="verse-head"><span class="vnum">${num}</span><button class="vplay" data-g="${g}" aria-label="Écouter">▶</button></div>
      <p class="var" dir="rtl" lang="ar">${esc(ar)}${num.startsWith('1:')?' <span class="medal">'+arNum(+num.slice(2))+'</span>':''}</p>
      <p class="vfr">${esc(fr)}</p></div>`;
  if(n===1){
    // Basmala sans numéro, puis versets 1 à 7 selon la numérotation demandée par Dou
    html+=row(1,'Basmala',Q.ar[0],Q.fr[0]);
    for(let v=2;v<=6;v++) html+=row(v,'1:'+(v-1),Q.ar[v-1],Q.fr[v-1]);
    const arParts=Q.ar[6].split(' غَيْرِ');
    const frParts=Q.fr[6].split(', non pas');
    html+=row(7,'1:6',arParts[0],frParts[0]+',');
    html+=row(7,'1:7','غَيْرِ'+(arParts[1]||''),'Non pas'+(frParts[1]||''));
  }else{
    for(let v=1;v<=s[5];v++){
      const g=start+v;
      html+=`<div class="verse${g===playingG?' playing':''}" data-g="${g}">
        <div class="verse-head"><span class="vnum">${n}:${v}</span><button class="vplay" data-g="${g}" aria-label="Écouter">▶</button></div>
        <p class="var" dir="rtl" lang="ar">${esc(Q.ar[g-1])} <span class="medal">${arNum(v)}</span></p>
        <p class="vfr">${esc(Q.fr[g-1])}</p></div>`;
    }
  }
  $('#versesList').innerHTML=html;
  $$('#versesList .vplay').forEach(b=>b.onclick=()=>playAyah(+b.dataset.g));
}
function highlight(g){
  $$('.mv.playing,.verse.playing').forEach(e=>e.classList.remove('playing'));
  $$(`[data-g="${g}"]`).forEach(el=>el.classList.add('playing'));
}
function playAyah(g){
  if(!Q) return;
  playingG=g; curSurah=surahOf(g);
  const r=reciter();
  audio.src=`https://cdn.islamic.network/quran/audio/${r.br}/${r.id}/${g}.mp3`;
  audio.play().then(()=>{ playing=true; updatePlayer(); }).catch(()=>toastM('Lecture impossible (connexion ?)'));
  if(readerMode==='mushaf'){
    const p=Q.page[g-1];
    if(p!==mushafPage) renderMushaf(p,g); else highlight(g);
  } else {
    if($('#quranReader').classList.contains('hidden')) openReader(curSurah);
    else if(!document.querySelector(`#versesList [data-g="${g}"]`)) renderVerses(curSurah);
    highlight(g);
    const el=document.querySelector(`#versesList [data-g="${g}"]`);
    if(el) el.scrollIntoView({block:'center',behavior:'smooth'});
  }
  updatePlayer();
}
function updatePlayer(){
  const bar=$('#playerBar'); if(!bar) return;
  bar.classList.toggle('hidden',!playingG);
  if(playingG&&Q){
    const sn=surahOf(playingG), v=verseInSurah(playingG);
    const lbl=sn===1?(v===1?'Basmala':v===7?'versets 6-7':'verset '+(v-1)):'verset '+v;
    $('#playerLabel').textContent=Q.surahs[sn-1][2]+' · '+lbl+' — '+reciter().name;
  }
  $('#playerToggle').textContent=playing?'⏸':'▶';
}
audio.addEventListener('ended',()=>{
  if(!playingG) return;
  if(playingG>=6236){ playing=false; playingG=0; updatePlayer(); toastM('Fin du Coran. تقبل الله'); return; }
  playAyah(playingG+1); // enchaînement continu, page tournée automatiquement
});
audio.addEventListener('pause',()=>{ playing=false; updatePlayer(); });
audio.addEventListener('play',()=>{ playing=true; updatePlayer(); });
$('#playerToggle').onclick=()=>{ if(audio.paused) audio.play().catch(()=>{}); else audio.pause(); };
$('#playerNext').onclick=()=>{ if(playingG&&playingG<6236) playAyah(playingG+1); };
$('#playerPrev').onclick=()=>{ if(playingG>1) playAyah(playingG-1); };
$('#playerClose').onclick=()=>{ audio.pause(); playingG=0; playing=false; updatePlayer(); highlight(0); };
$('#readerBack').onclick=closeReader;
$('#modeMushafBtn').onclick=()=>setMode('mushaf');
$('#modeVersesBtn').onclick=()=>setMode('verses');
$('#mushafNextBtn').onclick=()=>renderMushaf(mushafPage+1,playingG);
$('#mushafPrevBtn').onclick=()=>renderMushaf(mushafPage-1,playingG);
$('#mushafGoBtn').onclick=()=>{ const p=parseInt($('#mushafGoInput').value,10); if(p>=1&&p<=604) renderMushaf(p,playingG); else toastM('Page entre 1 et 604'); };
$('#mushafBookmarkBtn').onclick=()=>{ const [a]=pageRange(mushafPage); const sn=surahOf(a);
  store.set('salat.quran.bookmark',{page:mushafPage,surah:sn,name:Q.surahs[sn-1][2]}); toastM('🔖 Page '+mushafPage+' marquée'); };
$('#readerPlayBtn').onclick=()=>playAyah(Q.starts[curSurah-1]+1);
let touchX=null;
$('#mushafBox').addEventListener('touchstart',e=>{ touchX=e.touches[0].clientX; },{passive:true});
$('#mushafBox').addEventListener('touchend',e=>{
  if(touchX===null) return; const dx=e.changedTouches[0].clientX-touchX; touchX=null;
  if(dx>60) renderMushaf(mushafPage+1,playingG);       // glisser à droite = page suivante (livre arabe)
  else if(dx<-60) renderMushaf(mushafPage-1,playingG);
},{passive:true});

/* ---------- Hadiths ---------- */
const COLLECTIONS=[
 {id:'fra-nawawi',ar:'ara-nawawi',name:'Les 40 Hadiths An-Nawawi',desc:'Les hadiths fondamentaux de l’islam',embedded:true},
 {id:'fra-qudsi',ar:'ara-qudsi',name:'40 Hadiths Qudsi',desc:'Paroles d’Allah rapportées par le Prophète ﷺ',embedded:true},
 {id:'fra-bukhari',ar:'ara-bukhari',name:'Sahih Al-Bukhari',desc:'Le recueil le plus authentique',size:'≈ 5 Mo'},
 {id:'fra-muslim',ar:'ara-muslim',name:'Sahih Muslim',desc:'Deuxième recueil le plus authentique',size:'≈ 4 Mo'},
 {id:'fra-abudawud',ar:'ara-abudawud',name:'Sunan Abu Dawud',desc:'Recueil de l’imam Abu Dawud',size:'≈ 4 Mo'},
 {id:'fra-nasai',ar:'ara-nasai',name:'Sunan An-Nasa’i',desc:'Recueil de l’imam An-Nasa’i',size:'≈ 3,5 Mo'},
 {id:'fra-ibnmajah',ar:'ara-ibnmajah',name:'Sunan Ibn Majah',desc:'Recueil de l’imam Ibn Majah',size:'≈ 2,7 Mo'},
 {id:'fra-malik',ar:'ara-malik',name:'Muwatta de l’imam Malik',desc:'Le plus ancien recueil de hadiths',size:'≈ 1,4 Mo'},
];
let hCache={},curCol=null,curH=null,curHAr=null,hMode=store.get('salat.hadith.mode','both'),hShown=50;
function idb(key,val){ return new Promise(res=>{
  try{ const rq=indexedDB.open('salat-data',1);
    rq.onupgradeneeded=()=>rq.result.createObjectStore('kv');
    rq.onsuccess=()=>{ const st=rq.result.transaction('kv',val===undefined?'readonly':'readwrite').objectStore('kv');
      const op=val===undefined?st.get(key):st.put(val,key);
      op.onsuccess=()=>res(val===undefined?(op.result||null):true); op.onerror=()=>res(null); };
    rq.onerror=()=>res(null);
  }catch(e){ res(null); }
});}
async function loadEdition(ed,embedded){
  if(hCache[ed]) return hCache[ed];
  if(embedded){ const d=await fetchJSON('./data/'+ed+'.json'); hCache[ed]=d; return d; }
  const cached=await idb('hadith:'+ed); if(cached){ hCache[ed]=cached; return cached; }
  const d=await fetchJSON(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${ed}.min.json`);
  hCache[ed]=d; idb('hadith:'+ed,d); return d;
}
function initHadiths(){
  const el=$('#collectionList'); if(!el||el.dataset.done) return; el.dataset.done='1';
  el.innerHTML=COLLECTIONS.map(c=>`<button class="srow" data-col="${c.id}"><span class="snum">📜</span>
    <span class="smain"><span class="sname">${esc(c.name)}</span>
    <span class="smeta">${esc(c.desc)}${c.embedded?' · hors ligne':''}${c.size?' · téléchargement '+c.size+' puis hors ligne':''}</span></span>
    <span class="sar">›</span></button>`).join('');
  $$('#collectionList .srow').forEach(r=>r.onclick=()=>openCollection(r.dataset.col));
}
async function openCollection(id){
  curCol=COLLECTIONS.find(c=>c.id===id); hShown=50;
  $('#hadithHome').classList.add('hidden'); $('#hadithReader').classList.remove('hidden');
  $('#hadithTitle').textContent=curCol.name;
  $('#hadithList').innerHTML='<p class="hint">Chargement…</p>'; window.scrollTo(0,0);
  try{
    curH=await loadEdition(curCol.id,curCol.embedded);
    curHAr=null;
    if(hMode!=='fr'){ try{ const ar=await loadEdition(curCol.ar,curCol.embedded);
      curHAr={}; (ar.hadiths||[]).forEach(h=>{ const bk=h.reference?h.reference.book:''; curHAr[bk+':'+h.hadithnumber]=h.text; if(!(h.hadithnumber in curHAr))curHAr[h.hadithnumber]=h.text; });
    }catch(e){} }
    renderHadiths('');
  }catch(e){ $('#hadithList').innerHTML='<p class="hint">Chargement impossible (connexion requise la première fois pour ce recueil).</p>'; }
}
function hadithAr(h){ if(!curHAr) return ''; const bk=h.reference?h.reference.book:''; return curHAr[bk+':'+h.hadithnumber]||curHAr[h.hadithnumber]||''; }
function renderHadiths(q){
  q=(q||'').trim().toLowerCase();
  let items=(curH.hadiths||[]).filter(h=>h.text||hadithAr(h));
  if(q) items=items.filter(h=>(h.text||'').toLowerCase().includes(q)||String(h.hadithnumber)===q);
  const favs=store.get('salat.hadith.favs',[]);
  $('#hadithCount').textContent=items.length+' hadiths';
  $('#hadithList').innerHTML=items.slice(0,hShown).map(h=>{
    const key=curCol.id+':'+h.hadithnumber, fav=favs.includes(key), ar=hadithAr(h);
    return `<article class="hcard"><div class="verse-head"><span class="vnum">N° ${h.hadithnumber}</span>
      <button class="favbtn${fav?' on':''}" data-fav="${key}" aria-label="Favori">${fav?'★':'☆'}</button></div>
      ${hMode!=='fr'&&ar?`<p class="var" dir="rtl" lang="ar">${esc(ar)}</p>`:''}
      ${hMode!=='ar'?`<p class="hfr">${esc(h.text||'Traduction française indisponible pour ce hadith — lisez le texte arabe.')}</p>`:''}
      ${hMode==='ar'&&!ar?`<p class="hfr">${esc(h.text||'')}</p>`:''}</article>`;
  }).join('')+(items.length>hShown?'<button class="btn block" id="hadithMore">Afficher plus</button>':'');
  $$('#hadithList .favbtn').forEach(b=>b.onclick=()=>{
    let f=store.get('salat.hadith.favs',[]);
    f=f.includes(b.dataset.fav)?f.filter(x=>x!==b.dataset.fav):[...f,b.dataset.fav];
    store.set('salat.hadith.favs',f); renderHadiths($('#hadithSearch').value);
  });
  const more=$('#hadithMore'); if(more) more.onclick=()=>{ hShown+=50; renderHadiths($('#hadithSearch').value); };
}
$('#hadithBack').onclick=()=>{ $('#hadithReader').classList.add('hidden'); $('#hadithHome').classList.remove('hidden'); window.scrollTo(0,0); };
$('#hadithSearch').oninput=e=>{ hShown=50; renderHadiths(e.target.value); };
$$('#hadithLangSeg button').forEach(b=>{ b.classList.toggle('on',b.dataset.hmode===hMode);
  b.onclick=async()=>{ hMode=b.dataset.hmode; store.set('salat.hadith.mode',hMode);
    $$('#hadithLangSeg button').forEach(x=>x.classList.toggle('on',x===b));
    if(curCol) openCollection(curCol.id); }; });

/* ---------- Invocations (Citadelle) ---------- */
let HISN=null;
async function initHisn(){
  const el=$('#hisnCats'); if(!el||el.dataset.done) return;
  el.innerHTML='<p class="hint">Chargement…</p>';
  try{ HISN=await fetchJSON('./data/hisn.json'); }catch(e){ el.innerHTML='<p class="hint">Chargement impossible.</p>'; return; }
  el.dataset.done='1'; renderHisnCats('');
  $('#hisnSearch').oninput=e=>renderHisnCats(e.target.value);
}
function renderHisnCats(q){
  q=(q||'').trim().toLowerCase();
  const cats=HISN.cats.map((c,i)=>({...c,i})).filter(c=>!q||c.title.toLowerCase().includes(q));
  $('#hisnCats').innerHTML=cats.map(c=>`<button class="srow" data-cat="${c.i}"><span class="snum">${esc(c.icon||'🤲')}</span>
    <span class="smain"><span class="sname">${esc(c.title)}</span><span class="smeta">${c.items.length} invocation${c.items.length>1?'s':''}</span></span>
    <span class="sar">›</span></button>`).join('')||'<p class="hint">Aucune catégorie trouvée.</p>';
  $$('#hisnCats .srow').forEach(r=>r.onclick=()=>openCat(+r.dataset.cat));
}
function openCat(i){
  const c=HISN.cats[i];
  $('#hisnHome').classList.add('hidden'); $('#hisnReader').classList.remove('hidden');
  $('#hisnTitle').textContent=c.title; window.scrollTo(0,0);
  $('#hisnList').innerHTML=c.items.map((it,j)=>`<article class="hcard">
    <p class="var" dir="rtl" lang="ar">${esc(it.ar)}</p>
    ${it.tr?`<p class="htr">${esc(it.tr)}</p>`:''}
    <p class="hfr">${esc(it.fr)}</p>
    ${it.ref?`<p class="href">${esc(it.ref)}</p>`:''}
    ${it.count&&it.count>1?`<button class="counter" data-count="${it.count}" data-left="${it.count}">0 / ${it.count}</button>`:''}
  </article>`).join('');
  $$('#hisnList .counter').forEach(b=>b.onclick=()=>{
    let left=+b.dataset.left-1; if(left<0) left=+b.dataset.count;
    b.dataset.left=left; b.textContent=(+b.dataset.count-left)+' / '+b.dataset.count;
    b.classList.toggle('done',left===0);
    if(navigator.vibrate) navigator.vibrate(left===0?[60,40,60]:15);
  });
}
$('#hisnBack').onclick=()=>{ $('#hisnReader').classList.add('hidden'); $('#hisnHome').classList.remove('hidden'); window.scrollTo(0,0); };

/* ---------- Plus : zakat, tasbih, 99 noms ---------- */
let plusDone=false;
function initPlus(){
  if(plusDone) return; plusDone=true;
  $('#plusSettingsBtn').onclick=()=>{ const b=$('#openSettings'); if(b) b.click(); };
  $('#plusShareBtn').onclick=()=>{ const b=$('#shareBtn'); if(b) b.click(); };
  // Zakat
  const zIds=['zCash','zGold','zGoldPrice','zSilver','zSilverPrice','zStock','zDebt'];
  const calcZ=()=>{
    const v=id=>parseFloat($('#'+id).value)||0;
    const total=v('zCash')+v('zGold')*v('zGoldPrice')+v('zSilver')*v('zSilverPrice')+v('zStock')-v('zDebt');
    const nisab=v('zGoldPrice')>0?85*v('zGoldPrice'):0;
    const due=total>0&&(!nisab||total>=nisab)?total*0.025:0;
    $('#zResult').innerHTML=`Patrimoine zakatable : <b>${total.toLocaleString('fr-FR',{maximumFractionDigits:2})} €</b><br>`+
      (nisab?`Nisab (85 g d’or) : ${nisab.toLocaleString('fr-FR',{maximumFractionDigits:0})} €<br>`:'')+
      (due>0?`Zakat à verser (2,5 %) : <b class="zgold">${due.toLocaleString('fr-FR',{maximumFractionDigits:2})} €</b>`:'En dessous du nisab : pas de zakat due sur ce patrimoine.');
  };
  zIds.forEach(id=>$('#'+id).oninput=calcZ); calcZ();
  // Cours automatique or/argent (spot USD/once troy -> €/g), modifiable à la main
  let zManual=false, zLastFetch=0;
  ['zGoldPrice','zSilverPrice'].forEach(id=>$('#'+id).addEventListener('input',()=>{
    zManual=true;
    $('#zPriceStatus').textContent='Prix modifiés à la main. Appuie sur « Mettre à jour les cours » pour revenir au cours automatique.';
  }));
  const zFmt=(n,d)=>n.toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d});
  const zApply=(gold,silver,when,cached)=>{
    $('#zGoldPrice').value=gold.toFixed(2);
    $('#zSilverPrice').value=silver.toFixed(3);
    calcZ();
    const d=new Date(when);
    $('#zPriceStatus').textContent=(cached?'Dernier cours connu du ':'✅ Cours automatique du ')
      +d.toLocaleDateString('fr-FR')+' à '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})
      +' — or '+zFmt(gold,2)+' €/g, argent '+zFmt(silver,3)+' €/g (cours spot, hors prime). Tu peux corriger les prix à la main si tu veux.';
  };
  const zCached=store.get('metalPrices',null);
  if(zCached && zCached.gold>0 && zCached.silver>0) zApply(zCached.gold,zCached.silver,zCached.when,true);
  const zFetch=async url=>{
    const c=new AbortController(); const t=setTimeout(()=>c.abort(),8000);
    try{ const r=await fetch(url,{signal:c.signal}); if(!r.ok) throw new Error('HTTP '+r.status); return await r.json(); }
    finally{ clearTimeout(t); }
  };
  const refreshMetalPrices=async force=>{
    if(zManual && !force) return;
    if(!force && Date.now()-zLastFetch<15*60*1000) return;
    zLastFetch=Date.now();
    if(force) zManual=false;
    try{
      const [au,ag,fx]=await Promise.all([
        zFetch('https://api.gold-api.com/price/XAU'),
        zFetch('https://api.gold-api.com/price/XAG'),
        zFetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR'),
      ]);
      const eur=fx && fx.rates && fx.rates.EUR;
      const gold=au.price*eur/31.1034768, silver=ag.price*eur/31.1034768;
      if(!(gold>20 && gold<500 && silver>0.1 && silver<10)) throw new Error('cours aberrant');
      const when=au.updatedAt||new Date().toISOString();
      store.set('metalPrices',{gold,silver,when});
      zApply(gold,silver,when,false);
    }catch(e){
      if(!zCached) $('#zPriceStatus').textContent='⚠️ Cours automatique indisponible pour le moment : vérifie les prix de l’or et de l’argent à la main.';
    }
  };
  window.__zakatRefresh=refreshMetalPrices;
  $('#zPriceRefresh').onclick=()=>refreshMetalPrices(true);
  refreshMetalPrices(false);
  // Tasbih
  let tCount=0,tGoal=33;
  const DHIKR=['سُبْحَانَ ٱللَّهِ','ٱلْحَمْدُ لِلَّهِ','ٱللَّهُ أَكْبَرُ','لَا إِلَٰهَ إِلَّا ٱللَّهُ','أَسْتَغْفِرُ ٱللَّهَ','ٱللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ'];
  $('#tasbihSel').innerHTML=DHIKR.map((d,i)=>`<option value="${i}">${d}</option>`).join('');
  const renderT=()=>{ $('#tasbihWord').textContent=DHIKR[+$('#tasbihSel').value];
    $('#tasbihCount').textContent=tCount+' / '+tGoal; };
  $('#tasbihSel').onchange=()=>{ tCount=0; renderT(); };
  $$('#tasbihGoals button').forEach(b=>b.onclick=()=>{ tGoal=+b.dataset.goal; tCount=0;
    $$('#tasbihGoals button').forEach(x=>x.classList.toggle('on',x===b)); renderT(); });
  $('#tasbihBtn').onclick=()=>{ tCount++; if(navigator.vibrate) navigator.vibrate(tCount>=tGoal?[60,40,60]:12);
    if(tCount>=tGoal){ toastM('Objectif atteint — تقبل الله'); } renderT(); };
  $('#tasbihReset').onclick=()=>{ tCount=0; renderT(); };
  renderT();
  // 99 noms : cachés dans une case, on appuie pour les ouvrir
  let namesLoaded=false;
  const namesSection=$('#names99Section'), namesBtn=$('#plusNamesBtn');
  const loadNames=()=>{
    if(namesLoaded) return; namesLoaded=true;
    fetchJSON('./data/names99.json').then(names=>{
      $('#names99').innerHTML=names.map((n,i)=>`<div class="name99"><span class="n99num">${i+1}</span>
        <span class="n99ar" dir="rtl" lang="ar">${esc(n[0])}</span>
        <span class="n99tr">${esc(n[1])}</span><span class="n99fr">${esc(n[2])}</span></div>`).join('');
    }).catch(()=>{ namesLoaded=false; $('#names99').innerHTML='<p class="hint">Chargement impossible.</p>'; });
  };
  const setNamesOpen=open=>{
    namesSection.classList.toggle('hidden',!open);
    namesBtn.setAttribute('aria-expanded',String(open));
    const sub=namesBtn.querySelector('.sub');
    if(sub) sub.textContent=open?'Appuie pour fermer':'Appuie pour ouvrir';
    if(open){ loadNames(); namesSection.scrollIntoView({behavior:'smooth',block:'start'}); }
  };
  namesBtn.onclick=()=>setNamesOpen(namesSection.classList.contains('hidden'));
  $('#names99Close').onclick=()=>{ setNamesOpen(false); window.scrollTo({top:0,behavior:'smooth'}); };
}
})();
