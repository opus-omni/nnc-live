/* СОБРАНО из ../YearJudge.html (live/tools/build.py). Нужны глобальные call, P, S, esc, toast, isDenied, denied — их даёт judge.html */
/* ===================== «Трек года» ===================== */
const Y = { st:null, pool:null, q:'', busy:false, timer:null, aud:{} };
function yVisible(st){ return !!(st && (st.yearOn || P.year)); }
function yOpen(){ yRefresh(true); if(!Y.timer) Y.timer=setInterval(()=>{ if(S.view==='year' && !document.hidden && (!Y.liveAt || Date.now()-(Y.pollAt||0)>7000 || (Y.st && Y.st.cur && Y.st.cur.stage==='vote'))) yRefresh(false); }, 2500); }
async function yRefresh(force){
  if((Y.busy || Y.loading) && !force) return;
  // пока судья печатает в поиске — не перерисовываем
  if(!force && document.activeElement && document.activeElement.id==='yQ') return;
  Y.loading=true; Y.pollAt=Date.now(); const seq=Y.seq, live=Y.liveAt;
  try{ const st=await call('yearState', P.key); if(seq===Y.seq && live===Y.liveAt) yApply(st); }   // пока ждали, пришло новое — старый ответ не нужен
  catch(e){ if(isDenied(e)) denied(); else if(force) toast(e.message||String(e)); }
  finally{ Y.loading=false; }
}
async function yCall(fn, ...args){
  const seq=Y.seq=(Y.seq||0)+1; Y.busy=true;
  try{ const st=await call(fn, P.key, ...args); if(seq===Y.seq){ yWaitEnd(true); yApply(st); } if(st.warn) toast(st.warn); return st; }
  catch(e){ if(seq===Y.seq) yWaitEnd(false); if(isDenied(e)) denied(); else toast(e.message||String(e)); return null; }
  finally{ if(seq===Y.seq) Y.busy=false; }
}
/* ---- отклик на нажатие: кнопка с крутилкой и плашка внизу, пока сцена не получила команду ---- */
const Y_DOING={ start:'Вывожу пару на сцену', play:'Включаю трек на сцене', stop:'Останавливаю трек', vote:'Запускаю голосование', replay:'Запускаю переголосование', reveal:'Вскрываю голоса', next:'Возвращаю сетку', drawNext:'Тяну трек', draw:'Готовлю жеребьёвку',
  award:'Показываю награждение', undo:'Отменяю шаг', setWin:'Пропускаю дальше', tp:'Плеер сцены', fix:'Фиксирую участников', yearVote:'Записываю твой голос' };
function yWaitStart(b, what){
  const d=b.dataset; Y.wait={ sel: d.ystart!==undefined?`[data-ystart="${d.ystart}"]`:d.yvote?`[data-yvote="${d.yvote}"]`:`[data-yact="${d.yact}"]${d.x===undefined?':not([data-x])':`[data-x="${d.x}"]`}`, at:Date.now(), what:(Y_DOING[what]||'Выполняю') };
  yWaitMark(); yWaitTick();
}
function yWaitMark(){ const v=document.getElementById('yearView'); if(!v) return; v.classList.toggle('waiting', !!Y.wait);
  v.querySelectorAll('.y-wait').forEach(b=>b.classList.remove('y-wait')); if(Y.wait){ const b=v.querySelector(Y.wait.sel); if(b) b.classList.add('y-wait'); } }
function yWaitPill(t, ok){ let p=document.getElementById('yWait'); if(!p){ p=document.createElement('div'); p.id='yWait'; p.setAttribute('role','status'); document.body.appendChild(p); } p.hidden=!t; p.className=ok?'ok':''; if(t && p.textContent!==t) p.textContent=t; }
function yWaitTick(){ if(!Y.wait) return; clearTimeout(Y.waitOk); const s=(Date.now()-Y.wait.at)/1000; yWaitPill('⏳ '+Y.wait.what+'…'+(s>4?' Google отвечает медленно, команда уже отправлена ('+Math.floor(s)+' с)':'')); }
setInterval(yWaitTick, 500);
function yWaitEnd(ok){ if(!Y.wait) return; Y.wait=null; yWaitMark(); if(ok){ yWaitPill('✓ Готово', true); Y.waitOk=setTimeout(()=>yWaitPill(''), 1100); } else yWaitPill(''); }
/** Новое состояние прямо из живой базы: приходит раньше, чем ответ сервера, поэтому экран меняется сразу. */
function yLive(p, nowMs){
  if(!Y.st || !p) return; const o=Y.st, arr=x=>Array.isArray(x)?x:x?Object.values(x):[];
  const sig=s=>JSON.stringify([s.phase, s.drawn, s.fanOpen?1:0, s.cur?[s.cur.i,s.cur.stage,s.cur.play||null,s.cur.at,s.cur.voteEnd||0]:null, s.award?[s.award.place,s.award.at]:null, s.tp?[s.tp.id,!!s.tp.on,s.tp.at,s.tp.off||0]:null, arr(s.battles).map(b=>b&&b.win||'').join()]);
  const n=Object.assign({}, o, p, { cur:p.cur||null, last:p.last||null, award:p.award||null, tp:p.tp||null, picked:p.picked||null, drawn:p.drawn==null?16:p.drawn, slots:arr(p.slots), jury:arr(p.jury), places:arr(p.places), tracks:p.tracks||{}, labels:p.labels||{}, now:nowMs||Date.now() });
  n.battles=arr(p.battles).map(b=>Object.assign({ a:null, b:null, win:null }, b, { voted:arr(b.voted) }));
  if(n.cur){ n.cur=Object.assign({ play:null, voteEnd:0, pollErr:'' }, n.cur); if(o.cur && o.cur.vwDetail && n.cur.i===o.cur.i && n.cur.stage==='vote') n.cur.vwDetail=o.cur.vwDetail; }
  if(!n.cur || !o.cur || n.cur.i!==o.cur.i || n.cur.at!==o.cur.at) n.myVote=null;
  if(n.phase==='prep' || o.phase==='prep') return false;   // подготовка: списки выбора приходят только с сервера
  const moved=sig(o)!==sig(n); if(moved) yWaitEnd(true);
  if(document.activeElement && document.activeElement.id==='yQ') return true;
  yApply(n); return true;
}
function yT(id){ return (Y.st && Y.st.tracks && Y.st.tracks[id]) || null; }
function yName(t){ return t ? esc(t.artist)+' — '+esc(t.title) : '<span class="muted">ждём</span>'; }
function yLab(j){ const l=Y.st&&Y.st.labels||{}; return l[j]||j; }
function yApply(st){ if(st && st.now) Y.skew=Date.now()-st.now; Y.st=st; yRender(); }

function yRender(){
  const st=Y.st, box=document.getElementById('yearBody'); if(!st||!box) return;
  const head=`<div class="card"><div class="y-head"><span class="y-title">Трек года ${st.year}</span>
      <span>${st.test?'<span class="y-tag">ТЕСТ</span> ':''}${st.on?'':'<span class="y-tag off">выключен для всех</span>'}</span></div>
    ${st.test?'<div class="y-note">Тестовый режим: отдельные данные, опросы Twitch не запускаются, зрители в приложении раздел не видят.</div>':''}</div>`;
  let body='';
  if(st.phase==='prep') body=yPrep(st);
  else if(st.phase==='draw') body=yDrawCard(st);
  else if(st.drawn<16) body=yDrawing(st)+yBracket(st);
  else body=yBattleCard(st)+yAdminCard(st)+yBracket(st)+yPlacesCard(st);
  box.innerHTML=head+body+yUndoCard(st);
  yAudRender();
  yEdInit(st);
  ySndInit(st);
  const q=document.getElementById('yQ'); if(q && Y.qFocus){ q.focus(); q.setSelectionRange(q.value.length,q.value.length); }
  yTick();
  yWaitMark();
}

