// node --test tournament.test.js
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync(__dirname+'/index.html','utf8').split('<script>')[1].split('/* ---------- события')[0];
function app(){
  const context={window:{},document:{addEventListener(){}}};
  return vm.runInNewContext(source+`
    renderAll=closeSheet=toast=hap=()=>{};
    ({S,A,standings,payouts,minTransfers,entries,addonOpen})
  `,context);
}
function example(){
  const game=app(),{S}=game;
  S.cfg.buyin=2000;
  S.players=[1,1,1,2,1,3,2,4,4].map((entries,i)=>({
    id:String(i),entries,out:i>0,outAt:10-i,
    addon:[1,4,6,7,8].includes(i)?{price:4000,chips:20000}:null
  }));
  S.rent={total:9000,payer:'7'};
  return game;
}
function verify(game,rows){
  const plan=game.minTransfers(rows);
  for(const {p,net} of rows){
    const received=plan.reduce((sum,t)=>sum+(t.to===p?t.sum:0)-(t.from===p?t.sum:0),0);
    assert.equal(received,net);
  }
  for(const t of plan)assert.ok(Number.isInteger(t.sum)&&t.sum>0);
  return plan.length;
}
test('Девять участников, аренда и пять аддонов',()=>{
  const game=example(),rows=game.standings();
  assert.equal(game.payouts().bank,58000);
  assert.deepEqual(Array.from(rows,r=>r.net),[26000,10400,8600,-5000,-7000,-7000,-9000,-4000,-13000]);
  assert.equal(verify(game,rows),7);
});
test('Без аренды и с неделимой суммой',()=>{
  const game=example();
  delete game.S.rent;
  const rows=game.standings();
  assert.ok(rows.every(r=>r.rental===0));
  verify(game,rows);
  game.S.rent={total:9001,payer:'0'};
  const adjusted=game.standings();
  assert.equal(adjusted[0].rental,8000);
  verify(game,adjusted);
});
test('Аддон доступен только на выбранном уровне, один раз, без увеличения числа входов',()=>{
  const {S,A,payouts,entries,addonOpen}=example();
  S.cfg.addonLevel=6;
  S.players[3].out=false;
  const first={dataset:{id:'0'}},second={dataset:{id:'1'}};
  A.addon(first);
  assert.equal(S.players[0].addon,null);
  S.t.idx=5;
  assert.ok(addonOpen());
  S.players[1].addon=null;
  A.addon(second);
  assert.equal(S.players[1].addon,null);
  const bank=payouts().bank;
  A.addon(first);
  S.cfg.addonPrice=500;
  A.addon(first);
  assert.equal(payouts().bank,bank+4000);
  assert.equal(entries(),19);
  assert.equal(S.players[0].addon.chips,20000);
  S.t.idx=6;
  assert.ok(!addonOpen());
  A.unaddon(first);
  assert.equal(payouts().bank,bank);
});
test('Только два игрока при десяти входах получают весь банк',()=>{
  const game=example();
  game.S.players=game.S.players.slice(0,2);
  game.S.players.forEach(p=>p.entries=5);
  delete game.S.rent;
  verify(game,game.standings());
});
test('Минимум переводов при разбиении на независимые группы и нулевом балансе',()=>{
  const game=app();
  const rows=[-8,-7,-6,-5,13,8,5,0].map(net=>({p:{},net}));
  assert.equal(verify(game,rows),4);
  assert.equal(verify(game,[{p:{},net:0}]),0);
});
