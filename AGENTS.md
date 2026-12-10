# Instruções para agentes de IA (Claude Code, Codex e similares)

Se alguém colou o link deste repositório e pediu "instala", "configura" ou "deixa rodando",
siga este roteiro do começo ao fim, falando com a pessoa em português do Brasil.

## 1. Baixar
- Se ainda não estiver dentro do projeto: `git clone https://github.com/marcomatiasof/sistemawhatsapptop.git` e entre na pasta.
- Pergunte em qual disco/pasta instalar se a máquina tiver pouco espaço no disco do sistema.

## 2. Instalar (um comando)
- Windows: `powershell -ExecutionPolicy Bypass -File .\instalar.ps1`
- Linux/macOS: `bash instalar.sh`
- O instalador confere Node.js 24, roda `npm ci --ignore-scripts`, cria `.env`, `data/empresa.md`,
  `data/policy.json` e o código de acesso (`data/access-token`), instala o Codex CLI e, se houver Python,
  as bibliotecas de catálogo/PDF/áudio. Ele nunca sobrescreve dados existentes.
- Se o Node 24 faltar, instale (Windows: `winget install OpenJS.NodeJS.LTS`; Linux/macOS: nvm) e rode de novo.

## 3. Configurar com a pessoa (pergunte, não invente)
1. **Login do Codex**: peça para a pessoa rodar `codex login` (é a conta dela; você não digita senha).
2. **Base de conhecimento**: `data/empresa.md` vem com a empresa fictícia "Loja Exemplo".
   Entreviste a pessoa (nome da empresa, o que vende, cidade/região, horário, entrega, pagamentos aceitos,
   trocas, perguntas frequentes, tom de voz) e reescreva o arquivo só com fatos que ela confirmar.
   Mantenha a seção "Regras para a IA".
3. **Pagamentos**: ajuste `SPLINK_PAYMENT_METHODS` no `.env` para as formas realmente aceitas.
4. **Política** (`data/policy.json`): `site`, `instagram` (aparecem na confirmação do SAIR),
   `staffNumbers` (números internos que recebem avisos, só dígitos com 55+DDD) e `autoReplyPitch`.
5. Se a porta 3210 estiver ocupada, troque `SPLINK_PORT` no `.env` (não encerre processos de outros).

## 4. Subir e conectar
- `npm run doctor` (tudo OK menos o que depende da pessoa) e depois `npm start`
  (ou `npm run background` para rodar em segundo plano).
- Abra `http://127.0.0.1:3210`; o código de entrada está em `data/access-token`
  (mostre o caminho para a pessoa abrir; não cole o código em lugar público).
- No celular: WhatsApp → Dispositivos conectados → Conectar dispositivo → ler o QR do painel.
- O sistema começa **pausado**. Recomende testar no modo **supervisionado** com outro número da própria pessoa
  antes de ligar o automático.

## Regras
- Nunca faça commit de `data/`, `.env`, `whatsapp-auth*` ou do código de acesso.
- Não exponha o painel na internet (ele escuta só em 127.0.0.1).
- Campanhas só para contatos com consentimento (LGPD); quem responder SAIR é bloqueado.
- Regras específicas de um negócio vão em `data/extension.mjs` (veja `src/extensions.mjs`), não no código-base.
- Testes: `npm test`. Conferência de pacote: `npm run check-release`.
