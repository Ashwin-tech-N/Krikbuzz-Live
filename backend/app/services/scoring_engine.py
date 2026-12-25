from dataclasses import dataclass
from typing import Iterable, Protocol

ILLEGAL_EXTRA_TYPES = frozenset({"wide", "no_ball"})
LEGAL_EXTRA_TYPES = frozenset({"bye", "leg_bye"})
VALID_EXTRA_TYPES = ILLEGAL_EXTRA_TYPES | LEGAL_EXTRA_TYPES


class BallLike(Protocol):
    """Minimal protocol for a delivery object used in scoring calculations."""

    runs_batter: int
    extras: int
    total_runs: int
    wicket: bool
    extra_type: str | None


@dataclass(frozen=True, slots=True)
class InningsSummary:
    """Exact cricket scoreboard state computed using integer legal-ball counts."""

    total_runs: int
    wickets: int
    legal_balls: int
    overs: str
    run_rate: float
    fours: int
    sixes: int
    total_extras: int


def is_legal_delivery(extra_type: str | None) -> bool:
    """Return True if the delivery counts toward the 6-ball over.

    Wides and no-balls do NOT count as legal balls.
    Byes, leg-byes, and normal deliveries DO count as legal balls.
    """
    if extra_type is None:
        return True
    if extra_type not in VALID_EXTRA_TYPES:
        raise ValueError(f"Unsupported extra_type: {extra_type!r}")
    return extra_type not in ILLEGAL_EXTRA_TYPES


def format_overs(legal_balls: int) -> str:
    """Format integer legal_balls into cricket overs notation (e.g., 14 -> '2.2').

    Uses integer division and modulo to avoid floating-point inaccuracies.
    """
    if legal_balls < 0:
        raise ValueError("legal_balls cannot be negative.")
    completed_overs = legal_balls // 6
    balls_in_over = legal_balls % 6
    return f"{completed_overs}.{balls_in_over}"


def calculate_run_rate(total_runs: int, legal_balls: int) -> float:
    """Calculate runs per over using exact integer legal_balls."""
    if legal_balls <= 0:
        return 0.0
    return round((total_runs * 6) / legal_balls, 2)


def compute_over_and_ball(legal_balls_before: int) -> tuple[int, int]:
    """Compute (over_number, ball_number) for the upcoming delivery.

    over_number is 0-indexed (0 for the first over) and ball_number is 1..6,
    so f'{over_number}.{ball_number}' produces standard commentary labels ('0.1'..'0.6').
    """
    if legal_balls_before < 0:
        raise ValueError("legal_balls_before cannot be negative.")
    return (legal_balls_before // 6, (legal_balls_before % 6) + 1)


def compute_delivery_totals(
    runs_batter: int,
    extras: int,
    extra_type: str | None,
) -> tuple[int, bool]:
    """Validate delivery runs/extras and return (total_runs, counts_as_legal_ball)."""
    if runs_batter < 0 or extras < 0:
        raise ValueError("runs_batter and extras must be non-negative.")

    legal = is_legal_delivery(extra_type)

    if extra_type == "wide" and extras < 1:
        raise ValueError("A wide delivery must award at least 1 extra run.")
    if extra_type == "no_ball" and extras < 1:
        raise ValueError("A no-ball delivery must award at least 1 extra run.")
    if extra_type in LEGAL_EXTRA_TYPES:
        if runs_batter != 0:
            raise ValueError(f"{extra_type} deliveries cannot credit runs to the batter.")
        if extras < 1:
            raise ValueError(f"A {extra_type} delivery must award at least 1 extra run.")

    return (runs_batter + extras, legal)


def compute_innings_summary(deliveries: Iterable[BallLike]) -> InningsSummary:
    """Aggregate an innings' deliveries into an exact InningsSummary."""
    total_runs = 0
    wickets = 0
    legal_balls = 0
    fours = 0
    sixes = 0
    total_extras = 0

    for ball in deliveries:
        expected_total, legal = compute_delivery_totals(
            runs_batter=ball.runs_batter,
            extras=ball.extras,
            extra_type=ball.extra_type,
        )
        # Prefer consistent sum of runs_batter + extras
        total_runs += expected_total
        total_extras += ball.extras

        if legal:
            legal_balls += 1

        if ball.wicket:
            wickets = min(10, wickets + 1)

        if ball.runs_batter == 4 and ball.extra_type is None:
            fours += 1
        elif ball.runs_batter == 6 and ball.extra_type is None:
            sixes += 1

    return InningsSummary(
        total_runs=total_runs,
        wickets=wickets,
        legal_balls=legal_balls,
        overs=format_overs(legal_balls),
        run_rate=calculate_run_rate(total_runs, legal_balls),
        fours=fours,
        sixes=sixes,
        total_extras=total_extras,
    )