/* ---- до стрима: выбор судей, голосование зрителей ---- */
function yPrep(st){
  let h='';
  if(st.me.picker){
    const p=st.myPick;
    h+=`<div class="card"><h2>Мой трек в сетку</h2>
      <div class="y-note">Любой трек ${st.year} года, кроме победителей месяцев (они и так в сетке). Выбор тайный: другие судьи его не видят до жеребьёвки.</div>
      ${p?`<div class="y-row mine"><div class="n">${esc(p.month)}<br>${p.place} место</div><div class="t"><b>${esc(p.title)}</b><span>${esc(p.artist)}</span></div><button class="btn ghost" data-yact="unpick">Убрать</button></div>`:'<div class="y-note" style="color:#ffd27a">Трек ещё не выбран.</div>'}
      <input class="y-in" id="yQ" placeholder="${p?'Выбрать другой: ':''}поиск по исполнителю или названию" value="${esc(Y.q)}" autocomplete="off">
      <div id="yRes">${yPoolHtml()}</div></div>`;
  }
  h+=`<div class="card"><h2>Победители месяцев · ${(st.winners||[]).length}</h2>${(st.winners||[]).map(t=>`<div class="y-row"><div class="n">${esc(t.month)}</div><div class="t"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div></div>`).join('')||'<div class="y-note">Пока нет ни одного месяца.</div>'}</div>`;
  if(st.me.admin){
    const pick=(st.picked||[]);
    const pickers=(st.jury||[]).filter(j=>!/^гост/i.test(j));
    h+=`<div class="card"><h2>Подготовка (видит ведущий)</h2>
      <div class="y-jury">${pickers.map(j=>`<span class="${pick.indexOf(j)>=0?'ok':''}">${esc(yLab(j))}: ${pick.indexOf(j)>=0?'✓ выбрал':'ждём'}</span>`).join('')}</div>
      <div class="y-note" style="margin-top:14px">16-й трек — выбор зрителей из 2–3 мест месяцев (мини-приложение, до ${'3'} голосов). Проголосовало: <b>${st.fanVoters||0}</b></div>
      <div class="y-btns"><button class="btn ${st.fanOpen?'':'primary'}" data-yact="fanOpen" data-x="${st.fanOpen?'':'1'}">${st.fanOpen?'Закрыть голосование в приложении':'Открыть голосование в приложении'}</button></div>
      ${(()=>{ // все кандидаты: 2-е и 3-е места месяцев, кроме уже выбранных судьями; с голосами — сверху
        const F=st.fan||[], c2=F.filter(t=>t.place===2).length, c3=F.filter(t=>t.place===3).length, top=F.length&&F[0].n?F[0].n:0;
        return `<div class="y-note">Кандидатов: <b>${F.length}</b> (2 место — ${c2}, 3 место — ${c3})${pick.length?' · выбранные судьями треки сюда не входят':''}</div>`+
          F.map(t=>`<div class="y-row${top&&t.n===top?' mine':''}" style="${t.n?'':'opacity:.55'}"><div class="n">${esc(t.month)}<br>${t.place} место</div><div class="t"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div><div class="r">${t.n} гол.</div></div>`).join(''); })()}
      <div class="y-btns"><button class="btn primary" data-yact="fix">Зафиксировать участников</button>
        ${st.test?'<button class="btn primary" data-yact="testReal">Взять настоящих участников</button><button class="btn" data-yact="testFill">🎲 Выбрать за судей и зрителей</button><button class="btn ghost" data-yact="reset">Сбросить тест</button>':''}</div>
      <div class="y-note">После фиксации в сетке 16 треков: победители месяцев, выбор судей и трек зрителей с наибольшим числом голосов. Отменить можно кнопкой «↶».</div></div>`;
  }
  return h;
}
function yPoolHtml(){
  if(!Y.pool) return '<div class="y-note">Загружаю треки года…</div>';
  const q=Y.q.trim().toLowerCase().replace(/ё/g,'е');
  if(q.length<2) return '<div class="y-note">Начни вводить — от двух букв.</div>';
  const my=Y.st&&Y.st.myPick&&Y.st.myPick.id;
  const L=Y.pool.filter(t=>t.place!==1 && t.id!==my && (t.artist+' '+t.title).toLowerCase().replace(/ё/g,'е').indexOf(q)>=0).slice(0,30);
  if(!L.length) return '<div class="y-note">Ничего не нашлось.</div>';
  return L.map(t=>`<button class="y-row" data-ypick="${esc(t.id)}"><div class="n">${esc(t.month)}<br>${t.place} место</div><div class="t"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div><div class="r">${t.pts!=null?esc(t.pts)+' б.':''}</div></button>`).join('');
}

/* ---- жеребьёвка ---- */
function yDrawCard(st){
  const ids=Object.keys(st.tracks||{});
  return `<div class="card"><h2>Участники · ${ids.length}</h2>
    ${ids.map(id=>{ const t=st.tracks[id]; return `<div class="y-row"><div class="n" style="width:auto;max-width:150px">${esc(t.label)}</div><div class="t"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div></div>`; }).join('')}
    ${st.me.admin?`<div class="y-btns"><button class="btn primary" data-yact="draw">🎲 Жеребьёвка</button></div>
      <div class="y-note">После нажатия на сцене крутится барабан, а треки вытягиваются по одному — кнопкой «Вытянуть трек».</div>`:'<div class="y-note">Ждём жеребьёвку на стриме.</div>'}</div>`;
}

/* ---- жеребьёвка по одному треку ---- */
function yDrawing(st){
  const n=st.drawn||0, last=n?yT(st.slots[n-1]):null;
  return `<div class="card"><h2>Жеребьёвка · ${n} из 16</h2>
    ${last?`<div class="y-row mine"><div class="n">№${n}<br>пара ${Math.ceil(n/2)}</div><div class="t"><b>${esc(last.title)}</b><span>${esc(last.artist)} · ${esc(last.label)}</span></div></div>`:'<div class="y-note">На сцене крутится барабан с треками. Каждое нажатие — один трек вылетает и встаёт в сетку.</div>'}
    ${st.me.admin?`<div class="y-btns"><button class="btn primary" data-yact="drawNext">🎲 Вытянуть трек ${n+1}</button>
      ${n?'':'<button class="btn" data-yact="draw">Перетасовать заново</button>'}<button class="btn ghost" data-yact="drawNext" data-x="all">Остальные сразу</button></div>
      <div class="y-note">Пары складываются по порядку: треки 1–2 — первая пара, 3–4 — вторая и т. д. Перемешать барабан можно, пока не вытянут первый трек; потом — «↶ Отменить».</div>`:''}</div>`;
}

