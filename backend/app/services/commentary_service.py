import asyncio
import logging
from typing import Callable

from sqlalchemy.orm import Session

from app.models.match import Ball

logger = logging.getLogger(__name__)

_WICKET_TEMPLATES = (
    "OUT! {bowler} strikes — {batter} is dismissed ({wtype})! A crucial breakthrough for the bowling side.",
    "WICKET! {bowler} gets {batter} ({wtype}). Huge moment in the innings!",
    "GONE! {batter} has to walk back ({wtype}) off {bowler}.",
)

_WIDE_TEMPLATES = (
    "Wide delivery by {bowler} to {batter}. An extra run for the batting side.",
    "Wayward down the leg/off side from {bowler}, signaled wide (+{extras}).",
)

_NO_BALL_TEMPLATES = (
    "No-ball called against {bowler}! The batting side gets an extra delivery and +{total} run(s).",
    "No-ball! Overstepped by {bowler}, free hit coming up for {batter} (+{total} run(s)).",
)

_BYE_TEMPLATES = (
    "{bowler} to {batter}, {extras} bye(s) sneaked past the keeper.",
    "Good running! {batter} steals {extras} bye(s) off {bowler}.",
)

_LEG_BYE_TEMPLATES = (
    "{bowler} to {batter}, {extras} leg-bye(s) off the pads.",
    "Deflected off the pad, {batter} collects {extras} leg-bye(s) against {bowler}.",
)

_SIX_TEMPLATES = (
    "SIX! {batter} launches {bowler} cleanly — a powerful strike clears the boundary!",
    "MAXIMUM! {batter} sends {bowler} soaring into the stands for six!",
    "HUGE SIX! Effortless lofted drive by {batter} off {bowler}.",
)

_FOUR_TEMPLATES = (
    "FOUR! Excellent timing by {batter} off {bowler} and the ball races to the boundary.",
    "CRACKED FOR FOUR! {batter} pierces the gap off {bowler}.",
    "BOUNDARY! {batter} finds the fence with precision against {bowler}.",
)

_DOT_TEMPLATES = (
    "No run. {bowler} keeps {batter} under pressure with a tight line.",
    "Dot ball — {batter} defends solidly against {bowler}.",
    "Well bowled by {bowler}, {batter} cannot find a gap.",
)

_RUN_TEMPLATES = (
    "{bowler} to {batter}, {runs} run(s) worked cleanly into the gap.",
    "Smart rotation of strike: {batter} picks up {runs} run(s) off {bowler}.",
    "{batter} nudges {bowler} into the outfield for {runs} run(s).",
)


def generate_local_ball_commentary(ball: Ball) -> str:
    """Generate varied, deterministic cricket commentary from persisted Ball data."""
    idx = ball.seq
    if ball.wicket:
        tpl = _WICKET_TEMPLATES[idx % len(_WICKET_TEMPLATES)]
        return tpl.format(
            bowler=ball.bowler,
            batter=ball.batter,
            wtype=ball.wicket_type or "out",
        )

    if ball.extra_type == "wide":
        tpl = _WIDE_TEMPLATES[idx % len(_WIDE_TEMPLATES)]
        return tpl.format(bowler=ball.bowler, batter=ball.batter, extras=ball.extras)

    if ball.extra_type == "no_ball":
        tpl = _NO_BALL_TEMPLATES[idx % len(_NO_BALL_TEMPLATES)]
        return tpl.format(
            bowler=ball.bowler,
            batter=ball.batter,
            total=ball.total_runs,
        )

    if ball.extra_type == "bye":
        tpl = _BYE_TEMPLATES[idx % len(_BYE_TEMPLATES)]
        return tpl.format(bowler=ball.bowler, batter=ball.batter, extras=ball.extras)

    if ball.extra_type == "leg_bye":
        tpl = _LEG_BYE_TEMPLATES[idx % len(_LEG_BYE_TEMPLATES)]
        return tpl.format(bowler=ball.bowler, batter=ball.batter, extras=ball.extras)

    if ball.runs_batter == 6:
        tpl = _SIX_TEMPLATES[idx % len(_SIX_TEMPLATES)]
        return tpl.format(bowler=ball.bowler, batter=ball.batter)

    if ball.runs_batter == 4:
        tpl = _FOUR_TEMPLATES[idx % len(_FOUR_TEMPLATES)]
        return tpl.format(bowler=ball.bowler, batter=ball.batter)

    if ball.runs_batter == 0:
        tpl = _DOT_TEMPLATES[idx % len(_DOT_TEMPLATES)]
        return tpl.format(bowler=ball.bowler, batter=ball.batter)

    tpl = _RUN_TEMPLATES[idx % len(_RUN_TEMPLATES)]
    return tpl.format(
        bowler=ball.bowler,
        batter=ball.batter,
        runs=ball.runs_batter,
    )


async def persist_ai_commentary_for_ball(
    ball_id: int,
    match_name: str,
    session_factory: Callable[[], Session],
    generator: Callable[[Ball], str] | None = None,
) -> None:
    """Generate local commentary asynchronously and persist to Ball.ai_commentary.

    Never raises or blocks score persistence / WebSocket broadcasting on failure.
    """
    gen_fn = generator or generate_local_ball_commentary

    db = session_factory()
    try:
        ball = db.get(Ball, ball_id)
        if ball is None:
            return
        commentary_line = gen_fn(ball)
        ball.ai_commentary = commentary_line
        db.commit()
    except Exception:
        logger.warning(
            "Local commentary persistence failed for ball_id=%s; continuing live scoring.",
            ball_id,
        )
    finally:
        db.close()


def schedule_ai_commentary(
    ball_id: int,
    match_name: str,
    session_factory: Callable[[], Session],
) -> asyncio.Task[None]:
    """Schedule non-blocking local commentary persistence on the running event loop."""
    return asyncio.create_task(
        persist_ai_commentary_for_ball(
            ball_id=ball_id,
            match_name=match_name,
            session_factory=session_factory,
        ),
        name=f"local-commentary-ball-{ball_id}",
    )
