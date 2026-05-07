#!/usr/bin/env bash
# lakehouse.sh — CLI de conveniência para o LakeHouse Lab
set -euo pipefail

COMPOSE="docker compose"

usage() {
  echo "Uso: ./lakehouse.sh <comando> [opções]"
  echo ""
  echo "Comandos:"
  echo "  up [--build]    Sobe todos os serviços (--build reconstrói as imagens)"
  echo "  down [--clean]  Para os serviços (--clean remove volumes de dados)"
  echo "  restart         Reinicia o backend"
  echo "  test            Executa pytest no container backend"
  echo "  shell           Abre shell Django (manage.py shell)"
  echo "  bash            Abre bash no container backend"
  echo "  logs [serviço]  Exibe logs (padrão: todos; ex: backend, celery)"
  echo "  seed            Executa seed_sources (carrega fontes demo)"
  echo "  dbt             Executa dbt run no container backend"
  echo "  status          Exibe status dos containers"
}

cmd=${1:-help}
shift || true

case "$cmd" in
  up)
    if [[ "${1:-}" == "--build" ]]; then
      $COMPOSE up -d --build
    else
      $COMPOSE up -d
    fi
    echo ""
    echo "✓ LakeHouse Lab rodando:"
    echo "  Frontend : http://localhost:5103"
    echo "  Backend  : http://localhost:8003/api/"
    echo "  Health   : http://localhost:8003/api/health/"
    ;;

  down)
    if [[ "${1:-}" == "--clean" ]]; then
      echo "⚠ Removendo volumes de dados (lakehouse_data)..."
      $COMPOSE down -v
    else
      $COMPOSE down
    fi
    ;;

  restart)
    $COMPOSE restart backend
    ;;

  test)
    $COMPOSE exec backend pytest tests/ -v "$@"
    ;;

  shell)
    $COMPOSE exec backend python manage.py shell
    ;;

  bash)
    $COMPOSE exec backend bash
    ;;

  logs)
    service="${1:-}"
    if [[ -n "$service" ]]; then
      $COMPOSE logs -f "$service"
    else
      $COMPOSE logs -f
    fi
    ;;

  seed)
    $COMPOSE exec backend python manage.py seed_sources
    ;;

  dbt)
    $COMPOSE exec backend dbt run \
      --project-dir /app/dbt_project \
      --profiles-dir /app/dbt_project \
      "$@"
    ;;

  status)
    $COMPOSE ps
    ;;

  help|--help|-h)
    usage
    ;;

  *)
    echo "Comando desconhecido: $cmd"
    echo ""
    usage
    exit 1
    ;;
esac