/* ---- битва ---- */
const Y_STAGE={ vs:'Пара на сцене', play:'Слушаем', vote:'Голосование', reveal:'Вскрытие' };
function yBattleCard(st){
  const c=st.cur; if(!c) return st.phase==='done' ? '' : `<div class="card"><h2>Битва</h2><div class="y-note">Ведущий выбирает следующую пару.</div></div>`;
  const b=st.battles[c.i], A=yT(b.a), B=yT(b.b);
  const voting=c.stage==='vote' && !c.replay && (st.jury||[]).indexOf(st.me.judge)>=0;
  const open=c.stage==='reveal', mine=st.myVote;
  const side=(k,t)=>{
    const cls=['y-side']; if(c.play===k) cls.push('y-on'); if(voting && mine===k) cls.push('y-pick');
    if(open && b.win){ cls.push(b.win===k?'y-win':'y-lose'); }
    const tag=voting?'button':'div';
    return `<${tag} class="${cls.join(' ')}" ${voting?`data-yvote="${k}"`:''}><span class="k">${k==='a'?1:2}</span><span class="ti">${t?esc(t.title):'—'}</span><span class="a">${t?esc(t.artist):''}</span><span class="lb">${t?esc(t.label):''}</span>${c.play===k?'<span class="lb" style="color:var(--ok)">▶ сейчас играет</span>':''}${voting&&mine===k?'<span class="lb">✓ мой голос</span>':''}</${tag}>`;
  };
  let extra='';
  if(c.stage==='vote'){
    const v=c.vw||{a:0,b:0}, n=v.a+v.b;
    extra=`<div class="y-stage" style="margin-top:12px"><span class="st">${c.replay?'Переголосование зрителей':'Зрители голосуют'}</span><span class="y-timer" data-yleft>—</span></div>
      <div class="y-bar">${n?`<i style="width:${v.a/n*100}%"></i><i style="width:${v.b/n*100}%"></i>`:''}</div>
      <div class="muted" style="font-size:13px;margin-top:4px">Трек 1 — ${v.a} · Трек 2 — ${v.b}${c.vwDetail?` <span style="opacity:.7">(Twitch ${c.vwDetail.tw?c.vwDetail.tw.a+':'+c.vwDetail.tw.b:'—'}, приложение ${c.vwDetail.app.a}:${c.vwDetail.app.b})</span>`:''}</div>
      ${c.replay?'':`<div class="y-jury">${(st.jury||[]).map(j=>`<span class="${b.voted.indexOf(j)>=0?'ok':''}">${esc(yLab(j))}${b.voted.indexOf(j)>=0?' ✓':''}</span>`).join('')}</div>`}
      ${voting?`<div class="y-note">${mine?'Голос принят. До «Вскрыть» можно передумать.':'Нажми на трек, который проходит дальше.'} Остальные судьи твой выбор не видят.</div>`:''}
      ${c.pollErr?`<div class="y-note" style="color:var(--warn)">${esc(c.pollErr)}</div>`:''}`;
  }
  if(open && b.res){
    const r=b.res, vw=b.vw||{a:0,b:0};
    extra=`<div class="y-res">${(st.jury||[]).map(j=>`${esc(yLab(j))}: <b>${b.jv[j]==='a'?'трек 1':b.jv[j]==='b'?'трек 2':'не голосовал'}</b>`).join(' · ')}<br>
      Зрители: <b>${r.view==='a'?'трек 1':r.view==='b'?'трек 2':'поровну — голос не считается'}</b> (${vw.a} : ${vw.b})<br>
      Счёт <b>${r.a} : ${r.b}</b> — ${b.win?`дальше проходит <b>${b.win==='a'?'трек 1':'трек 2'}</b>`:'<b style="color:var(--warn)">ничья</b>, нужно переголосование зрителей'}</div>`;
  } else if(open && b.win){
    extra=`<div class="y-res">Ведущий пропустил дальше <b>${b.win==='a'?'трек 1':'трек 2'}</b></div>`;
  }
  return `<div class="card"><div class="y-stage"><h2>${c.i+1}. ${esc(b.round)}</h2><span class="st">${esc(Y_STAGE[c.stage]||'')}</span></div>
    <div class="y-vs">${side('a',A)}<span class="vs">VS</span>${side('b',B)}</div>${extra}</div>`;
}

/* ---- пульт ведущего ---- */
function yAdminCard(st){
  if(!st.me.admin || st.phase==='done' && !st.cur) return '';
  const c=st.cur, links=st.links||{};
  let h='<div class="card"><h2>Пульт ведущего</h2>';
  if(!c){
    const next=st.battles.find((b,i)=>b.a&&b.b&&!b.win && [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15].indexOf(i)>=0);
    const started=st.battles.some(b=>b.win||b.voted.length);
    h+= next ? `<div class="y-note">Следующая: <b>${next.i+1}. ${esc(next.round)}</b> — ${yName(yT(next.a))} <span class="muted">vs</span> ${yName(yT(next.b))}</div>
      <div class="y-btns"><button class="btn primary" data-yact="start">Вывести пару на сцену</button>${started?'':'<button class="btn" data-yact="draw">🎲 Перетянуть жеребьёвку</button>'}</div>
      <div class="y-note">Другую пару — нажми на неё в сетке ниже.</div>` : '<div class="y-note">Все битвы сыграны.</div>';
  } else {
    const b=st.battles[c.i];
    if(c.stage==='vs'||c.stage==='play'){
      h+=`<div class="y-btns"><button class="btn ${c.play==='a'?'primary':''}" data-yact="play" data-x="a">▶ Трек 1 на сцене</button><button class="btn ${c.play==='b'?'primary':''}" data-yact="play" data-x="b">▶ Трек 2 на сцене</button>${c.play?'<button class="btn ghost" data-yact="play" data-x="">⏸ Пауза на сцене</button>':''}</div>
        ${['a','b'].map(k=>{ const id=b[k]; return `<div class="y-note" style="margin-top:10px">Трек ${k==='a'?1:2}: ${yName(yT(id))} ${(yT(id)||{}).au?'<span style="color:var(--ok)">✓ на Диске</span>':'<span style="color:var(--warn)">⚠ не скачан — может играть тишина</span>'}</div>`; }).join('')}
        <div class="y-note">Треки играют на странице сцены (OBS) — пульт «🔊 Плеер сцены» внизу экрана.</div>
        <div class="y-btns" style="margin-top:16px"><button class="btn primary" data-yact="vote">🗳 Голосование</button></div>
        <div class="y-note">Треки слушаем целиком, таймер — только у зрителей после «Голосование».</div>`;
    } else if(c.stage==='vote'){
      h+=`<div class="y-btns"><button class="btn primary" data-yact="reveal">🔓 Вскрыть</button>
        ${st.test?`${c.replay?'':'<button class="btn" data-yact="testJury">🎲 Голоса жюри</button>'}<button class="btn" data-yact="testViewers">🎲 Голоса зрителей</button>`:''}</div>
        <div class="y-note">«Вскрыть» закрывает опрос Twitch и голоса в приложении. На сцене голоса жюри открываются по одному, потом зрители.</div>`;
    } else if(c.stage==='reveal'){
      if(b.tie && !b.win){
        h+=`<div class="y-btns"><button class="btn primary" data-yact="replay">🔁 Переголосование зрителей</button>
          <button class="btn" data-yact="setWin" data-x="a">Пропустить трек 1</button><button class="btn" data-yact="setWin" data-x="b">Пропустить трек 2</button></div>
          <div class="y-note">Ничья: судьи разделились 2:2, а у зрителей поровну. Голоса судей сохраняются, переголосовывают только зрители.</div>`;
      } else if(c.i===14 || c.i===15){
        const aw=st.award&&st.award.place||0, fin=c.i===15;
        const btn=(p,t)=>`<button class="btn ${aw===p?'primary':''}" data-yact="award" data-x="${p}">${t}</button>`;
        h+=`<div class="y-btns">${fin?btn(2,'🥈 Наградить: 2 место')+btn(1,'🏆 Наградить: Трек года'):btn(3,'🥉 Наградить: 3 место')}
            ${aw?'<button class="btn ghost" data-yact="award" data-x="">Убрать награждение</button>':''}</div>
          <div class="y-btns"><button class="btn primary" data-yact="next">${fin?'➜ К итогам':'➜ К сетке'}</button></div>
          <div class="y-note">${fin?'Награждение на сцене — по кнопкам: сначала 2 место, потом Трек года. «К итогам» — экран с тремя призёрами.':'Награждение — по кнопке, на сцене. Потом «К сетке».'}</div>`;
      } else h+=`<div class="y-btns"><button class="btn primary" data-yact="next">➜ К сетке</button></div><div class="y-note">Победитель уедет на сцене в следующий круг.</div>`;
    }
  }
  return h+'</div>';
}
function yLinkHtml(l){
  if(!l) return '';
  const m=String(l).match(/href="([^"]+)"/); const u=m?m[1]:String(l);
  return /^https?:/i.test(u) ? `<a class="btn ghost" href="${esc(u)}" target="_blank" rel="noopener">↗ Открыть ссылку</a>` : '';
}

