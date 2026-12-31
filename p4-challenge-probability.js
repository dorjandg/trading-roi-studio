// P4 calculator: closed-trade probability model. Pure, deterministic, no network.
(function(root){
  'use strict';
  // Bound IEEE-754 accumulation residue only after the existing mass reconciliation.
  const probability=v=>Math.max(0,Math.min(1,v));
  // Additive path moments. Each triple carries min, max and probability-weighted sum.
  // State merging preserves extrema and means without enumerating complete paths.
  const zero=(n)=>Array.from({length:n},()=>[0,0,0]);
  function advance(a,m,q,increments){
    return a.map(([lo,hi,sum],i)=>[lo+increments[i],hi+increments[i],(sum+m*increments[i])*q]);
  }
  function merge(a,b){
    if(!a)return b.map(x=>x.slice());
    for(let i=0;i<a.length;i++){a[i][0]=Math.min(a[i][0],b[i][0]);a[i][1]=Math.max(a[i][1],b[i][1]);a[i][2]+=b[i][2];}
    return a;
  }
  const describe=(a,m,i)=>!a||m<=0?null:{min:a[i][0],average:a[i][2]/m,max:a[i][1]};
  const pair=(a,m,i)=>!a||m<=0?null:{trades:describe(a,m,i),days:describe(a,m,i+1)};
  const confidenceDays=(byDay)=>[.5,.9,.95].map(level=>{
    let sum=0;for(let i=0;i<byDay.length;i++){sum+=byDay[i];if(sum>=level-1e-12)return i+1;}return null;
  });
  // R12: one shared closed-trade sizing rule. Amounts are integer cents.
  // Reduced stakes preserve the configured reward/risk ratio; no risk above normal.
  function adaptiveRule(raw,dd){
    if(!raw||raw.mode==='fixed')return null;
    if(!['drawdown','streak','combined'].includes(raw.mode))throw Error('Invalid adaptive risk mode.');
    const amount=(k)=>{const v=Number(raw[k]);if(raw[k]===''||!Number.isFinite(v)||v<0||v>1e7||Math.abs(v*100-Math.round(v*100))>1e-6)throw Error('Invalid recovery threshold: '+k);return Math.round(v*100)};
    const rate=(k)=>{const v=Number(raw[k]);if(raw[k]===''||!Number.isFinite(v)||v<0||v>100)throw Error('Invalid risk percentage: '+k);return v/100};
    const r={mode:raw.mode,normal:amount('normal'),upper:amount('upper'),middle:amount('middle'),lower:amount('lower'),upperRate:rate('upperRate'),middleRate:rate('middleRate'),lowerRate:rate('lowerRate'),belowRate:rate('belowRate'),first:rate('first'),afterWin:rate('afterWin'),consecutive:rate('consecutive')};
    if(r.mode!=='streak'&&(!(r.normal>r.upper&&r.upper>r.middle&&r.middle>r.lower)||r.normal>dd||!(r.upperRate>=r.middleRate&&r.middleRate>=r.lowerRate&&r.lowerRate>=r.belowRate)))throw Error('Set descending drawdown thresholds within the initial allowance and non-increasing risk rates.');
    return r;
  }
  // State: 0 no history, -1 last trade won, 1 first loss, 2 first loss after win, 3 consecutive losses.
  const nextRiskState=(state,won)=>won?-1:state>0?3:state===-1?2:1;
  // R14: evaluation-only streaks retain their origin until a win; P3 uses the R12 state machine.
  // 0 start, -1 win, -2 first recovery win, 1/3/4/5 initial L/LL/LLL/LLLL+,
  // 2/6/7/8 W-L/W-LL/W-LLL/W-LLLL+. No reset at P1/P2 or day boundaries.
  const nextEvaluationRiskState=(state,won)=>won?(state>0?-2:-1):state<=-1?2:({0:1,1:3,3:4,4:5,5:5,2:6,6:7,7:8,8:8}[state]??1);
  function evaluationRule(raw,dd){
    const r=adaptiveRule(raw,dd);if(!r)return null;
    const extra=(k,f)=>{if(raw[k]===undefined)return f;const v=Number(raw[k]);if(raw[k]===''||!Number.isFinite(v)||v<0||v>100)throw Error('Invalid risk percentage: '+k);return v/100};
    if(r.mode==='drawdown')return r;
    const sequence={second:r.consecutive,third:extra('third',r.consecutive),fourth:extra('fourth',r.consecutive),afterWinSecond:extra('afterWinSecond',r.consecutive),afterWinThird:extra('afterWinThird',r.consecutive),afterWinFourth:extra('afterWinFourth',r.consecutive),recoveryWin:extra('recoveryWin',1)};
    // Retain exact old state merging when the additional tiers are identical.
    if(sequence.third!==r.consecutive||sequence.fourth!==r.consecutive||sequence.afterWinSecond!==r.consecutive||sequence.afterWinThird!==r.consecutive||sequence.afterWinFourth!==r.consecutive||sequence.recoveryWin!==1)r.sequence=sequence;
    return r;
  }
  function sequenceFactor(rule,state){
    if(rule.sequence){const q=rule.sequence;return ({'-2':q.recoveryWin,1:rule.first,2:rule.afterWin,3:q.second,4:q.third,5:q.fourth,6:q.afterWinSecond,7:q.afterWinThird,8:q.afterWinFourth})[state]??1;}
    return state>=3?rule.consecutive:state===2?rule.afterWin:state===1?rule.first:1;
  }
  function adaptiveStake(rule,loss,win,remaining,dailyRemaining,state){
    if(!rule)return {loss,win};
    const tier=remaining>=rule.normal?1:remaining>=rule.upper?rule.upperRate:remaining>=rule.middle?rule.middleRate:remaining>=rule.lower?rule.lowerRate:rule.belowRate;
    const streak=sequenceFactor(rule,state);
    const factor=Math.min(rule.mode==='streak'?1:tier,rule.mode==='drawdown'?1:streak);
    const actual=Math.max(0,Math.min(Math.floor(loss*factor),remaining,dailyRemaining));
    return {loss:actual,win:actual?Math.max(1,Math.round(win*actual/loss)):0};
  }
  function calculate(x) {
    const cents = v => {
      if (!Number.isFinite(v) || v <= 0 || v > 1e7 || Math.abs(v*100-Math.round(v*100)) > 1e-6) throw Error('Enter positive dollar amounts, up to $10 million and at most two decimals.');
      return Math.round(v*100);
    };
    const loss=cents(x.loss), win=cents(x.win), target=cents(x.target), dd=cents(x.drawdown), daily=cents(x.dailyLoss);
    if (!Number.isFinite(x.wr)||x.wr<0||x.wr>100) throw Error('Win rate must be 0–100%.');
    if (!Number.isInteger(x.days)||x.days<1||x.days>100||!Number.isInteger(x.trades)||x.trades<1||x.trades>20) throw Error('Use 1–100 days and 1–20 trades per day.');
    if (!['static','eod','close'].includes(x.mode)||!['fail','stop'].includes(x.dailyMode)) throw Error('Select valid loss rules.');
    const p=x.wr/100, cap=500000;
    let operations=0, passed=0, failed=0, totalTrades=0, totalDays=0, successStats=null, states=new Map([['0,0', [0,0,1,zero(2)]]]);
    const passedByDay=Array(x.days).fill(0);
    const add=(map,b,h,m,a)=>{const k=b+','+h, prior=map.get(k);if(prior){if(m>0)prior[3]=merge(prior[3],a);prior[2]+=m;}else map.set(k,[b,h,m,m>0?a.map(t=>t.slice()):null]);};
    // At day boundaries state is (net P/L, high-water mark). Each day's starting P/L
    // is retained separately so daily limits reset independently of the trailing floor.
    for(let d=0;d<x.days && states.size;d++){
      const next=new Map();
      for(const [start,peak,mass,stats] of states.values()){
        totalDays+=mass;
        let intra=new Map();add(intra,start,peak,mass,stats);
        for(let t=0;t<x.trades && intra.size;t++){
          const more=new Map();
          for(const [b,h,m,a] of intra.values()){
            totalTrades+=m;
            for(const [delta,q] of [[win,p],[-loss,1-p]]){
              if(q===0)continue;
              if(++operations>cap)throw Error('Too many exact paths. Reduce days or trades/day to calculate.');
              const v=b+delta, prob=m*q, today=v-start;
              const path=prob>0?advance(a,m,q,[1,Number(t===0)]):null;
              const floor=x.mode==='static'?-dd:h-dd;
              // Breach takes priority over passing at the same trade close.
              if(v<=floor || today < -daily || (today===-daily && x.dailyMode==='fail')){failed+=prob;continue;}
              if(v>=target){passed+=prob;passedByDay[d]+=prob;if(prob>0)successStats=merge(successStats,path);continue;}
              const high=x.mode==='close'?Math.max(h,v):h;
              const stop=today===-daily && x.dailyMode==='stop';
              if(stop||t===x.trades-1)add(next,v,x.mode==='eod'?Math.max(high,v):high,prob,path);
              else add(more,v,high,prob,path);
            }
          }
          intra=more;
        }
      }
      states=next;
    }
    const pending=[...states.values()].reduce((n,s)=>n+s[2],0);
    if(Math.abs(passed+failed+pending-1)>1e-8)throw Error('Probability totals did not reconcile.');
    return {passed:probability(passed),failed:probability(failed),pending:probability(pending),totalTrades,totalDays,completion:pair(successStats,passed,0),confidenceDays:confidenceDays(passedByDay),expectedWins:totalTrades*p,expectedLosses:totalTrades*(1-p),rr:win/loss,breakEven:loss/(win+loss),expectancy:(p*win-(1-p)*loss)/100,operations};
  }
  // Combined evaluation: P1 is the first completed profitable trading day.
  // P2 is reaching the cumulative target on a later trading day; no reset.
  function calculateCombined(x) {
    const cents = v => {
      if (!Number.isFinite(v) || v <= 0 || v > 1e7 || Math.abs(v*100-Math.round(v*100)) > 1e-6) throw Error('Enter positive dollar amounts, up to $10 million and at most two decimals.');
      return Math.round(v*100);
    };
    const loss=cents(x.loss), win=cents(x.win), target=cents(x.target), dd=cents(x.drawdown), daily=cents(x.dailyLoss), profitCap=cents(x.profitCap);
    if (!Number.isFinite(x.wr)||x.wr<0||x.wr>100) throw Error('Win rate must be 0–100%.');
    if (!Number.isInteger(x.days)||x.days<1||x.days>100||!Number.isInteger(x.trades)||x.trades<1||x.trades>20) throw Error('Use 1–100 days and 1–20 trades per day.');
    if (!['static','eod','close'].includes(x.mode)||!['fail','stop'].includes(x.dailyMode)) throw Error('Select valid loss rules.');
    const p=x.wr/100, cap=500000, rules=[evaluationRule(x.adaptive?.[0],dd),evaluationRule(x.adaptive?.[1],dd)], adaptive=rules.some(Boolean),detailed=rules.some(r=>r?.sequence);
    let operations=0, passed=0, failed=0, p1=0, p1Trades=0, p2TradeMass=0,totalDays=0,p1DayMass=0,p2DayMass=0,p1Stats=null,successStats=null;
    let states=new Map([['0,0,0,0',[0,0,false,1,zero(6),0]]]);
    let stalled=0; const phaseRisk=[{loss:0,win:0,trades:0},{loss:0,win:0,trades:0}];
    const passedByDay=Array(x.days).fill(0);
    const add=(map,b,h,reached,m,a,riskState=0)=>{const k=b+','+h+','+Number(reached)+','+riskState,old=map.get(k);if(old){if(m>0)old[4]=merge(old[4],a);old[3]+=m;}else map.set(k,[b,h,reached,m,m>0?a.map(t=>t.slice()):null,riskState]);};
    for(let d=0;d<x.days && states.size;d++){
      const next=new Map();
      for(const [start,peak,reached,mass,stats,riskState] of states.values()){
        let intra=new Map();add(intra,start,peak,reached,mass,stats,riskState);
        for(let t=0;t<x.trades && intra.size;t++){
          const more=new Map();
          for(const [b,h,phase,m,a,rs] of intra.values()){
            const floor=x.mode==='static'?-dd:h-dd, rule=rules[Number(phase)], stake=adaptiveStake(rule,loss,win,b-floor,Math.max(0,daily+b-start),rs);
            const finish=(v,high,prob,path,state)=>{
              const first=!phase && v-start>0;
              if(first){p1+=prob;if(prob>0)p1Stats=merge(p1Stats,path);}
              add(next,v,x.mode==='eod'?Math.max(high,v):high,phase||first,prob,path,state);
            };
            if(!stake.loss){if(t===0)stalled+=m;else finish(b,h,m,a,rs);continue;}
            if(t===0){totalDays+=m;if(phase)p2DayMass+=m;else p1DayMass+=m;}
            if(phase)p2TradeMass+=m;else p1Trades+=m;
            const pr=phaseRisk[Number(phase)];pr.trades+=m;pr.loss+=m*stake.loss;pr.win+=m*stake.win;
            for(const [delta,q] of [[stake.win,p],[-stake.loss,1-p]]){
              if(q===0)continue;
              if(++operations>cap)throw Error('Too many exact paths. Reduce days or trades/day to calculate.');
              const v=b+delta, prob=m*q, today=v-start;
              const day=Number(t===0),path=prob>0?advance(a,m,q,[Number(!phase),phase?0:day,Number(phase),phase?day:0,1,day]):null;
              if(v<=floor || today < -daily || (today===-daily && x.dailyMode==='fail')){failed+=prob;continue;}
              if(phase && v>=target){passed+=prob;passedByDay[d]+=prob;if(prob>0)successStats=merge(successStats,path);continue;}
              const high=x.mode==='close'?Math.max(h,v):h;
              // Stop after closed-trade profit reaches/exceeds the cap; do not clip a fixed trade payoff.
              const stop=today>=profitCap || (today===-daily && x.dailyMode==='stop') || (!phase && v>=target);
              const state=adaptive?(detailed?nextEvaluationRiskState(rs,delta>0):nextRiskState(rs,delta>0)):0;
              if(stop||t===x.trades-1)finish(v,high,prob,path,state);
              else add(more,v,high,phase,prob,path,state);
            }
          }
          intra=more;
        }
      }
      states=next;
    }
    const pending=stalled+[...states.values()].reduce((n,s)=>n+s[3],0);
    if(Math.abs(passed+failed+pending-1)>1e-8||passed>p1+1e-8)throw Error('Probability totals did not reconcile.');
    return {passed:probability(passed),failed:probability(failed),pending:probability(pending),p1:probability(p1),p2:p1>0?probability(passed/p1):null,p1Trades,p2Trades:p1>0?p2TradeMass/p1:null,p1Days:p1DayMass,p2Days:p1>0?p2DayMass/p1:null,totalTrades:p1Trades+p2TradeMass,totalDays,p1Completion:pair(p1Stats,p1,0),p2Completion:pair(successStats,passed,2),completion:pair(successStats,passed,4),confidenceDays:confidenceDays(passedByDay),passedByDay:passedByDay.map(probability),...(adaptive?{adaptive:true,phaseRisk:phaseRisk.map(s=>({averageLoss:s.trades?s.loss/s.trades/100:null,averageWin:s.trades?s.win/s.trades/100:null,expectedPnl:(p*s.win-(1-p)*s.loss)/100}))}:{}),rr:win/loss,breakEven:loss/(win+loss),expectancy:(p*win-(1-p)*loss)/100,operations};
  }
  // Compare on the same assumed win rate, target, horizon and drawdown rules.
  // All variants are hypothetical; never select or apply a winner automatically.
  function compareEvaluationStrategies(x,raw){
    const sequence=(mode,preset)=>raw.map(r=>({...r,mode,...preset}));
    const profiles=[
      ['Current settings',raw],['Fixed risk',null],['Sequence only',sequence('streak')],['Drawdown only',sequence('drawdown')],['Combined · custom',sequence('combined')],
      ['Combined · progressive',sequence('combined',{first:75,afterWin:75,consecutive:50,third:25,fourth:10,afterWinSecond:50,afterWinThird:25,afterWinFourth:10,recoveryWin:75})],
      ['Combined · defensive',sequence('combined',{first:50,afterWin:50,consecutive:25,third:10,fourth:0,afterWinSecond:25,afterWinThird:10,afterWinFourth:0,recoveryWin:50})]
    ];
    return profiles.map(([name,rules])=>{try{return {name,rules,result:calculateCombined({...x,adaptive:rules})}}catch(e){return {name,rules,error:String(e.message||e)}}});
  }
  // Payout-goal planning for independent sequential evaluations:
  // each evaluation consumes its own P1+P2 work, and P3 work only if funded.
  function goalEstimate(evaluation,funded,target){
    if(!Number.isSafeInteger(target)||target<1||target>1000000)throw Error('Enter 1–1,000,000 whole target P4 accounts.');
    const q=evaluation.passed*funded.passed;
    if(!(q>0)||!evaluation.completion||!funded.completion)return null;
    const certain=evaluation.failed===0&&evaluation.pending===0&&funded.failed===0&&funded.pending===0;
    const metric=k=>{
      const a=evaluation.completion[k],b=funded.completion[k];
      return {min:target*(a.min+b.min),average:target*(evaluation[k==='trades'?'totalTrades':'totalDays']+evaluation.passed*funded[k==='trades'?'totalTrades':'totalDays'])/q,max:certain?target*(a.max+b.max):null};
    };
    return {trades:metric('trades'),days:metric('days'),payoutProbability:q};
  }
  function fundedBatch(x,accounts){
    if(!Number.isSafeInteger(accounts)||accounts<1||accounts>1000000)throw Error('Enter 1–1,000,000 funded accounts.');
    const r=calculate(x), q=r.passed;
    return {accounts,atLeastOne:q===1?1:probability(-Math.expm1(accounts*Math.log1p(-q))),expectedPayouts:accounts*q,expectedTrades:accounts*r.totalTrades,expectedWins:accounts*r.expectedWins,expectedLosses:accounts*r.expectedLosses,initialLossCapacity:Math.ceil(Math.round(x.drawdown*100)/Math.round(x.loss*100)),minWinsNoLoss:Math.ceil(Math.round(x.target*100)/Math.round(x.win*100))};
  }
  if(typeof module==='object' && module.exports)module.exports={calculate,calculateCombined,fundedBatch,goalEstimate,adaptiveRule,adaptiveStake,nextRiskState,evaluationRule,nextEvaluationRiskState,sequenceFactor,compareEvaluationStrategies};
  else root.P4ChallengeProbability=Object.freeze({calculate,calculateCombined,fundedBatch,goalEstimate,adaptiveRule,adaptiveStake,nextRiskState,evaluationRule,nextEvaluationRiskState,sequenceFactor,compareEvaluationStrategies});
})(typeof globalThis==='object'?globalThis:this);
