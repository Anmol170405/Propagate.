"""Thin RQ job wrappers — no business logic, so pipeline.py and the
Phase 6 adapter stay testable without a real queue."""
from __future__ import annotations

import logging
import threading

from rq import Worker

from app.core.queue import analysis_queue, explanation_queue
from app.core.redis_client import get_redis

logger = logging.getLogger(__name__)


def enqueue_analysis(analysis_id: str) -> None:
    enqueued_to_rq = False
    try:
        analysis_queue().enqueue(
            "app.analysis_orchestration.pipeline.run_analysis_pipeline", analysis_id
        )
        enqueued_to_rq = True
    except Exception as exc:
        logger.warning("Could not enqueue analysis to RQ: %s", exc)

    # In local development or standalone execution, if no separate RQ worker process
    # is active, run the pipeline in a background thread so processing proceeds
    # immediately rather than stalling in 'pending'.
    try:
        workers = Worker.all(connection=get_redis())
    except Exception:
        workers = []

    if not workers:
        from app.analysis_orchestration.pipeline import run_analysis_pipeline

        thread = threading.Thread(
            target=run_analysis_pipeline, args=(analysis_id,), daemon=True
        )
        thread.start()


def enqueue_explanation(analysis_id: str) -> None:
    try:
        explanation_queue().enqueue(
            "app.analysis_orchestration.pipeline.run_explanation_stage", analysis_id
        )
    except Exception as exc:
        logger.warning("Could not enqueue explanation to RQ: %s", exc)

    try:
        workers = Worker.all(connection=get_redis())
    except Exception:
        workers = []

    if not workers:
        from app.analysis_orchestration.pipeline import run_explanation_stage

        thread = threading.Thread(
            target=run_explanation_stage, args=(analysis_id,), daemon=True
        )
        thread.start()
