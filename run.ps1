<#
.SYNOPSIS
  CLI do Osiris para Windows (PowerShell 5.1+). Mesmo comportamento de run.sh.
.EXAMPLE
  .\run.ps1 setup
  .\run.ps1 dev
#>
param(
  [Parameter(Position = 0)][string]$Command = 'help',
  [Parameter(Position = 1, ValueFromRemainingArguments = $true)][string[]]$Rest
)

# Falhas são detectadas pelo código de saída ($LASTEXITCODE): stderr de ferramentas não é erro.
$ErrorActionPreference = 'Continue'
# Pasta de onde o comando foi chamado (caminhos relativos do `import`).
$CallerDir = (Get-Location).Path
Set-Location -LiteralPath $PSScriptRoot
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$NodeMajorRequired = 26
$script:DockerMode = $null
$script:KeepAlive = $null

function Write-Info([string]$Message) { Write-Host "==> $Message" -ForegroundColor Cyan }
function Write-Ok([string]$Message) { Write-Host "OK  $Message" -ForegroundColor Green }
function Stop-WithError([string]$Message) {
  Write-Host "ERRO $Message" -ForegroundColor Red
  Stop-WslKeepAlive
  exit 1
}

# Executa um comando externo e encerra com erro se ele falhar.
function Invoke-Checked {
  param([string]$File, [string[]]$Arguments, [string]$ErrorMessage)
  & $File @Arguments
  if ($LASTEXITCODE -ne 0) { Stop-WithError $ErrorMessage }
}

# ---------- Docker (nativo ou dentro do WSL) ----------
function Get-DockerMode {
  if ($script:DockerMode) { return $script:DockerMode }
  if (Get-Command docker -ErrorAction SilentlyContinue) {
    & docker info *> $null
    if ($LASTEXITCODE -eq 0) { $script:DockerMode = 'native'; return 'native' }
  }
  if (Get-Command wsl.exe -ErrorAction SilentlyContinue) {
    & wsl.exe -e docker info *> $null
    if ($LASTEXITCODE -eq 0) { $script:DockerMode = 'wsl'; return 'wsl' }
  }
  Stop-WithError 'Docker não encontrado ou parado. Instale o Docker Engine (pode ser dentro do WSL) e inicie o serviço.'
}

# O WSL desliga quando fica ocioso e derruba os contêineres. Enquanto a CLI roda, mantemos uma sessão aberta.
function Start-WslKeepAlive {
  if ((Get-DockerMode) -ne 'wsl' -or $script:KeepAlive) { return }
  $script:KeepAlive = Start-Process -FilePath 'wsl.exe' -ArgumentList '-e', 'sleep', 'infinity' -WindowStyle Hidden -PassThru
}

function Stop-WslKeepAlive {
  if ($script:KeepAlive -and -not $script:KeepAlive.HasExited) {
    Stop-Process -Id $script:KeepAlive.Id -Force -ErrorAction SilentlyContinue
  }
  $script:KeepAlive = $null
}

function Invoke-Compose {
  param([string[]]$Arguments, [string]$ErrorMessage = 'Falha no docker compose.')
  if ((Get-DockerMode) -eq 'native') {
    Invoke-Checked 'docker' (@('compose') + $Arguments) $ErrorMessage
  } else {
    Start-WslKeepAlive
    Invoke-Checked 'wsl.exe' (@('--cd', $PSScriptRoot, '-e', 'docker', 'compose') + $Arguments) $ErrorMessage
  }
}

# ---------- Verificações ----------
function Test-Node {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Stop-WithError "Node.js não encontrado. Instale o Node.js $NodeMajorRequired LTS (https://nodejs.org)."
  }
  $major = [int](& node -p "process.versions.node.split('.')[0]")
  if ($major -ne $NodeMajorRequired) {
    Stop-WithError "Node.js $NodeMajorRequired é necessário (encontrado: $(& node -v))."
  }
}

function Initialize-Env {
  # Cria o .env ou acrescenta as variáveis novas do .env.example (nunca altera valores existentes).
  if (-not (Test-Path '.env')) { Write-Info 'Criando .env a partir de .env.example (com segredos gerados)' }
  Invoke-Checked 'node' @('scripts/create-env.mjs') 'Não foi possível criar ou completar o .env.'
}

