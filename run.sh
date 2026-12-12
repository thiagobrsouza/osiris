#!/usr/bin/env bash
# CLI do Osiris (Linux/macOS e Git Bash). Mesmo comportamento de run.ps1.
# Uso: ./run.sh <comando>    (sem comando = help)
set -euo pipefail

CALLER_DIR="$PWD" # caminhos relativos do `import`
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

NODE_MAJOR_REQUIRED=26

info() { printf '\033[36m==>\033[0m %s\n' "$*"; }
ok() { printf '\033[32m✔\033[0m %s\n' "$*"; }
fail() {
  printf '\033[31m✖ %s\033[0m\n' "$*" >&2
  exit 1
}

# ---------- Docker (nativo ou dentro do WSL) ----------
DOCKER_MODE=""
detect_docker() {
  [ -n "$DOCKER_MODE" ] && return 0
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    DOCKER_MODE="native"
  elif command -v wsl.exe >/dev/null 2>&1 && wsl.exe -e docker info >/dev/null 2>&1; then
    DOCKER_MODE="wsl"
  else
    fail "Docker não encontrado ou parado. Instale o Docker Engine (no Windows pode ser dentro do WSL) e inicie o serviço."
  fi
}

# O WSL desliga quando fica ocioso e derruba os contêineres: enquanto a CLI roda, mantemos uma sessão aberta.
KEEPALIVE_PID=""
start_wsl_keepalive() {
  [ -n "$KEEPALIVE_PID" ] && return 0
  wsl.exe -e sleep infinity >/dev/null 2>&1 &
  KEEPALIVE_PID=$!
  trap stop_wsl_keepalive EXIT
}
stop_wsl_keepalive() {
  [ -n "$KEEPALIVE_PID" ] && kill "$KEEPALIVE_PID" >/dev/null 2>&1 || true
  KEEPALIVE_PID=""
}

compose() {
  detect_docker
  if [ "$DOCKER_MODE" = "native" ]; then
    docker compose "$@"
  else
    start_wsl_keepalive
    wsl.exe --cd "$(cygpath -w "$ROOT" 2>/dev/null || pwd -W)" -e docker compose "$@"
  fi
}

# ---------- Verificações ----------
check_node() {
  command -v node >/dev/null 2>&1 || fail "Node.js não encontrado. Instale o Node.js $NODE_MAJOR_REQUIRED LTS (https://nodejs.org)."
  local major
  major="$(node -p 'process.versions.node.split(".")[0]')"
  [ "$major" -eq "$NODE_MAJOR_REQUIRED" ] || fail "Node.js $NODE_MAJOR_REQUIRED é necessário (encontrado: $(node -v))."
  command -v npm >/dev/null 2>&1 || fail "npm não encontrado."
}

ensure_env() {
  # Cria o .env ou acrescenta as variáveis novas do .env.example (nunca altera valores existentes).
  [ -f .env ] || info "Criando .env a partir de .env.example (com segredos gerados)"
  node scripts/create-env.mjs
}

ensure_deps() {
  [ -d node_modules ] || fail "Dependências não instaladas. Rode: ./run.sh setup"
}

prepare_database() {
  info "Subindo banco de dados e Mailpit"
  compose up -d --wait db mailpit
  info "Aplicando migrações"
  npm run db:generate -w @osiris/api >/dev/null
  npm run db:deploy -w @osiris/api
}

# ---------- Comandos ----------
cmd_help() {
  cat <<'EOF'
Osiris: comandos disponíveis

  setup   Prepara o ambiente do zero: verifica pré-requisitos, instala dependências,
          cria o .env, sobe o banco, aplica migrações e dados de exemplo.
  dev     Sobe em modo desenvolvimento (banco no Docker, API e web com recarga automática).
          Web: http://localhost:3000 · API: http://localhost:3001/api/docs · E-mails: http://localhost:8025
  start   Sobe a aplicação completa em contêineres, como em produção (local).
  test    Roda TODAS as verificações: lint, formatação, tipos, dependências, testes e cobertura (≥ 80%).
  lint    Roda o linter, a checagem de formatação e a checagem de tipos.
  build   Gera os artefatos de produção e as imagens Docker.
  admin:create <nome> <e-mail>
          Cria um administrador (Pendente) e envia o convite por e-mail para ele definir a senha.
  import <clientes|requisitantes> <arquivo>
          Importa clientes ou requisitantes de .csv ou .xlsx (requisitantes recebem convite).
  help    Mostra esta ajuda.

Uso: ./run.sh <comando>   (Windows: .\run.ps1 <comando> ou run <comando>)
EOF
}

