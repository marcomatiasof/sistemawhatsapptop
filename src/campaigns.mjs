import {isAutoReply} from './autoreply.mjs';
const terminal=new Set(['sent','uncertain','failed','blocked','cancelled','stale','error']);
export function campaignDetail(store,account,id){
 const campaign=store.db.prepare('SELECT * FROM campaigns WHERE id=? AND account=?').get(id,account);if(!campaign)throw Error('Campanha não encontrada');
 const rows=store.db.prepare('SELECT d.*,c.name FROM drafts d LEFT JOIN contacts c ON c.account=d.account AND c.jid=d.jid WHERE d.campaign_id=? AND d.account=? ORDER BY d.created,d.rowid').all(id,account);
 const counts={total:rows.length,sent:0,waiting:0,sending:0,uncertain:0,failed:0,cancelled:0};
 for(const d of rows){if(d.status==='sent')counts.sent++;else if(d.status==='sending')counts.sending++;else if(d.status==='uncertain')counts.uncertain++;else if(d.status==='cancelled')counts.cancelled++;else if(terminal.has(d.status))counts.failed++;else counts.waiting++;}
 const done=rows.length>0&&rows.every(d=>terminal.has(d.status));
 if(done&&!campaign.finished){const end=campaign.state==='cancelling'?'cancelled':'completed';store.db.prepare('UPDATE campaigns SET state=?,finished=? WHERE id=?').run(end,Date.now(),id);campaign.state=end;campaign.finished=Date.now();}
 const excluded=JSON.parse(campaign.excluded||'[]');
 return {...campaign,counts,excluded,metrics:campaignMetrics(store,account,rows),progress:counts.total?Math.round((counts.sent+counts.failed+counts.uncertain+counts.cancelled)/counts.total*100):0,rows,nextSendAt:Math.max(Date.now(),Number(store.setting('last_send_at','0'))+(rows.find(d=>d.queued&&d.status==='approved')?.interval_s||0)*1000)};
}
export function listCampaigns(store,account){return store.db.prepare('SELECT id FROM campaigns WHERE account=? ORDER BY created DESC LIMIT 30').all(account).map(r=>{const {rows,...summary}=campaignDetail(store,account,r.id);return summary;});}
export function campaignCSV(detail){
 const cell=value=>{let s=String(value??'');if(/^[\s\uFEFF]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const rows=[['campanha','destinatario','nome','status','motivo','mensagem','intervalo_segundos','anexo']];
 for(const d of detail.rows)rows.push([detail.title,d.jid,d.name,d.status,d.reason,d.text,d.interval_s,d.attachment]);
 for(const d of detail.excluded)rows.push([detail.title,d.jid,d.name,'excluded',d.reason,'','','']);
 return '\uFEFF'+rows.map(r=>r.map(cell).join(';')).join('\r\n');
}

// Métricas por versão de mensagem: enviadas, responderam (pessoa de verdade), só resposta automática (auto), positivas (interessado/agendamento) e SAIR.
// A versão vem do motivo do rascunho: "[Versão A]". Sem marca = "-".
export function campaignMetrics(store,account,rows){
 const by={},total={sent:0,replied:0,auto:0,positive:0,optout:0};
 for(const d of rows){
  if(d.status!=='sent'&&d.status!=='blocked')continue;
  const v=(/\[Versão ([A-Za-z0-9]+)\]/.exec(d.reason||'')||[])[1]||'-';
  const m=by[v]??={sent:0,replied:0,auto:0,positive:0,optout:0};
  const rel=store.related(account,d.jid),jids=[...new Set([d.jid,...rel.map(c=>c.jid)])],ph=jids.map(()=>'?').join(',');
  const hit={sent:1,
   ...(()=>{const inc=store.db.prepare(`SELECT text FROM messages WHERE account=? AND jid IN (${ph}) AND direction='incoming' AND COALESCE(historical,0)=0 AND created>=?`).all(account,...jids,d.created);const human=inc.some(x=>!isAutoReply(x.text));return {replied:human?1:0,auto:!human&&inc.length?1:0};})(),
   positive:store.db.prepare(`SELECT 1 FROM profiles WHERE account=? AND jid IN (${ph}) AND stage IN ('interested','meeting') LIMIT 1`).get(account,...jids)?1:0,
   optout:(d.status==='blocked'||rel.some(c=>c.optout))?1:0};
  for(const k in hit){m[k]+=hit[k];total[k]+=hit[k];}
 }
 const pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
 const fmt=m=>({...m,replyRate:pct(m.replied,m.sent),positiveRate:pct(m.positive,m.replied),optoutRate:pct(m.optout,m.sent)});
 return {total:fmt(total),versions:Object.fromEntries(Object.entries(by).map(([k,m])=>[k,fmt(m)]))};
}

// Pausa a campanha sozinha quando SAIR/bloqueio passa do limite (padrão: mais de 6% depois de 20 envios).
export function autoPause(store,account,id){
 const c=store.db.prepare('SELECT state FROM campaigns WHERE id=? AND account=?').get(id,account);if(!c||c.state==='paused'||store.setting('autopause:'+id)==='off')return false;
 const rows=store.db.prepare('SELECT * FROM drafts WHERE campaign_id=? AND account=?').all(id,account);
 const {total}=campaignMetrics(store,account,rows),min=Number(store.setting('autopause_min_sent','20'))||20,lim=Number(store.setting('autopause_optout_pct','6'))||6;
 if(total.sent<min||total.optoutRate<=lim)return false;
 store.db.prepare("UPDATE campaigns SET state='paused' WHERE id=?").run(id);store.log('campaign_autopause',{id,sent:total.sent,optout:total.optout,rate:total.optoutRate});
 return true;
}
