function parseCapture(text){
  const parts=String(text||'').split(/\s*(?:,|;|\band then\b|\bthen\b|\band\b)\s*/i).map(s=>s.trim()).filter(Boolean);
  return parts.map(raw=>{
    const s=raw.toLowerCase(); let type='task',value=null,unit=null;
    const num=s.match(/(\d+(?:\.\d+)?)/); if(num)value=parseFloat(num[1]);
    if(/water|hydrat|glass/.test(s)){type='water';unit=/ml/.test(s)?'ml':'glasses';if(unit==='glasses'&&value)value=value*250,unit='ml';if(!value)value=250,unit='ml';}
    else if(/vitamin|supplement|omega|magnesium|protein powder|creatine|tablet/.test(s))type='supplement';
    else if(/ran|run|gym|workout|yoga|walk|steps|swim|cycle|lift|stretch/.test(s)){type='workout';unit=/step/.test(s)?'steps':'min';}
    else if(/ate|eat|breakfast|lunch|dinner|snack|meal|salad|eggs|oats/.test(s))type='food';
    else if(/read|book|pages|chapter/.test(s)){type='book';unit='pages';}
    else if(/^(email|message|ping|send|write|reply|follow up|schedule|book|prepare|review|finish|complete|submit|pay|buy|fix|update|draft)\b/.test(s))type='task';
    else if(/call|meet|coffee with/.test(s))type='people';
    else if(/goal|target|save|learn|build .*by|finish .*by/.test(s))type='goal';
    const urgent=/urgent|asap|today|deadline|must/.test(s), important=/important|priority|key|critical|board|client|launch/.test(s);
    const time=(s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/)||[])[0]||null;
    const mins=s.match(/(\d+)\s*(min|mins|minutes|hour|hr)/); const duration=mins?(mins[2].startsWith('h')?+mins[1]*60:+mins[1]):(type==='task'?30:null);
    return {raw,type,value,unit,urgent,important,time,duration,done:false,id:Math.random().toString(36).slice(2,9)};
  });
}
function priorityScore(t,readiness=70){
  let s=40+(t.urgent?30:0)+(t.important?25:0);
  if(t.duration&&t.duration<=15)s+=8; if(readiness<45&&t.duration>60)s-=18; if(readiness>75&&t.important)s+=8;
  return Math.max(0,Math.min(100,Math.round(s)));
}
function readinessScore({sleep=7,energy=6,mood=6,waterMl=0,workoutMin=0}={}){
  const s=(sleep/9)*30+(energy/10)*30+(mood/10)*20+Math.min(waterMl/2000,1)*10+Math.min(workoutMin/45,1)*10;
  return Math.max(0,Math.min(100,Math.round(s)));
}
function habitRisk({streak=0,missedLast7=0,doneToday=false}={}){
  let r=missedLast7*14-(doneToday?25:10)-Math.min(streak,14)*1.5;
  r=Math.max(0,Math.min(100,Math.round(r)));
  return {risk:r,label:r>=60?'High':r>=30?'Watch':'Stable'};
}
function goalForecast({current=0,target=100,perDay=1}={}){
  if(perDay<=0)return{days:null,eta:null,pct:Math.round(current/target*100)};
  const days=Math.max(0,Math.ceil((target-current)/perDay));
  const eta=new Date(Date.now()+days*864e5).toISOString().slice(0,10);
  return{days,eta,pct:Math.min(100,Math.round(current/target*100))};
}
function adaptivePlan(tasks,readiness=70,startHour=9){
  const sorted=[...tasks].filter(t=>!t.done).sort((a,b)=>priorityScore(b,readiness)-priorityScore(a,readiness));
  let cursor=startHour*60; const cap=readiness<45?240:readiness<70?360:480; let used=0;
  return sorted.map(t=>{const dur=Math.min(t.duration||30,readiness<45?45:90);const start=cursor;cursor+=dur+10;used+=dur;
    return{...t,score:priorityScore(t,readiness),start:`${String(Math.floor(start/60)).padStart(2,'0')}:${String(start%60).padStart(2,'0')}`,plannedMin:dur,defer:used>cap};});
}
function weeklyInsights(days=[]){
  const n=days.length||1,sum=k=>days.reduce((a,d)=>a+(d[k]||0),0);
  const tasks=sum('tasksDone'),water=Math.round(sum('waterMl')/n),workouts=days.filter(d=>d.workoutMin>0).length,pages=sum('pages');
  const best=days.reduce((b,d)=>(d.tasksDone>(b?.tasksDone??-1)?d:b),null);
  return{tasksDone:tasks,avgWaterMl:water,workoutDays:workouts,pages,bestDay:best?best.date:null,
    headline:workouts>=4?'Movement is carrying your week.':water<1200?'Hydration is the easiest win this week.':'Consistency beats intensity this week.'};
}
function progressPct(items){if(!items.length)return 0;return Math.round(items.filter(i=>i.done).length/items.length*100);}
function sortTasks(tasks,readiness=70){return [...tasks].sort((a,b)=>(a.done-b.done)||(priorityScore(b,readiness)-priorityScore(a,readiness)));}

