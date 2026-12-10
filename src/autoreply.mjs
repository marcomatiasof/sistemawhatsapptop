// Reconhece respostas automáticas de empresas ("agradece seu contato", "fora do horário", "salve nosso número"...).
const AUTO=/agradece(mos)?\s+(o\s+|a\s+|pelo\s+|pela\s+)?(seu\s+|sua\s+)?(contato|mensagem)|agrade[cç]o\s+(o\s+|pelo\s+|a\s+)?(seu\s+|sua\s+)?(contato|mensagem|compreens)|breve retornaremos|retornaremos|retornarei|retorno o seu contato|recebi sua mensagem e|fora do (hor[aá]rio|atendimento|expediente)|hor[aá]rio de atendimento|n[aã]o estamos dispon[ií]ve(l|is)|j[aá] gravou o meu|salve (o\s+)?(meu|nosso)\s+n[uú]mero|seja (muito\s+)?bem[- ]?vind[oa]|obrigad[oa] por sua mensagem|mensagem autom[aá]tica|minha miss[aã]o [eé]|atendimento personalizado|[eé] um prazer receber/i;
export function isAutoReply(text){return AUTO.test(String(text||''));}

// Texto padrão quando só chegou resposta automática. Personalize em data/policy.json: "autoReplyPitch".
export const AUTO_PITCH='Oi! Tudo bem? Te mandei uma mensagem há pouco. Consigo falar com o responsável por aqui?';

// true quando tudo o que chegou desde a nossa última mensagem é saudação/resposta automática: a IA não responde.
export function onlyAutoReplies(history){
  const inc=[];for(let i=history.length-1;i>=0&&history[i].direction!=='outgoing';i--)if(history[i].direction==='incoming')inc.unshift(history[i]);
  return inc.length>0&&inc.every(m=>isAutoReply(m.text));
}

// Se tudo o que chegou desde a nossa última mensagem é automático, devolve a resposta fixa (sem chamar a IA).
export function autoReplyResult(history,pitch=AUTO_PITCH){
  const inc=[];for(let i=history.length-1;i>=0&&history[i].direction!=='outgoing';i--)if(history[i].direction==='incoming')inc.unshift(history[i]);
  if(!inc.length||!inc.every(m=>isAutoReply(m.text)))return null;
  const pitched=history.some(m=>m.direction==='outgoing'&&String(m.text||'').startsWith(pitch.slice(0,40)));
  return {reply:pitched?'Combinado, fico no aguardo.':pitch,handoff:false,reason:'Resposta automática da empresa',interest:'indefinido',summary:'Recebemos resposta automática da empresa; aguardando uma pessoa.'};
}
