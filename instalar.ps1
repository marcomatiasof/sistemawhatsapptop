# Instalador rápido (Windows PowerShell). Uso, dentro da pasta do projeto:
#   powershell -ExecutionPolicy Bypass -File .\instalar.ps1
# Não apaga dados existentes. Pode rodar de novo quantas vezes quiser.
$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

function Passo($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }

Passo 'Conferindo Node.js 24'
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node -or -not ((node --version) -match '^v24\.')) {
  Write-Host 'Node.js 24 LTS não encontrado.' -ForegroundColor Yellow
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    Write-Host 'Instalando com winget (OpenJS.NodeJS.LTS)...'
    winget install --id OpenJS.NodeJS.LTS --exact --accept-source-agreements --accept-package-agreements
    Write-Host 'Feche e abra o PowerShell e rode este instalador de novo.' -ForegroundColor Yellow
    exit 1
  }
  throw 'Instale o Node.js 24 LTS em https://nodejs.org e rode este instalador de novo.'
}

Passo 'Instalando dependências do Node'
npm ci --ignore-scripts
if ($LASTEXITCODE -ne 0) { throw 'npm ci falhou.' }

Passo 'Criando configuração inicial (.env, data/empresa.md, data/policy.json, código de acesso)'
node scripts/setup.mjs
if ($LASTEXITCODE -ne 0) { throw 'setup falhou.' }

Passo 'Conferindo Codex CLI (a IA que responde)'
if (-not (Get-Command codex -ErrorAction SilentlyContinue)) {
  Write-Host 'Instalando Codex CLI (npm install -g @openai/codex)...'
  npm install -g @openai/codex
}

$py = Get-Command py -ErrorAction SilentlyContinue
if ($env:SPLINK_SEM_PYTHON -ne '1' -and $py) {
  Passo 'Preparando Python para catálogo, PDF e áudio (opcional)'
  if (-not (Test-Path .venv)) { py -3.12 -m venv .venv; if ($LASTEXITCODE -ne 0) { py -3.11 -m venv .venv } }
  if (Test-Path .\.venv\Scripts\python.exe) {
    .\.venv\Scripts\python.exe -m pip install --upgrade pip
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    npm run download-model
  }
} else {
  Write-Host "`nPython não encontrado: texto, CRM e campanhas funcionam; catálogo XLSX, PDF e áudio ficam desligados." -ForegroundColor Yellow
}

Passo 'Diagnóstico'
npm run doctor

Write-Host "`nPronto. Falta só você:" -ForegroundColor Green
Write-Host '  1. Fazer login no Codex:  codex login'
Write-Host '  2. Editar data\empresa.md com os dados reais da sua empresa'
Write-Host '  3. Iniciar:  npm start   e abrir http://127.0.0.1:3210'
Write-Host '  4. Entrar com o código do arquivo data\access-token e ler o QR code no WhatsApp'
