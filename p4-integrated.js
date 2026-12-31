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
return {project,div,atLeast,attempts};
});