cmd_setup() {
  info "Verificando pré-requisitos"
  check_node
  detect_docker
  ok "Node $(node -v), Docker ($DOCKER_MODE)"
  ensure_env
  info "Instalando dependências"
  npm ci
  prepare_database
  info "Aplicando dados de exemplo"
  npm run db:seed -w @osiris/api
  ok "Ambiente pronto. Próximo passo: ./run.sh dev"
}

cmd_dev() {
  check_node
  ensure_deps
  ensure_env
  prepare_database
  info "Iniciando API e web (Ctrl+C para parar)"
  npm run dev
}

cmd_admin_create() {
  check_node
  ensure_deps
  ensure_env
  [ "$#" -ge 2 ] || fail 'Uso: ./run.sh admin:create <nome> <e-mail>   (ex.: ./run.sh admin:create "Maria Silva" maria@empresa.com.br)'
  prepare_database
  npm run admin:create -w @osiris/api --silent -- "$@" || exit 1
}

cmd_import() {
  check_node
  ensure_deps
  ensure_env
  [ "$#" -eq 2 ] || fail 'Uso: ./run.sh import <clientes|requisitantes> <arquivo.csv|arquivo.xlsx>   (ex.: ./run.sh import clientes ./clientes.xlsx)'
  # Relativo à pasta de onde o comando foi chamado; o npm roda em apps/api, então vai absoluto.
  case "$2" in /*) file="$2" ;; *) file="$CALLER_DIR/$2" ;; esac
  [ -f "$file" ] || fail "Arquivo não encontrado: $2"
  file="$(cd "$(dirname "$file")" && pwd)/$(basename "$file")"
  prepare_database
  npm run import -w @osiris/api --silent -- "$1" "$file" || fail 'A importação terminou com linhas recusadas (veja acima).'
}

cmd_start() {
  ensure_env
  info "Construindo e subindo os contêineres"
  compose --profile app up -d --build --wait
  ok "Aplicação no ar: http://localhost:3000 (API em http://localhost:3001/health)"
  if [ "$DOCKER_MODE" = "wsl" ]; then
    printf "Aviso: com Docker no WSL, os contêineres param quando o WSL fica ocioso. Veja \"Docker no WSL\" no README.\n"
  fi
}

cmd_lint() {
  check_node
  ensure_deps
  ensure_env
  npm run db:generate -w @osiris/api >/dev/null
  info "Linter"
  npm run lint
  info "Formatação"
  npm run format:check
  info "Tipos"
  npm run typecheck
  ok "Lint, formatação e tipos sem problemas"
}

cmd_test() {
  cmd_lint
  info "Dependências vulneráveis"
  npm run audit:deps
  info "Subindo banco de testes"
  compose --profile test up -d --wait db-test
  local status=0
  info "Testes da API (unitários + integração, com cobertura)"
  npm run test:coverage -w @osiris/api || status=$?
  if [ "$status" -eq 0 ]; then
    info "Testes do web (com cobertura)"
    npm run test:coverage -w @osiris/web || status=$?
  fi
  info "Removendo banco de testes"
  compose --profile test rm -sf db-test >/dev/null 2>&1 || true
  [ "$status" -eq 0 ] || fail "Testes falharam."
  ok "Todas as verificações passaram"
}

cmd_build() {
  check_node
  ensure_deps
  npm run db:generate -w @osiris/api >/dev/null
  info "Build da API e do web"
  npm run build
  info "Imagens Docker"
  compose --profile app build
  ok "Build concluído"
}

main() {
  local command="${1:-help}"
  case "$command" in
    setup | dev | start | test | lint | build | help) "cmd_$command" ;;
    admin:create)
      shift
      cmd_admin_create "$@"
      ;;
    import)
      shift
      cmd_import "$@"
      ;;
    -h | --help) cmd_help ;;
    *)
      printf 'Comando desconhecido: %s\n\n' "$command" >&2
      cmd_help >&2
      exit 2
      ;;
  esac
}

main "$@"
