#!/usr/bin/env bash

# lakehouse.sh — gerencia o ambiente do LakeHouse Lab
set -euo pipefail

COMPOSE="docker compose"
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

info()    { echo -e "${GREEN}[lakehouse]${NC} $*"; }
warn()    { echo -e "${YELLOW}[lakehouse]${NC} $*"; }
error()   { echo -e "${RED}[lakehouse]${NC} $*" >&2; }

# ──────────────────────────────────────────────
# Verifica dependências
# ──────────────────────────────────────────────
check_deps() {
  for cmd in docker; do
    if ! command -v "$cmd" &>/dev/null; then
      error "'$cmd' não encontrado. Instale e tente novamente."
      exit 1
    fi
  done
  if ! docker compose version &>/dev/null; then
    error "Docker Compose não disponível. Atualize o Docker."
    exit 1
  fi
}

# ──────────────────────────────────────────────
# Verifica arquivo .env
# ──────────────────────────────────────────────
check_env() {
  if [ ! -f .env ]; then
    warn ".env não encontrado. Copiando de .env.example..."
    if [ -f .env.example ]; then
      cp .env.example .env
      warn "Edite o .env e defina SECRET_KEY e ANTHROPIC_API_KEY antes de continuar."
    else
      error ".env.example também não encontrado. Crie o arquivo .env manualmente."
      exit 1
    fi
  fi
}

# ──────────────────────────────────────────────
# Comandos
# ──────────────────────────────────────────────
cmd_up() {
  local build_flag=""
  if [ "${1:-}" = "--build" ]; then
    build_flag="--build"
  fi

  check_env
  info "Subindo serviços (db, redis, backend, celery, frontend)..."
  $COMPOSE up -d $build_flag

  info "Aguardando o backend ficar pronto..."
  local attempts=0
  until $COMPOSE exec -T backend python manage.py migrate --check &>/dev/null; do
    attempts=$((attempts + 1))
    if [ $attempts -ge 20 ]; then
      warn "Timeout aguardando o backend. Rodando migrate mesmo assim..."
      break
    fi
    sleep 2
  done

  info "Aplicando migrações..."
  $COMPOSE exec -T backend python manage.py migrate --run-syncdb

  info "Verificando fontes demo..."
  local source_count
  source_count=$($COMPOSE exec -T backend python manage.py shell -c \
    "from lakehouse.models import DataSource; print(DataSource.objects.count())" 2>/dev/null || echo "0")

  if [ "$source_count" = "0" ]; then
    info "Criando fontes demo (seed_sources)..."
    $COMPOSE exec -T backend python manage.py seed_sources
  fi

  echo ""
  info "Ambiente pronto:"
  echo "  Backend  → http://localhost:8000"
  echo "  Frontend → http://localhost:5173"
  echo "  Admin    → http://localhost:8000/admin"
  echo ""
  info "Para criar um superusuário (login JWT):"
  echo "  ./lakehouse.sh createsuperuser"
}

cmd_down() {
  info "Parando serviços..."
  $COMPOSE down
  info "Serviços encerrados."
}

cmd_down_clean() {
  warn "Isso vai remover containers E volumes (dados Parquet e PostgreSQL serão apagados)."
  read -r -p "Confirmar? [s/N] " resp
  if [[ "$resp" =~ ^[sS]$ ]]; then
    info "Removendo containers e volumes..."
    $COMPOSE down -v
    info "Limpeza concluída."
  else
    info "Cancelado."
  fi
}

cmd_restart() {
  local service="${1:-}"
  if [ -n "$service" ]; then
    info "Reiniciando serviço: $service"
    $COMPOSE restart "$service"
  else
    info "Reiniciando todos os serviços..."
    $COMPOSE restart
  fi
}

cmd_logs() {
  local service="${1:-}"
  if [ -n "$service" ]; then
    $COMPOSE logs -f "$service"
  else
    $COMPOSE logs -f
  fi
}

cmd_status() {
  $COMPOSE ps
}

cmd_test() {
  info "Rodando testes pytest..."
  $COMPOSE exec -T backend bash -c "cd /app && pytest tests/ -v"
}

cmd_shell() {
  local service="${1:-backend}"
  info "Abrindo shell no container: $service"
  $COMPOSE exec "$service" bash
}

cmd_createsuperuser() {
  $COMPOSE exec backend python manage.py createsuperuser
}

cmd_seed() {
  info "Rodando seed_sources..."
  $COMPOSE exec -T backend python manage.py seed_sources
}

# ──────────────────────────────────────────────
# Ajuda
# ──────────────────────────────────────────────
usage() {
  echo ""
  echo "Uso: ./lakehouse.sh <comando> [opções]"
  echo ""
  echo "Comandos:"
  echo "  up [--build]       Sobe os serviços, aplica migrações e seed"
  echo "  down               Para e remove os containers"
  echo "  down --clean       Para, remove containers E volumes (apaga dados)"
  echo "  restart [serviço]  Reinicia todos ou um serviço específico"
  echo "  logs [serviço]     Exibe logs (follow)"
  echo "  status             Lista status dos containers"
  echo "  test               Roda a suite pytest"
  echo "  shell [serviço]    Abre bash no container (padrão: backend)"
  echo "  createsuperuser    Cria superusuário Django (para login JWT)"
  echo "  seed               Recria fontes demo"
  echo ""
  echo "Exemplos:"
  echo "  ./lakehouse.sh up --build"
  echo "  ./lakehouse.sh logs backend"
  echo "  ./lakehouse.sh restart celery"
  echo "  ./lakehouse.sh shell frontend"
  echo ""
}

# ──────────────────────────────────────────────
# Entrypoint
# ──────────────────────────────────────────────
main() {
  check_deps

  local cmd="${1:-help}"
  shift || true

  case "$cmd" in
    up)             cmd_up "$@" ;;
    down)
      if [ "${1:-}" = "--clean" ]; then cmd_down_clean
      else cmd_down "$@"
      fi ;;
    restart)        cmd_restart "$@" ;;
    logs)           cmd_logs "$@" ;;
    status)         cmd_status ;;
    test)           cmd_test ;;
    shell)          cmd_shell "$@" ;;
    createsuperuser) cmd_createsuperuser ;;
    seed)           cmd_seed ;;
    help|--help|-h) usage ;;
    *)
      error "Comando desconhecido: '$cmd'"
      usage
      exit 1 ;;
  esac
}

main "$@"
