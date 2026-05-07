"""
LakeHouse Lab — Signals

Sincroniza DataSource.schedule_cron com PeriodicTask do Celery Beat.
Quando uma DataSource é salva com schedule_cron preenchido, cria/atualiza
a PeriodicTask correspondente. Quando limpo ou inativa, desabilita/remove.
"""
import json
import logging

from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

logger = logging.getLogger(__name__)


def _get_beat_models():
    """Importação lazy para evitar problemas em migrations."""
    from django_celery_beat.models import CrontabSchedule, PeriodicTask
    return CrontabSchedule, PeriodicTask


def _task_name(source) -> str:
    return f"ingest-source-{source.id}"


def _parse_cron(cron_expr: str):
    """Converte '*/30 * * * *' para kwargs do CrontabSchedule."""
    parts = cron_expr.strip().split()
    if len(parts) != 5:
        raise ValueError(f"Expressão cron inválida: '{cron_expr}'. Formato: 'min hora dom mes dow'")
    minute, hour, day_of_month, month_of_year, day_of_week = parts
    return {
        "minute": minute,
        "hour": hour,
        "day_of_month": day_of_month,
        "month_of_year": month_of_year,
        "day_of_week": day_of_week,
    }


@receiver(post_save, sender="lakehouse.DataSource")
def sync_periodic_task(sender, instance, **kwargs):
    """Cria, atualiza ou desabilita a PeriodicTask ao salvar DataSource."""
    try:
        CrontabSchedule, PeriodicTask = _get_beat_models()
        task_name = _task_name(instance)

        # Sem cron → remover tarefa agendada (se existir)
        if not instance.schedule_cron:
            PeriodicTask.objects.filter(name=task_name).delete()
            return

        # Validar e criar/obter CrontabSchedule
        try:
            cron_kwargs = _parse_cron(instance.schedule_cron)
        except ValueError as e:
            logger.warning("DataSource %s: %s", instance.id, e)
            return

        schedule, _ = CrontabSchedule.objects.get_or_create(**cron_kwargs)

        # Criar ou atualizar PeriodicTask
        PeriodicTask.objects.update_or_create(
            name=task_name,
            defaults={
                "task": "lakehouse.tasks.run_ingestion_task",
                "crontab": schedule,
                "kwargs": json.dumps({"source_id": str(instance.id)}),
                "enabled": instance.is_active,
                "description": f"Ingestão automática: {instance.display_name}",
            },
        )

        logger.info(
            "PeriodicTask '%s' %s (cron: %s, ativa: %s)",
            task_name,
            "atualizada",
            instance.schedule_cron,
            instance.is_active,
        )

    except Exception:
        logger.exception("Erro ao sincronizar PeriodicTask para DataSource %s", instance.id)


@receiver(post_delete, sender="lakehouse.DataSource")
def remove_periodic_task(sender, instance, **kwargs):
    """Remove PeriodicTask ao deletar DataSource."""
    try:
        _, PeriodicTask = _get_beat_models()
        deleted, _ = PeriodicTask.objects.filter(name=_task_name(instance)).delete()
        if deleted:
            logger.info("PeriodicTask removida para DataSource %s", instance.id)
    except Exception:
        logger.exception("Erro ao remover PeriodicTask para DataSource %s", instance.id)
