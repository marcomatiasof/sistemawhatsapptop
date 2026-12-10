import test from 'node:test';import assert from 'node:assert/strict';
import {Store} from '../src/store.mjs';import {Engine} from '../src/engine.mjs';import {remember} from '../src/crm.mjs';
import {campaignMetrics,autoPause} from '../src/campaigns.mjs';

const H=3600000,J='5519900000000@s.whatsapp.net',K='5519900000001@s.whatsapp.net';
function base(){const s=new Store(':memory:');s.setSetting('send_window','00-24');const calls=[];
  const e=new Engine(s,async({knowledge})=>{calls.push(knowledge.followup);return {reply:'Oi de novo!',handoff:false,reason:'',interest:'indefinido'};},{connected:true,send:async()=>({})},()=>({ready:true,text:'base'}));
  e.account='a';e.mode='auto';e.scheduleSend=()=>{};return {s,e,calls};}
const age=(s,ms)=>{s.db.prepare('UPDATE messages SET created=created-?').run(ms);s.db.prepare('UPDATE drafts SET created=created-?').run(ms);};

test('acompanhamento para no 4º toque e o 4º é a despedida',async()=>{
  const {s,e,calls}=base();s.setSetting('followup_max','4');s.ingest({account:'a',jid:J,mid:'in1',text:'Pode sim'});s.patchContact('a',J,{allowed:true});
  remember(s,'a',J,s.history('a',J),{reply:'Em qual cidade?',handoff:false,interest:'interessado',summary:'x'});s.recordOutgoing('a',J,'o1','Em qual cidade?');
  for(let i=1;i<=4;i++){age(s,400*H);assert.ok(await e.followupTick(),'toque '+i);s.db.prepare("UPDATE drafts SET status='sent'").run();s.recordOutgoing('a',J,'f'+i,'oi '+i);}
  assert.equal(calls.at(-1).last,true);assert.equal(calls.at(-2).last,false);
  age(s,2000*H);assert.equal(await e.followupTick(),null,'não existe 5º toque');s.close();
});

test('toque único: só para quem nunca respondeu, depois de 48h, uma vez',async()=>{
  const {s,e}=base();
  s.db.prepare("INSERT INTO campaigns(id,account,title,created,state,excluded) VALUES('c','a','t',0,'running','[]')").run();
  for(const j of [J,K]){s.upsertContact('a',j,'x');s.patchContact('a',j,{consent:true});const d=s.createDraft('a',j,'campaign','oi',{});s.db.prepare("UPDATE drafts SET status='sent',campaign_id='c' WHERE id=?").run(d.id);s.recordOutgoing('a',j,'m'+j,'oi');}
  s.ingest({account:'a',jid:K,mid:'r1',text:'quem é?'});
  assert.equal(await e.nudgeTick(),null,'antes de 48h nada');
  age(s,49*H);const id=await e.nudgeTick();assert.ok(id);const d=s.draft(id);
  assert.equal(d.jid,J);assert.equal(d.reason,'[Toque único]');assert.match(d.text,/responda SAIR/);
  s.db.prepare("UPDATE drafts SET status='sent' WHERE id=?").run(id);age(s,100*H);
  assert.equal(await e.nudgeTick(),null,'não repete e não toca quem respondeu');s.close();
});

test('métricas por versão e pausa automática por SAIR',()=>{
  const {s}=base();s.db.prepare("INSERT INTO campaigns(id,account,title,created,state,excluded) VALUES('c','a','t',0,'running','[]')").run();
  for(let i=0;i<20;i++){const j='55199000001'+String(i).padStart(2,'0')+'@s.whatsapp.net';s.upsertContact('a',j,'x');const d=s.createDraft('a',j,'campaign','oi',{});
    s.db.prepare("UPDATE drafts SET status='sent',campaign_id='c',reason=?,created=created-1000 WHERE id=?").run(i%2?'[Versão A]':'[Versão B]',d.id);
    if(i<4)s.ingest({account:'a',jid:j,mid:'r'+i,text:'oi'});if(i<2)s.patchContact('a',j,{optout:true});}
  const rows=s.db.prepare("SELECT * FROM drafts WHERE campaign_id='c'").all();const m=campaignMetrics(s,'a',rows);
  assert.equal(m.total.sent,20);assert.equal(m.total.replied,4);assert.equal(m.versions.A.sent,10);assert.equal(m.total.optout,2);
  assert.equal(autoPause(s,'a','c'),true,'10% de SAIR pausa');assert.equal(s.db.prepare("SELECT state FROM campaigns WHERE id='c'").get().state,'paused');s.close();
});



import {isAutoReply,autoReplyResult,AUTO_PITCH} from '../src/autoreply.mjs';
test('mensagem automática de empresa: 1ª vez reapresenta, depois só aguarda; pessoa real vai para a IA',()=>{
  for(const t of ['Loja Alfa agradece seu contato. Como podemos ajudar?','Agradecemos sua mensagem. Não estamos disponíveis no momento.','Olá seja muito bem vindo! Vc já gravou o meu nome e número no seus contatos ?','Empresa Beta agradecemos o seu contato, em breve retornaremos.','Mensagem automática: fora do horário de atendimento.'])assert.ok(isAutoReply(t),t);
  for(const t of ['Pode sim','quais valores ?','não tenho segurança de clicar em links','Empresa fechou','Olá Ana, obrigado pelo contato, mas não temos interesse'])assert.ok(!isAutoReply(t),t);
  const h=[{direction:'outgoing',text:'campanha'},{direction:'incoming',text:'Loja Gama agradece seu contato. Como podemos ajudar?'}];
  assert.equal(autoReplyResult(h).reply,AUTO_PITCH);
  h.push({direction:'outgoing',text:AUTO_PITCH},{direction:'incoming',text:'Agradecemos sua mensagem. Horário de atendimento das 9 às 17h'});
  assert.equal(autoReplyResult(h).reply,'Combinado, fico no aguardo.');
  h.push({direction:'incoming',text:'Oi, sou a Ana, pode falar'});assert.equal(autoReplyResult(h),null);
});

import {windowWait,sendInterval} from '../src/engine.mjs';
test('janela de envio respeita o horário, limite diário e intervalo variável',()=>{
  const s=new Store(':memory:');const h=new Date().getHours();
  s.setSetting('send_window',String((h+2)%24).padStart(2,'0')+'-'+String((h+3)%24).padStart(2,'0'));
  assert.equal(windowWait(s,{source:'campaign'}),60000,'fora da janela espera');
  s.setSetting('send_window','00-24');assert.equal(windowWait(s,{source:'campaign'}),0);
  s.setSetting('campaign_daily_max','1');const d=s.createDraft('a','x@s.whatsapp.net','campaign','oi',{});s.log('sent',{id:d.id});
  assert.equal(windowWait(s,{source:'campaign'}),60000,'limite diário atingido');assert.equal(windowWait(s,{source:'reply'}),0,'resposta não tem limite');
  const a=sendInterval({source:'campaign',interval_s:60,id:'abc'}),b=sendInterval({source:'campaign',interval_s:60,id:'xyz'});
  assert.ok(a>=42000&&a<=78000&&b>=42000&&b<=78000&&a!==b);s.close();
});

