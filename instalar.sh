#!/usr/bin/env bash
# Instalador rápido (Linux/macOS). Uso, dentro da pasta do projeto:  bash instalar.sh
# Não apaga dados existentes. Pode rodar de novo quantas vezes quiser.
set -euo pipefail
cd "$(dirname "$0")"
passo(){ printf '\n==> %s\n' "$1"; }

passo 'Conferindo Node.js 24'
if ! command -v node >/dev/null || ! node --version | grep -q '^v24\.'; then
  echo 'Instale o Node.js 24 LTS (https://nodejs.org ou nvm install 24) e rode de novo.'; exit 1
fi

passo 'Instalando dependências do Node'
npm ci --ignore-scripts

passo 'Criando configuração inicial (.env, data/empresa.md, data/policy.json, código de acesso)'
node scripts/setup.mjs

passo 'Conferindo Codex CLI (a IA que responde)'
command -v codex >/dev/null || npm install -g @openai/codex

if [ "${SPLINK_SEM_PYTHON:-0}" != "1" ] && command -v python3 >/dev/null; then
  passo 'Preparando Python para catálogo, PDF e áudio (opcional)'
  [ -d .venv ] || python3 -m venv .venv
  .venv/bin/python -m pip install --upgrade pip
  .venv/bin/python -m pip install -r requirements.txt
  npm run download-model
else
  echo 'Python não encontrado: texto, CRM e campanhas funcionam; catálogo XLSX, PDF e áudio ficam desligados.'
fi

passo 'Diagnóstico'
npm run doctor || true

cat <<'FIM'

Pronto. Falta só você:
  1. Fazer login no Codex:  codex login
  2. Editar data/empresa.md com os dados reais da sua empresa
  3. Iniciar:  npm start   e abrir http://127.0.0.1:3210
  4. Entrar com o código do arquivo data/access-token e ler o QR code no WhatsApp
FIM
