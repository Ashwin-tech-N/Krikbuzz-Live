import asyncio
import logging
import random
from typing import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.match import Ball, InningsScore, Match
from app.realtime.manager import ws_manager
from app.services.commentary_service import schedule_ai_commentary
from app.services.match_service import (
    DEMO_MATCH_ID,
    DeliveryInput,
    ensure_demo_match,
    get_match_or_404,
    get_or_create_innings_score,
    record_delivery,
)
from app.services.notification_service import schedule_wicket_notification
from app.services.prediction_service import (
    evaluate_completed_over,
    get_match_leaderboard,
)

logger = logging.getLogger(__name__)

_TEAM_A_BATTERS = [
    "R. Sharma",
    "S. Gill",
    "V. Kohli",
    "S. Yadav",
    "R. Pant",
    "H. Pandya",
    "R. Jadeja",
    "A. Patel",
    "K. Yadav",
    "J. Bumrah",
    "A. Singh",
]

_TEAM_B_BOWLERS = [
    "M. Starc",
    "P. Cummins",
    "J. Hazlewood",
    "A. Zampa",
    "G. Maxwell",
    "M. Stoinis",
]

_WICKET_TYPES = ("caught", "bowled", "lbw", "run_out")
_MAX_OVERS_PER_INNINGS_BALLS = 120  # 20 overs = 120 legal balls