/* ---- сетка ---- */
function yBracket(st){
  if(!st.battles||!st.battles.length) return '';
  const groups=[['1/8 финала',[0,1,2,3,4,5,6,7]],['Четвертьфинал',[8,9,10,11]],['Полуфинал',[12,13]],['Матч за 3-е место',[14]],['Финал',[15]]];
  const free=st.me.admin && (!st.cur || st.cur.stage==='vs' || st.cur.stage==='play');
  return `<div class="card"><h2>Сетка</h2>${groups.map(([n,ix])=>`<div class="y-round"><h3>${n}</h3>${ix.map(i=>{
    const b=st.battles[i], ready=b.a&&b.b&&!b.win, cur=st.cur&&st.cur.i===i;
    const line=k=>`<div class="${b.win?(b.win===k?'w':'l'):''}">${yName(yT(b[k]))}</div>`;
    const tag=free&&ready&&!cur?'button':'div';
    return `<${tag} class="y-pair${cur?' cur':''}" ${tag==='button'?`data-ystart="${i}"`:''}><span class="no">${i+1}</span><span class="p">${line('a')}${line('b')}</span></${tag}>`;
  }).join('')}</div>`).join('')}</div>`;
}
function yPlacesCard(st){
  if(!st.places||!st.places.length) return '';
  return `<div class="card"><h2>Итоги</h2>${st.places.map(p=>`<div class="y-place"><span class="pl">${esc(p.label)}</span><span>${yName(yT(p.id))}</span></div>`).join('')}
    <div class="y-note">${st.test?'Это тест — в «Зал славы» не попадает.':'Топ-3 и вся сетка — в «Зале славы» мини-приложения, у авторов топ-3 — значок года.'}</div></div>`;
}
function yUndoCard(st){
  if(!st.me.admin) return '';
  return `<div class="card"><div class="y-btns" style="margin-top:0"><button class="btn" data-yact="undo" ${st.undo?'':'disabled'}>↶ Отменить последний шаг${st.undo?' ('+st.undo+')':''}</button>
    ${st.test&&st.phase!=='prep'?'<button class="btn ghost" data-yact="reset">Сбросить тест</button>':''}</div></div>`;
}

