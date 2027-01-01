/* R7 presentation adapter. Same funded planner result feeds every integrated panel. */
(function(){
'use strict';
const $=id=>document.getElementById(id),active=()=>document.body.hasAttribute('data-r7-active');
const pk=s=>key()+':r7:'+s,read=(k,f)=>{try{const v=localStorage.getItem(k);return v===null?f:JSON.parse(v)}catch(e){return f}},write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
const fmt=n=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'—',money=n=>typeof n==='number'&&Number.isFinite(n)?usd(n):'—',pct=n=>n===null||n===undefined?'—':fmt(n*100)+'%',div=P4Integrated.div;
const title=['P1 · First winning day','P2 · Challenge completion','P3 · Big Win','P4 · WD / Payout 1','P5 · WD / Payout 2'];
const short=['P1','P2','P3','P4','P5'];
const element=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
// R22: reuse the single accessible R5 tooltip; no second tooltip or saved keys.
const headerHelp={
 'Phase':'Trading milestone: P1 first winning day, P2 challenge completion, P3 funded Big Win, P4 first payout, P5 second payout.',
 'Entries':'Expected number of accounts entering this phase across the full plan, including retries. This is not the number of trades.',
 'Expected entries':'Expected number of accounts entering this phase across the full plan, including retries.',
 'Pass %':'Percentage of accounts entering this phase that complete it; conditional on reaching this phase.',
 'Reached':'Expected accounts completing this phase across the full plan.',
 'Not advanced':'Expected accounts entering but not completing this phase, including failed and unfinished accounts.',
 'Tr./entry':'Average trades per account entering this phase, including failures and unfinished accounts.',
 'Trades / entry':'Average trades per account entering this phase, including failures and unfinished accounts.',
 'Days / entry':'Average trading days per account entering this phase, including failures and unfinished accounts.',
 'Completion / entry':'Chance of completing this phase for an account that has entered it.',
 'Advance / entry':'Chance of completing this phase for an account that has entered it.',
 'Reach / evaluation':'Chance that one newly started evaluation reaches this phase.',
 'Expected completions':'Expected number completing this phase across the full plan.',
 'Completions':'Expected accounts completing this phase across the full plan.',
 'Trades':'Expected total trades for this row, including failed and unfinished attempts.',
 'Expected trades':'Expected total trades for this phase across the full plan.',
 'Wins':'Expected winning trades across all attempts for the selected phase.',
 'Losses':'Expected losing trades across all attempts for the selected phase.',
 'Days':'Expected sequential account-days across all attempts for this phase, not calendar days.',
 'Account-days':'Expected trading days summed across accounts. Three accounts trading one day count as three account-days.',
 'Cost':'Expected fees for this phase across all attempts; not trading losses.',
 'Win rate':'Winning trades divided by all trades in this phase.',
 'Payout':'Which withdrawal milestone is being measured.',
 'Count':'Expected number of this payout across all attempts, including partial payout routes.',
 'Chance / eval.':'Probability of receiving this payout from one new evaluation.',
 'Avg eligible balance':'Average balance before withdrawal among accounts eligible for this payout.',
 'Avg withdrawal':'Average gross withdrawal among accounts receiving this payout, before the firm split.',
 'Avg gross':'Average gross withdrawal among accounts receiving this payout, before the firm split.',
 'Avg cash':'Average cash actually received after the firm split among accounts receiving this payout.',
 'Avg remaining':'Average balance left after the gross withdrawal among accounts receiving this payout.',
 'Avg balance left':'Average balance left after the gross withdrawal among accounts receiving this payout.',
 'Total gross':'Expected gross withdrawals for this payout across all attempts, before the firm split.',
 'Total cash':'Expected cash received for this payout across all attempts, after the firm split.',
 'Input WR':'Assumed trade win rate used by the phase model.',
 'Break-even WR':'Trade win rate needed for zero expected trading P/L at the entered reward and stop loss, excluding fees.',
 'Win profit':'Average trading gains from winning trades per account entering the phase.',
 'Loss amount':'Average trading losses per account entering the phase.',
 'Trading P/L':'Average winning-trade gains minus losing-trade losses per account entering the phase; excludes withdrawals and fees.',
 'Expected P/L':'Theoretical expected trading P/L per account entering the phase under the selected strategy.',
 'Opening balance':'Average starting balance of the accounts entering this phase.',
 'Gross withdrawal':'Average gross withdrawals per account entering this phase; zero for paths without a payout.',
 'Cash received':'Average cash after the firm split per account entering this phase; zero for paths without a payout.',
 'Closing balance':'Average opening balance plus trading P/L minus gross withdrawals. Failed balances are not withdrawable.',
 'Successful phase':'Milestone whose successful paths are used for the trades and days ranges.',
 'Full goal (incl. retries)':'Complete both payouts for the target number of accounts, including failed and unfinished attempts.',
 'Trades min':'Fewest trades observed or calculated on successful paths within the configured phase model.',
 'Days min':'Fewest trading days observed or calculated on successful phase paths.',
 'Trades low':'Lowest modeled trade count for the full target on successful paths without retries.',
 'Days low':'Lowest modeled account-day count for the full target on successful paths without retries.',
 'Eval fee / Activation':'Row evaluation fee and column activation fee; each cell estimates net profit per evaluation.',
 'Rank':'Order under the selected optimization objective.',
 'Strategy':'Risk strategy or saved comparison configuration.',
 'Saved strategy':'Name of a saved comparison configuration.',
 'Pass':'Chance of passing the selected optimizer scope under the entered win rate.',
 'Low WR':'Pass probability when assumed win rate is reduced by the sensitivity setting.',
 'High WR':'Pass probability when assumed win rate is increased by the sensitivity setting.',
 'Worst':'Lowest pass probability among the base, lower and higher win-rate scenarios.',
 'Eval fail':'Probability a new evaluation fails under this strategy.',
 'Eval unfinished':'Probability a new evaluation stays unfinished at the configured time limit.',
 'Unfinished':'Probability a new evaluation stays unfinished at the configured time limit.',
 'P3 pass':'Probability of passing the funded Big Win phase from a funded start.',
 'Both payouts':'Probability a new evaluation completes both payouts.',
 'Both':'Probability a new evaluation completes both payouts.',
 'Goal trades':'Expected total trades to achieve the target number of both-payout accounts, including retries.',
 'Goal days':'Expected total sequential account-days to achieve the target, including retries.',
 'Goal fees':'Expected evaluation and activation fees to achieve the target, including retries.',
 'ROI':'Expected net profit divided by expected fees, expressed as a percentage.',
 'Status':'Whether the comparison produced a model estimate or a calculation error.',
 'P1':'Chance of reaching the first winning day from a new evaluation.',
 'P2 / P1':'Chance of completing P2 conditional on reaching P1.',
 'Eval pass':'Chance of completing the evaluation (P1 and P2).',
 'Trades / eval':'Average trades for one new evaluation across all P1/P2 outcomes.',
 'Days / eval':'Average trading days for one new evaluation across all P1/P2 outcomes.',
 'Scenario':'Current or saved alternative trading assumptions.',
 'Fees / eval.':'Average evaluation and activation fees per new evaluation.',
 'Cash / eval.':'Average cash received after firm split per new evaluation, including unsuccessful paths.',
 'Net / eval.':'Average cash received minus fees per new evaluation, including unsuccessful paths.',
 'Net / evaluation':'Average cash received minus fees per new evaluation, including unsuccessful paths.',
 'Payout 1':'Chance of receiving the first payout from a new evaluation.',
 'Trades / eval.':'Average trades across all five phases per newly started evaluation.'
};
const summaryHelp={
 'Payout 1 · cash':'Average first payout after the firm split, only among accounts completing both payouts.',
 'Payout 2 · cash':'Average second payout after the firm split, only among accounts completing both payouts.',
 'Total cash (after split)':'Average combined cash from both payouts for the same successful account, after firm split and before evaluation fees.',
 'Remaining account balance':'Average balance remaining on those same successful accounts after both gross withdrawals; not cash already received.',
 'Target completed accounts':'Number of accounts you want to complete both payouts.',
 'Expected cash':'Total expected cash after the firm split across all evaluation attempts needed for the goal; includes partial payouts.',
 'Expected fees':'Total expected evaluation and activation fees across all attempts needed for the goal.',
 'Expected net profit':'Expected cash minus expected fees for the complete plan, including retries.',
 'Net ROI':'Expected net profit divided by expected fees, multiplied by 100.',
 'Expected trades':'Expected total trades across all five phases, including failed and unfinished attempts needed for your goal.',
 'Expected account-days':'Sum of trading days across all accounts and attempts; not elapsed calendar days.',
 'Both payouts / evaluation':'Chance that one newly started evaluation completes both payouts.'
};
function explain(node,desc){node.dataset.p4Help=desc;node.dataset.p4HelpCard='';node.setAttribute('aria-description',desc);node.tabIndex=0;return node}
function heading(tag,label,desc){return explain(element(tag,label),desc)}
function columnHelp(h,headers,i){
 if(h==='Avg'||h==='Max'){const days=i>=4,what=days?'trading/account-days':'trades',goal=headers[0].startsWith('Full goal');return h==='Avg'?'Average '+what+' '+(goal?'for the full goal including retries.':'among successful phase paths.'):(goal?'Maximum '+what+' for the full goal; retries can make the maximum unbounded.':'Largest '+what+' observed or calculated on successful paths within the modeled horizon.')}
 if(headers[0]==='Eval fee / Activation'&&i>0)return 'Activation fee assumption for this column; cell shows net per evaluation at the row evaluation fee.';
 return headerHelp[h]||'Column for '+h+' in this model comparison.';
}
const headerLabels={'Entries':'Accounts entering','Expected entries':'Expected accounts entering','Tr./entry':'Trades / account','Trades / entry':'Trades / account','Days / entry':'Days / account','Completion / entry':'Completion / account','Advance / entry':'Advance / account'};
const mode=element('select');mode.id='r7-mode';mode.setAttribute('aria-label','Calculation model');
for(const [v,l] of [['legacy','Legacy single payout'],['integrated','P1–P5 · Two payouts']]){const o=element('option',l);o.value=v;mode.append(o)}
const status=element('span','');status.id='r7-status';status.setAttribute('role','status');
const modeRow=element('div',undefined,'r7-mode-row');const lab=element('label','Calculation model');lab.htmlFor=mode.id;modeRow.append(lab,mode,status);
document.querySelector('.p4-profile').append(modeRow);
// R21: a presentation-only focus view. No profile, layout, or calculation keys are written.
const focusButton=element('button','Show all details');focusButton.type='button';focusButton.id='r21-view-toggle';focusButton.setAttribute('aria-pressed','false');focusButton.setAttribute('aria-controls','workspace r21-summary');focusButton.dataset.r7Only='';focusButton.className='r7-inline';modeRow.append(focusButton);
const focusRoot=element('section');focusRoot.id='r21-summary';focusRoot.setAttribute('aria-label','Calculator summary');focusRoot.dataset.r7Only='';
document.querySelector('#workspace').before(focusRoot);
let focusView=true;
function syncFocusView(){
 document.body.toggleAttribute('data-r21-focus',active()&&focusView);
 focusButton.textContent=focusView?'Show all details':'Show simple summary';
 focusButton.setAttribute('aria-pressed',String(!focusView));
}
focusButton.addEventListener('click',()=>{focusView=!focusView;syncFocusView()});
const focusCSS=element('style');
focusCSS.textContent=`
body[data-r7-active]:not([data-r21-focus]) #r21-summary{display:none!important}
body[data-r21-focus] #workspace>details[data-panel]:not([data-panel="inputs"]):not([data-panel="challenge"]){display:none!important}
body[data-r21-focus] #mp-results,body[data-r21-focus] #pp-results,body[data-r21-focus] #extra-challenge>.p4-prob-results{display:none!important}
#r21-summary{border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin:8px 0;background:var(--panel);min-width:0}
#r21-summary h2{font-size:17px;margin:0 0 5px}#r21-summary h3{font-size:13px;margin:0 0 4px}
#r21-summary .r21-block{padding-top:9px;margin-top:9px;border-top:1px solid var(--border)}
#r21-summary .r21-phases{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
#r21-summary .r21-phase{min-width:0;padding:7px;border:1px solid var(--border);border-radius:6px;background:var(--field)}
#r21-summary .r21-phase strong{display:block;font-size:15px;line-height:1.25}
#r21-summary .r21-phase small{display:block;color:var(--label);font-size:11px;line-height:1.35}
#r21-summary .r21-phase h4{font-size:11px;margin:0 0 5px;line-height:1.3}
#r21-summary .p4-prob-results{grid-template-columns:repeat(4,minmax(0,1fr))}
#r21-summary .r21-wd{font-size:12px;margin:5px 0 0}
#r21-summary .r21-emphasis strong{color:var(--positive)}
#r21-summary [data-p4-help],.r7-table thead th[data-p4-help]{text-decoration:underline dotted;text-underline-offset:3px;text-decoration-color:var(--label)}
#r21-summary .p4-prob-results>div[data-p4-help]{text-decoration:none}#r21-summary .p4-prob-results>div[data-p4-help] label{text-decoration:underline dotted;text-underline-offset:3px}
@media(max-width:800px){#r21-summary .r21-phases{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:600px){#r21-summary{padding:8px}#r21-summary .p4-prob-results,#r21-summary .r21-phases{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;
document.head.append(focusCSS);
function focusMessage(message){focusRoot.replaceChildren(heading('h2','Results summary','Model estimates for the same completed account, the full plan including retries, and each phase separately.'));note(focusRoot,message)}
function renderFocus(c){
 const {m,r}=c,g=m.goal,ca=r.completedAccount;
 focusRoot.replaceChildren(heading('h2','Results summary','Model estimates for the same completed account, the full plan including retries, and each phase separately.'));
 const block=(name,items,description)=>{const n=element('section',undefined,'r21-block');n.append(heading('h3',name,description));cards(n,items.map(([l,v])=>[l,v,summaryHelp[l]]));if(description)note(n,description);focusRoot.append(n);return n};
 block('One account completing both payouts',[
  ['Payout 1 · cash',money(ca?.payouts[0]?.net)],
  ['Payout 2 · cash',money(ca?.payouts[1]?.net)],
  ['Total cash (after split)',money(ca?.net)],
  ['Remaining account balance',money(ca?.balance)]
 ],'Same completed account; excludes fees and unsuccessful accounts.');
 const plan=block('Full plan · including retries',[
  ['Target completed accounts',fmt(m.target)],
  ['Expected cash',money(g?.income)],
  ['Expected fees',money(g?.cost)],
  ['Expected net profit',money(g?.net)],
  ['Net ROI',g?.roi==null?'—':fmt(g.roi)+'%'],
  ['Expected trades',fmt(g?.trades)],
  ['Expected account-days',fmt(g?.days)],
  ['Both payouts / evaluation',pct(m.q)]
 ],'Includes failed and unfinished retries, and partial payouts. Account-days are not calendar days.');
 if(!g)note(plan,'No sampled route completes both payouts; goal totals are unavailable.');
 const phase=element('section',undefined,'r21-block');phase.append(heading('h3','Phase-by-phase progress','Each phase uses the accounts that enter it as its starting population; numbers are not cumulative across phases.'));
 const list=element('div',undefined,'r21-phases');
 for(const s of m.rows){const box=element('article',undefined,'r21-phase');box.append(heading('h4',title[s.phase-1],['First qualifying winning day in evaluation.','Complete the cumulative evaluation target after P1.','Achieve the funded Big Win milestone.','Complete qualifying winning days for the first payout.','Complete qualifying winning days for the second payout.'][s.phase-1]),explain(element('strong',pct(s.conditional)),'Pass rate among accounts entering this phase, not among trades or all original evaluations.'),element('small','Pass rate'),explain(element('small','Avg trades: '+fmt(s.tradesPerEntry)),'Average trades per account entering this phase, including failed and unfinished accounts.'),explain(element('small','Avg days: '+fmt(s.daysPerEntry)),'Average trading days per account entering this phase, including failed and unfinished accounts.'));list.append(box)}
 phase.append(list);const wd=(r.fundedProfit||[]).slice(1);if(wd.length){const line=element('p',undefined,'r21-wd');wd.forEach((x,i)=>{if(i)line.append(document.createTextNode('  ·  '));line.append(explain(element('span',short[x.phase-1]+' WD trading P/L / account: '+money(x.perEntry.tradingPnl)),'Average winning-day trading profit minus trading losses per account entering '+short[x.phase-1]+', including failed and unfinished paths; excludes payouts and fees.'))});phase.append(line)}
 note(phase,'Phase averages include all accounts entering that phase. All amounts and probabilities are model estimates, not guaranteed outcomes.');focusRoot.append(phase);
}

const containers={};const names=['dashboard','details','funnel','breakEven','scenarios','strategies','finance','account','efficiency','threshold','productivity','risk','budget','time','comparison','matrix','ranking','custom'];
for(const k of names){const panel=document.querySelector('details[data-panel="'+k+'"]');for(const child of Array.from(panel.children))if(child.tagName!=='SUMMARY')child.dataset.r7Legacy='';const root=element('div');root.id='r7-'+k;root.dataset.r7Only='';panel.append(root);containers[k]=root;}
const inputs=document.querySelector('details[data-panel=inputs] .p4inputs');
const inNote=element('p','In two-payout mode, P1/P2 come from Combined P1 + P2 settings, and P3–P5 from the Topstep planner. Legacy pass rates and gross payout are not used.','muted');inNote.dataset.r7Only='';inputs.prepend(inNote);
for(const id of ['r1','r2','r3','tr1','tr2','tr3']){const n=$(id);n.dataset.r7Legacy='';const out=element('output','—','r7-inline');out.id='r7-input-'+id;out.dataset.r7Only='';n.after(out)}
for(const n of [4,5]){const grid=inputs.querySelector('.phase-grid');for(const [tag,v,id] of [['div','P'+n,''],['output','—','r7-input-r'+n],['output','—','r7-input-tr'+n],['span','0','']]){const x=element(tag,v,'r7-inline');x.dataset.r7Only='';if(id)x.id=id;grid.append(x)}}
for(const id of ['withdrawal','split']){const n=$(id);n.dataset.r7Legacy='';inputs.querySelector('label[for="'+id+'"]').dataset.r7Legacy='';}
const targetLabel=inputs.querySelector('label[for=target]'),legacyTarget=targetLabel.textContent;
const mp=$('topstep-multi'),host=$('extra-challenge'),stage=$('prob-stage');
const evalFields=['wr','loss','win','target','drawdown','dailyLoss','mode','dailyMode','trades','profitCap','days'];
const defaults={wr:'40',loss:'1000',win:'1500',target:'3000',drawdown:'2000',dailyLoss:'1000',mode:'eod',dailyMode:'stop',trades:'1',profitCap:'1500',days:'10'};
const fundedFields=['completionMode','target','drawdown','drawdownMode','dailyMode','cap','split','cycles','days','batch','largeWr','largeLoss','largeWin','largeDaily','largeTrades','qualWr','qualLoss','qualWin','qualDaily','qualTrades'];
let current=null,evaluationInput=null,timer=null,locked=false;
const sequenceDefaults={third:'25',fourth:'25',afterWinSecond:'25',afterWinThird:'25',afterWinFourth:'25',recoveryWin:'100'};
const riskDefaults={mode:'fixed',normal:'2000',upper:'1500',middle:'1000',lower:'500',upperRate:'75',middleRate:'50',lowerRate:'25',belowRate:'0',first:'50',afterWin:'50',consecutive:'25'};
const riskFields=[
 ['normal','Return to normal ($)','Remaining drawdown allowance required for full drawdown-based risk. Actual firm loss floor is never reset.'],
 ['upper','Upper DD ($)','Minimum remaining allowance for upper-tier risk.'],
 ['upperRate','Upper risk (%)','Percentage of original stop loss when above upper threshold but below normal threshold.'],
 ['middle','Middle DD ($)','Minimum remaining allowance for middle-tier risk.'],
 ['middleRate','Middle risk (%)','Percentage of original stop loss in middle tier.'],
 ['lower','Lower DD ($)','Minimum remaining allowance for lower-tier risk.'],
 ['lowerRate','Lower risk (%)','Percentage of original stop loss in lower tier.'],
 ['belowRate','Below lower (%)','Risk below lowest threshold; zero stops this account as unfinished unless risk can resume the next day.'],
 ['first','First loss (%)','Risk on next trade following first loss without a previous winning trade.'],
 ['afterWin','Loss after win (%)','Risk on next trade after a loss immediately following a win.'],
 ['consecutive','2+ losses (%)','Risk after at least two consecutive losses. A win clears the loss sequence; drawdown limits still apply.']
];
const sequenceFields=[
 ['third','L L L · risk (%)','Third consecutive loss from start; applies before the next trade.'],
 ['fourth','4+ losses · risk (%)','Fourth or later consecutive loss from start.'],
 ['afterWinSecond','W L L · risk (%)','Second consecutive loss after a winning trade.'],
 ['afterWinThird','W L L L · risk (%)','Third consecutive loss after a winning trade.'],
 ['afterWinFourth','W + 4 losses · risk (%)','Fourth or later consecutive loss after a winning trade.'],
 ['recoveryWin','L W · recovery risk (%)','Next trade after recovering with one win following losses; drawdown limit can still reduce this risk.']
];
const riskRoot=element('details');riskRoot.id='r12-risk';riskRoot.hidden=true;
riskRoot.append(element('summary','P1–P3 · Adaptive risk & recovery'));
note(riskRoot,'Separate phase rules. P1/P2 share evaluation balance; P3 starts fresh.');
const riskHelp=element('details');riskHelp.append(element('summary','How recovery works'));note(riskHelp,'P1/P2 share base trade settings and loss history. P1/P2 sequence: separate loss runs starting before or after a win; the first recovery win can have its own risk cap. Loss history carries across days and P1/P2. Standalone phase calculators remain fixed-risk references. Combined mode uses the smaller stake from drawdown and loss sequence rules. Take profit scales with stake, rounded to cents. Zero stake stops work; fixed mode preserves the original model.');riskRoot.append(riskHelp);
const riskInputs=[];
for(let i=0;i<3;i++){
 const d=element('details',undefined,'r12-phase');d.append(element('summary',['P1 · First winning day','P2 · Challenge completion','P3 · Big Win'][i]));
 const select=element('select');select.id='r12-mode-'+(i+1);
 for(const [v,l] of [['fixed','Fixed risk'],['drawdown','Drawdown tiers'],['streak','Loss sequence'],['combined','Combined adaptive']]){const o=element('option',l);o.value=v;select.append(o)}
 const lab=element('label','Risk mode');lab.htmlFor=select.id;d.append(lab,select);const a={mode:select};riskInputs.push(a);
 const sequenceGroups=i<2?[
  ['Loss run · from start',[['first','L · risk (%)',riskFields[8][2]],['consecutive','L L · risk (%)','Second consecutive loss from start.'],...sequenceFields.slice(0,2)]],
  ['Loss run · after win',[['afterWin','W L · risk (%)',riskFields[9][2]],...sequenceFields.slice(2,5)]],
  ['Recovery after a win',[sequenceFields[5]]]
 ]:[['Loss sequence',riskFields.slice(8)]];
 for(const [heading,fields] of [['Drawdown recovery',riskFields.slice(0,8)],...sequenceGroups]){
  const section=element('div');section.dataset.r12Group=heading;section.append(element('div',heading,'r12-sub'));const grid=element('div',undefined,'p4-prob-grid');section.append(grid);d.append(section);
  for(const [k,l,help] of fields){const wrap=element('div'),label=element('label',l),input=element('input');input.id='r12-'+(i+1)+'-'+k;input.type='number';input.min='0';input.max=k.endsWith('Rate')||['first','afterWin','consecutive'].includes(k)||k in sequenceDefaults?'100':'10000000';input.step='0.01';label.htmlFor=input.id;if(k==='normal')wrap.className='r12-return';for(const n of [input,label]){n.dataset.p4Help=help;n.setAttribute('aria-description',help)}label.dataset.p4HelpLabel='';wrap.append(label,input);grid.append(wrap);a[k]=input}
 }
 const visibility=()=>{for(const group of d.querySelectorAll('[data-r12-group]'))group.hidden=group.dataset.r12Group==='Drawdown recovery'?!['drawdown','combined'].includes(select.value):!['streak','combined'].includes(select.value)};
 select.addEventListener('change',visibility);d.r12Visibility=visibility;riskRoot.append(d);
}
const compareBox=element('details');compareBox.id='r14-compare';compareBox.append(element('summary','P1/P2 · Compare trade risk sequences'));
note(compareBox,'Same evaluation inputs and unchanged P3–P5 simulation for every row. Presets use progressive 75/50/25/10% or defensive 50/25/10/0% after losses (both loss origins); recovery-win caps are 75% and 50%. Compare estimates only; no strategy is applied.');
const compareRun=element('button','Compare sequences');compareRun.type='button';compareRun.id='r14-compare-run';const compareOut=element('div');compareOut.id='r14-compare-results';compareBox.append(compareRun,compareOut);riskRoot.append(compareBox);
// R15 optimizer is isolated from risk-input persistence and never applies a result.
const optimizer=element('details');optimizer.id='r15-optimizer';optimizer.append(element('summary','P1–P3 · Strategy optimizer'));
const optionsGrid=element('div',undefined,'p4-prob-grid');optimizer.append(optionsGrid);
function optSelect(id,label,choices,selected){
 const wrap=element('div'),l=element('label',label),s=element('select');s.id=id;l.htmlFor=id;
 for(const [v,t] of choices){const o=element('option',t);o.value=v;s.append(o)}s.value=selected;wrap.append(l,s);optionsGrid.append(wrap);return s;
}
const optScope=optSelect('r15-scope','Optimize phase',[['p12','P1 + P2'],['p1','P1'],['p2','P2'],['p3','P3'],['all','P1–P3']],'p12');
const optObjective=optSelect('r15-objective','Rank by',[['pass','Highest pass rate'],['robust','Best worst-case pass rate'],['cost','Lowest goal fees'],['days','Fewest goal days'],['trades','Fewest goal trades'],['roi','Highest ROI']],'pass');
const optStep=optSelect('r15-step','Risk increment',[['5','5%'],['10','10%'],['25','25%']],'10');
const optBudget=optSelect('r15-budget','Combinations (limit)',[['16','16'],['32','32'],['64','64'],['128','128'],['256','256']],'64');
const optSensitivity=optSelect('r15-sensitivity','Win-rate sensitivity',[['0','None'],['5','±5 points'],['10','±10 points'],['15','±15 points']],'5');
const optStyle=optSelect('r15-style','Risk methods',[['both','Sequence + combined'],['streak','Sequence only'],['combined','Combined only']],'both');
note(optimizer,'Ranks bounded grid samples, not every possible strategy. Current and fixed references are included. P1/P2 share win rate; P3 has its own. P4/P5 rules remain fixed. Fees, trades and trading days include retries to reach your selected two-payout account goal.');
const optRun=element('button','Run optimizer'),optCancel=element('button','Cancel');optRun.type=optCancel.type='button';optRun.id='r15-run';optCancel.id='r15-cancel';optCancel.hidden=true;optimizer.append(optRun,optCancel);
const optStatus=element('p','','muted');optStatus.setAttribute('role','status');optStatus.id='r15-status';const optOut=element('div');optOut.id='r15-results';optimizer.append(optStatus,optOut);riskRoot.append(optimizer);
let optGeneration=0;
function invalidateOptimizer(message='Settings changed. Run optimizer again.'){optGeneration++;optRun.disabled=false;optCancel.hidden=true;optOut.replaceChildren();optStatus.textContent=message}
optimizer.addEventListener('input',e=>e.stopPropagation());optimizer.addEventListener('change',e=>{e.stopPropagation();if(optScope.value==='p3'||optScope.value==='all'){if(Number(optBudget.value)>64)optBudget.value='64'}for(const o of optBudget.options)o.disabled=(optScope.value==='p3'||optScope.value==='all')&&Number(o.value)>64;invalidateOptimizer()});
optCancel.onclick=()=>invalidateOptimizer('Cancelled. No settings changed.');
const riskSummary=(r,i)=>{if(r.mode==='fixed')return 'Fixed';if(r.mode==='drawdown')return 'Drawdown only';return (r.mode==='combined'?'Combined · ':'Sequence · ')+(i===2?'L '+r.first+'/'+r.consecutive+'%; WL '+r.afterWin+'%':'L '+[r.first,r.consecutive,r.third,r.fourth].join('/')+'%; WL '+[r.afterWin,r.afterWinSecond,r.afterWinThird,r.afterWinFourth].join('/')+'%; LW '+r.recoveryWin+'%')};
optRun.onclick=async()=>{
 if(!active()||!current){invalidateOptimizer('Wait for integrated calculation.');return}
 invalidateOptimizer('Preparing search…');const token=optGeneration,c=current;optRun.disabled=true;optCancel.hidden=false;
 try{
  const session=P4Integrated.optimizerSession(c.config,{scope:optScope.value,objective:optObjective.value,increment:Number(optStep.value),budget:Number(optBudget.value),sensitivity:Number(optSensitivity.value),style:optStyle.value},{evaluation:P4ChallengeProbability,funded:P4TopstepMultiPayout});
  const rows=[];for(const candidate of session.plan.rows){await new Promise(r=>setTimeout(r,0));if(token!==optGeneration||current!==c||!active())return;rows.push(session.evaluate(candidate));optStatus.textContent='Evaluated '+rows.length+' / '+session.plan.rows.length+' combinations…'}
  if(token!==optGeneration||current!==c)return;
  const ranked=session.rank(rows),failed=rows.filter(r=>r.error),top=ranked.slice(0,10);
  optStatus.textContent='Completed '+rows.length+' combinations · '+ranked.length+' ranked · '+failed.length+' calculation errors · '+(rows.length-failed.length-ranked.length)+' unavailable objective';
  if(!top.length){note(optOut,'No rankable result for this objective. Adjust assumptions or search limits.');return}
  const headers=['Rank','Strategy','Pass','Low WR','High WR','Worst','Eval fail','Eval unfinished','P3 pass','Both payouts','Goal trades','Goal days','Goal fees','ROI'];
  const display=(r,label)=>[label,r.label,pct(r.base.pass),pct(r.low.pass),pct(r.high.pass),pct(r.worst),pct(r.base.fail),pct(r.base.pending),pct(r.base.p3),pct(r.base.both),fmt(r.base.trades),fmt(r.base.days),money(r.base.cost),r.base.roi==null?'—':fmt(r.base.roi)+'%'];
  table(optOut,headers,top.map((r,i)=>display(r,String(i+1))));
  const reference=rows.filter(r=>!r.error&&['Current settings','Fixed risk reference'].includes(r.label));if(reference.length){note(optOut,'References (not restricted to top ten)');table(optOut,headers,reference.map(r=>display(r,'—')))}
  const detail=element('details');detail.append(element('summary','Top ranked risk sequences'));for(const r of top){const box=element('div',undefined,'r7-group');box.append(element('h4',r.label));for(const i of session.plan.phases)note(box,'P'+(i+1)+' · '+riskSummary(r.rules[i],i));detail.append(box)}optOut.append(detail);
  note(optOut,'Pass = '+({p1:'P1 milestone',p2:'P2 conditional on P1',p12:'combined evaluation',p3:'P3 funded target',all:'both payouts per evaluation'})[session.plan.scope]+'. Low/high rates are clamped to 0–100%; worst is the minimum of the three estimates. P3 and payout estimates use 20,000 seeded paths per distinct scenario, not actual market outcomes. No settings are applied.');
  if(failed.length){const d=element('details');d.append(element('summary','Calculation errors · '+failed.length));for(const r of failed.slice(0,10))note(d,r.label+': '+r.error);optOut.append(d)}
 }catch(e){if(token===optGeneration)optStatus.textContent=String(e.message||e)}
 finally{if(token===optGeneration){optRun.disabled=false;optCancel.hidden=true}}
};

mp.querySelector('#mp-body').prepend(riskRoot);
// New per-profile namespace; never modify legacy risk drafts or cloud keys.
let riskStorageOK=true;
function adaptive(){if(!riskStorageOK)throw Error('Adaptive settings could not be saved. Calculation stopped.');return riskInputs.map(a=>Object.fromEntries(Object.entries(a).map(([k,v])=>[k,v.value])))}
function restoreRisk(){riskStorageOK=true;const stored=read(pk('adaptive:v1'),[]);riskInputs.forEach((a,i)=>{for(const [k,v] of Object.entries(a))v.value=typeof stored?.[i]?.[k]==='string'?stored[i][k]:k in sequenceDefaults?(k==='recoveryWin'?'100':typeof stored?.[i]?.consecutive==='string'?stored[i].consecutive:sequenceDefaults[k]):riskDefaults[k];if(!a.mode.value)a.mode.value='fixed';riskRoot.querySelectorAll('.r12-phase')[i].r12Visibility()});}
function saveRisk(){const draft=riskInputs.map(a=>Object.fromEntries(Object.entries(a).map(([k,v])=>[k,v.value])));riskStorageOK=write(pk('adaptive:v1'),draft);document.dispatchEvent(new CustomEvent('p4-adaptive-edited'));schedule()}
riskRoot.addEventListener('input',saveRisk);

function evaluationDraft(){
 if(stage.value==='combined')return Object.fromEntries(evalFields.map(k=>[k,$('prob-'+k).value]));
 const stored=read(key()+':challenge:v1:combined',null)||read(key()+':challenge:v1:1',null)||{};
 return Object.fromEntries(evalFields.map(k=>[k,typeof stored[k]==='string'?stored[k]:defaults[k]]));
}
function evaluate(){if(!window.P4PayoutPhases.valid())throw Error('Winning-day settings not persisted; calculation stopped.');const d=evaluationDraft();evaluationInput=d;const x=Object.fromEntries(evalFields.map(k=>[k,['mode','dailyMode'].includes(k)?d[k]:d[k]===''?NaN:Number(d[k])]));const rules=adaptive();const e=P4ChallengeProbability.calculateCombined({...x,adaptive:rules.slice(0,2)});e.assumptionWinRate=x.wr/100;return e;}
function cards(root,items){const grid=element('div',undefined,'p4-prob-results');for(const [l,v,help] of items){const card=element('div'),label=element('label',l),val=element('strong',v);const tip=help||summaryHelp[l]||headerHelp[l]||'Model estimate: '+l+'. Expected values include retries where goal totals are shown; not actual results.';card.dataset.p4Help=tip;card.dataset.p4HelpCard='';card.tabIndex=0;card.setAttribute('aria-description',tip);card.append(label,val);grid.append(card)}root.append(grid);return grid}
function table(root,headers,rows){const wrap=element('div',undefined,'r7-table'),t=element('table'),head=element('thead'),hr=element('tr'),body=element('tbody');headers.forEach((h,i)=>{const th=explain(element('th',headerLabels[h]||h),columnHelp(h,headers,i));th.scope='col';hr.append(th)});head.append(hr);for(const row of rows){const tr=element('tr');row.forEach((v,i)=>tr.append(element(i===0?'th':'td',v)));body.append(tr)}t.append(head,body);wrap.append(t);root.append(wrap);return wrap}
function note(root,s){root.append(element('p',s,'muted'))}
function group(root,name,items){const box=element('div',undefined,'r7-group');box.append(element('h4',name));cards(box,items);root.append(box)}
function clear(message){focusMessage(message);current=null;invalidateOptimizer();compareOut.replaceChildren();for(const root of Object.values(containers)){root.replaceChildren();note(root,message)}for(const id of ['r1','r2','r3','r4','r5','tr1','tr2','tr3','tr4','tr5'])$('r7-input-'+id).textContent='—';if(active())status.textContent=message}
function schedule(){if(!active()||locked)return;clearTimeout(timer);clear('Inputs changed · recalculating…');timer=setTimeout(()=>{if(active())$('mp-run').click()},220)}
function modeChange(){
 clearTimeout(timer);invalidateOptimizer();compareOut.replaceChildren();const top=$('firm').value==='Topstep';mode.disabled=!top;mode.value=top&&read(pk('mode'),'legacy')==='integrated'?'integrated':'legacy';
 restoreRisk();riskRoot.hidden=mode.value!=='integrated';document.dispatchEvent(new CustomEvent('p4-adaptive-edited'));
 document.body.toggleAttribute('data-r7-active',mode.value==='integrated');syncFocusView();targetLabel.textContent=active()?'Target accounts · both payouts':legacyTarget;status.textContent=active()?'Two-payout model':'Single-payout model';
 for(const k of ['cycles','cap','qualWr','qualLoss','qualWin','qualDaily','qualTrades'])$('mp-'+k).disabled=active()||$('mp-linked').checked;
 host.toggleAttribute('data-r7-bigwin',active()&&stage.value==='3');
 if(active()){mp.open=true;schedule()}else{current=null;const old=$('mp-results');old.replaceChildren();$('mp-status').textContent='Calculate for this profile.';}
}
mode.addEventListener('change',()=>{if(!write(pk('mode'),mode.value)){status.textContent='Browser storage unavailable';return}modeChange()});
stage.addEventListener('change',()=>{host.toggleAttribute('data-r7-bigwin',active()&&stage.value==='3');if(active()&&stage.value==='3')mp.open=true;});
for(const id of ['person','firm'])$(id).addEventListener('change',modeChange);
document.addEventListener('p4-linked-clear',e=>{if(active()){clear(e.detail||'Calculate again.')}});
document.addEventListener('p4-phase-edited',schedule);
document.addEventListener('input',e=>{const id=e.target.id||'';if(!active())return;if(['target','c1','c3'].includes(id)||id.startsWith('mp-')||id.startsWith('pp-')||stage.value==='combined'&&evalFields.some(k=>id==='prob-'+k))schedule()});
document.addEventListener('change',e=>{if(active()&&e.target.id?.startsWith('adv-')&&current)render(current)});
$('mp-run').addEventListener('click',()=>clearTimeout(timer),true);
const range=(x)=>x?[fmt(x.min),fmt(x.average),fmt(x.max)]:['—','—','—'];
const vals=(s,k)=>s.goal?s.goal[k]:null;
const total=(m,k)=>m.goal?m.goal[k]:null;
const fee=(id)=>{const v=phaseValue(id);if(v==='')throw Error('Enter '+id+' fee.');return Number(v)};
function publish(r,e,batch){
 invalidateOptimizer();
 const goal=phaseValue('target');if(goal==='')throw Error('Enter target accounts.');
 const m=P4Integrated.project(e,r,{fee1:fee('c1'),fee3:fee('c3'),goal:Number(goal),wr:e.assumptionWinRate});
 const p=P4TopstepMultiPayout.portfolio(r,{p1:e.p1*100,p2:(e.p2??0)*100,tr1:e.p1Trades,tr2:e.p2Trades??0,fee1:m.fee1,fee3:m.fee3,batch,goal:m.target,evaluationDays:e.totalDays});
 const riskConfig=adaptive(),adaptiveOn=riskConfig.some(x=>x.mode!=='fixed');
 let fixed=null;
 if(adaptiveOn){
  const d=evaluationInput, x=Object.fromEntries(evalFields.map(k=>[k,['mode','dailyMode'].includes(k)?d[k]:d[k]===''?NaN:Number(d[k])]));
  const baseE=P4ChallengeProbability.calculateCombined(x),baseR=P4TopstepMultiPayout.calculate(Object.fromEntries(fundedFields.map(k=>[k,$('mp-'+k).value])),{phases:window.P4PayoutPhases.read()});
  fixed=P4Integrated.project(baseE,baseR,{fee1:m.fee1,fee3:m.fee3,goal:m.target,wr:x.wr/100});
 }
 current={m,r,e,p,fixed,batch:Number(batch),config:{evaluation:{...evaluationInput},funded:Object.fromEntries(fundedFields.map(k=>[k,$('mp-'+k).value])),phases:window.P4PayoutPhases.read(),adaptive:riskConfig,fee1:m.fee1,fee3:m.fee3,goal:m.target}};
 render(current);document.dispatchEvent(new CustomEvent('p4-linked-result',{detail:{r,p}}));status.textContent='Updated · exact evaluation + 20,000 funded samples';
}
compareRun.onclick=()=>{
 compareOut.replaceChildren();
 if(!active()||!current){note(compareOut,'Wait for the integrated calculation to finish.');return;}
 const c=current,d=c.config.evaluation,x=Object.fromEntries(evalFields.map(k=>[k,['mode','dailyMode'].includes(k)?d[k]:d[k]===''?NaN:Number(d[k])]));
 const variants=P4ChallengeProbability.compareEvaluationStrategies(x,c.config.adaptive.slice(0,2));
 const rows=variants.map(({name,result:e,error})=>{
  if(error)return [name,'—','—','—','—','—','—','—','—','—','—',error];
  const m=P4Integrated.project(e,c.r,{fee1:c.m.fee1,fee3:c.m.fee3,goal:c.m.target,wr:x.wr/100});
  return [name,pct(e.p1),pct(e.p2),pct(e.passed),pct(e.failed),pct(e.pending),fmt(e.totalTrades),fmt(e.totalDays),pct(m.q),money(m.goal?.cost),m.perAttempt.roi==null?'—':fmt(m.perAttempt.roi)+'%','Estimate'];
 });
 table(compareOut,['Strategy','P1','P2 / P1','Eval pass','Eval fail','Unfinished','Trades / eval','Days / eval','Both payouts','Goal fees','ROI','Status'],rows);
 note(compareOut,'Evaluation probabilities are exact for entered assumptions. Both-payout probability and ROI use the same sampled funded outcomes. Goal fees include retries; unavailable when no successful route exists. No guarantee of real trading results.');
};
function render(c){
 if(!active())return;const {m,r,e,p}=c,g=m.goal,a=m.perAttempt,rows=m.rows,cycles=m.cycle,D=containers;
 for(const root of Object.values(D))root.replaceChildren();
 renderFocus(c);
 rows.forEach((s,i)=>{$('r7-input-r'+(i+1)).textContent=pct(s.conditional);$('r7-input-tr'+(i+1)).textContent=fmt(s.tradesPerEntry)});
 const headline=[['Gross withdrawals',money(g?.gross)],['Your income (after split)',money(g?.income)],['Total costs',money(g?.cost)],['Net profit',money(g?.net)],['Net ROI',g?.roi==null?'—':fmt(g.roi)+'%'],['Total expected trades',fmt(g?.trades)]];
 D.dashboard.append(element('h4','Goal totals · all attempts'));cards(D.dashboard,headline);if(!g)note(D.dashboard,'No sampled route completes both payouts. Goal totals are unavailable; per-attempt probabilities remain valid estimates.');
 group(D.dashboard,'Payouts · all attempts',[['Payout 1 cash',money(cycles[0].income)],['Payout 2 cash',money(cycles[1].income)],['Both payouts / evaluation',pct(m.q)],['Payout 1 count',fmt(cycles[0].expectedCount)],['Payout 2 count',fmt(cycles[1].expectedCount)]]);
 const ca=r.completedAccount;const accountItems=[['One completed account · gross',money(ca?.gross)],['One completed account · cash',money(ca?.net)],['Payout 1 · same account cash',money(ca?.payouts[0]?.net)],['Payout 2 · same account cash',money(ca?.payouts[1]?.net)],['Balance remaining · same account',money(ca?.balance)]];
 const wdItems=(r.fundedProfit||[]).slice(1).map(x=>[short[x.phase-1]+' WD · avg trading P/L / entry',money(x.perEntry.tradingPnl)]);
 const oneAccount=root=>{group(root,'Per account completing both payouts',accountItems);note(root,'Same successful account cohort for both withdrawals; excludes other attempts and fees. Not a guaranteed payout.');};
 const wdProfit=root=>{group(root,'WD trading P/L · per phase entry',wdItems);note(root,'Includes losing, failed and unfinished phase paths; excludes withdrawals. See Financial performance for the full ledger.');};
 oneAccount(D.dashboard);wdProfit(D.dashboard);
 const outcome=element('div');D.dashboard.append(outcome);
 const filter=element('select');filter.id='r7-trade-filter';filter.setAttribute('aria-label','Show phases');for(const [i,l] of [['all','All phases'],...short.map((x,i)=>[String(i+1),x])]){const o=element('option',l);o.value=i;filter.append(o)}filter.value=read(pk('filter'),'all');if(!filter.value)filter.value='all';const control=element('div',undefined,'r7-trade-controls');control.append(element('span','Expected trade outcomes'),filter);outcome.append(control);const tradeBody=element('div');outcome.append(tradeBody);
 function tradeRender(){tradeBody.replaceChildren();const selected=rows.filter(s=>filter.value==='all'||String(s.phase)===filter.value);const sum=k=>g?selected.reduce((n,s)=>n+s.goal[k],0):null;cards(tradeBody,[['Total trades',fmt(sum('trades'))],['Winning trades',fmt(sum('wins'))],['Losing trades',fmt(sum('losses'))]]);table(tradeBody,['Phase','Win rate','Trades','Wins','Losses','Account-days'],selected.map(s=>[short[s.phase-1],pct(s.winRate),fmt(vals(s,'trades')),fmt(vals(s,'wins')),fmt(vals(s,'losses')),fmt(vals(s,'days'))]));}
 filter.onchange=()=>{write(pk('filter'),filter.value);tradeRender()};tradeRender();
 note(D.dashboard,'Expected values include failed and unfinished retries; account-days are sequential, not elapsed calendar days.');
 cards(D.details,[['Expected total cost',money(g?.cost)],['Cost / both-payout account',money(g?div(g.cost,m.target):null)]]);
 table(D.details,['Phase','Entries','Pass %','Reached','Not advanced','Tr./entry','Trades','Wins','Losses','Days','Cost'],[...rows.map(s=>[short[s.phase-1],fmt(vals(s,'entry')),pct(s.conditional),fmt(vals(s,'pass')),fmt(g?s.goal.entry-s.goal.pass:null),fmt(s.tradesPerEntry),fmt(vals(s,'trades')),fmt(vals(s,'wins')),fmt(vals(s,'losses')),fmt(vals(s,'days')),money(vals(s,'fee'))]),['Total','—','—','—','—','—',fmt(g?.trades),fmt(g?.wins),fmt(g?.losses),fmt(g?.days),money(g?.cost)]]);
 oneAccount(D.details);const payoutRows=cycles.map(s=>['Payout '+(s.phase-3),fmt(s.expectedCount),pct(s.chance),money(s.before),money(s.averageGross),money(s.averageNet),money(s.after),money(s.gross),money(s.income)]);
 table(D.details,['Payout','Count','Chance / eval.','Avg eligible balance','Avg withdrawal','Avg cash','Avg remaining','Total gross','Total cash'],payoutRows);
 note(D.details,'All-attempt totals include partial payouts from retries. The table averages each payout over its own eligible cohort; the same-account group above averages only accounts completing both payouts.');
 const copy=element('button','Copy summary');copy.onclick=()=>navigator.clipboard.writeText(['Two-payout model',...headline.map(x=>x.join(': ')),...payoutRows.map(x=>x.join(' | '))].join('\n')).catch(()=>{});D.details.append(copy);
 table(D.funnel,['Phase','Reach / evaluation','Advance / entry','Expected entries','Expected completions'],rows.map(s=>[title[s.phase-1],pct(s.entry),pct(s.conditional),fmt(vals(s,'entry')),fmt(vals(s,'pass'))]));cards(D.funnel,[['Eval → funded',pct(m.fund)],['Eval → Payout 1',pct(m.first)],['Eval → both payouts',pct(m.q)]]);
 const profitItems=[...headline,['Net margin',pct(div(a.net,a.income))],['Cash / fees',fmt(div(a.income,a.cost))+'×'],['Firm share',money(g?g.gross-g.income:null)],['Net / evaluation',money(a.net)],['Cash / payout',money(div(a.income,a.payouts))]];
 cards(D.finance,profitItems);
 // All-entry ledger uses identical phase cohorts for every balance column.
 const fp=r.fundedProfit;
 if(fp){
  const summary=element('section');summary.id='r10-funded-profit';summary.append(element('h4','Funded Profit Summary · P3–P5'));
  note(summary,'Average per account entering each phase, including failures and unfinished paths. Winning profit minus losing loss equals trading P/L. Fees and withdrawals are separate.');
  table(summary,['Phase','Input WR','Break-even WR','Win profit','Loss amount','Trading P/L','Expected P/L'],fp.map(x=>[short[x.phase-1],pct(x.winRate),pct(x.breakEven),money(x.perEntry.winningProfit),x.perEntry.losingLoss===null?'—':money(-x.perEntry.losingLoss),money(x.perEntry.tradingPnl),money(x.expectedPhasePnl)]));
  note(summary,fp[0].adaptive?'Expected P/L uses actual path-weighted planned stakes for adaptive P3; otherwise assumed expectancy per trade × average trades per phase entry. Sampled P/L can differ from theoretical expectation.':'Expected P/L = assumed expectancy per trade × average trades per phase entry. Sampled trading P/L can differ from the theoretical expectation.');
  table(summary,['Phase','Opening balance','Trading P/L','Gross withdrawal','Cash received','Closing balance'],fp.map(x=>[short[x.phase-1],money(x.perEntry.opening),money(x.perEntry.tradingPnl),money(x.perEntry.gross),money(x.perEntry.cash),money(x.perEntry.closing)]));
  note(summary,'Closing = opening + trading P/L − gross withdrawal. Withdrawal and cash include zero for paths without a payout. Failed-account closing balances are arithmetic only, not withdrawable. Each phase has a different entry cohort; do not sum or compare these averages as if they were one account. Payout-only averages remain in Calculation details.');
  D.finance.append(summary);
 }
 cards(D.account,[['Expected evaluations',fmt(g?.attempts)],['Funded entries',fmt(g?.funded)],['Payout 1 count',fmt(cycles[0].expectedCount)],['Payout 2 count',fmt(cycles[1].expectedCount)],['Eval → funded',pct(m.fund)],['Eval → both',pct(m.q)]]);
 table(D.account,['Phase','Entries','Completions','Not advanced'],rows.map(s=>[short[s.phase-1],fmt(vals(s,'entry')),fmt(vals(s,'pass')),fmt(g?s.goal.entry-s.goal.pass:null)]));
 cards(D.efficiency,[['Total fees',money(g?.cost)],['Evaluation fees',money(vals(rows[0],'fee'))],['Activation fees',money(vals(rows[2],'fee'))],['Cost / funded',money(div(a.cost,m.fund))],['Cost / payout',money(div(a.cost,a.payouts))],['Cost / trade',money(div(a.cost,a.trades))]]);
 const breakItems=[['Break-even cash / evaluation',money(a.cost)],['Break-even total gross / payout',money(a.income>0&&a.gross>0&&a.payouts>0?a.cost/(a.income/a.gross)/a.payouts:null)],['Maximum evaluation fee',money(a.income-m.fund*m.fee3)],['Maximum activation fee',money(div(a.income-m.fee1,m.fund))],['Break-even effective split',pct(div(a.cost,a.gross))],['Cash buffer / evaluation',money(a.net)]];
 cards(D.breakEven,breakItems);cards(D.threshold,breakItems);note(D.threshold,'Negative maximum fee or effective split above 100% indicates infeasibility under these estimates; no claim about required trade win rates.');
 cards(D.productivity,[['Total trades',fmt(g?.trades)],['Winning trades',fmt(g?.wins)],['Losing trades',fmt(g?.losses)],['Trades / payout',fmt(div(a.trades,a.payouts))],['Net / trade',money(div(a.net,a.trades))]]);
 table(D.productivity,['Phase','Expected trades','Wins','Losses','Win rate'],rows.map(s=>[short[s.phase-1],fmt(vals(s,'trades')),fmt(vals(s,'wins')),fmt(vals(s,'losses')),pct(s.winRate)]));
 const n=advanced.attempts,b=advanced.budget,cap=a.cost>0?Math.floor(b/a.cost):null,need=advanced.goal>0&&a.net>0?Math.ceil(advanced.goal/a.net):advanced.goal===0?0:null;
 cards(D.risk,[['At least one Payout 1',pct(P4Integrated.atLeast(m.first,n))],['At least one full goal',pct(P4Integrated.atLeast(m.q,n))],['No complete account',pct(1-P4Integrated.atLeast(m.q,n))],['Expected complete accounts',fmt(n*m.q)],['Expected payout count',fmt(n*a.payouts)],['Failed / evaluation',pct(m.failed)],['Unfinished / evaluation',pct(m.unfinished)],...([.5,.9,.95].map(x=>['Attempts for '+Math.round(x*100)+'% complete chance',fmt(P4Integrated.attempts(m.q,x))]))]);
 cards(D.budget,[['Budget attempts (expected fees)',fmt(cap)],['Budget payout count',fmt(cap===null?null:cap*a.payouts)],['Budget net',money(cap===null?null:cap*a.net)],['Income goal attempts',fmt(need)],['Expected goal fees',money(need===null?null:need*a.cost)],['Expected goal payouts',fmt(need===null?null:need*a.payouts)]]);note(D.budget,'Budget is based on expected fees, not a guaranteed spending maximum.');
 const timeRows=rows.map(s=>[short[s.phase-1],...range(s.successTrades),...range(s.successDays)]);
 table(D.time,['Successful phase','Trades min','Avg','Max','Days min','Avg','Max'],timeRows);
 table(D.time,['Full goal (incl. retries)','Trades low','Avg','Max','Days low','Avg','Max'],[['Both payouts',fmt(m.lowTrades),fmt(g?.trades),m.maxLabel,fmt(m.lowDays),fmt(g?.days),m.maxLabel]]);
 cards(D.time,[['Sequential account-days',fmt(g?.days)],['Aggregate trades/day time proxy',fmt(g?g.trades/advanced.daily:null)],['Budget sequential days',fmt(cap===null?null:cap*a.days)],['Income goal sequential days',fmt(need===null?null:need*a.days)]]);note(D.time,'Phase ranges are conditional on reaching each milestone; funded extrema are sampled, not guaranteed. Full goal average includes retries; elapsed days depend on concurrency.');
 cards(D.comparison,[['Net / evaluation',money(a.net)],['Fees / evaluation',money(a.cost)],['Cash / evaluation',money(a.income)],['ROI benchmark',a.roi==null?'—':fmt(a.roi)+'%'],['Payout 1 chance',pct(m.first)],['Both payouts chance',pct(m.q)],['Trades / attempt',fmt(a.trades)]]);
 const fees=[.5,1,1.5,2],feeNet=(f,h)=>a.income-f-m.fund*h;
 table(D.matrix,['Eval fee / Activation',...fees.map(x=>money(m.fee3*x))],fees.map(x=>[money(m.fee1*x),...fees.map(y=>money(feeNet(m.fee1*x,m.fee3*y)))]));note(D.matrix,'Net per evaluation for alternative fees; identical trade and payout assumptions.');
 strategyPanels(c);
 if(c.fixed){
  const comparison=(root)=>{const f=c.fixed;for(const [label,x] of [['Adaptive risk',m],['Fixed-risk baseline',f]])group(root,label,[['P1 pass',pct(x.rows[0].conditional)],['P2 pass / P1',pct(x.rows[1].conditional)],['P3 pass / funded',pct(x.rows[2].conditional)],['Both payouts',pct(x.q)],['Failed / eval.',pct(x.failed)],['Goal trades',fmt(x.goal?.trades)],['Goal account-days',fmt(x.goal?.days)],['Goal costs',money(x.goal?.cost)],['Goal net profit',money(x.goal?.net)],['Net ROI',x.perAttempt.roi===null?'—':fmt(x.perAttempt.roi)+'%']]);note(root,'Same base strategy, fees, payout rules and funded seed. Exact evaluation paths; sampled funded outcomes; estimates, not guarantees.');};
  comparison(D.scenarios);
  const stakeCards=root=>{
   for(const [i,v] of (e.phaseRisk||[]).entries())group(root,'P'+(i+1)+' · Average stake',[['Avg stop / trade',money(v.averageLoss)],['Avg target / trade',money(v.averageWin)],['Expected P/L / eval.',money(v.expectedPnl)]]);
   const f=r.fundedProfit?.[0];if(f?.adaptive)group(root,'P3 · Average stake',[['Avg stop / trade',money(f.averageRisk)],['Avg target / trade',money(f.averageReward)],['Expected P/L / entry',money(f.expectedPhasePnl)]]);
  };
  stakeCards(D.scenarios);
  c.drawRiskComparison=root=>{comparison(root);stakeCards(root)};
 }
 const metrics=[...headline,...accountItems,...wdItems,...profitItems.slice(6),...breakItems,...rows.flatMap(s=>[[short[s.phase-1]+' win rate',pct(s.winRate)],[short[s.phase-1]+' trades',fmt(vals(s,'trades'))],[short[s.phase-1]+' wins',fmt(vals(s,'wins'))],[short[s.phase-1]+' losses',fmt(vals(s,'losses'))],[short[s.phase-1]+' account-days',fmt(vals(s,'days'))],[short[s.phase-1]+' pass',pct(s.conditional)]]),...cycles.flatMap(s=>[['Payout '+(s.phase-3)+' cash',money(s.income)],['Payout '+(s.phase-3)+' remaining balance',money(s.after)]])];
 for(const [k,root] of Object.entries(D)){if(k==='custom')continue;for(const cell of root.querySelectorAll('.p4-prob-results>div')){const l=cell.querySelector('label'),v=cell.querySelector('strong');if(l&&v)metrics.push([l.textContent,v.textContent]);}}
 for(const s of rows){for(const [unit,stat] of [['trades',s.successTrades],['days',s.successDays]])for(const [label,k] of [['min','min'],['avg','average'],['max','max']])metrics.push([short[s.phase-1]+' '+unit+' '+label,fmt(stat?.[k])]);}
 for(const x of cycles){const label='Payout '+(x.phase-3);metrics.push([label+' eligible balance',money(x.before)],[label+' avg withdrawal',money(x.averageGross)],[label+' avg cash',money(x.averageNet)],[label+' chance',pct(x.chance)]);}
 if(r.fundedProfit)for(const x of r.fundedProfit){const label=short[x.phase-1]+' · avg / entry ';for(const [k,l] of [['winningProfit','winning profit'],['losingLoss','losing loss'],['tradingPnl','trading P/L'],['opening','opening balance'],['gross','gross withdrawal'],['cash','cash received'],['closing','closing balance']])metrics.push([label+l,money(k==='losingLoss'&&x.perEntry[k]!==null?-x.perEntry[k]:x.perEntry[k])]);metrics.push([short[x.phase-1]+' break-even WR',pct(x.breakEven)],[short[x.phase-1]+' expectancy / trade',money(x.expectancy)],[label+' expected P/L',money(x.expectedPhasePnl)]);}
 for(const i of [0,1])for(const [l,v,help] of window.P4PayoutPhases.metrics(r,i))metrics.push(['P'+(i+4)+' '+l,v,help]);
 custom(D.custom,metrics);
 const planner=$('mp-results');planner.replaceChildren();group(planner,'Integrated goal · all attempts',headline);oneAccount(planner);wdProfit(planner);if(c.drawRiskComparison){const comp=element('details');comp.append(element('summary','Adaptive vs fixed risk'));c.drawRiskComparison(comp);planner.append(comp);}group(planner,'Probability / evaluation',[['P1 pass',pct(rows[0].conditional)],['P2 after P1',pct(rows[1].conditional)],['P3 after funding',pct(rows[2].conditional)],['P4 after Big Win',pct(rows[3].conditional)],['P5 after Payout 1',pct(rows[4].conditional)],['Both payouts',pct(m.q)],['Failed',pct(m.failed)],['Unfinished',pct(m.unfinished)]]);table(planner,['Phase','Completion / entry','Trades / entry','Days / entry'],rows.map(s=>[short[s.phase-1],pct(s.conditional),fmt(s.tradesPerEntry),fmt(s.daysPerEntry)]));table(planner,['Payout','Chance / eval.','Avg gross','Avg cash','Avg balance left'],cycles.map(s=>['Payout '+(s.phase-3),pct(s.chance),money(s.averageGross),money(s.averageNet),money(s.after)]));table(planner,['Successful phase','Trades min','Avg','Max','Days min','Avg','Max'],timeRows);table(planner,['Full goal (incl. retries)','Trades low','Avg','Max','Days low','Avg','Max'],[['Both payouts',fmt(m.lowTrades),fmt(g?.trades),m.maxLabel,fmt(m.lowDays),fmt(g?.days),m.maxLabel]]);group(planner,'Already-funded batch',[['At least one Payout 1',pct(p.batch.first)],['At least one full cycle goal',pct(p.batch.all)],['Expected payouts',fmt(p.batch.expectedPayouts)],['Cash after split',money(p.batch.net)],['Expected trades',fmt(p.batch.trades)],['Sequential account-days',fmt(p.batch.days)]]);for(const i of [0,1])group(planner,'P'+(i+4)+' · WD / payout odds',window.P4PayoutPhases.metrics(r,i));note(planner,'Baseline WD odds ignore account failure and payout eligibility. Actual payout odds include both phase and total funded limits; all ROI panels use the same adjusted model. P1/P2 exact paths; P3–P5 seeded sampled paths.');
}
function strategyPanels(c){const {m}=c,D=containers,stored=read(pk('strategies'),[]),list=Array.isArray(stored)?stored:[];const input=element('input');input.placeholder='Strategy name';input.setAttribute('aria-label','Integrated strategy name');const b=element('button','Save comparison');b.onclick=()=>{const name=input.value.trim();if(!name||!current)return;const x={name:name.slice(0,80),net:m.perAttempt.net,roi:m.perAttempt.roi,q:m.q,first:m.first,trades:m.perAttempt.trades,cost:m.perAttempt.cost,income:m.perAttempt.income,configuration:c.config};if(write(pk('strategies'),[...list,x].slice(-50)))render(current)};const row=element('div',undefined,'r7-trade-controls');row.append(input,b);D.strategies.append(row);
 const valid=list.filter(x=>x&&typeof x.name==='string'&&Number.isFinite(x.net)&&Number.isFinite(x.q));table(D.strategies,['Saved strategy','Net / eval.','ROI','Both payouts'],valid.map(x=>[x.name,money(x.net),x.roi==null?'—':fmt(x.roi)+'%',pct(x.q)]));note(D.strategies,'Saved integrated snapshots are separate from legacy strategies. They retain full assumptions for comparison; legacy strategy loading remains available in single-payout mode.');
 if(valid.length){const select=element('select');select.setAttribute('aria-label','Delete integrated snapshot');valid.forEach((x,i)=>{const o=element('option',x.name);o.value=String(i);select.append(o)});const del=element('button','Delete snapshot');del.onclick=()=>{const target=valid[Number(select.value)];if(target&&write(pk('strategies'),list.filter(x=>x!==target)))render(current)};const bar=element('div',undefined,'r7-trade-controls');bar.append(select,del);D.strategies.append(bar);}
 const a=m.perAttempt,all=[{name:'Current',net:a.net,roi:a.roi,q:m.q,first:m.first,trades:a.trades,cost:a.cost,income:a.income},...valid];const comparison=all.map(x=>[x.name,money(x.cost),money(x.income),money(x.net),x.roi==null?'—':fmt(x.roi)+'%',pct(x.first),pct(x.q),fmt(x.trades)]);
 table(D.scenarios,['Scenario','Fees / eval.','Cash / eval.','Net / eval.','ROI','Payout 1','Both','Trades / eval.'],comparison);note(D.scenarios,'Save integrated assumptions to compare strategy changes on a consistent per-evaluation basis.');
 table(D.ranking,['Strategy','Net / evaluation','ROI','Both payouts'],all.slice().sort((a,b)=>b.net-a.net).map(x=>[x.name,money(x.net),x.roi==null?'—':fmt(x.roi)+'%',pct(x.q)]));note(D.ranking,'Only integrated snapshots for the current person and firm are compared; other firm models are not mixed.');
}
function custom(root,items){const unique=[...new Map(items.map(x=>[x[0],x])).values()];let selected=read(pk('custom'),unique.slice(0,6).map(x=>x[0]));if(!Array.isArray(selected))selected=[];const details=element('details'),summary=element('summary','Choose metrics · '+selected.length+' selected');details.append(summary);const options=element('div',undefined,'r7-custom'),out=element('div');details.append(options);const cols=element('select');cols.setAttribute('aria-label','Metrics per row');for(const n of ['Auto','2','3','4','5','6']){const o=element('option',n);o.value=n;cols.append(o)}cols.value=read(pk('columns'),'Auto');if(!cols.value)cols.value='Auto';const bar=element('div',undefined,'r7-trade-controls');bar.append(element('span','Metrics per row'),cols);root.append(bar,details,out);cols.onchange=()=>{write(pk('columns'),cols.value);draw()};
 const draw=()=>{out.replaceChildren();const grid=cards(out,unique.filter(x=>selected.includes(x[0])));grid.classList.add('r7-custom-grid');if(cols.value!=='Auto')grid.style.setProperty('--r7-cols',cols.value);summary.textContent='Choose metrics · '+selected.length+' selected'};
 for(const x of unique){const label=element('label'),check=element('input');check.type='checkbox';check.checked=selected.includes(x[0]);check.onchange=()=>{selected=check.checked?[...new Set([...selected,x[0]])]:selected.filter(k=>k!==x[0]);write(pk('custom'),selected);draw()};label.append(check,document.createTextNode(x[0]));options.append(label)}draw();
}
window.P4R7={active,evaluate,publish,adaptive};
modeChange();
})();
