// P4 calculator: closed-trade probability model. Pure, deterministic, no network.
(function(root){
  'use strict';
  // Bound IEEE-754 accumulation residue only after the existing mass reconciliation.
  const probability=v=>Math.max(0,Math.min(1,v));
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
    let operations=0, passed=0, failed=0, totalTrades=0, states=new Map([['0,0', [0,0,1]]]);
    const add=(map,b,h,m)=>{const k=b+','+h, prior=map.get(k);if(prior)prior[2]+=m;else map.set(k,[b,h,m]);};
    // At day boundaries state is (net P/L, high-water mark). Each day's starting P/L
    // is retained separately so daily limits reset independently of the trailing floor.
    for(let d=0;d<x.days && states.size;d++){
      const next=new Map();
      for(const [start,peak,mass] of states.values()){
        let intra=new Map();add(intra,start,peak,mass);
        for(let t=0;t<x.trades && intra.size;t++){
          const more=new Map();
          for(const [b,h,m] of intra.values()){
            totalTrades+=m;
            for(const [delta,q] of [[win,p],[-loss,1-p]]){
              if(q===0)continue;
              if(++operations>cap)throw Error('Too many exact paths. Reduce days or trades/day to calculate.');
              const v=b+delta, prob=m*q, today=v-start;
              const floor=x.mode==='static'?-dd:h-dd;
              // Breach takes priority over passing at the same trade close.
              if(v<=floor || today < -daily || (today===-daily && x.dailyMode==='fail')){failed+=prob;continue;}
              if(v>=target){passed+=prob;continue;}
              const high=x.mode==='close'?Math.max(h,v):h;
              const stop=today===-daily && x.dailyMode==='stop';
              if(stop||t===x.trades-1)add(next,v,x.mode==='eod'?Math.max(high,v):high,prob);
              else add(more,v,high,prob);
            }
          }
          intra=more;
        }
      }
      states=next;
    }
    const pending=[...states.values()].reduce((n,s)=>n+s[2],0);
    if(Math.abs(passed+failed+pending-1)>1e-8)throw Error('Probability totals did not reconcile.');
    return {passed:probability(passed),failed:probability(failed),pending:probability(pending),totalTrades,expectedWins:totalTrades*p,expectedLosses:totalTrades*(1-p),rr:win/loss,breakEven:loss/(win+loss),expectancy:(p*win-(1-p)*loss)/100,operations};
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
    const p=x.wr/100, cap=500000;
    let operations=0, passed=0, failed=0, p1=0, p1Trades=0, p2TradeMass=0;
    let states=new Map([['0,0,0',[0,0,false,1]]]);
    const passedByDay=Array(x.days).fill(0);
    const add=(map,b,h,reached,m)=>{const k=b+','+h+','+Number(reached),old=map.get(k);if(old)old[3]+=m;else map.set(k,[b,h,reached,m]);};
    for(let d=0;d<x.days && states.size;d++){
      const next=new Map();
      for(const [start,peak,reached,mass] of states.values()){
        let intra=new Map();add(intra,start,peak,reached,mass);
        for(let t=0;t<x.trades && intra.size;t++){
          const more=new Map();
          for(const [b,h,phase,m] of intra.values()){
            if(phase)p2TradeMass+=m;else p1Trades+=m;
            for(const [delta,q] of [[win,p],[-loss,1-p]]){
              if(q===0)continue;
              if(++operations>cap)throw Error('Too many exact paths. Reduce days or trades/day to calculate.');
              const v=b+delta, prob=m*q, today=v-start;
              const floor=x.mode==='static'?-dd:h-dd;
              if(v<=floor || today < -daily || (today===-daily && x.dailyMode==='fail')){failed+=prob;continue;}
              if(phase && v>=target){passed+=prob;passedByDay[d]+=prob;continue;}
              const high=x.mode==='close'?Math.max(h,v):h;
              // Stop after closed-trade profit reaches/exceeds the cap; do not clip a fixed trade payoff.
              const stop=today>=profitCap || (today===-daily && x.dailyMode==='stop') || (!phase && v>=target);
              if(stop||t===x.trades-1){
                const first=!phase && today>0;
                if(first)p1+=prob;
                add(next,v,x.mode==='eod'?Math.max(high,v):high,phase||first,prob);
              }else add(more,v,high,phase,prob);
            }
          }
          intra=more;
        }
      }
      states=next;
    }
    const pending=[...states.values()].reduce((n,s)=>n+s[3],0);
    if(Math.abs(passed+failed+pending-1)>1e-8||passed>p1+1e-8)throw Error('Probability totals did not reconcile.');
    return {passed:probability(passed),failed:probability(failed),pending:probability(pending),p1:probability(p1),p2:p1>0?probability(passed/p1):null,p1Trades,p2Trades:p1>0?p2TradeMass/p1:null,totalTrades:p1Trades+p2TradeMass,passedByDay:passedByDay.map(probability),rr:win/loss,breakEven:loss/(win+loss),expectancy:(p*win-(1-p)*loss)/100,operations};
  }
  function fundedBatch(x,accounts){
    if(!Number.isSafeInteger(accounts)||accounts<1||accounts>1000000)throw Error('Enter 1–1,000,000 funded accounts.');
    const r=calculate(x), q=r.passed;
    return {accounts,atLeastOne:q===1?1:probability(-Math.expm1(accounts*Math.log1p(-q))),expectedPayouts:accounts*q,expectedTrades:accounts*r.totalTrades,expectedWins:accounts*r.expectedWins,expectedLosses:accounts*r.expectedLosses,initialLossCapacity:Math.ceil(Math.round(x.drawdown*100)/Math.round(x.loss*100)),minWinsNoLoss:Math.ceil(Math.round(x.target*100)/Math.round(x.win*100))};
  }
  if(typeof module==='object' && module.exports)module.exports={calculate,calculateCombined,fundedBatch};
  else root.P4ChallengeProbability=Object.freeze({calculate,calculateCombined,fundedBatch});
})(typeof globalThis==='object'?globalThis:this);