/* ---- плееры ведущего: отдельный блок, его не перерисовываем (иначе трек остановится) ---- */
/** Файл трека в плеер: свой mp3 из «Подготовки треков» или по ссылке из заявки. Грузится сам, как только пара на сцене. */
async function yAudLoad(id){
  if(!id || (Y.aud[id] && (Y.aud[id].loading || Y.aud[id].url))) return;
  Y.aud[id]={loading:true}; yRender();
  try{
    const f=await call('yearAudio', P.key, id);
    if(!f) Y.aud[id]={err:'По ссылке не аудиофайл — откройте ссылку или загрузите mp3 в «Подготовке треков».'};
    else if(f.error) Y.aud[id]={err:f.error};
    else { const bin=atob(f.data), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); Y.aud[id]={url:URL.createObjectURL(new Blob([u],{type:f.type}))}; }
  }catch(e){ Y.aud[id]={err:e.message||String(e)}; }
  yRender();
}
function yAudRender(){
  const box=document.getElementById('yAudBox'); if(!box) return;
  const st=Y.st, c=st&&st.cur;
  const hide=()=>{ box.innerHTML=''; box.dataset.k=''; box.style.display='none'; };
  if(!st || !st.me.admin) return hide();
  // треки играют на самой странице сцены (?page=year) — звук идёт в OBS вместе с источником; здесь только пульт
  const champ=!c && st.phase==='done' && (st.places||[]).find(p=>p.place===1);
  const p=st.tp, b=c&&st.battles[c.i], live=c && (c.stage==='vs'||c.stage==='play');
  if(!p && !live && !champ) return hide();
  // что сообщает сама сцена (OBS): загрузила ли треки, дал ли браузер включить звук
  const sc=st.sceneTrk, stale=!sc || (Date.now()-(Y.skew||0)-sc.at > 45000);
  const sids = p ? [p.id] : live ? [b.a,b.b] : champ ? [champ.id] : [];
  const sline = stale ? '<div class="y-note" style="color:var(--warn)">⚠ Сцена не отвечает — в OBS обнови источник сцены (Свойства → «Обновить кэш текущей страницы»).</div>'
    : sids.map(id=>{ const v=(sc.st||{})[id], nm=esc((yT(id)||{}).title||''); return `<div class="y-note" style="color:${v==='ok'?'var(--ok)':v&&v.indexOf('err:')===0?'var(--warn)':'#ffd27a'}">Сцена · ${nm}: ${v==='ok'?'✓ трек загружен':v==='loading'?'⏳ загружает (10–20 с)…':v?'⚠ '+esc(v.slice(4)):'ждёт'}</div>`; }).join('')
      + (sc.pl?`<div class="y-note" style="color:var(--warn)">⚠ Сцена: ${esc(sc.pl)}</div>`:'');
  const key=JSON.stringify([p, !!live, champ&&champ.id, c&&c.i, sline]);
  if(box.dataset.k===key) return; box.dataset.k=key;
  const k = p&&b ? (b.a===p.id?1:b.b===p.id?2:0) : 0;
  let h='<div class="card"><h2>🔊 Плеер сцены</h2>'+sline;
  if(p){
    if(!(yT(p.id)||{}).au) h+='<div class="y-note" style="color:var(--warn)">⚠ Этот трек не скачан на Диск — сцена берёт его по ссылке, может играть тишина. Скачай в «🎛 Подготовке треков».</div>';
    h+=`<div class="y-note">${p.on?'▶ Играет на сцене':'⏸ На паузе'} · ${k?'трек '+k+': ':(champ&&champ.id===p.id?'🏆 ':'')}${yName(yT(p.id))} · <b data-ytpos>${yTpFmt(p)}</b></div>
      <div class="y-btns" style="margin-top:6px"><button class="btn" data-yact="tp" data-x="-10">⏪ 10 с</button>${p.on?'<button class="btn primary" data-yact="tp" data-x="pause">⏸ Пауза</button>':'<button class="btn primary" data-yact="tp" data-x="resume">▶ Дальше</button>'}<button class="btn" data-yact="tp" data-x="+10">10 с ⏩</button><button class="btn ghost" data-yact="tp" data-x="restart">⟲ С начала</button><button class="btn ghost" data-yact="tp" data-x="stop">■ Стоп</button></div>
      <div class="sl y-tv"><label>Громкость этого трека</label><input type="range" min="0" max="100" value="${yTv(p.id)}" data-ytv="${esc(p.id)}"><b>${yTv(p.id)}%</b></div>`;
  } else if(live) h+='<div class="y-note">Нажми «▶ Трек 1 на сцене» или «▶ Трек 2 на сцене» — трек заиграет на странице сцены, звук пойдёт в OBS.</div>';
  if(champ && !(p && p.id===champ.id)) h+=`<div class="y-btns" style="margin-top:6px"><button class="btn primary" data-yact="tp" data-x="champ">🏆 Включить трек года на сцене</button></div><div class="y-note">${yName(yT(champ.id))} — фоновая музыка на время трека стихнет.</div>`;
  box.innerHTML=h+'</div>'; box.style.display='flex';
}
function yTv(id){ const t=(Y.st&&Y.st.audio&&Y.st.audio.tv)||{}; return t[id]!=null?t[id]:100; }
/** Позиция плеера сцены м:сс (часы сервера — по st.now). */
function yTpFmt(p){ const s=p.on ? p.off+Math.max(0, Date.now()-(Y.skew||0)-p.at)/1000 : p.off; return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'); }

/* ---- таймер зрителей ---- */
function yTick(){
  const tp=Y.st&&Y.st.tp; if(tp) document.querySelectorAll('[data-ytpos]').forEach(e=>e.textContent=yTpFmt(tp));
  const c=Y.st&&Y.st.cur; if(!c||c.stage!=='vote') return;
  const left=(c.voteEnd-(Date.now()-(Y.skew||0)))/1000;
  document.querySelectorAll('[data-yleft]').forEach(e=>e.textContent=left>0?Math.floor(left/60)+':'+String(Math.floor(left%60)).padStart(2,'0'):'время вышло');
}
setInterval(yTick, 500);

/* ---- клики и поиск ---- */
document.addEventListener('input', ev=>{
  if(ev.target.id!=='yQ') return;
  Y.q=ev.target.value;
  if(!Y.pool && !Y.poolLoading){ Y.poolLoading=true; call('yearPool', P.key).then(p=>{ Y.pool=p; const r=document.getElementById('yRes'); if(r) r.innerHTML=yPoolHtml(); }).catch(e=>toast(e.message||String(e))).finally(()=>Y.poolLoading=false); }
  const r=document.getElementById('yRes'); if(r) r.innerHTML=yPoolHtml();
});
document.addEventListener('focusin', ev=>{ if(ev.target.id==='yQ') Y.qFocus=true; });
document.addEventListener('focusout', ev=>{ if(ev.target.id==='yQ') setTimeout(()=>{ if(document.activeElement.id!=='yQ') Y.qFocus=false; }, 50); });
document.addEventListener('click', async ev=>{
  const b=ev.target.closest('button'); if(!b || !b.closest('#yearView')) return;
  if(b.dataset.ypick){ const t=(Y.pool||[]).find(x=>x.id===b.dataset.ypick); b.disabled=true; if(await yCall('yearPick', b.dataset.ypick)){ Y.q=''; toast('Выбран: '+(t?t.artist+' — '+t.title:''), true); } return; }
  if(b.dataset.yvote){ if(Y.st.myVote===b.dataset.yvote) return; Y.st.myVote=b.dataset.yvote; yRender(); yWaitStart(b, 'yearVote'); await yCall('yearVote', b.dataset.yvote); return; }
  if((b.dataset.ystart || b.dataset.yact) && Y.wait) return;   // предыдущая команда ещё выполняется
  if(b.dataset.ystart){ yWaitStart(b, 'start'); await yCall('yearAct', 'start', Number(b.dataset.ystart)); return; }
  if(b.dataset.yaudLoad){ yAudLoad(b.dataset.yaudLoad); return; }
  const a=b.dataset.yact; if(!a) return;
  if(a==='unpick'){ await yCall('yearPick', null); return; }
  if(a==='reset' && !(await yConfirm(b, 'Точно сбросить тест?'))) return;
  yWaitStart(b, a==='play' && !b.dataset.x ? 'stop' : a);
  await yCall('yearAct', a, b.dataset.x===undefined?null:b.dataset.x);
});
/** Подтверждение без confirm(): второй клик по той же кнопке в течение 4 с. */
function yConfirm(b, text){
  if(b.dataset.armed){ return Promise.resolve(true); }
  b.dataset.armed='1'; const t=b.textContent; b.textContent=text; setTimeout(()=>{ delete b.dataset.armed; b.textContent=t; }, 4000);
  return Promise.resolve(false);
}
/* ---- подготовка треков заранее (ведущий): название, обложка, mp3. Свой блок — не перерисовывается вместе с панелью ---- */
const YE={ open:false, list:null, q:'', ed:{}, busy:{}, cv:{}, cvq:{}, sav:{}, savErr:{}, aud:{}, dlErr:{}, dl:false };
function yEdInit(st){
  const box=document.getElementById('yEdBox'); if(!box) return;
  if(!st.me.admin){ box.innerHTML=''; return; }
  if(box.dataset.on) return; box.dataset.on='1';
  box.innerHTML=`<div class="card"><div class="y-head"><h2 style="margin:0">🎛 Подготовка треков</h2><button class="btn" data-yeda="toggle">Открыть</button></div>
    <div class="y-note">Заранее, до стрима: как показывать исполнителя и название, своя обложка (на сцене она главнее найденной) и mp3 для плеера ведущего. Найденные обложки сами сохраняются на Диск. В списке — только участники, остальные треки года ищи через поиск.</div>
    <div class="y-btns" style="margin-top:8px"><button class="btn primary" data-yeda="dlall">⤓ Скачать треки участников на Диск</button></div>
    <div class="y-note" id="yEdDl">Сцена играет трек из файла на Диске. Скачай заранее — тогда на стриме не будет тишины; что не скачается, отметится ⚠, таким загрузи mp3 вручную.</div>
    <div id="yEdIn" style="display:none"><input class="y-in" id="yEQ" placeholder="Поиск по всем трекам года — от двух букв" autocomplete="off"><div id="yEList"></div></div></div>`;
}
function yEdSum(){
  const all=(YE.list||[]).filter(t=>t.part), no=all.filter(t=>!t.audio).length;
  return `Участники: ${all.length}. `+(no?`Без mp3: ${no} — они сверху.`:'У всех есть mp3 на Диске.')+yEdCvSum(all)+' Другие треки года — через поиск.';
}
// обложка: своя (t.cover) или найденная автоматически (YE.cv: undefined — ещё не проверяли, '' — нет, иначе картинка)
function yEdHasCv(t){ return !!(t.cover||YE.cv[t.id]); }
function yEdCvTip(t){ return t.cover?'Обложка на Диске':YE.cv[t.id]?(YE.savErr[t.id]?'Обложка найдена, но на Диск не сохранилась: '+esc(YE.savErr[t.id]):'Обложка найдена автоматически'):YE.cv[t.id]===''?'Обложки нет':'Ищу обложку…'; }
function yEdCvSum(all){
  const wait=all.filter(t=>!t.cover&&YE.cv[t.id]===undefined).length, no=all.filter(t=>!yEdHasCv(t)).length;
  const sav=all.filter(t=>YE.sav[t.id]).length, bad=all.filter(t=>!t.cover&&YE.savErr[t.id]).length;
  if(wait||sav) return ` Обложки: ищу и сохраняю на Диск, осталось ${wait+sav}…`;
  return (no?` Без обложки: ${no}.`:' Обложки есть у всех.')+(bad?` Не сохранились на Диск: ${bad}.`:'');
}
/** Найденную автоматически обложку — на Диск (как загруженную вручную), чтобы сцена не зависела от поиска. Свою обложку ведущего не трогаем. */
async function yEdCoverSave(id){
  const cur=()=>(YE.list||[]).find(x=>x.id===id), src=YE.cv[id];
  if(!src||!cur()||cur().cover||YE.busy[id]||YE.sav[id]) return;
  YE.sav[id]=(async()=>{
    try{
      const b=await (await fetch(src)).blob(), b64=await yEdRead(b);
      if(cur().cover||YE.busy[id]) return;   // пока качали, ведущий начал загружать свою
      const r=await call('yearEditFile', P.key, id, 'cover', { b64, mime:b.type, name:'auto.'+(/png/.test(b.type)?'png':/webp/.test(b.type)?'webp':'jpg') });
      yEdMerge(r); delete YE.savErr[id];
    }catch(e){ YE.savErr[id]=e.message||String(e); }
  })();
  await YE.sav[id]; delete YE.sav[id]; yEdMark(id);
}
/** Обложки участников (по три сразу): найти, отметить зелёным и сохранить на Диск. */
function yEdCovers(){
  const L=(YE.list||[]).filter(t=>t.part&&!t.cover&&YE.cv[t.id]===undefined&&!YE.cvq[t.id]).map(t=>t.id);
  L.forEach(id=>{ YE.cvq[id]=1; });
  const step=async()=>{ while(L.length){ const id=L.shift(); await yEdCover(id); await yEdCoverSave(id); delete YE.cvq[id]; } };
  for(let i=0;i<3;i++) step();
}
function yEdRows(){
  if(!YE.list) return '<div class="y-note">Загружаю треки года…</div>';
  const q=YE.q.trim().toLowerCase().replace(/ё/g,'е');
  let L;
  if(q.length>=2) L=YE.list.filter(t=>(t.artist+' '+t.title+' '+t.oa+' '+t.ot).toLowerCase().replace(/ё/g,'е').indexOf(q)>=0).slice(0,40);
  else L=YE.list.filter(t=>t.part).sort((a,b)=>(a.audio?1:0)-(b.audio?1:0));   // только участники, без mp3 — первыми
  const head=q.length>=2?'':`<div class="y-note" id="yEdSum">${yEdSum()}</div>`;
  return head+(L.map(yEdRow).join('')||'<div class="y-note">Ничего не нашлось.</div>');
}
function yEdRow(t){
  const open=YE.ed[t.id], busy=YE.busy[t.id]||'';
  return `<div data-yedw="${esc(t.id)}"><div class="y-row y-ed"><div class="n">${esc(t.month||'')}<br>${t.place?t.place+' место':''}</div>
    <div class="t"><b>${esc(t.title)}</b><span>${esc(t.artist)}${t.named?` <span style="opacity:.6">(в архиве: ${esc(t.oa)} — ${esc(t.ot)})</span>`:''}</span></div>
    <div class="bd"><span data-yedci class="${yEdHasCv(t)?'on':''}" title="${yEdCvTip(t)}">🖼</span><span class="${t.audio?'on':''}" title="${t.audio?'Файл на Диске — играет на сцене':'Файла нет'}"><b>♫</b></span>${YE.dlErr[t.id]&&!t.audio?`<span class="warn" title="${esc(YE.dlErr[t.id])}">⚠</span>`:''}</div>
    <button class="btn ${open?'primary':'ghost'}" data-yeda="edit" data-id="${esc(t.id)}">${open?'Свернуть':'Править'}</button></div>
    ${open?`<div class="y-edf">
      <h4>Как показывать на стриме</h4>
      <div class="two"><input class="y-in" data-yedn="a" value="${esc(t.artist)}" placeholder="Исполнитель"><input class="y-in" data-yedn="t" value="${esc(t.title)}" placeholder="Название"></div>
      <div class="y-btns" style="margin-top:8px"><button class="btn primary" data-yeda="name" data-id="${esc(t.id)}">Сохранить</button>${t.named?`<button class="btn ghost" data-yeda="clr" data-x="name" data-id="${esc(t.id)}">Как в архиве</button>`:''}</div>
      <h4>Обложка</h4>
      <div class="media"><div class="cvp" data-yedcv="${esc(t.id)}" style="${YE.cv[t.id]?`background-image:url('${YE.cv[t.id]}')`:''}">${YE.cv[t.id]?'':(YE.cv[t.id]===''?'нет обложки':'…')}</div>
        <div class="y-btns" style="margin-top:0"><label class="btn">${t.cover?'Заменить':'Загрузить'} обложку<input type="file" accept="image/jpeg,image/png,image/webp" data-yedfile="cover" data-id="${esc(t.id)}"></label>
        ${t.cover?`<button class="btn ghost" data-yeda="clr" data-x="cover" data-id="${esc(t.id)}">Убрать обложку</button>`:''}</div></div>
      <div class="y-note">${t.cover?'Обложка сохранена на Диске.':'Сейчас — найденная автоматически (если есть).'} JPG, PNG или WEBP до 5 МБ.</div>
      <h4>Трек (mp3)</h4>
      <div class="y-btns" style="margin-top:0"><label class="btn">${t.audio?'Заменить':'Загрузить'} mp3<input type="file" accept=".mp3,.m4a,.wav,.flac,.ogg,audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/flac" data-yedfile="audio" data-id="${esc(t.id)}"></label>
        ${t.audio?'':`<button class="btn" data-yeda="dl" data-id="${esc(t.id)}">⤓ Скачать по ссылке</button>`}
        <button class="btn" data-yeda="listen" data-id="${esc(t.id)}">▶ Проверить</button>
        ${t.audio?`<button class="btn ghost" data-yeda="clr" data-x="audio" data-id="${esc(t.id)}">Убрать свой</button>`:''}</div>
      ${YE.aud[t.id]&&YE.aud[t.id].url?`<audio class="y-aud" controls src="${YE.aud[t.id].url}"></audio>`:YE.aud[t.id]&&YE.aud[t.id].err?`<div class="y-note" style="color:var(--warn)">${esc(YE.aud[t.id].err)}</div>`:YE.aud[t.id]&&YE.aud[t.id].loading?'<div class="y-note">Загружаю для проверки…</div>':''}
      <div class="y-note">${t.audio?'Файл на Диске — на сцене играет он.':'Файла нет — сцена попробует взять трек по ссылке из заявки, но это может не сработать. Надёжнее «⤓ Скачать по ссылке» или загрузить mp3.'} До 25 МБ.</div>
      ${YE.dlErr[t.id]&&!t.audio?`<div class="y-note" style="color:var(--warn)">Не скачалось: ${esc(YE.dlErr[t.id])}</div>`:''}
      ${busy?`<div class="y-note" style="color:#ffd27a">${esc(busy)}</div>`:''}
    </div>`:''}</div>`;
}
function yEdDraw(){ const l=document.getElementById('yEList'); if(l) l.innerHTML=yEdRows(); }
function yEdRedraw(id){
  const w=document.querySelector(`[data-yedw="${CSS.escape(id)}"]`), t=(YE.list||[]).find(x=>x.id===id);
  if(w && t) w.outerHTML=yEdRow(t); else yEdDraw();
  const s=document.getElementById('yEdSum'); if(s) s.textContent=yEdSum();
}
function yEdMerge(r){ const L=YE.list||[], i=L.findIndex(x=>x.id===r.id); if(i>=0){ r.part=L[i].part; L[i]=r; } else L.push(r); }
async function yEdCover(id){
  let src='';
  try{
    let c=null;
    for(let i=0;i<8;i++){ c=await call('getYearCover', id); if(!(c&&c.pending)) break; await new Promise(ok=>setTimeout(ok, 4000)); }
    src=c&&c.src||'';
    // ссылка может быть битой — «есть обложка» только если картинка открылась
    if(src && !await new Promise(ok=>{ const im=new Image(); im.onload=()=>ok(true); im.onerror=()=>ok(false); setTimeout(()=>ok(false), 15000); im.src=src; })) src='';
  }catch(e){ src=''; }
  YE.cv[id]=src;
  yEdMark(id);
}
function yEdMark(id){
  const src=YE.cv[id];
  // правим значок и превью на месте: перерисовка строки стёрла бы то, что уже введено в открытой форме
  const w=document.querySelector(`[data-yedw="${CSS.escape(id)}"]`), t=(YE.list||[]).find(x=>x.id===id);
  if(w && t){
    const ic=w.querySelector('[data-yedci]'); if(ic){ ic.className=yEdHasCv(t)?'on':''; ic.title=yEdCvTip(t); }
    const pv=w.querySelector('[data-yedcv]'); if(pv){ pv.style.backgroundImage=src?`url('${src}')`:''; pv.textContent=src?'':'нет обложки'; }
  }
  const s=document.getElementById('yEdSum'); if(s) s.textContent=yEdSum();
}
/** Скачать трек по ссылке на Диск. true — получилось. */
async function yEdFetch(id, quiet){
  YE.busy[id]='Скачиваю по ссылке… (до минуты)'; yEdRedraw(id);
  let ok=false;
  try{ const r=await call('yearEditFetch', P.key, id); yEdMerge(r); delete YE.dlErr[id]; delete YE.aud[id]; delete Y.aud[id]; ok=true; if(!quiet) toast('Трек на Диске', true); }
  catch(e){ YE.dlErr[id]=e.message||String(e); if(!quiet) toast(YE.dlErr[id]); }
  delete YE.busy[id]; if(YE.list) yEdRedraw(id); return ok;
}
function yEdRead(file){ return new Promise((ok,bad)=>{ const r=new FileReader(); r.onload=()=>ok(String(r.result).split(',')[1]||''); r.onerror=()=>bad(new Error('Не прочитался файл')); r.readAsDataURL(file); }); }
document.addEventListener('input', ev=>{ if(ev.target.id!=='yEQ') return; YE.q=ev.target.value; yEdDraw(); });
document.addEventListener('change', async ev=>{
  const inp=ev.target.closest&&ev.target.closest('input[data-yedfile]'); if(!inp||!inp.files||!inp.files[0]) return;
  const id=inp.dataset.id, kind=inp.dataset.yedfile, f=inp.files[0], lim=kind==='cover'?5:25;
  if(f.size>lim*1048576){ toast((kind==='cover'?'Обложка':'Файл')+' больше '+lim+' МБ'); return; }
  YE.busy[id]=(kind==='cover'?'Загружаю обложку…':'Загружаю mp3… (большой файл — до минуты)'); yEdRedraw(id);
  try{
    const b64=await yEdRead(f);
    if(YE.sav[id]) await YE.sav[id];   // дождаться автосохранения, чтобы оно не легло поверх своей обложки
    const r=await call('yearEditFile', P.key, id, kind, { b64, mime:f.type, name:f.name });
    yEdMerge(r); toast(kind==='cover'?'Обложка сохранена':'mp3 сохранён', true);
    if(kind==='cover'){ delete YE.cv[id]; yEdCover(id); } else { delete YE.aud[id]; delete Y.aud[id]; delete YE.dlErr[id]; }
  }catch(e){ toast(e.message||String(e)); }
  delete YE.busy[id]; yEdRedraw(id);
});
document.addEventListener('click', async ev=>{
  const b=ev.target.closest('button[data-yeda]'); if(!b) return;
  const a=b.dataset.yeda, id=b.dataset.id;
  if(a==='dl'){ await yEdFetch(id); return; }
  if(a==='dlall'){
    if(YE.dl) return; YE.dl=true; b.disabled=true;
    const out=document.getElementById('yEdDl'), say=t=>{ if(out) out.textContent=t; };
    try{
      if(!YE.list){ say('Загружаю список треков…'); YE.list=await call('yearEditList', P.key); }
      const L=YE.list.filter(t=>t.part && !t.audio);
      let ok=0, bad=0;
      for(let i=0;i<L.length;i++){ say(`Скачиваю ${i+1} из ${L.length}: ${L[i].artist} — ${L[i].title}…`); if(await yEdFetch(L[i].id, true)) ok++; else bad++; }
      const all=YE.list.filter(t=>t.part), have=all.filter(t=>t.audio).length;
      say(L.length ? `Готово: скачано ${ok}${bad?`, не скачались ${bad} — отмечены ⚠, им загрузи mp3 вручную (Открыть → Править)`:''}. На Диске ${have} из ${all.length}.` : `Все ${all.length} треков участников уже на Диске.`);
      if(bad && !YE.open) b.closest('.card').querySelector('[data-yeda="toggle"]').click();
    }catch(e){ say(e.message||String(e)); }
    YE.dl=false; b.disabled=false; return;
  }
  if(a==='toggle'){
    YE.open=!YE.open; b.textContent=YE.open?'Свернуть':'Открыть';
    document.getElementById('yEdIn').style.display=YE.open?'block':'none';
    if(YE.open && !YE.list){ yEdDraw(); try{ YE.list=await call('yearEditList', P.key); }catch(e){ toast(e.message||String(e)); } yEdDraw(); }
    if(YE.open) yEdCovers();
    return;
  }
  if(a==='edit'){ YE.ed[id]=!YE.ed[id]; yEdRedraw(id); if(YE.ed[id] && YE.cv[id]===undefined) yEdCover(id); return; }
  if(a==='name'){
    const w=b.closest('[data-yedw]'), ar=w.querySelector('[data-yedn="a"]').value, ti=w.querySelector('[data-yedn="t"]').value;
    b.disabled=true;
    try{ yEdMerge(await call('yearEditName', P.key, id, ar, ti)); toast('Сохранено', true); }catch(e){ toast(e.message||String(e)); }
    yEdRedraw(id); return;
  }
  if(a==='clr'){
    b.disabled=true;
    try{ yEdMerge(await call('yearEditClear', P.key, id, b.dataset.x)); toast('Готово', true);
      if(b.dataset.x==='cover'){ delete YE.cv[id]; yEdCover(id); } if(b.dataset.x==='audio'){ delete YE.aud[id]; delete Y.aud[id]; } }
    catch(e){ toast(e.message||String(e)); }
    yEdRedraw(id); return;
  }
  if(a==='listen'){
    YE.aud[id]={loading:true}; yEdRedraw(id);
    try{
      const f=await call('yearAudio', P.key, id);
      if(!f) YE.aud[id]={err:'По ссылке не аудиофайл — загрузите свой mp3.'};
      else if(f.error) YE.aud[id]={err:f.error};
      else { const bin=atob(f.data), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); YE.aud[id]={url:URL.createObjectURL(new Blob([u],{type:f.type}))}; }
    }catch(e){ YE.aud[id]={err:e.message||String(e)}; }
    yEdRedraw(id); return;
  }
});
/* ---- звуки сцены и фоновая музыка (ведущий). Свой блок — не перерисовывается с панелью ---- */
const YS={ open:false, d:null, busy:{}, t:0 };
function ySndInit(st){
  const box=document.getElementById('ySndBox'); if(!box) return;
  if(!st.me.admin){ box.innerHTML=''; return; }
  if(box.dataset.on) return; box.dataset.on='1';
  box.innerHTML=`<div class="card y-snd"><div class="y-head"><h2 style="margin:0">🔊 Звуки и музыка сцены</h2><button class="btn" data-ysnd="toggle">Открыть</button></div>
    <div class="y-note">Играют на сцене OBS (источник сцены должен передавать звук в OBS). Фон — вне битв, в битве и пока ты включил трек года — стихает. Звуки — на переходах.</div>
    <div id="ySndIn" style="display:none"></div></div>`;
}
function ySndDraw(){
  const el=document.getElementById('ySndIn'), d=YS.d; if(!el) return;
  if(!d){ el.innerHTML='<div class="y-note">Загружаю…</div>'; return; }
  const vv=k=>{ const v=(d.vol||{})[k]; return v!=null ? v : (k==='bg'||k==='voteBg'||k==='revealBg' ? d.bg : d.sfx); };
  el.innerHTML=`<div class="y-btns" style="margin-top:0"><button class="btn ${d.bgOn?'':'primary'}" data-ysnd="bgOn">${d.bgOn?'Выключить фоновую музыку':'Включить фоновую музыку'}</button></div>
    <div class="sl"><label>Треки битв (все)</label><input type="range" min="0" max="100" value="${d.trk==null?100:d.trk}" data-ysl="trk"><b>${d.trk==null?100:d.trk}%</b></div>
    ${d.mute?'<div class="y-note" style="color:#ffd27a">Фон сейчас приглушён: играет трек года в твоём плеере. <button class="btn ghost" data-ysnd="unmute">Вернуть фон</button></div>':''}
    ${d.slots.map(x=>`<div class="row"><div class="nm">${esc(x.name)}<small class="${x.has?'on':''}">${x.has?'✓ загружен':'нет файла'}</small></div>
      ${x.has?`<span class="sv"><input type="range" min="0" max="100" value="${vv(x.k)}" data-ysv="${x.k}" title="Громкость на сцене"><b>${vv(x.k)}%</b></span>`:''}
      <label class="btn">${x.has?'Заменить':'Загрузить'}<input type="file" accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4" data-ysfile="${x.k}"></label>
      ${x.has?`<button class="btn" data-ysnd="test" data-k="${x.k}">▶</button><button class="btn ghost" data-ysnd="clr" data-k="${x.k}">Убрать</button>`:''}
      ${YS.busy[x.k]?`<span class="y-note" style="margin:0;color:#ffd27a">${esc(YS.busy[x.k])}</span>`:''}</div>`).join('')}
    <div class="y-note">mp3/wav/ogg до 20 МБ. Пустой слот — просто тишина в этом месте.</div>`;
}
async function ySndMute(on){ try{ await call('yearSoundSet', P.key, { mute:on }); if(YS.d){ YS.d.mute=on; ySndDraw(); } }catch(e){} }
document.addEventListener('input', ev=>{
  const r=ev.target.closest&&ev.target.closest('input[data-ysl]'); if(!r) return;
  const k=r.dataset.ysl, v=Number(r.value); r.nextElementSibling.textContent=v+'%'; if(YS.d) YS.d[k]=v;
  clearTimeout(YS.t); YS.t=setTimeout(()=>call('yearSoundSet', P.key, { [k]:v }).catch(e=>toast(e.message||String(e))), 400);
});
// громкость отдельного звука (data-ysv) и отдельного трека битвы в пульте (data-ytv)
const YV={ t:{} };
document.addEventListener('input', ev=>{
  const r=ev.target.closest&&ev.target.closest('input[data-ysv],input[data-ytv]'); if(!r) return;
  const v=Number(r.value), sv=r.dataset.ysv, tv=r.dataset.ytv, k=sv||tv; if(r.nextElementSibling) r.nextElementSibling.textContent=v+'%';
  if(sv && YS.d){ YS.d.vol=YS.d.vol||{}; YS.d.vol[sv]=v; }
  if(tv && Y.st && Y.st.audio){ Y.st.audio.tv=Y.st.audio.tv||{}; Y.st.audio.tv[tv]=v; }
  clearTimeout(YV.t[k]); YV.t[k]=setTimeout(()=>call('yearSoundSet', P.key, sv ? { vol:{ [sv]:v } } : { tv:{ [tv]:v } }).catch(e=>toast(e.message||String(e))), 350);
});
document.addEventListener('change', async ev=>{
  const inp=ev.target.closest&&ev.target.closest('input[data-ysfile]'); if(!inp||!inp.files||!inp.files[0]) return;
  const k=inp.dataset.ysfile, f=inp.files[0];
  if(f.size>20*1048576){ toast('Файл больше 20 МБ'); return; }
  YS.busy[k]='Загружаю…'; ySndDraw();
  try{ const b64=await yEdRead(f); YS.d=await call('yearSoundFile', P.key, k, { b64, mime:f.type, name:f.name }); toast('Загружено', true); }
  catch(e){ toast(e.message||String(e)); }
  delete YS.busy[k]; ySndDraw();
});
document.addEventListener('click', async ev=>{
  const b=ev.target.closest('button[data-ysnd]'); if(!b) return;
  const a=b.dataset.ysnd, k=b.dataset.k;
  if(a==='toggle'){
    YS.open=!YS.open; b.textContent=YS.open?'Свернуть':'Открыть';
    document.getElementById('ySndIn').style.display=YS.open?'block':'none';
    if(YS.open){ ySndDraw(); try{ YS.d=await call('yearSounds', P.key); }catch(e){ toast(e.message||String(e)); } ySndDraw(); }
    return;
  }
  if(a==='bgOn'){ const on=!YS.d.bgOn; b.disabled=true; try{ await call('yearSoundSet', P.key, { bgOn:on }); YS.d.bgOn=on; }catch(e){ toast(e.message||String(e)); } ySndDraw(); return; }
  if(a==='unmute'){ await ySndMute(false); return; }
  if(a==='clr'){ b.disabled=true; try{ YS.d=await call('yearSoundClear', P.key, k); }catch(e){ toast(e.message||String(e)); } ySndDraw(); return; }
  if(a==='test'){   // прослушать у себя (на сцену не идёт)
    b.disabled=true;
    try{ const f=await call('getYearSound', k); if(f&&f.data){ const bin=atob(f.data), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); const au=new Audio(URL.createObjectURL(new Blob([u],{type:f.type}))); const vs=document.querySelector(`input[data-ysv="${k}"]`); au.volume=vs?Number(vs.value)/100:.8; au.play(); setTimeout(()=>au.pause(), 15000); } }
    catch(e){ toast(e.message||String(e)); }
    b.disabled=false; return;
  }
});