def generate_realistic_delivery(
    match: Match,
    score: InningsScore,
    rng: random.Random | None = None,
) -> DeliveryInput:
    """Generate a realistic cricket delivery event (runs, boundaries, wickets, extras)."""
    r = rng or random
    batter_idx = min(score.wickets, len(_TEAM_A_BATTERS) - 1)
    batter = _TEAM_A_BATTERS[batter_idx]
    bowler = _TEAM_B_BOWLERS[(score.legal_balls // 6) % len(_TEAM_B_BOWLERS)]

    roll = r.random()
    if roll < 0.28:
        return DeliveryInput(
            batter=batter,
            bowler=bowler,
            runs_batter=0,
            commentary=f"{bowler} to {batter}, no run, tight line outside off.",
        )
    if roll < 0.56:
        return DeliveryInput(
            batter=batter,
            bowler=bowler,
            runs_batter=1,
            commentary=f"{bowler} to {batter}, 1 run, tucked cleanly into the leg side.",
        )
    if roll < 0.67:
        return DeliveryInput(
            batter=batter,
            bowler=bowler,
            runs_batter=2,
            commentary=f"{bowler} to {batter}, 2 runs, driven through deep cover.",
        )
    if roll < 0.70:
        return DeliveryInput(
            batter=batter,
            bowler=bowler,
            runs_batter=3,
            commentary=f"{bowler} to {batter}, 3 runs, timed well and chased down near the rope.",
        )
    if roll < 0.82:
        return DeliveryInput(
            batter=batter,
            bowler=bowler,
            runs_batter=4,
            commentary=f"{bowler} to {batter}, FOUR! Cracked past backward point.",
        )
    if roll < 0.88:
        return DeliveryInput(
            batter=batter,
            bowler=bowler,
            runs_batter=6,
            commentary=f"{bowler} to {batter}, SIX! Launched high over long-on.",
        )
    if roll < 0.92:
        return DeliveryInput(
            batter=batter,
            bowler=bowler,
            runs_batter=0,
            extras=1,
            extra_type="wide",
            commentary=f"{bowler} to {batter}, 1 wide, angled down the leg side.",
        )
    if roll < 0.95:
        nb_runs = r.choice((0, 1, 4))
        return DeliveryInput(
            batter=batter,
            bowler=bowler,
            runs_batter=nb_runs,
            extras=1,
            extra_type="no_ball",
            commentary=f"{bowler} to {batter}, NO BALL (+{1 + nb_runs} runs), overstepped the crease.",
        )
    if roll < 0.97:
        extra_kind = r.choice(("bye", "leg_bye"))
        label = "bye" if extra_kind == "bye" else "leg bye"
        return DeliveryInput(
            batter=batter,
            bowler=bowler,
            runs_batter=0,
            extras=1,
            extra_type=extra_kind,
            commentary=f"{bowler} to {batter}, 1 {label}, sneaks through to fine leg.",
        )

    w_type = r.choice(_WICKET_TYPES)
    return DeliveryInput(
        batter=batter,
        bowler=bowler,
        runs_batter=0,
        wicket=True,
        wicket_type=w_type,
        commentary=f"OUT! {bowler} to {batter}, dismissed ({w_type})!",
    )


def _advance_innings_if_complete(db: Session, match: Match, score: InningsScore) -> None:
    """Transition from innings 1 -> 2, or reset the endless 'demo' match after innings 2."""
    if match.current_innings > 2:
        # Recover if a previous run left demo above innings 2
        db.query(Ball).filter(Ball.match_id == match.id).delete()
        db.query(InningsScore).filter(InningsScore.match_id == match.id).delete()
        match.current_innings = 1
        db.add(
            InningsScore(
                match_id=match.id,
                innings=1,
                total_runs=0,
                wickets=0,
                legal_balls=0,
                overs="0.0",
                run_rate=0.0,
            )
        )
        db.commit()
        db.refresh(match)
        return

    if score.wickets >= 10 or score.legal_balls >= _MAX_OVERS_PER_INNINGS_BALLS:
        if match.current_innings == 1:
            match.current_innings = 2
            get_or_create_innings_score(db, match.id, 2)
            db.commit()
            db.refresh(match)
        elif match.id == DEMO_MATCH_ID:
            # Restart the endless demo fixture cleanly at Innings 1
            db.query(Ball).filter(Ball.match_id == match.id).delete()
            db.query(InningsScore).filter(InningsScore.match_id == match.id).delete()
            match.current_innings = 1
            db.add(
                InningsScore(
                    match_id=match.id,
                    innings=1,
                    total_runs=0,
                    wickets=0,
                    legal_balls=0,
                    overs="0.0",
                    run_rate=0.0,
                )
            )
            db.commit()
            db.refresh(match)


def simulate_deliveries(
    db: Session,
    match_id: str,
    count: int = 1,
) -> tuple[list[Ball], InningsScore, list[dict]]:
    """Generate and persist `count` deliveries, evaluate completed overs, and return events."""
    if match_id == DEMO_MATCH_ID:
        match = ensure_demo_match(db)
    else:
        match = get_match_or_404(db, match_id)

    created_balls: list[Ball] = []
    extra_events: list[dict] = []
    latest_score = get_or_create_innings_score(db, match.id, match.current_innings)

    for _ in range(count):
        _advance_innings_if_complete(db, match, latest_score)
        latest_score = get_or_create_innings_score(db, match.id, match.current_innings)
        next_over = latest_score.legal_balls // 6
        over_already_has_balls = (
            db.scalar(
                select(Ball.id)
                .where(
                    Ball.match_id == match.id,
                    Ball.innings == match.current_innings,
                    Ball.over_number == next_over,
                )
                .limit(1)
            )
            is not None
        )

        delivery = generate_realistic_delivery(match, latest_score)
        ball, latest_score = record_delivery(db, match, delivery)
        created_balls.append(ball)

        if not over_already_has_balls:
            extra_events.append(
                {
                    "type": "prediction_locked",
                    "match_id": ball.match_id,
                    "innings": ball.innings,
                    "over_number": ball.over_number,
                }
            )

        eval_result = evaluate_completed_over(
            db,
            match_id=ball.match_id,
            innings=ball.innings,
            over_number=ball.over_number,
        )
        if eval_result is not None:
            extra_events.append(
                {
                    "type": "prediction_evaluated",
                    "match_id": eval_result.match_id,
                    "innings": eval_result.innings,
                    "over_number": eval_result.over_number,
                    "actual_runs": eval_result.actual_runs,
                    "actual_bucket": eval_result.actual_bucket,
                    "evaluated_count": eval_result.evaluated_count,
                }
            )
            leaderboard = get_match_leaderboard(db, eval_result.match_id)
            extra_events.append(
                {
                    "type": "leaderboard_updated",
                    "match_id": eval_result.match_id,
                    "leaderboard": [entry.model_dump() for entry in leaderboard],
                }
            )

    return created_balls, latest_score, extra_events


class DemoMatchSimulator:
    """Singleton-style background simulator for match ID 'demo' with duplicate-task protection."""

    def __init__(self, interval_seconds: float = 3.0) -> None:
        self.interval_seconds = interval_seconds
        self._task: asyncio.Task[None] | None = None
        self._lock = asyncio.Lock()
        self._stop_event = asyncio.Event()

    @property
    def is_running(self) -> bool:
        return self._task is not None and not self._task.done()

    async def start(self, session_factory: Callable[[], Session]) -> bool:
        """Start the background simulator loop if not already running.

        Returns True if a new task was started, False if one was already active.
        """
        async with self._lock:
            if self.is_running:
                return False
            self._stop_event.clear()
            self._task = asyncio.create_task(
                self._run_loop(session_factory),
                name="demo-match-simulator",
            )
            return True

    async def stop(self) -> None:
        """Gracefully stop the background simulator task on application shutdown."""
        async with self._lock:
            self._stop_event.set()
            if self._task is None:
                return
            if not self._task.done():
                self._task.cancel()
                try:
                    await self._task
                except asyncio.CancelledError:
                    pass
            self._task = None

    async def _run_loop(self, session_factory: Callable[[], Session]) -> None:
        logger.info("Demo match simulator started (interval=%.1fs).", self.interval_seconds)
        try:
            while not self._stop_event.is_set():
                try:
                    await asyncio.wait_for(
                        self._stop_event.wait(),
                        timeout=self.interval_seconds,
                    )
                    break
                except asyncio.TimeoutError:
                    pass

                db = session_factory()
                committed_balls: list[Ball] = []
                extra_events: list[dict] = []
                try:
                    committed_balls, _, extra_events = simulate_deliveries(
                        db, DEMO_MATCH_ID, count=1
                    )
                except Exception:
                    logger.exception("Error while simulating demo delivery.")
                finally:
                    db.close()

                for ball in committed_balls:
                    await ws_manager.publish_ball(ball)
                for ev in extra_events:
                    await ws_manager.publish_event(DEMO_MATCH_ID, ev)
                for ball in committed_balls:
                    schedule_ai_commentary(ball.id, DEMO_MATCH_ID, session_factory)
                    if ball.wicket:
                        schedule_wicket_notification(ball.id, session_factory)
        except asyncio.CancelledError:
            logger.info("Demo match simulator cancelled cleanly.")
            raise


demo_simulator = DemoMatchSimulator(interval_seconds=3.0)