function Test-Deps {
  if (-not (Test-Path 'node_modules')) { Stop-WithError 'Dependências não instaladas. Rode: .\run.ps1 setup' }
}

function Initialize-Database {
  Write-Info 'Subindo banco de dados e Mailpit'
  Invoke-Compose @('up', '-d', '--wait', 'db', 'mailpit') 'Não foi possível subir o banco de dados.'
  Write-Info 'Aplicando migrações'
  Invoke-Checked 'npm' @('run', 'db:generate', '-w', '@osiris/api', '--silent') 'Falha ao gerar o cliente Prisma.'
  Invoke-Checked 'npm' @('run', 'db:deploy', '-w', '@osiris/api') 'Falha ao aplicar as migrações.'
}

# ---------- Comandos ----------
function Invoke-Help {
  @'
Osiris: comandos disponíveis

  setup   Prepara o ambiente do zero: verifica pré-requisitos, instala dependências,
          cria o .env, sobe o banco, aplica migrações e dados de exemplo.
  dev     Sobe em modo desenvolvimento (banco no Docker, API e web com recarga automática).
          Web: http://localhost:3000 · API: http://localhost:3001/api/docs · E-mails: http://localhost:8025
  start   Sobe a aplicação completa em contêineres, como em produção (local).
  test    Roda TODAS as verificações: lint, formatação, tipos, dependências, testes e cobertura (>= 80%).
  lint    Roda o linter, a checagem de formatação e a checagem de tipos.
  build   Gera os artefatos de produção e as imagens Docker.
  admin:create <nome> <e-mail>
          Cria um administrador (Pendente) e envia o convite por e-mail para ele definir a senha.
  import <clientes|requisitantes> <arquivo>
          Importa clientes ou requisitantes de .csv ou .xlsx (requisitantes recebem convite).
  help    Mostra esta ajuda.

Uso: .\run.ps1 <comando>   (ou: run <comando>; Linux/macOS: ./run.sh <comando>)
'@ | Write-Host
}

function Invoke-Setup {
  Write-Info 'Verificando pré-requisitos'
  Test-Node
  $mode = Get-DockerMode
  Write-Ok "Node $(& node -v), Docker ($mode)"
  Initialize-Env
  Write-Info 'Instalando dependências'
  Invoke-Checked 'npm' @('ci') 'Falha ao instalar as dependências.'
  Initialize-Database
  Write-Info 'Aplicando dados de exemplo'
  Invoke-Checked 'npm' @('run', 'db:seed', '-w', '@osiris/api') 'Falha ao aplicar os dados de exemplo.'
  Write-Ok 'Ambiente pronto. Próximo passo: .\run.ps1 dev'
}

function Invoke-Dev {
  Test-Node
  Test-Deps
  Initialize-Env
  Initialize-Database
  Write-Info 'Iniciando API e web (Ctrl+C para parar)'
  & npm run dev
}

function Invoke-AdminCreate {
  Test-Node
  Test-Deps
  Initialize-Env
  if (-not $Rest -or $Rest.Count -lt 2) {
    Stop-WithError 'Uso: .\run.ps1 admin:create <nome> <e-mail>   (ex.: .\run.ps1 admin:create "Maria Silva" maria@empresa.com.br)'
  }
  Initialize-Database
  Invoke-Checked 'npm' (@('run', 'admin:create', '-w', '@osiris/api', '--silent', '--') + $Rest) 'Não foi possível criar o administrador.'
}

function Invoke-Import {
  Test-Node
  Test-Deps
  Initialize-Env
  if (-not $Rest -or $Rest.Count -ne 2) {
    Stop-WithError 'Uso: .\run.ps1 import <clientes|requisitantes> <arquivo.csv|arquivo.xlsx>   (ex.: .\run.ps1 import clientes .\clientes.xlsx)'
  }
  # Relativo à pasta de onde o comando foi chamado; o npm roda em apps/api, então vai absoluto.
  $file = if ([System.IO.Path]::IsPathRooted($Rest[1])) { $Rest[1] } else { Join-Path $CallerDir $Rest[1] }
  if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { Stop-WithError "Arquivo não encontrado: $($Rest[1])" }
  $file = (Resolve-Path -LiteralPath $file).Path
  Initialize-Database
  Invoke-Checked 'npm' @('run', 'import', '-w', '@osiris/api', '--silent', '--', $Rest[0], $file) 'A importação terminou com linhas recusadas (veja acima).'
}

