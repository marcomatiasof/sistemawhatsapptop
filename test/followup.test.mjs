import test from 'node:test';import assert from 'node:assert/strict';
import {Store} from '../src/store.mjs';import {Engine} from '../src/engine.mjs';import {remember} from '../src/crm.mjs';

const H=3600000,M=60000,J='5519900000000@s.whatsapp.net';
function setup(){
  const s=new Store(':memory:');s.setSetting('send_window','00-24');
  const calls=[];const agent=async({knowledge})=>{calls.push(knowledge.followup);return {reply:'Oi de novo! Ficou alguma dúvida?',handoff:false,reason:'',interest:'indefinido'};};
  const e=new Engine(s,agent,{connected:true,send:async()=>({})},()=>({ready:true,text:'base'}));e.account='a';e.mode='auto';e.scheduleSend=()=>{};
  s.ingest({account:'a',jid:J,mid:'in1',text:'Pode sim'});s.patchContact('a',J,{allowed:true});
  remember(s,'a',J,s.history('a',J),{reply:'Em qual cidade?',handoff:false,interest:'interessado',summary:'quer saber'});
  s.recordOutgoing('a',J,'out1','Em qual cidade?');
  const age=ms=>{s.db.prepare('UPDATE messages SET created=created-? WHERE account=?').run(ms,'a');s.db.prepare('UPDATE profiles SET followup_at=followup_at-? WHERE account=? AND followup_at>0').run(ms,'a');};
  return {s,e,calls,age};
}

test('acompanhamento sai depois de 20 min e depois espera 2 h',async()=>{
  const {s,e,calls,age}=setup();
  assert.equal(await e.followupTick(),null,'antes de 20 min não envia');
  age(21*M);const d1=await e.followupTick();assert.ok(d1);assert.equal(calls.at(-1).attempt,1);
  s.db.prepare("UPDATE drafts SET status='sent'").run();s.recordOutgoing('a',J,'f1','Oi de novo!');
  age(60*M);assert.equal(await e.followupTick(),null,'2ª tentativa espera 2 h');
  age(65*M);assert.ok(await e.followupTick());assert.equal(calls.at(-1).attempt,2);
  assert.equal(s.db.prepare('SELECT followups FROM profiles').get().followups,2);
  s.close();
});

test('resposta do cliente zera a contagem e sem interesse sai do acompanhamento e das campanhas',async()=>{
  const {s,e,calls,age}=setup();
  age(25*H);await e.followupTick();s.db.prepare("UPDATE drafts SET status='sent'").run();s.recordOutgoing('a',J,'f1','Oi de novo!');
  s.ingest({account:'a',jid:J,mid:'in2',text:'oi, ainda quero'});
  assert.equal(await e.followupTick(),null,'última mensagem é do cliente: não acompanha');
  s.recordOutgoing('a',J,'out2','Qual modelo?');age(25*H);await e.followupTick();assert.equal(calls.at(-1).attempt,1,'contagem zerou');
  remember(s,'a',J,s.history('a',J),{reply:'Tudo bem!',handoff:false,interest:'sem_interesse',summary:'não quer'});
  assert.equal(s.db.prepare('SELECT stage FROM profiles').get().stage,'not_interested');
  assert.equal(s.suppressed('a',J),true,'fica fora de novas campanhas');
  s.close();
});
