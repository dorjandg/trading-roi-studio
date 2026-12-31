/* Unified five-phase projection: exact evaluation + seeded funded model. No storage/network. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.P4Integrated=api;})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const div=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&b>0?a/b:null;
function project(e,r,x){
 for(const k of ['fee1','fee3','goal','wr'])if(typeof x[k]!=='number'||!Number.isFinite(x[k])||x[k]<0)throw Error('Invalid '+k);
 if(x.goal<1||x.goal>1000000||!Number.isSafeInteger(x.goal)||x.wr>1||x.fee1>1e8||x.fee3>1e8)throw Error('Invalid goal or evaluation assumptions.');
 if(r.cycles.length!==2||r.stages.length!==3)throw Error('Exactly two payout cycles required.');
 const p1=e.p1,fund=e.passed,q=fund*r.complete;const win=x.wr;
 const a=[{entry:1,pass:p1,trades:e.p1Trades,days:e.p1Days,wins:e.p1Trades*win,losses:e.p1Trades*(1-win),successTrades:e.p1Completion?.trades,successDays:e.p1Completion?.days,fee:x.fee1},
 {entry:p1,pass:fund,trades:p1*(e.p2Trades??0),days:p1*(e.p2Days??0),wins:p1*(e.p2Trades??0)*win,losses:p1*(e.p2Trades??0)*(1-win),successTrades:e.p2Completion?.trades,successDays:e.p2Completion?.days,fee:0},
 ...r.stages.map((s,i)=>({entry:fund*s.entered,pass:fund*s.completed,trades:fund*s.trades,days:fund*s.days,wins:fund*s.wins,losses:fund*s.losses,successTrades:s.successTrades,successDays:s.successDays,fee:i===0?fund*x.fee3:0}))];
 const factor=q>0?x.goal/q:null;
 const rows=a.map((s,i)=>({...s,phase:i+1,conditional:div(s.pass,s.entry),winRate:div(s.wins,s.trades),tradesPerEntry:div(s.trades,s.entry),daysPerEntry:div(s.days,s.entry),goal:factor===null?null:Object.fromEntries(['entry','pass','trades','days','wins','losses','fee'].map(k=>[k,s[k]*factor]))}));
 const sum=k=>a.reduce((v,s)=>v+s[k],0);
 const gross=fund*r.mean.gross,income=fund*r.mean.net,cost=sum('fee'),net=income-cost;
 const cycle=r.cycles.map((c,i)=>({phase:4+i,chance:fund*c.probability,conditional:rows[3+i].conditional,expectedCount:factor===null?null:factor*fund*c.probability,grossPerAttempt:fund*c.grossPerStart,netPerAttempt:fund*c.netPerStart,gross:factor===null?null:factor*fund*c.grossPerStart,income:factor===null?null:factor*fund*c.netPerStart,averageGross:c.averageGross,averageNet:c.averageNet,before:c.averageBefore,after:c.averageAfter,day:c.day}));
 const perAttempt={gross,income,cost,net,roi:cost>0?net/cost*100:null,trades:sum('trades'),days:sum('days'),wins:sum('wins'),losses:sum('losses'),payouts:fund*r.mean.payouts};
 const goal=factor===null?null:{attempts:factor,funded:factor*fund,...Object.fromEntries(Object.entries(perAttempt).filter(([k])=>k!=='roi').map(([k,v])=>[k,v*factor])),roi:perAttempt.roi};
 const low=(k)=>goal&&e.completion?.[k]&&r[k==='trades'?'successTrades':'successDays']?x.goal*(e.completion[k].min+r[k==='trades'?'successTrades':'successDays'].min):null;
 return {rows,cycle,goal,perAttempt,q,fund,first:cycle[0].chance,failed:e.failed+fund*r.failed,unfinished:e.pending+fund*r.unfinished,lowTrades:low('trades'),lowDays:low('days'),maxLabel:q===0?'No successful sampled route':q<1?'No finite max':'Not established (sampled)',target:x.goal,fee1:x.fee1,fee3:x.fee3,wr:win};
}
const atLeast=(p,n)=>n<=0?0:p>=1?1:p<=0?0:-Math.expm1(n*Math.log1p(-p));
const attempts=(p,confidence)=>p<=0?null:p>=1?1:Math.ceil(Math.log1p(-confidence)/Math.log1p(-p));
// R15: bounded deterministic hypothesis search; never writes inputs, storage or network.
function optimizerPlan(config,options={}){
 const scope=options.scope??'p12',increment=Number(options.increment??10),budget=Number(options.budget??64),sensitivity=Number(options.sensitivity??5),objective=options.objective??'pass',style=options.style??'both';
 if(!['p1','p2','p12','p3','all'].includes(scope)||![5,10,25].includes(increment)||!Number.isInteger(budget)||budget<2||budget>(['p3','all'].includes(scope)?64:256)||!Number.isFinite(sensitivity)||sensitivity<0||sensitivity>25||!['pass','cost','days','trades','roi','robust'].includes(objective)||!['both','streak','combined'].includes(style))throw Error('Invalid optimizer limits. Choose 2–256 combinations (2–64 when P3 is searched), 5/10/25% step and 0–25 point sensitivity.');
 const phases=scope==='all'?[0,1,2]:scope==='p12'?[0,1]:[Number(scope.slice(1))-1];
 if(!Array.isArray(config.adaptive)||config.adaptive.length!==3)throw Error('Three phase rules required.');
 const original=JSON.parse(JSON.stringify(config.adaptive)),copy=()=>JSON.parse(JSON.stringify(original));
 const grid=Array.from({length:100/increment+1},(_,i)=>100-i*increment),seq=[];
 // Generate monotone loss schedules, then sample systematically across the finite grid.
 for(const a of grid)for(const b of grid.filter(v=>v<=a))for(const c of grid.filter(v=>v<=b))for(const d of grid.filter(v=>v<=c))seq.push([a,b,c,d]);
 const modes=style==='both'?['streak','combined']:[style];
 function pool(i){
  const p=original[i],out=[p,{...p,mode:'fixed'}],max=budget*2;
  for(let n=0;n<Math.min(max,seq.length*grid.length*modes.length);n++){
   // Quantile-stratified indices and deterministic coprime offset spread across tiers.
   const s=seq[Math.floor(n*seq.length/max)%seq.length],after=seq[(Math.floor(n*seq.length/max)+Math.floor(seq.length/3)*(n%3))%seq.length],rec=grid[(n*7+3)%grid.length];
   const [a,b,c,d]=s,[w,x,y,z]=after,mode=modes[n%modes.length];
   out.push(i===2?{...p,mode,first:a,consecutive:b,afterWin:w}:{...p,mode,first:a,consecutive:b,third:c,fourth:d,afterWin:w,afterWinSecond:x,afterWinThird:y,afterWinFourth:z,recoveryWin:rec});
  }
  return [...new Map(out.map(v=>[JSON.stringify(v),v])).values()];
 }
 const pools=phases.map(pool),total=pools.reduce((a,b)=>a*b.length,1),rows=[],seen=new Set();
 function add(rules,label){const k=JSON.stringify(rules);if(!seen.has(k)&&rows.length<budget){seen.add(k);rows.push({rules,label})}}
 add(copy(),'Current settings');const fixed=copy();phases.forEach(i=>fixed[i]={...fixed[i],mode:'fixed'});add(fixed,'Fixed risk reference');
 // First include individual-phase alternatives, then a bounded spread of cross-phase combinations.
 const single=Math.max(1,Math.floor(budget/4/phases.length));
 for(let j=0;j<single;j++)for(let k=0;k<phases.length;k++){const r=copy(),p=pools[k];r[phases[k]]=p[2+Math.floor(j*Math.max(1,p.length-2)/single)]??p[0];add(r,'Grid '+(rows.length+1))}
 const remaining=budget-rows.length;
 for(let j=0;j<remaining*4&&rows.length<budget;j++){let index=Math.floor(j*total/Math.max(1,remaining*4));const r=copy();for(let k=0;k<phases.length;k++){const p=pools[k];r[phases[k]]=p[(index+(j*17)*(k+1))%p.length];index=Math.floor(index/p.length)}add(r,'Grid '+(rows.length+1))}
 return {scope,phases,increment,budget,sensitivity,objective,style,rows,poolCombinations:total};
}
function optimizerSession(config,options,engines){
 const plan=optimizerPlan(config,options),{evaluation,funded,phases,fee1,fee3,goal}=JSON.parse(JSON.stringify(config)),E=engines.evaluation,M=engines.funded;
 const evaluationCache=new Map(),fundedCache=new Map();
 function run(candidate,shift){
  const ex={...evaluation,wr:Math.max(0,Math.min(100,Number(evaluation.wr)+(plan.phases.some(i=>i<2)?shift:0)))},fx={...funded,largeWr:Math.max(0,Math.min(100,Number(funded.largeWr)+(plan.phases.includes(2)?shift:0)))};
  for(const k of Object.keys(ex))if(!['mode','dailyMode'].includes(k))ex[k]=Number(ex[k]);
  const ek=JSON.stringify([ex,candidate.rules.slice(0,2)]),fk=JSON.stringify([fx,candidate.rules[2]]);
  if(!evaluationCache.has(ek))evaluationCache.set(ek,E.calculateCombined({...ex,adaptive:candidate.rules.slice(0,2)}));
  if(!fundedCache.has(fk))fundedCache.set(fk,M.calculate(fx,{phases,adaptive:candidate.rules[2],trials:20000}));
  const e=evaluationCache.get(ek),f=fundedCache.get(fk),m=project(e,f,{fee1:Number(fee1),fee3:Number(fee3),goal:Number(goal),wr:ex.wr/100});
  const pass=plan.scope==='p1'?e.p1:plan.scope==='p2'?e.p2:plan.scope==='p3'?f.stages[0].completed:plan.scope==='all'?m.q:e.passed;
  return {pass,p1:e.p1,p2:e.p2,evaluation:e.passed,fail:e.failed,pending:e.pending,p3:f.stages[0].completed,both:m.q,first:m.first,trades:m.goal?.trades??null,days:m.goal?.days??null,cost:m.goal?.cost??null,roi:m.perAttempt.roi,net:m.goal?.net??null};
 }
 function evaluate(candidate){try{const base=run(candidate,0),low=plan.sensitivity?run(candidate,-plan.sensitivity):base,high=plan.sensitivity?run(candidate,plan.sensitivity):base;return {...candidate,base,low,high,worst:[base.pass,low.pass,high.pass].every(Number.isFinite)?Math.min(base.pass,low.pass,high.pass):null};}catch(e){return {...candidate,error:String(e.message||e)}}}
 function rank(rows){
  const metric=r=>plan.objective==='robust'?r.worst:r.base?.[plan.objective],min=['cost','days','trades'].includes(plan.objective);
  return rows.filter(r=>!r.error&&Number.isFinite(metric(r))).slice().sort((a,b)=>(min?1:-1)*(metric(a)-metric(b))||((b.worst??-1)-(a.worst??-1))||a.label.localeCompare(b.label));
 }
 return {plan,evaluate,rank};
}

return {project,div,atLeast,attempts,optimizerPlan,optimizerSession};
});
