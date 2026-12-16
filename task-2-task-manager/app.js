const CATS=['Work','Personal','Study','Other'],THEME='nudge.theme',FOCUS=1500;const KEY='nudge.tasks.v1';
const $=s=>document.querySelector(s);
let tasks=load(),filter='all',fcat='all',q='',editing=null,focus=null,lastDel=null,lastAll=null,tT=0,drag=null;

function load(){try{const r=localStorage.getItem(KEY);const a=r?JSON.parse(r):[];return Array.isArray(a)?a:[]}catch(e){return[]}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(tasks))}catch(e){}}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>{const d=new Date();d.setHours(0,0,0,0);return d};
const plus=n=>{const d=today();d.setDate(d.getDate()+n);return iso(d)};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* Natural-language quick add: "#work", "tomorrow", "friday", "in 3 days", "2026-12-31" */
function parse(text){
  let cat=null,due=null,pri=0,t=text;
  if(/(^| )!(?= |$)/.test(t)){pri=2;t=t.replace(/(^| )!(?= |$)/g,' ')}
  t=t.replace(/#(\w+)/g,(m,w)=>{const c=CATS.find(c=>c.toLowerCase().startsWith(w.toLowerCase()));if(c){cat=c;return ''}return m});
  const days=['sun','mon','tue','wed','thu','fri','sat'];
  const rules=[
    [/\b(\d{4}-\d{2}-\d{2})\b/i,m=>m[1]],
    [/\bin (\d+) days?\b/i,m=>plus(+m[1])],
    [/\b(today|tonight)\b/i,()=>plus(0)],
    [/\b(tomorrow|tmrw)\b/i,()=>plus(1)],
    [/\bnext week\b/i,()=>plus(7)],
    [/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i,m=>{const k=days.indexOf(m[1].toLowerCase().slice(0,3));let n=(k-today().getDay()+7)%7;return plus(n||7)}]
  ];
  for(const [re,fn] of rules){const m=t.match(re);if(m){due=fn(m);t=t.replace(re,'');break}}
  return{title:t.replace(/\s+/g,' ').trim(),cat,due,pri};
}
function dueLabel(d){
  const n=Math.round((new Date(d+'T00:00')-today())/864e5);
  if(n===0)return['Today','today'];if(n===1)return['Tomorrow',''];if(n===-1)return['Yesterday · overdue','late'];
  if(n<0)return[-n+' days overdue','late'];
  const dt=new Date(d+'T00:00');
  return[n<7?dt.toLocaleDateString(undefined,{weekday:'long'}):dt.toLocaleDateString(undefined,{day:'numeric',month:'short'}),''];
}
const fmt=s=>s<60?s+'s':Math.round(s/60)+' min';

/* ---------- actions ---------- */
function addTask(){
  const inp=$('#add'),p=parse(inp.value);
  if(!p.title){inp.focus();return}
  tasks.unshift({id:uid(),title:p.title,cat:p.cat||$('#cat').value,due:p.due||$('#due').value||'',done:false,doing:false,pri:p.pri||+$('#pri').value,created:Date.now(),doneAt:0,focusSecs:0});
  inp.value='';$('#due').value='';hint();save();render();
}
function toggle(id,el){
  const t=tasks.find(t=>t.id===id);if(!t)return;
  t.done=!t.done;t.doneAt=t.done?Date.now():0;t.doing=false;
  if(t.done&&el)burst(el,getComputedStyle(el).borderTopColor);
  if(t.done&&focus&&focus.id===id)stopFocus();
  save();render();
}
function del(id){
  const i=tasks.findIndex(t=>t.id===id);if(i<0)return;
  lastDel={t:tasks[i],i};lastAll=null;tasks.splice(i,1);save();render();
  if(focus&&focus.id===id)stopFocus();
  toast('Task deleted');
}
function toast(m){$('#tmsg').textContent=m;$('#toast').classList.add('on');clearTimeout(tT);tT=setTimeout(()=>$('#toast').classList.remove('on'),5000)}
function burst(el,color){
  const r=el.getBoundingClientRect();
  for(let i=0;i<12;i++){const s=document.createElement('span'),a=i/12*6.28,d=24+Math.random()*28;
    s.className='p';s.style.cssText=`left:${r.left+r.width/2}px;top:${r.top+r.height/2}px;background:${color};--dx:${Math.cos(a)*d}px;--dy:${Math.sin(a)*d}px`;
    document.body.appendChild(s);setTimeout(()=>s.remove(),700)}
}

/* ---------- focus timer ---------- */
function startFocus(id){
  if(focus)stopFocus();
  const tt=tasks.find(t=>t.id===id);if(tt&&!tt.done){tt.doing=true;save()}
  focus={id,left:FOCUS,iv:setInterval(()=>{focus.left--;if(focus.left<=0){stopFocus(true)}else showFocus()},1000)};
  showFocus();
}
function stopFocus(finished){
  if(!focus)return;
  clearInterval(focus.iv);
  const t=tasks.find(t=>t.id===focus.id),spent=FOCUS-Math.max(focus.left,0);
  if(t){t.focusSecs=(t.focusSecs||0)+spent;save()}
  focus=null;$('#focus').classList.remove('on');render();
  if(finished)toast('Focus session complete. Take a break!');
}
function showFocus(){
  const t=tasks.find(t=>t.id===focus.id);
  $('#focus').classList.add('on');$('#fn').textContent=t?t.title:'';
  $('#ft').textContent=String(Math.floor(focus.left/60)).padStart(2,'0')+':'+String(focus.left%60).padStart(2,'0');
}

/* ---------- rendering ---------- */
function streak(){
  const days=new Set(tasks.filter(t=>t.doneAt).map(t=>iso(new Date(t.doneAt))));
  let n=0,d=today();if(!days.has(iso(d)))d.setDate(d.getDate()-1);
  while(days.has(iso(d))){n++;d.setDate(d.getDate()-1)}return n;
}
function render(){
  const total=tasks.length,done=tasks.filter(t=>t.done).length,pct=total?Math.round(done/total*100):0;
  $('#pct').textContent=pct+'%';$('#arc').style.strokeDashoffset=163.4*(1-pct/100);
  const late=tasks.filter(t=>!t.done&&t.due&&t.due<plus(0)).length,fs=tasks.reduce((a,t)=>a+(t.focusSecs||0),0);
  $('#stats').innerHTML=`<span class="stat"><b>${done}</b> of ${total} done</span><span class="stat"><b>${streak()}</b> day streak</span><span class="stat"><b>${late}</b> overdue</span><span class="stat"><b>${fmt(fs)}</b> focused</span>`;
  const qq=q.toLowerCase();
  const vis=tasks.filter(t=>(filter==='all'||(filter==='done')===t.done)&&(fcat==='all'||t.cat===fcat)&&(!qq||t.title.toLowerCase().includes(qq)));
  $('#list').innerHTML=vis.length?vis.map(row).join(''):`<li class="empty"><b>${total?'Nothing matches':'Your list is empty'}</b>${total?'Change the filter or search.':'Type a task above and press Enter. Add “tomorrow” or “#study” to set a date or category.'}</li>`;
  $('#left').textContent=tasks.filter(t=>!t.done).length+' left to do';
  extra();
}
function row(t){
  if(editing===t.id)return`<li class="task" data-id="${t.id}" data-cat="${t.cat}"><div class="edit"><input type="text" value="${esc(t.title)}" data-k="title" aria-label="Edit title"><select data-k="cat">${CATS.map(c=>`<option${c===t.cat?' selected':''}>${c}</option>`).join('')}</select><input type="date" value="${t.due}" data-k="due"><button class="go" data-act="save">Save</button><button data-act="cancel">Cancel</button></div></li>`;
  const dl=t.due?dueLabel(t.due):null,run=focus&&focus.id===t.id;
  return`<li class="task${t.done?' done':''}" data-id="${t.id}" data-cat="${t.cat}" draggable="true">
<button class="chk" data-act="toggle" aria-label="${t.done?'Mark active':'Mark complete'}">✓</button>
<div class="body"><div class="title">${esc(t.title)}</div><div class="meta"><span class="pill cat">${t.cat}</span>${t.pri===2?`<span class='pill late'>High</span>`:''}${dl?`<span class="pill ${t.done?'':dl[1]}">${dl[0]}</span>`:''}${t.focusSecs?`<span class="pill">${fmt(t.focusSecs)} focused</span>`:''}</div></div>
<div class="acts">${t.done?'':`<button data-act="focus" aria-label="Start focus timer" title="25-minute focus">${run?'●':'▶'}</button>`}<button data-act="edit" aria-label="Edit" title="Edit">✎</button><button data-act="del" aria-label="Delete" title="Delete">✕</button></div></li>`;
}
function hint(){
  const p=parse($('#add').value),h=$('#hint');
  if(!$('#add').value.trim()){h.textContent='Tip: press / anywhere to jump here.';return}
  h.innerHTML='Nudge understood: '+[p.cat?`<mark>${p.cat}</mark>`:'',p.due?`<mark>${dueLabel(p.due)[0]}</mark>`:''].join('')||'';
  if(!p.cat&&!p.due)h.textContent='No category or date spotted. The pickers below will be used.';
}

/* ---------- events ---------- */
$('#cat').innerHTML=CATS.map(c=>`<option>${c}</option>`).join('');
$('#fcat').innerHTML='<option value="all">All categories</option>'+CATS.map(c=>`<option>${c}</option>`).join('');
$('#add').addEventListener('input',hint);
$('#add').addEventListener('keydown',e=>{if(e.key==='Enter')addTask();if(e.key==='Escape'){e.target.value='';hint()}});
$('#go').onclick=addTask;
$('#seg').onclick=e=>{const b=e.target.closest('button');if(!b)return;filter=b.dataset.f;document.querySelectorAll('#seg button').forEach(x=>x.setAttribute('aria-pressed',x===b));render()};
$('#fcat').onchange=e=>{fcat=e.target.value;render()};
$('#q').oninput=e=>{q=e.target.value;render()};
$('#clear').onclick=()=>{const n=tasks.filter(t=>t.done).length;if(!n)return;tasks=tasks.filter(t=>!t.done);save();render();toast(n+' completed task'+(n>1?'s':'')+' cleared')};
$('#undo').onclick=()=>{if(lastAll){tasks=lastAll;lastAll=null;lastDel=null;save();render()}else if(lastDel){tasks.splice(lastDel.i,0,lastDel.t);lastDel=null;save();render()}$('#toast').classList.remove('on')};
$('#fstop').onclick=()=>stopFocus();
$('#list').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const li=b.closest('.task'),id=li.dataset.id,a=b.dataset.act;
  if(a==='toggle')toggle(id,b);
  else if(a==='del')del(id);
  else if(a==='edit'){editing=id;render();const i=document.querySelector('.edit input[type=text]');i&&i.focus()}
  else if(a==='cancel'){editing=null;render()}
  else if(a==='focus'){focus&&focus.id===id?stopFocus():startFocus(id);render()}
  else if(a==='save')saveEdit(li,id);
});
$('#list').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.k==='title')saveEdit(e.target.closest('.task'),e.target.closest('.task').dataset.id);if(e.key==='Escape'&&editing){editing=null;render()}});
function saveEdit(li,id){
  const t=tasks.find(t=>t.id===id),v=k=>li.querySelector(`[data-k=${k}]`).value;
  if(v('title').trim()){t.title=v('title').trim();t.cat=v('cat');t.due=v('due')}
  editing=null;save();render();
}
/* drag and drop reorder */
$('#list').addEventListener('dragstart',e=>{const li=e.target.closest('.task');if(!li)return;drag=li.dataset.id;li.classList.add('drag');e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',drag)}catch(x){}});
$('#list').addEventListener('dragend',()=>{drag=null;render()});
$('#list').addEventListener('dragover',e=>{const li=e.target.closest('.task');if(!li||!drag)return;e.preventDefault();document.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));li.classList.add('over')});
$('#list').addEventListener('drop',e=>{
  const li=e.target.closest('.task');if(!li||!drag)return;e.preventDefault();
  const from=tasks.findIndex(t=>t.id===drag),to=tasks.findIndex(t=>t.id===li.dataset.id);
  if(from>-1&&to>-1&&from!==to){const [m]=tasks.splice(from,1);tasks.splice(to,0,m);save()}
});
/* backup */
$('#backup').onclick=()=>{const b=$('#bk');b.classList.toggle('on');$('#bkt').value=JSON.stringify(tasks)};
$('#bkcopy').onclick=async()=>{$('#bkt').value=JSON.stringify(tasks);try{await navigator.clipboard.writeText($('#bkt').value);$('#bkmsg').textContent='Copied.'}catch(e){$('#bkt').select();$('#bkmsg').textContent='Select all and copy.'}};
$('#bkimp').onclick=()=>{try{const a=JSON.parse($('#bkt').value);if(!Array.isArray(a))throw 0;tasks=a.filter(t=>t&&t.id&&t.title);save();render();$('#bkmsg').textContent='Imported '+tasks.length+' tasks.'}catch(e){$('#bkmsg').textContent='That text isn’t valid Nudge data.'}};
/* theme */
function setTheme(t){document.documentElement.dataset.theme=t;try{localStorage.setItem(THEME,t)}catch(e){}}
try{const t=localStorage.getItem(THEME);if(t)document.documentElement.dataset.theme=t}catch(e){}
$('#theme').onclick=()=>{const dark=document.documentElement.dataset.theme?document.documentElement.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches;setTheme(dark?'light':'dark')};
document.addEventListener('keydown',e=>{if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();location.hash='tasks';setTimeout(()=>$('#add').focus(),0)}});
addEventListener('beforeunload',()=>{if(focus)stopFocus()});
/* ---------- multi-page views ---------- */
const VIEWS=['home','tasks','board','calendar','insights'];let view='home',calM=new Date(),bdrag=null;calM.setDate(1);
const colOf=t=>t.done?'done':t.doing?'doing':'todo';
function route(){const h=location.hash.slice(1);view=VIEWS.includes(h)?h:'home';
  document.querySelectorAll('.view').forEach(s=>s.hidden=s.id!=='v-'+view);
  document.querySelectorAll('nav a').forEach(a=>a.setAttribute('aria-current',a.dataset.v===view?'page':'false'));
  render();scrollTo(0,0)}
