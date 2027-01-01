/* Topstep XFA Standard planning model; no network, orders, storage, or firm-side actions. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.P4TopstepMultiPayout=api;})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const risk=typeof module==='object'&&module.exports?require('./p4-challenge-probability.js'):globalThis.P4ChallengeProbability;
const QUAL=15000, MIN_PAYOUT=12500, TRIALS=20000, SEED=0x4d533650;
function number(v,name,min,max,integer=false){if(v===''||v===null||v===undefined)throw Error(name+' is required');const n=Number(v);if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))throw Error(name+' is out of range');return n;}
function cents(v,name,min=0.01,max=1000000){const n=number(v,name,min,max),c=Math.round(n*100);if(Math.abs(c-n*100)>0.00001)throw Error(name+' must use whole cents');return c;}
function normalize(x){
 const strategy=(p)=>({wr:number(x[p+'Wr'],p+' win rate',0,100)/100,loss:cents(x[p+'Loss'],p+' stop loss'),win:cents(x[p+'Win'],p+' take profit'),daily:cents(x[p+'Daily'],p+' daily loss limit',0),trades:number(x[p+'Trades'],p+' trades/day',1,20,true)});
 const mode=x.drawdownMode;if(!['eod','static','close'].includes(mode))throw Error('Invalid drawdown mode');
 const dailyMode=x.dailyMode;if(!['stop','fail'].includes(dailyMode))throw Error('Invalid daily loss action');
 const completionMode=x.completionMode??'cumulative';if(!['cumulative','single'].includes(completionMode))throw Error('Invalid P3 completion rule');
 return {completionMode,target:completionMode==='single'?null:cents(x.target,'Funded profit target'),drawdown:cents(x.drawdown,'Maximum drawdown'),cap:cents(x.cap,'Payout cap',125),split:number(x.split,'Payout split',0,100)/100,cycles:number(x.cycles,'Payout cycles',1,10,true),days:number(x.days,'Funded horizon',1,180,true),mode,dailyMode,large:strategy('large'),qual:strategy('qual')};
}
// Separate payout rules are opt-in; legacy R1/R2 settings and outputs remain unchanged.
function normalizePhases(base, phases){
 if(!Array.isArray(phases)||phases.length!==2)throw Error('Exactly two payout stages are required');
 const rules=phases.map((x,i)=>{
  if(!x||typeof x!=='object')throw Error('Missing payout phase');
  const percent=number(x.percent,'Payout '+(i+1)+' percentage',.01,50);
  if(Math.abs(percent*100-Math.round(percent*100))>.00001)throw Error('Payout percentage must use at most two decimals');
  const shared=i===1&&x.shared===true;
  const strategy=shared?null:{wr:number(x.wr,'Win rate',0,100)/100,loss:cents(x.loss,'Stop loss'),win:cents(x.win,'Take profit'),daily:cents(x.daily,'Daily loss limit',0),trades:number(x.trades,'Trades/day',1,20,true),dailyMode:x.dailyMode};
  if(strategy&&!['stop','fail'].includes(strategy.dailyMode))throw Error('Invalid daily loss action');
  const r8=x.horizon!==undefined||x.additional!==undefined;
  const additional=r8&&i===0?number(x.additional,'Additional P4 winning days',0,179,true):null;
  return {required:r8&&i===0?additional+1:number(x.required,'Required winning days',1,180,true),additional,horizon:r8?number(x.horizon,'Phase trading days',1,180,true):null,threshold:cents(x.threshold,'Qualifying daily net profit'),bps:Math.round(percent*100),cap:cents(x.cap,'Payout cap',125),strategy};
 });
 if(!rules[1].strategy)rules[1].strategy=rules[0].strategy;
 return {...base,cycles:2,phases:rules};
}
function phaseEligible(balance,qualified,cycle,lastPost,rule){
 if(qualified<rule.required||balance<=0||(cycle>0&&balance<=lastPost))return 0;
 const gross=Math.min(rule.cap,Math.floor(balance*rule.bps/10000));
 return gross>=MIN_PAYOUT?gross:0;
}
function eligible(balance,qualified,cycle,lastPost,cap){
 if(qualified<5||balance<=0||(cycle>0&&balance<=lastPost))return 0;
 const gross=Math.min(cap,Math.floor(balance/2));
 return gross>=MIN_PAYOUT?gross:0;
}
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
function simulate(n,random,ledger=false){
 let balance=0,peak=0,floor=-n.drawdown,day=0,qualified=0,lastPost=0,cycle=0,targetHit=false,status='unfinished',trades=0,wins=0,losses=0,gross=0,net=0;
 const stages=Array.from({length:n.cycles+1},()=>({entered:false,completed:false,trades:0,days:0,wins:0,losses:0,qualifiedDays:0,losingDays:0,otherDays:0}));
 stages[0].entered=true;const payouts=[],history=[];
 // Separate accounting ledger: never changes trade, eligibility or random decisions.
 const phaseLedger=n.phases?stages.map(()=>null):null;let riskState=0;
 function openPhase(i,b){if(phaseLedger&&phaseLedger[i]===null)phaseLedger[i]={opening:b,closing:b,gross:0,cash:0,...(n.adaptive?{winningProfit:0,losingLoss:0,expectedPnl:0,riskLoss:0,riskWin:0}:{})};}
 openPhase(0,balance);
 for(day=1;day<=n.days;day++){
  const stage=!targetHit?0:cycle+1, st=stages[stage],rule=n.phases?.[cycle],threshold=rule?.threshold??QUAL,s=stage===0?n.large:(rule?.strategy??n.qual);st.entered=true;st.days++;
  openPhase(stage,balance);const start=balance;let dead=false,firstWin=false;
  for(let j=0;j<s.trades;j++){
   const stake=risk.adaptiveStake(stage===0?n.adaptive:null,s.loss,s.win,balance-floor,s.daily?Math.max(0,s.daily+balance-start):Infinity,riskState);
   if(!stake.loss){if(j===0){st.days--;day--;status='unfinished';if(ledger)history.push({day,stage,balance,floor,qualified,paused:true});return {status,cycle,balance,gross,net,trades,wins,losses,days:day,stages,payouts,history,...(phaseLedger?{phaseLedger}:{})};}break;}
   const win=random()<s.wr;balance+=win?stake.win:-stake.loss;trades++;st.trades++;if(win){wins++;st.wins++;}else{losses++;st.losses++;}
   if(stage===0&&n.adaptive)riskState=risk.nextRiskState(riskState,win);
   if(phaseLedger&&n.adaptive){const l=phaseLedger[stage];if(win)l.winningProfit+=stake.win;else l.losingLoss+=stake.loss;l.expectedPnl+=s.wr*stake.win-(1-s.wr)*stake.loss;l.riskLoss+=stake.loss;l.riskWin+=stake.win;}

   // Equality breaches the floor. After the initial payout it remains fixed at zero.
   if(balance<=floor){dead=true;break;}
   if(cycle===0&&n.mode==='close'){peak=Math.max(peak,balance);floor=Math.min(0,peak-n.drawdown);}
   if(s.daily&&balance-start<=-s.daily){if((s.dailyMode??n.dailyMode)==='fail')dead=true;break;}
   // Stop at the target or a qualifying daily net profit; do not count multiple wins as days.
   if(stage===0&&n.completionMode==='single'&&win){firstWin=true;break;}
   if(stage===0&&n.completionMode!=='single'&&balance>=n.target)break;
   if(stage!==0&&balance-start>=threshold)break;
  }
  if(phaseLedger)phaseLedger[stage].closing=balance;
  const netDay=balance-start;
  if(!dead&&netDay>=threshold)st.qualifiedDays++;else if(netDay<0)st.losingDays++;else st.otherDays++;
  if(dead){status='failed';if(ledger)history.push({day,stage,balance,floor,qualified,failed:true});break;}
  if(cycle===0&&n.mode==='eod'){peak=Math.max(peak,balance);floor=Math.min(0,peak-n.drawdown);}
  if(balance-start>=threshold)qualified++;
  if(!targetHit&&(n.completionMode==='single'?firstWin:balance>=n.target)){if(rule?.additional!==null&&rule?.additional!==undefined)qualified=netDay>=threshold?1:0;targetHit=true;st.completed=true;stages[1].entered=true;openPhase(1,balance);if(n.phases){stages[1].entryBalance=balance;stages[1].entryQualifying=qualified;}}
  // A target day itself can complete the fifth qualifying day; no extra risk is required.
  if(targetHit){
   const amount=rule?phaseEligible(balance,qualified,cycle,lastPost,rule):eligible(balance,qualified,cycle,lastPost,n.cap);
   if(amount){
    const before=balance;balance-=amount;lastPost=balance;const received=Math.round(amount*n.split);gross+=amount;net+=received;
    if(phaseLedger){const l=phaseLedger[cycle+1];l.closing=balance;l.gross+=amount;l.cash+=received;}
    payouts.push({day,gross:amount,received,before,after:balance,qualifyingDays:qualified});cycle++;qualified=0;floor=0;
    stages[cycle].entered=true;stages[cycle].completed=true;
    if(ledger)history.push({day,stage,balance,floor,qualified,payout:amount});
    if(cycle===n.cycles){status='complete';break;}
    stages[cycle+1].entered=true;openPhase(cycle+1,balance);if(n.phases){stages[cycle+1].entryBalance=balance;stages[cycle+1].entryQualifying=0;}continue;
   }
  }
  if(ledger)history.push({day,stage,balance,floor,qualified,netDay:balance-start});
  // Independent phase budget; shared funded horizon remains a further upper bound.
  if(stage>0&&rule?.horizon!==null&&rule?.horizon!==undefined&&st.days>=rule.horizon){status='unfinished';break;}
 }
 return {status,cycle,balance,gross,net,trades,wins,losses,days:Math.min(day,n.days),stages,payouts,history,...(phaseLedger?{phaseLedger}:{})};
}
const stat=()=>({n:0,sum:0,min:Infinity,max:-Infinity});
function add(s,v){s.n++;s.sum+=v;s.min=Math.min(s.min,v);s.max=Math.max(s.max,v);}
const read=s=>s.n?{min:s.min,average:s.sum/s.n,max:s.max}:null;
function calculate(inputs,options={}){
 const base=normalize(options.phases?{...inputs,cycles:2,cap:2000,qualWr:40,qualLoss:150,qualWin:150,qualDaily:300,qualTrades:1}:inputs),n=options.phases?normalizePhases(base,options.phases):base,count=options.trials===undefined?TRIALS:number(options.trials,'Trial count',1,100000,true);
 const random=rng(options.seed===undefined?SEED:options.seed);
 if(options.adaptive){if(!n.phases)throw Error('Adaptive P3 requires integrated payout phases.');n.adaptive=risk.adaptiveRule(options.adaptive,n.drawdown);}
 const stage=Array.from({length:n.cycles+1},()=>({entered:0,completed:0,trades:0,days:0,wins:0,losses:0,successTrades:stat(),successDays:stat(),entryBalance:0,entryQualifying:0,qualifiedDays:0,losingDays:0,otherDays:0,failed:0,unfinished:0}));
 const cycles=Array.from({length:n.cycles},()=>({count:0,gross:0,net:0,before:0,after:0,day:stat()}));
 const totals={complete:0,failed:0,unfinished:0,trades:0,days:0,wins:0,losses:0,gross:0,net:0,balance:0,payouts:0};
 const successTrades=stat(),successDays=stat();
 const completed={gross:0,net:0,balance:0,payouts:cycles.map(()=>({gross:0,net:0,before:0,after:0})),phasePnl:n.phases?stage.map(()=>0):null};
 const profit=n.phases?stage.map(()=>({opening:0,closing:0,gross:0,cash:0,winningProfit:0,losingLoss:0,tradingPnl:0,expectedPnl:0,riskLoss:0,riskWin:0})):null;
 const strategies=n.phases?[n.large,...n.phases.map(p=>p.strategy)]:null;
 for(let i=0;i<count;i++){
  const r=simulate(n,random);totals[r.status]++;for(const k of ['trades','days','wins','losses','gross','net','balance'])totals[k]+=r[k];totals.payouts+=r.cycle;
  if(r.status==='complete'){add(successTrades,r.trades);add(successDays,r.days);for(const k of ['gross','net','balance'])completed[k]+=r[k];r.payouts.forEach((v,j)=>{const a=completed.payouts[j];a.gross+=v.gross;a.net+=v.received;a.before+=v.before;a.after+=v.after;});if(completed.phasePnl)r.phaseLedger.forEach((l,j)=>{if(l)completed.phasePnl[j]+=l.closing-l.opening+l.gross;});}
  const terminal=r.stages.findLastIndex(s=>s.entered&&!s.completed);
  if(terminal>=0&&r.status!=='complete')stage[terminal][r.status]++;
  r.stages.forEach((s,j)=>{const a=stage[j];if(s.entered){a.entered++;a.entryBalance+=s.entryBalance??0;a.entryQualifying+=s.entryQualifying??0;}if(s.completed){a.completed++;add(a.successTrades,s.trades);add(a.successDays,s.days);}for(const k of ['trades','days','wins','losses','qualifiedDays','losingDays','otherDays'])a[k]+=s[k];});
  if(profit)r.phaseLedger.forEach((l,j)=>{
   if(!l)return;
   const st=r.stages[j],a=profit[j],s=strategies[j];
   const winningProfit=n.adaptive?l.winningProfit:st.wins*s.win,losingLoss=n.adaptive?l.losingLoss:st.losses*s.loss,tradingPnl=winningProfit-losingLoss;
   if(l.opening+tradingPnl-l.gross!==l.closing)throw Error('Funded phase balance reconciliation failed');
   for(const k of ['opening','closing','gross','cash'])a[k]+=l[k];
   a.winningProfit+=winningProfit;a.losingLoss+=losingLoss;a.tradingPnl+=tradingPnl;if(n.adaptive){a.expectedPnl+=l.expectedPnl;a.riskLoss+=l.riskLoss;a.riskWin+=l.riskWin;}
  });
  r.payouts.forEach((p,j)=>{const a=cycles[j];a.count++;a.gross+=p.gross;a.net+=p.received;a.before+=p.before;a.after+=p.after;add(a.day,p.day);});
 }
 const mean={};for(const k of ['trades','days','wins','losses','payouts'])mean[k]=totals[k]/count;for(const k of ['gross','net'])mean[k]=totals[k]/count/100;
 // Failed accounts have no remaining withdrawable balance; pending/complete balance only is shown separately.
 const completedAccount=totals.complete?{count:totals.complete,gross:completed.gross/totals.complete/100,net:completed.net/totals.complete/100,balance:completed.balance/totals.complete/100,payouts:completed.payouts.map(v=>Object.fromEntries(Object.entries(v).map(([k,x])=>[k,x/totals.complete/100]))),phasePnl:completed.phasePnl?.map(v=>v/totals.complete/100)??null}:null;
 return {completionMode:n.completionMode,completedAccount,trials:count,complete:totals.complete/count,failed:totals.failed/count,unfinished:totals.unfinished/count,mean,successTrades:read(successTrades),successDays:read(successDays),
  stages:stage.map(s=>({entered:s.entered/count,completed:s.completed/count,conditional:s.entered?s.completed/s.entered:null,trades:s.trades/count,days:s.days/count,wins:s.wins/count,losses:s.losses/count,successTrades:read(s.successTrades),successDays:read(s.successDays),qualifiedDays:s.qualifiedDays/count,losingDays:s.losingDays/count,otherDays:s.otherDays/count,failed:s.failed/count,unfinished:s.unfinished/count,...(n.phases?{averageEntryBalance:s.entered?s.entryBalance/s.entered/100:null,averageEntryQualifying:s.entered?s.entryQualifying/s.entered:null}:{})})),
  ...(profit?{fundedProfit:profit.map((p,i)=>{
   const s=strategies[i],entries=stage[i].entered,expectancy=(s.wr*s.win-(1-s.wr)*s.loss)/100;
   const perEntry=Object.fromEntries(Object.entries(p).filter(([k])=>!['expectedPnl','riskLoss','riskWin'].includes(k)).map(([k,v])=>[k,entries?v/entries/100:null]));
   return {phase:i+3,entryProbability:entries/count,winRate:s.wr,breakEven:s.loss/(s.win+s.loss),expectancy:n.adaptive&&i===0?(stage[i].trades?p.expectedPnl/stage[i].trades/100:null):expectancy,expectedPhasePnl:entries?(n.adaptive&&i===0?p.expectedPnl/entries/100:expectancy*stage[i].trades/entries):null,...(n.adaptive&&i===0?{adaptive:true,averageRisk:stage[i].trades?p.riskLoss/stage[i].trades/100:null,averageReward:stage[i].trades?p.riskWin/stage[i].trades/100:null}:{}),perEntry,perFundedStart:Object.fromEntries(Object.entries(p).filter(([k])=>!['expectedPnl','riskLoss','riskWin'].includes(k)).map(([k,v])=>[k,v/count/100]))};
  })}:{}),
  baseline:n.phases?.map((rule,i)=>rule.horizon===null?null:wdBaseline(rule,i===0?rule.additional:rule.required))??null,
  cycles:cycles.map(c=>({probability:c.count/count,grossPerStart:c.gross/count/100,netPerStart:c.net/count/100,averageGross:c.count?c.gross/c.count/100:null,averageNet:c.count?c.net/c.count/100:null,averageBefore:c.count?c.before/c.count/100:null,averageAfter:c.count?c.after/c.count/100:null,day:read(c.day)}))};
}
function wdBaseline(rule,required){
 const s=rule.strategy,q=rule.threshold;
 let states=new Map([[0,1]]),qualify=0,lossDay=0,totalTrades=0;
 for(let j=0;j<s.trades;j++){
  const next=new Map();
  for(const [balance,mass] of states){
   totalTrades+=mass;
   for(const [delta,prob] of [[s.win,s.wr],[-s.loss,1-s.wr]]){
    if(!prob)continue;
    const b=balance+delta,p=mass*prob;
    if(b>=q){qualify+=p;continue;}
    if(j+1===s.trades||s.daily&&b<=-s.daily){if(b<0)lossDay+=p;continue;}
    next.set(b,(next.get(b)||0)+p);
   }
  }
  states=next;
 }
 qualify=Math.min(1,Math.max(0,qualify));
 lossDay=Math.min(1,Math.max(0,lossDay));
 const days=required===0?0:qualify>0?required/qualify:null;
 let dp=Array(required+1).fill(0);dp[0]=1;
 for(let d=0;d<rule.horizon;d++){
  const next=Array(required+1).fill(0);
  for(let k=0;k<=required;k++){next[k]+=dp[k]*(1-qualify);next[Math.min(required,k+1)]+=dp[k]*qualify;}
  dp=next;
 }
 return {required,horizon:rule.horizon,qualifyingProbability:qualify,losingProbability:lossDay,days,trades:days===null?null:days*totalTrades,losingDays:days===null?null:days*lossDay,withinHorizon:Math.min(1,dp[required])};
}
function portfolio(r,x){
 const p1=number(x.p1,'P1 pass rate',0,100)/100,p2=number(x.p2,'P2 pass rate',0,100)/100;
 const tr1=number(x.tr1,'P1 average trades',0,1e8),tr2=number(x.tr2,'P2 average trades',0,1e8);
 const fee1=number(x.fee1,'Evaluation fee',0,1e8),fee3=number(x.fee3,'Activation fee',0,1e8);
 const batch=number(x.batch,'Funded accounts',1,1000000,true),goal=number(x.goal,'Target completed accounts',1,1000000,true);
 const fund=p1*p2,q=fund*r.complete,cost=fee1+fund*fee3,net=fund*r.mean.net-cost,gross=fund*r.mean.gross,trade=tr1+p1*tr2+fund*r.mean.trades;
 const atLeast=p=>p>=1?1:-Math.expm1(batch*Math.log1p(-p));
 const attempts=q>0?goal/q:null;
 const evDays=x.evaluationDays===null||x.evaluationDays===undefined?null:number(x.evaluationDays,'Evaluation days',0,1e8);
 return {fund,q,batch:{first:atLeast(r.cycles[0].probability),all:atLeast(r.complete),expectedPayouts:batch*r.mean.payouts,gross:batch*r.mean.gross,net:batch*r.mean.net,trades:batch*r.mean.trades,days:batch*r.mean.days},
 perEvaluation:{gross,cost,net,roi:cost>0?net/cost*100:null,trades:trade,days:evDays===null?null:evDays+fund*r.mean.days},
 goal:attempts===null?null:{attempts,funded:attempts*fund,gross:attempts*gross,income:attempts*fund*r.mean.net,cost:attempts*cost,net:attempts*net,roi:cost>0?net/cost*100:null,trades:attempts*trade,days:evDays===null?null:attempts*(evDays+fund*r.mean.days),max:q<1?null:goal*(r.successTrades?.max||0)}};
}
// Standalone qualifying-day milestone, NOT a payout approval model.
function winningDays(x,options={}){
 const wr=number(x.wr,'Win rate',0,100)/100,loss=cents(x.loss,'Stop loss'),win=cents(x.win,'Take profit'),daily=cents(x.daily,'Daily loss limit',0),qual=cents(x.qual,'Qualifying daily net profit');
 const target=number(x.target,'Required winning days',1,180,true),done=number(x.done,'Already qualified days',0,target,true),days=number(x.days,'Trading days',1,180,true),trades=number(x.trades,'Max trades/day',1,20,true);
 const start=cents(x.balance,'Starting balance',-1000000),floor=cents(x.floor,'Fixed loss floor',-1000000);
 if(start<=floor)throw Error('Starting balance must be above the loss floor');
 if(!['stop','fail'].includes(x.dailyMode))throw Error('Invalid daily loss action');
 const count=options.trials===undefined?TRIALS:number(options.trials,'Trial count',1,100000,true),random=rng(options.seed===undefined?SEED:options.seed);
 let pass=0,fail=0,sumTrades=0,sumDays=0,sumWins=0,sumDaysAdded=0,sumBalance=0;const ts=stat(),ds=stat(),byDay=Array(days+1).fill(0);
 for(let i=0;i<count;i++){
   let balance=start,q=done,t=0,w=0,d=0,dead=false;
   while(q<target&&d<days&&!dead){
     d++;const open=balance;
     for(let j=0;j<trades;j++){
       const won=random()<wr;balance+=won?win:-loss;t++;if(won)w++;
       if(balance<=floor){dead=true;break;}
       if(daily&&balance-open<=-daily){if(x.dailyMode==='fail')dead=true;break;}
       if(balance-open>=qual)break;
     }
     if(!dead&&balance-open>=qual)q++;
   }
   if(dead)fail++;else if(q>=target){pass++;add(ts,t);add(ds,d);byDay[d]++;}
   sumTrades+=t;sumDays+=d;sumWins+=w;sumDaysAdded+=q-done;sumBalance+=balance-start;
 }
 return {trials:count,remaining:target-done,passed:pass/count,failed:fail/count,unfinished:(count-pass-fail)/count,meanTrades:sumTrades/count,meanDays:sumDays/count,meanWins:sumWins/count,meanLosses:(sumTrades-sumWins)/count,meanQualifying:sumDaysAdded/count,meanPnl:sumBalance/count/100,successTrades:read(ts),successDays:read(ds),byDay:byDay.map(v=>v/count),rr:win/loss,breakEven:loss/(win+loss),expectancy:(wr*win-(1-wr)*loss)/100};
}
return {calculate,normalize,normalizePhases,simulate,eligible,portfolio,winningDays,TRIALS,SEED};
});
