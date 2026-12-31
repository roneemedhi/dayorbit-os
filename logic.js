export function parseCapture(text){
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
export function priorityScore(t,readiness=70){
  let s=40+(t.urgent?30:0)+(t.important?25:0);
  if(t.duration&&t.duration<=15)s+=8; if(readiness<45&&t.duration>60)s-=18; if(readiness>75&&t.important)s+=8;
  return Math.max(0,Math.min(100,Math.round(s)));
}
export function readinessScore({sleep=7,energy=6,mood=6,waterMl=0,workoutMin=0}={}){
  const s=(sleep/9)*30+(energy/10)*30+(mood/10)*20+Math.min(waterMl/2000,1)*10+Math.min(workoutMin/45,1)*10;
  return Math.max(0,Math.min(100,Math.round(s)));
}
export function habitRisk({streak=0,missedLast7=0,doneToday=false}={}){
  let r=missedLast7*14-(doneToday?25:10)-Math.min(streak,14)*1.5;
  r=Math.max(0,Math.min(100,Math.round(r)));
  return {risk:r,label:r>=60?'High':r>=30?'Watch':'Stable'};
}
export function goalForecast({current=0,target=100,perDay=1}={}){
  if(perDay<=0)return{days:null,eta:null,pct:Math.round(current/target*100)};
  const days=Math.max(0,Math.ceil((target-current)/perDay));
  const eta=new Date(Date.now()+days*864e5).toISOString().slice(0,10);
  return{days,eta,pct:Math.min(100,Math.round(current/target*100))};
}
export function adaptivePlan(tasks,readiness=70,startHour=9){
  const sorted=[...tasks].filter(t=>!t.done).sort((a,b)=>priorityScore(b,readiness)-priorityScore(a,readiness));
  let cursor=startHour*60; const cap=readiness<45?240:readiness<70?360:480; let used=0;
  return sorted.map(t=>{const dur=Math.min(t.duration||30,readiness<45?45:90);const start=cursor;cursor+=dur+10;used+=dur;
    return{...t,score:priorityScore(t,readiness),start:`${String(Math.floor(start/60)).padStart(2,'0')}:${String(start%60).padStart(2,'0')}`,plannedMin:dur,defer:used>cap};});
}
export function weeklyInsights(days=[]){
  const n=days.length||1,sum=k=>days.reduce((a,d)=>a+(d[k]||0),0);
  const tasks=sum('tasksDone'),water=Math.round(sum('waterMl')/n),workouts=days.filter(d=>d.workoutMin>0).length,pages=sum('pages');
  const best=days.reduce((b,d)=>(d.tasksDone>(b?.tasksDone??-1)?d:b),null);
  return{tasksDone:tasks,avgWaterMl:water,workoutDays:workouts,pages,bestDay:best?best.date:null,
    headline:workouts>=4?'Movement is carrying your week.':water<1200?'Hydration is the easiest win this week.':'Consistency beats intensity this week.'};
}
export function progressPct(items){if(!items.length)return 0;return Math.round(items.filter(i=>i.done).length/items.length*100);}

export function sortTasks(tasks,readiness=70){return [...tasks].sort((a,b)=>(a.done-b.done)||(priorityScore(b,readiness)-priorityScore(a,readiness)));}

export function displayText(raw){return String(raw||'').replace(/\s*\b\d+\s*(?:min|mins|minutes|hour|hr)\b/i,'').replace(/\s{2,}/g,' ').trim();}