addEventListener('hashchange',route);
function extra(){const f={home:home,board:board,calendar:cal,insights:ins}[view];if(f)f()}
function home(){
  const a=tasks.filter(t=>!t.done).sort((x,y)=>(x.due||'9')<(y.due||'9')?-1:1).slice(0,5);
  $('#hnext').innerHTML=a.length?a.map(t=>`<li class='task' data-cat='${t.cat}' style='margin-bottom:8px'><div class='body'><div class='title'>${esc(t.title)}</div><div class='meta'>${t.due?`<span class='pill ${dueLabel(t.due)[1]}'>${dueLabel(t.due)[0]}</span>`:''}</div></div></li>`).join(''):`<li class='sub'>Nothing pending. Open Tasks and add your first one.</li>`;
}
function board(){
  $('#bcols').innerHTML=[['todo','To do'],['doing','In progress'],['done','Done']].map(([k,n])=>{
    const it=tasks.filter(t=>colOf(t)===k);
    return`<div class='col' data-col='${k}'><h3>${n}<span>${it.length}</span></h3>${it.map(t=>`<div class='card' draggable='true' data-id='${t.id}' data-cat='${t.cat}'><b>${esc(t.title)}</b><div class='meta'><span class='pill cat'>${t.cat}</span>${t.pri===2?`<span class='pill late'>High</span>`:''}${t.due?`<span class='pill ${t.done?'':dueLabel(t.due)[1]}'>${dueLabel(t.due)[0]}</span>`:''}</div></div>`).join('')||`<p class='sub'>Drop tasks here</p>`}</div>`}).join('');
}
const bc=$('#bcols');
bc.addEventListener('dragstart',e=>{const c=e.target.closest('.card');if(c)bdrag=c.dataset.id});
bc.addEventListener('dragover',e=>{const c=e.target.closest('.col');if(c&&bdrag){e.preventDefault();c.classList.add('over')}});
bc.addEventListener('dragleave',e=>{const c=e.target.closest('.col');if(c)c.classList.remove('over')});
bc.addEventListener('dragend',()=>{bdrag=null;render()});
bc.addEventListener('drop',e=>{
  const c=e.target.closest('.col'),t=tasks.find(t=>t.id===bdrag);if(!c||!t)return;e.preventDefault();
  const k=c.dataset.col,was=t.done;t.done=k==='done';t.doing=k==='doing';t.doneAt=t.done?(was?t.doneAt:Date.now()):0;
  bdrag=null;save();render();
});
function cal(){
  const y=calM.getFullYear(),m=calM.getMonth(),first=new Date(y,m,1).getDay(),n=new Date(y,m+1,0).getDate();
  $('#cmon').textContent=calM.toLocaleDateString(undefined,{month:'long',year:'numeric'});
  let h=['S','M','T','W','T','F','S'].map(d=>`<i class='dow'>${d}</i>`).join('');
  for(let i=0;i<first;i++)h+='<i></i>';
  for(let d=1;d<=n;d++){const k=iso(new Date(y,m,d)),ts=tasks.filter(t=>t.due===k);
    h+=`<button class='day${k===plus(0)?' now':''}' data-d='${k}'><span>${d}</span>${ts.slice(0,3).map(t=>`<em data-cat='${t.cat}' class='${t.done?'x':''}'>${esc(t.title)}</em>`).join('')}${ts.length>3?`<small>+${ts.length-3} more</small>`:''}</button>`}
  $('#cgrid').innerHTML=h;
}
$('#cprev').onclick=()=>{calM.setMonth(calM.getMonth()-1);cal()};
$('#cnext').onclick=()=>{calM.setMonth(calM.getMonth()+1);cal()};
$('#cgrid').onclick=e=>{const d=e.target.closest('.day');if(!d)return;$('#due').value=d.dataset.d;location.hash='tasks';setTimeout(()=>$('#add').focus(),0)};
function ins(){
  const days=[...Array(7)].map((_,i)=>{const d=today();d.setDate(d.getDate()-6+i);return d}),
  cnt=days.map(d=>tasks.filter(t=>t.doneAt&&iso(new Date(t.doneAt))===iso(d)).length),mx=Math.max(1,...cnt);
  $('#bars').innerHTML=`<svg viewBox='0 0 280 120' role='img' aria-label='Tasks completed per day'>`+cnt.map((c,i)=>{const h=c/mx*80;return`<rect x='${i*40+6}' y='${100-h}' width='28' height='${h}' rx='6' fill='var(--acc)'/><text x='${i*40+20}' y='${95-h}' text-anchor='middle' font-size='10' fill='var(--ink)'>${c||''}</text><text x='${i*40+20}' y='116' text-anchor='middle' font-size='10' fill='var(--mute)'>${days[i].toLocaleDateString(undefined,{weekday:'short'}).slice(0,2)}</text>`}).join('')+'</svg>';
  const n=tasks.length;let off=0;
  $('#donut').innerHTML=`<svg viewBox='0 0 120 120' width='140' height='140' role='img' aria-label='Tasks by category'><circle cx='60' cy='60' r='40' fill='none' stroke='var(--line)' stroke-width='18'/>${CATS.map(c=>{const k=tasks.filter(t=>t.cat===c).length,l=n?k/n*251.3:0,s=`<circle cx='60' cy='60' r='40' fill='none' stroke='var(--c-${c})' stroke-width='18' stroke-dasharray='${l} ${251.3-l}' stroke-dashoffset='${-off}' transform='rotate(-90 60 60)'/>`;off+=l;return s}).join('')}</svg><div class='leg'>${CATS.map(c=>`<span data-cat='${c}'><i></i>${c}: ${tasks.filter(t=>t.cat===c).length}</span>`).join('')}</div>`;
  const dn=tasks.filter(t=>t.done).length,ov=tasks.filter(t=>!t.done&&t.due&&t.due<plus(0)).length,hi=tasks.filter(t=>!t.done&&t.pri===2).length,fs=tasks.reduce((a,t)=>a+(t.focusSecs||0),0);
  $('#kpi').innerHTML=`<span class='stat'><b>${n?Math.round(dn/n*100):0}%</b> completion rate</span><span class='stat'><b>${ov}</b> overdue</span><span class='stat'><b>${hi}</b> high priority open</span><span class='stat'><b>${fmt(fs)}</b> focused in total</span>`;
}
/* ---------- header and footer actions ---------- */
$('#navnew').onclick=()=>{location.hash='tasks';setTimeout(()=>$('#add').focus(),0)};
$('#top').onclick=()=>scrollTo({top:0,behavior:'smooth'});
/* sample data: one week of history so every page has something to show */
function sampleTasks(){
  const at=(n,h)=>{const d=new Date();d.setDate(d.getDate()-n);d.setHours(h,0,0,0);return d.getTime()};
  const mk=(title,cat,due,o)=>Object.assign({id:uid(),title,cat,due,done:false,doing:false,pri:0,created:Date.now(),doneAt:0,focusSecs:0,demo:true},o||{});
  const dn=(title,cat,n,h,o)=>mk(title,cat,plus(-n),Object.assign({done:true,doneAt:at(n,h)},o||{}));
  return[
    mk('Submit internship report','Work',plus(2),{pri:2}),
    mk('Prepare project demo slides','Work',plus(1),{doing:true,focusSecs:1500}),
    mk('Fix bug in task filter','Work',plus(-1),{pri:2}),
    mk('Revise JavaScript chapter 4','Study',plus(0),{pri:2}),
    mk('Read MDN localStorage docs','Study',plus(5)),
    mk('Buy groceries','Personal',plus(1)),
    mk('Call family','Personal',plus(3)),
    mk('Write README for the repo','Other',plus(4)),
    dn('Set up project folder','Work',0,9,{focusSecs:1500}),dn('Plan the week','Personal',0,10),
    dn('Design the task list UI','Work',1,15,{focusSecs:3000}),
    dn('Finish DOM assignment','Study',2,11),dn('Push code to GitHub','Work',2,16),dn('Pay electricity bill','Personal',2,18),
    dn('Watch CSS animations tutorial','Study',3,14,{focusSecs:1500}),dn('Reply to mentor email','Work',3,17),
    dn('Gym session','Personal',5,7),
    dn('Read HTML5 semantics notes','Study',6,10),dn('Install VS Code extensions','Other',6,12)
  ];
}
function loadSample(){
  stopFocus();lastAll=tasks.slice();lastDel=null;
  tasks=tasks.filter(t=>!t.demo).concat(sampleTasks());
  save();render();toast('Sample data loaded');
}
function clearAll(){
  if(!tasks.length)return;
  stopFocus();lastAll=tasks.slice();lastDel=null;tasks=[];save();render();toast('All tasks cleared');
}
$('#sample').onclick=loadSample;
$('#clearall').onclick=clearAll;
$('#hsample').onclick=()=>{loadSample();location.hash='tasks'};
$('#yr').textContent=new Date().getFullYear();
hint();route();