const $=id=>document.getElementById(id);
const SAMPLE='Finish board deck urgent 60 min, drank 750ml water, took vitamin D, ran 30 min, read 20 pages, call Priya, ate salad lunch, review launch plan important 45 min';
function sampleItems(){const a=parseCapture(SAMPLE);a.forEach(i=>{if(['water','supplement','workout','food'].includes(i.type))i.done=true;});return a;}
let state=JSON.parse(localStorage.getItem('dayorbit-v2')||'null')||{items:sampleItems(),profile:'',sleep:7,energy:6,mood:6,history:[
{date:'Mon',tasksDone:5,waterMl:1800,workoutMin:30,pages:18},{date:'Tue',tasksDone:4,waterMl:1400,workoutMin:0,pages:10},
{date:'Wed',tasksDone:7,waterMl:2100,workoutMin:45,pages:25},{date:'Thu',tasksDone:3,waterMl:1100,workoutMin:20,pages:6},
{date:'Fri',tasksDone:6,waterMl:1900,workoutMin:0,pages:15},{date:'Sat',tasksDone:4,waterMl:1600,workoutMin:60,pages:30}]};
function save(){localStorage.setItem('dayorbit-v2',JSON.stringify(state));}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function displayText(raw){return String(raw||'').replace(/\s*\b\d+\s*(?:min|mins|minutes|hour|hr)\b/i,'').replace(/\s{2,}/g,' ').trim();}
const icons={task:'✓',water:'💧',supplement:'💊',workout:'🏃',food:'🥗',book:'📖',people:'🤝',goal:'🎯'};
function totals(){const t={water:0,workout:0,pages:0};state.items.forEach(i=>{if(i.type==='water')t.water+=i.value||0;if(i.type==='workout')t.workout+=i.value||0;if(i.type==='book')t.pages+=i.value||0;});return t;}
function render(){
 $('profile').value=state.profile||'';$('greet').textContent=state.profile?`Good day, ${state.profile}.`:'Tell your day in one sentence.';
 ['sleep','energy','mood'].forEach(k=>{$(k).value=state[k];$(k+'V').textContent=k==='sleep'?state[k]+' h':state[k]+' / 10';});
 const t=totals(),ready=readinessScore({sleep:+state.sleep,energy:+state.energy,mood:+state.mood,waterMl:t.water,workoutMin:t.workout});
 $('ready').textContent=ready;$('readyNote').textContent=ready>=75?'Strong day. Protect the big task.':ready>=50?'Steady. Short wins first.':'Low battery. Lighter plan applied.';
 const pct=progressPct(state.items);$('ringTxt').textContent=pct+'%';$('ring').style.strokeDashoffset=352-(352*pct/100);
 const tasks=state.items.filter(i=>i.type==='task');
 $('tasks').innerHTML=tasks.length?sortTasks(tasks,ready).map(i=>`<div class="item"><label class="check"><input type="checkbox" data-id="${i.id}" aria-label="Mark done: ${esc(i.raw)}" ${i.done?'checked':''}></label><span>${esc(i.raw)}</span><span class="score">${priorityScore(i,ready)}</span></div>`).join(''):'<p class="muted">No tasks yet. Capture your day above.</p>';
 const plan=adaptivePlan(tasks,ready);
 $('plan').innerHTML=plan.length?plan.map(p=>`<div class="item"><b>${p.start}</b><span>${esc(displayText(p.raw))} · ${p.plannedMin} min${p.defer?' · defer if tired':''}</span><span class="score">${p.score}</span></div>`).join(''):'<p class="muted">Your adaptive schedule appears here, sized to your readiness.</p>';
 const risk=habitRisk({streak:6,missedLast7:t.workout?1:3,doneToday:t.workout>0});
 $('health').innerHTML=`<p>💧 Water <b>${t.water} ml</b> / 2000</p><div class="bar"><i style="width:${Math.min(100,t.water/20)}%"></i></div>
 <p>🏃 Movement <b>${t.workout} min</b> · habit risk <b>${risk.label} (${risk.risk})</b></p>
 ${state.items.filter(i=>['supplement','food','workout','water'].includes(i.type)).map(i=>`<div class="item"><span>${icons[i.type]} ${esc(i.raw)}</span></div>`).join('')||'<p class="muted">Log water, food, supplements and workouts in one sentence.</p>'}`;
 const fc=goalForecast({current:Math.min(100,t.pages*2+state.items.filter(i=>i.done).length*5),target:100,perDay:8});
 $('life').innerHTML=(state.items.filter(i=>['book','people','goal'].includes(i.type)).map(i=>`<div class="item"><label class="check"><input type="checkbox" data-id="${i.id}" aria-label="Mark done: ${esc(i.raw)}" ${i.done?'checked':''}></label><span>${icons[i.type]} ${esc(i.raw)}</span></div>`).join('')||'<p class="muted">Books, people and goals land here.</p>')
 +`<p style="margin-top:14px">🎯 Goal forecast: <b>${fc.pct}%</b> there, ETA <b>${fc.eta||'—'}</b> (${fc.days??'—'} days at current pace)</p><div class="bar"><i style="width:${fc.pct}%"></i></div><p class="muted">🔥 Streak: 6 days · keep the orbit unbroken.</p>`;
 const w=weeklyInsights([...state.history,{date:'Today',tasksDone:tasks.filter(i=>i.done).length,waterMl:t.water,workoutMin:t.workout,pages:t.pages}]);
 $('weekly').innerHTML=`<p><b>${w.headline}</b></p><p class="muted">${w.tasksDone} tasks done · avg ${w.avgWaterMl} ml water · ${w.workoutDays} movement days · ${w.pages} pages read · best day ${w.bestDay||'—'}.</p><p class="muted">Sample history included so insights work instantly. Export, import or clear anytime.</p>`;
 document.querySelectorAll('input[type=checkbox][data-id]').forEach(c=>c.onchange=()=>{const i=state.items.find(x=>x.id===c.dataset.id);if(i)i.done=c.checked;save();render();});
 save();
}
$('cap').oninput=()=>{$('preview').innerHTML=parseCapture($('cap').value).map(i=>`<span class="chip">${icons[i.type]} ${i.type}: ${esc(i.raw)}</span>`).join('');};
function add(){const items=parseCapture($('cap').value);if(!items.length)return;state.items.push(...items);$('cap').value='';$('preview').innerHTML='';render();}
$('add').onclick=add;$('cap').onkeydown=e=>{if(e.key==='Enter')add();};
$('sample').onclick=()=>{state.items=sampleItems();$('cap').value='';$('preview').innerHTML='';render();};
['sleep','energy','mood'].forEach(k=>$(k).oninput=()=>{state[k]=+$(k).value;render();});
$('profile').oninput=()=>{state.profile=$('profile').value;render();};
function applyTheme(t,persist){document.documentElement.dataset.theme=t;const b=$('theme');b.setAttribute('aria-pressed',String(t==='light'));b.textContent=t==='light'?'Dark theme':'Light theme';b.setAttribute('aria-label',t==='light'?'Switch to dark theme':'Switch to light theme');if(persist)try{localStorage.setItem('dayorbit-theme',t);}catch(e){}}
applyTheme(document.documentElement.dataset.theme==='light'?'light':'dark',false);
$('theme').onclick=()=>applyTheme(document.documentElement.dataset.theme==='light'?'dark':'light',true);
try{matchMedia('(prefers-color-scheme: light)').addEventListener('change',e=>{let saved=null;try{saved=localStorage.getItem('dayorbit-theme');}catch(_){}if(saved!=='light'&&saved!=='dark')applyTheme(e.matches?'light':'dark',false);});}catch(e){}
$('clear').onclick=()=>{state.items=[];$('cap').value='';$('preview').innerHTML='';render();};
$('export').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.download='dayorbit-export.json';a.click();};
$('import').onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(txt=>{try{state={...state,...JSON.parse(txt)};render();}catch{alert('That file is not a DayOrbit export.');}});};
let secs=1500,int=null;function showT(){$('timer').textContent=`${String(Math.floor(secs/60)).padStart(2,'0')}:${String(secs%60).padStart(2,'0')}`;}
$('tLen').onchange=()=>{secs=+$('tLen').value*60;showT();};
$('tStart').onclick=()=>{if(int){clearInterval(int);int=null;$('tStart').textContent='Start focus';return;}$('tStart').textContent='Pause';int=setInterval(()=>{secs--;showT();if(secs<=0){clearInterval(int);int=null;$('focusNote').textContent='Focus complete. Log it in your next sentence.';$('tStart').textContent='Start focus';}},1000);};
$('tReset').onclick=()=>{clearInterval(int);int=null;secs=+$('tLen').value*60;showT();$('tStart').textContent='Start focus';};
render();showT();