function Invoke-Start {
  Initialize-Env
  Write-Info 'Construindo e subindo os contêineres'
  Invoke-Compose @('--profile', 'app', 'up', '-d', '--build', '--wait') 'Falha ao subir a aplicação.'
  Write-Ok 'Aplicação no ar: http://localhost:3000 (API em http://localhost:3001/health)'
  if ((Get-DockerMode) -eq 'wsl') {
    Write-Host 'Aviso: com Docker no WSL, os contêineres param quando o WSL fica ocioso. Veja "Docker no WSL" no README.' -ForegroundColor Yellow
  }
}

function Invoke-Lint {
  Test-Node
  Test-Deps
  Initialize-Env
  Invoke-Checked 'npm' @('run', 'db:generate', '-w', '@osiris/api', '--silent') 'Falha ao gerar o cliente Prisma.'
  Write-Info 'Linter'
  Invoke-Checked 'npm' @('run', 'lint') 'O linter encontrou problemas.'
  Write-Info 'Formatação'
  Invoke-Checked 'npm' @('run', 'format:check') 'Há arquivos fora do padrão. Rode: npm run format'
  Write-Info 'Tipos'
  Invoke-Checked 'npm' @('run', 'typecheck') 'A checagem de tipos encontrou erros.'
  Write-Ok 'Lint, formatação e tipos sem problemas'
}

function Invoke-Test {
  Invoke-Lint
  Write-Info 'Dependências vulneráveis'
  Invoke-Checked 'npm' @('run', 'audit:deps') 'Há dependências com vulnerabilidade alta ou crítica.'
  Write-Info 'Subindo banco de testes'
  Invoke-Compose @('--profile', 'test', 'up', '-d', '--wait', 'db-test') 'Não foi possível subir o banco de testes.'
  $status = 0
  Write-Info 'Testes da API (unitários + integração, com cobertura)'
  & npm run test:coverage -w @osiris/api
  if ($LASTEXITCODE -ne 0) { $status = $LASTEXITCODE }
  if ($status -eq 0) {
    Write-Info 'Testes do web (com cobertura)'
    & npm run test:coverage -w @osiris/web
    if ($LASTEXITCODE -ne 0) { $status = $LASTEXITCODE }
  }
  Write-Info 'Removendo banco de testes'
  Invoke-Compose @('--profile', 'test', 'rm', '-sf', 'db-test') 'Não foi possível remover o banco de testes.'
  if ($status -ne 0) { Stop-WithError 'Testes falharam.' }
  Write-Ok 'Todas as verificações passaram'
}

function Invoke-Build {
  Test-Node
  Test-Deps
  Invoke-Checked 'npm' @('run', 'db:generate', '-w', '@osiris/api', '--silent') 'Falha ao gerar o cliente Prisma.'
  Write-Info 'Build da API e do web'
  Invoke-Checked 'npm' @('run', 'build') 'Falha no build.'
  Write-Info 'Imagens Docker'
  Invoke-Compose @('--profile', 'app', 'build') 'Falha ao construir as imagens Docker.'
  Write-Ok 'Build concluído'
}

try {
  switch ($Command.ToLowerInvariant()) {
    'setup' { Invoke-Setup }
    'dev' { Invoke-Dev }
    'start' { Invoke-Start }
    'admin:create' { Invoke-AdminCreate }
    'import' { Invoke-Import }
    'test' { Invoke-Test }
    'lint' { Invoke-Lint }
    'build' { Invoke-Build }
    { $_ -in 'help', '-h', '--help' } { Invoke-Help }
    default {
      Write-Host "Comando desconhecido: $Command`n" -ForegroundColor Red
      Invoke-Help
      exit 2
    }
  }
} finally {
  Stop-WslKeepAlive
}
exit 0
