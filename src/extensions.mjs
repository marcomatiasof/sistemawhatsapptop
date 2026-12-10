// Ponto de extensão opcional para regras específicas de cada negócio.
// Por padrão nada é carregado e o sistema funciona sozinho.
// Para personalizar, crie data/extension.mjs (ou aponte SPLINK_EXTENSION para outro arquivo .mjs)
// exportando qualquer uma destas funções:
//   start(store)                          -> chamado uma vez quando os acompanhamentos começam
//   extraContext(history)                 -> texto extra entregue à IA (ex.: dados de um site seu)
//   transformReply(reply, jid)            -> ajusta a resposta antes de enviar (ex.: links com rastreio)
//   attachmentFor(store, account, jid, history, reply) -> id de anexo para mandar junto, ou null
//   status(jid)                           -> {comprou, abriu, pedido} para pausar/personalizar acompanhamentos
import {existsSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {data} from './config.mjs';

let mod={};
const file=process.env.SPLINK_EXTENSION?path.resolve(process.env.SPLINK_EXTENSION):path.join(data,'extension.mjs');
if(existsSync(file)){
  try{mod=await import(pathToFileURL(file).href);}
  catch(e){console.error('Extensão ignorada ('+file+'): '+e.message);mod={};}
}
const safe=(fn,fallback)=>(...args)=>{try{return typeof mod[fn]==='function'?mod[fn](...args)??fallback(...args):fallback(...args);}catch{return fallback(...args);}};

export const ext={
  start:safe('start',()=>undefined),
  extraContext:safe('extraContext',()=>''),
  transformReply:safe('transformReply',reply=>reply),
  attachmentFor:safe('attachmentFor',()=>null),
  status:safe('status',()=>null),
};
