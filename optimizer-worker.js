// Guards, forwards, centers. Same rules as scripts/round_lab.py.
const NEED=[4,4,2],FORMATIONS=[[2,2,1],[1,2,2],[2,1,2],[1,3,1],[3,1,1]],CLUB_LIMIT=6;
const WEIGHTS={captain:2,starter:1,sixth:1,bench:.5};

// The best role assignment always gives larger weights to larger forecasts.
// Taking players from the highest forecast down therefore fixes every role:
// the first player is captain, the first ones at a position start up to the
// formation, the next player overall is sixth and everyone else is bench.
function roleAt(counts,formation,position){
  if(counts[position]<formation[position])return counts.every(n=>n===0)?'captain':'starter';
  return counts.every((n,i)=>n<=formation[i])?'sixth':'bench';
}

// A player who is matched by enough cheaper and better options at the position
// can always be swapped out. Only valid while no club limit is being enforced.
function prune(pool){
  return pool.filter((p,i)=>pool.filter((q,j)=>j<i&&q.position===p.position&&q.cost<=p.cost).length<NEED[p.position]);
}

function solveFormation(pool,B,formation,tracked,limits){
  const width=B+1,clubs=tracked.map(club=>limits(club)+1),clubStates=clubs.reduce((a,b)=>a*b,1);
  const states=75*clubStates,size=states*width;
  if(size>12000000)throw Error('Roster search is too large');
  const scores=new Float64Array(size);scores.fill(-Infinity);scores[0]=0;
  const index=(g,f,c,k)=>(((g*5+f)*3+c)*clubStates+k)*width;
  const steps=tracked.map((_,i)=>clubs.slice(0,i).reduce((a,b)=>a*b,1)),choices=[];
  for(const p of pool){
    const bits=new Uint8Array(Math.ceil(size/8));choices.push(bits);
    const dg=p.position===0?1:0,df=p.position===1?1:0,dc=p.position===2?1:0;
    const t=tracked.indexOf(p.club),step=t<0?0:steps[t];
    for(let g=4;g>=dg;g--)for(let f=4;f>=df;f--)for(let c=2;c>=dc;c--){
      const gain=p.score*WEIGHTS[roleAt([g-dg,f-df,c-dc],formation,p.position)];
      for(let k=clubStates-1;k>=step;k--){
        if(t>=0&&Math.floor(k/step)%clubs[t]===0)continue;
        const dest=index(g,f,c,k),src=index(g-dg,f-df,c-dc,k-step);
        for(let b=B;b>=p.cost;b--){
          const previous=scores[src+b-p.cost];if(previous===-Infinity)continue;
          const score=previous+gain,at=dest+b;
          if(score>scores[at]+1e-9){scores[at]=score;bits[at>>3]|=1<<(at&7);}
        }
      }
    }
  }
  let best=-Infinity,cost=0,club=0;
  for(let b=0;b<=B;b++)for(let k=0;k<clubStates;k++){
    const value=scores[index(4,4,2,k)+b];if(value>best+1e-9){best=value;cost=b;club=k;}
  }
  if(best===-Infinity)return null;
  const counts=[4,4,2],roster=[];let b=cost,k=club;
  for(let i=pool.length-1;i>=0;i--){
    const at=index(...counts,k)+b;if(!(choices[i][at>>3]&(1<<(at&7))))continue;
    const p=pool[i],t=tracked.indexOf(p.club);
    counts[p.position]--;b-=p.cost;if(t>=0)k-=steps[t];
    roster.push({id:p.id,role:roleAt(counts,formation,p.position),club:p.club});
  }
  if(counts.some(n=>n)||b||k||roster.length!==10)throw Error('Invalid reconstruction');
  return {roster:roster.reverse(),cost,score:best,formation};
}

// coachClub: the coach counts towards the club limit.
function solveRoster(players,budget,progress=()=>{},coachClub=null){
  const groups=NEED.map((_,pos)=>players.filter(p=>p.position===pos));
  if(groups.some((g,i)=>g.length<NEED[i]))return {error:'positions',counts:groups.map(g=>g.length)};
  const extreme=order=>groups.reduce((sum,g,i)=>sum+g.map(p=>p.cost).sort(order).slice(0,NEED[i]).reduce((a,b)=>a+b,0),0);
  const cheapest=extreme((a,b)=>a-b);
  if(cheapest>budget)return {error:'budget',minimum:cheapest/10};
  const B=Math.min(budget,extreme((a,b)=>b-a));
  const pool=[...players].sort((a,b)=>b.score-a.score||a.cost-b.cost),small=prune(pool);
  const limits=club=>CLUB_LIMIT-(club===coachClub?1:0);
  const relaxed=FORMATIONS.map((formation,i)=>{
    const found=solveFormation(small,B,formation,[],limits);
    progress(Math.round((i+1)/FORMATIONS.length*100));return found;
  }).filter(Boolean).sort((a,b)=>b.score-a.score);
  let best=null;
  for(let found of relaxed){
    // Without club limits this formation already cannot beat the best roster.
    if(best&&found.score<=best.score+1e-9)break;
    const tracked=[];
    while(found){
      const over=[...new Set(found.roster.map(p=>p.club))]
        .filter(club=>club!=null&&found.roster.filter(p=>p.club===club).length>limits(club));
      if(!over.length)break;
      tracked.push(...over);found=solveFormation(pool,B,found.formation,tracked,limits);
    }
    if(found&&(!best||found.score>best.score+1e-9))best=found;
  }
  if(!best)return {error:'none'};
  return {roster:best.roster.map(({id,role})=>({id,role})),formation:best.formation,cost:best.cost/10,score:best.score};
}
if(typeof self!=='undefined')self.onmessage=e=>{
  try{self.postMessage({type:'result',result:solveRoster(e.data.pool,e.data.budget,value=>self.postMessage({type:'progress',value}),e.data.coachClub)});}
  catch(e){self.postMessage({type:'error',message:String(e.message)});}
};
if(typeof module!=='undefined')module.exports={solveRoster,FORMATIONS,WEIGHTS,CLUB_LIMIT};
