from dataclasses import dataclass
import re
from typing import Protocol

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.match import Ball, InningsScore, MatchStatus
from app.services.match_service import get_match_or_404
from app.services.scoring_engine import (
    InningsSummary,
    calculate_run_rate,
    compute_innings_summary,
    format_overs,
)

_MAX_INNINGS_BALLS_T20 = 120

_GREETING_PATTERN = re.compile(
    r"^(hi|hello|hey|hii+|good\s+(morning|afternoon|evening)|greetings|yo)\b[!?. ]*$",
    re.IGNORECASE,
)


@dataclass(slots=True)
class BatterStats:
    name: str
    runs: int = 0
    balls: int = 0
    fours: int = 0
    sixes: int = 0
    dismissed: bool = False
    wicket_type: str | None = None
    dismissed_by: str | None = None


@dataclass(slots=True)
class BowlerStats:
    name: str
    legal_balls: int = 0
    runs_conceded: int = 0
    wickets: int = 0
    wides: int = 0
    no_balls: int = 0

    @property
    def overs(self) -> str:
        return format_overs(self.legal_balls)


@dataclass(slots=True)
class MatchIntelligenceSnapshot:
    """Structured match state computed purely from persisted PostgreSQL records."""

    match_id: str
    match_name: str
    team_a: str
    team_b: str
    status: MatchStatus
    current_innings: int
    batting_team: str
    bowling_team: str
    innings_summaries: dict[int, InningsSummary]
    current_summary: InningsSummary
    all_balls: list[Ball]
    current_innings_balls: list[Ball]
    batters: dict[str, BatterStats]
    bowlers: dict[str, BowlerStats]
    wickets_fallen: list[str]
    target: int | None
    runs_required: int | None
    balls_remaining: int
    required_run_rate: float | None


class AIProvider(Protocol):
    """Local Match Intelligence interface (zero external API dependencies)."""

    async def answer_question(
        self, snapshot: MatchIntelligenceSnapshot, question: str
    ) -> str: ...


def _build_snapshot(db: Session, match_id: str) -> MatchIntelligenceSnapshot:
    match = get_match_or_404(db, match_id)

    all_balls = list(
        db.scalars(
            select(Ball)
            .where(Ball.match_id == match_id)
            .order_by(Ball.seq.asc())
        ).all()
    )

    innings_balls: dict[int, list[Ball]] = {}
    for ball in all_balls:
        innings_balls.setdefault(ball.innings, []).append(ball)

    innings_summaries: dict[int, InningsSummary] = {
        inn: compute_innings_summary(balls)
        for inn, balls in innings_balls.items()
    }

    current_inn = match.current_innings
    current_balls = innings_balls.get(current_inn, [])
    current_summary = innings_summaries.get(
        current_inn,
        compute_innings_summary([]),
    )

    batting_team = match.team_a if current_inn % 2 == 1 else match.team_b
    bowling_team = match.team_b if current_inn % 2 == 1 else match.team_a

    # Compute batter and bowler stats from persisted Ball rows
    batters: dict[str, BatterStats] = {}
    bowlers: dict[str, BowlerStats] = {}
    wickets_fallen: list[str] = []

    for b in current_balls:
        bat = batters.setdefault(b.batter, BatterStats(name=b.batter))
        bat.runs += b.runs_batter
        if b.extra_type != "wide":
            bat.balls += 1
        if b.runs_batter == 4 and b.extra_type is None:
            bat.fours += 1
        elif b.runs_batter == 6 and b.extra_type is None:
            bat.sixes += 1
        if b.wicket:
            bat.dismissed = True
            bat.wicket_type = b.wicket_type
            bat.dismissed_by = b.bowler
            wickets_fallen.append(
                f"{b.batter} ({b.wicket_type or 'out'} b {b.bowler}, {b.over_number}.{b.ball_number})"
            )

        bowl = bowlers.setdefault(b.bowler, BowlerStats(name=b.bowler))
        if b.extra_type not in ("wide", "no_ball"):
            bowl.legal_balls += 1
        if b.extra_type == "wide":
            bowl.wides += 1
        elif b.extra_type == "no_ball":
            bowl.no_balls += 1
        if b.extra_type not in ("bye", "leg_bye"):
            bowl.runs_conceded += b.runs_batter + b.extras
        if b.wicket and b.wicket_type != "run_out":
            bowl.wickets += 1

    target: int | None = None
    runs_required: int | None = None
    required_run_rate: float | None = None
    balls_remaining = max(0, _MAX_INNINGS_BALLS_T20 - current_summary.legal_balls)

    if current_inn >= 2 and 1 in innings_summaries:
        target = innings_summaries[1].total_runs + 1
        runs_required = max(0, target - current_summary.total_runs)
        required_run_rate = (
            calculate_run_rate(runs_required, balls_remaining)
            if balls_remaining > 0
            else 0.0
        )

    return MatchIntelligenceSnapshot(
        match_id=match.id,
        match_name=match.name,
        team_a=match.team_a,
        team_b=match.team_b,
        status=match.status,
        current_innings=current_inn,
        batting_team=batting_team,
        bowling_team=bowling_team,
        innings_summaries=innings_summaries,
        current_summary=current_summary,
        all_balls=all_balls,
        current_innings_balls=current_balls,
        batters=batters,
        bowlers=bowlers,
        wickets_fallen=wickets_fallen,
        target=target,
        runs_required=runs_required,
        balls_remaining=balls_remaining,
        required_run_rate=required_run_rate,
    )


def _find_mentioned_player(
    question_lower: str, snapshot: MatchIntelligenceSnapshot
) -> tuple[str | None, BatterStats | None, BowlerStats | None]:
    """Match full names or surname tokens from persisted batters/bowlers."""
    for name, stats in snapshot.batters.items():
        tokens = [t.strip(".").lower() for t in name.split() if len(t.strip(".")) >= 3]
        if name.lower() in question_lower or any(
            re.search(rf"\b{re.escape(tok)}\b", question_lower) for tok in tokens
        ):
            return name, stats, snapshot.bowlers.get(name)

    for name, bstats in snapshot.bowlers.items():
        tokens = [t.strip(".").lower() for t in name.split() if len(t.strip(".")) >= 3]
        if name.lower() in question_lower or any(
            re.search(rf"\b{re.escape(tok)}\b", question_lower) for tok in tokens
        ):
            return name, snapshot.batters.get(name), bstats

    return None, None, None


class LocalMatchIntelligenceEngine:
    """Deterministic, rule-based cricket match intelligence engine (no external AI)."""

    async def answer_question(
        self, snapshot: MatchIntelligenceSnapshot, question: str
    ) -> str:
        q = question.strip()
        q_lower = q.lower()
        s = snapshot.current_summary

        # 1. Greetings
        if _GREETING_PATTERN.match(q):
            return (
                "Hello! Ask the Match is built for cricket questions. "
                "You can ask about the live score, wickets, overs, run rate, chase equation, "
                "boundaries, batters, bowlers, or recent deliveries."
            )

        # 2. Player-specific queries (if a known player is mentioned)
        player_name, bat_stats, bowl_stats = _find_mentioned_player(q_lower, snapshot)
        if player_name is not None:
            parts: list[str] = []
            if bat_stats is not None:
                status_text = (
                    f"out ({bat_stats.wicket_type or 'dismissed'} b {bat_stats.dismissed_by})"
                    if bat_stats.dismissed
                    else "not out"
                )
                parts.append(
                    f"{bat_stats.name} has scored {bat_stats.runs} runs off {bat_stats.balls} balls "
                    f"({bat_stats.fours} fours, {bat_stats.sixes} sixes, {status_text})"
                )
            if bowl_stats is not None:
                parts.append(
                    f"{bowl_stats.name} has bowled {bowl_stats.overs} overs for "
                    f"{bowl_stats.runs_conceded} runs and {bowl_stats.wickets} wicket(s)"
                )
            if parts:
                return ". ".join(parts) + "."

        # 3. Last / previous delivery
        if any(
            phrase in q_lower
            for phrase in ("previous delivery", "last ball", "previous ball", "last delivery")
        ):
            if not snapshot.all_balls:
                return "No deliveries have been bowled in this match yet."
            last = snapshot.all_balls[-1]
            detail = f"{last.total_runs} run(s)"
            if last.extra_type:
                detail += f" ({last.extra_type})"
            if last.wicket:
                detail += f" and a WICKET ({last.wicket_type or 'out'})"
            return (
                f"Previous delivery (Innings {last.innings}, {last.over_number}.{last.ball_number}): "
                f"{last.bowler} to {last.batter} — {detail}. {last.commentary}"
            )

        # 4. Last over summary
        if any(
            phrase in q_lower
            for phrase in ("last over", "previous over", "recent over", "what happened in over")
        ):
            if not snapshot.current_innings_balls:
                return "No overs have been bowled in the current innings yet."
            latest_over_num = snapshot.current_innings_balls[-1].over_number
            target_over = latest_over_num - 1 if (
                latest_over_num > 0 and s.legal_balls % 6 == 0
            ) else latest_over_num
            # If current over has < 6 legal balls and a previous over exists, summarize the completed one
            current_over_legal = sum(
                1
                for b in snapshot.current_innings_balls
                if b.over_number == latest_over_num and b.extra_type not in ("wide", "no_ball")
            )
            if current_over_legal < 6 and latest_over_num > 0:
                target_over = latest_over_num - 1

            over_balls = [
                b for b in snapshot.current_innings_balls if b.over_number == target_over
            ]
            over_runs = sum(b.total_runs for b in over_balls)
            over_wickets = sum(1 for b in over_balls if b.wicket)
            bowlers_in_over = ", ".join(dict.fromkeys(b.bowler for b in over_balls))
            return (
                f"In over {target_over + 1} (bowled by {bowlers_in_over}), "
                f"{snapshot.batting_team} scored {over_runs} run(s) and lost {over_wickets} wicket(s) "
                f"across {len(over_balls)} deliveries."
            )

        # 5. Runs required to win / target / chase
        if any(
            phrase in q_lower
            for phrase in ("runs needed", "runs required", "need to win", "required to win", "target")
        ):
            if snapshot.target is None or snapshot.runs_required is None:
                return (
                    f"{snapshot.batting_team} are {s.total_runs}/{s.wickets} after {s.overs} overs "
                    f"in the 1st innings, so a target and runs required to win have not been set yet."
                )
            return (
                f"{snapshot.batting_team} need {snapshot.runs_required} runs from "
                f"{snapshot.balls_remaining} balls to reach the target of {snapshot.target} "
                f"(required run rate: {snapshot.required_run_rate:.2f})."
            )

        # 6. Balls remaining / overs left
        if (
            ("ball" in q_lower or "over" in q_lower)
            and any(word in q_lower for word in ("remaining", "left"))
        ):
            return (
                f"There are {snapshot.balls_remaining} legal balls "
                f"({format_overs(snapshot.balls_remaining)} overs) remaining in innings "
                f"{snapshot.current_innings}."
            )

        # 7. Boundaries
        if any(word in q_lower for word in ("boundary", "boundaries", "fours", "sixes")):
            total_b = s.fours + s.sixes
            return (
                f"{snapshot.batting_team} have hit {total_b} boundaries in innings "
                f"{snapshot.current_innings}: {s.fours} four(s) and {s.sixes} six(es)."
            )

        # 8. Wickets fallen
        if any(word in q_lower for word in ("wicket", "wickets", "dismissed", "out")):
            if s.wickets == 0:
                return (
                    f"No wickets have fallen yet in innings {snapshot.current_innings} "
                    f"({snapshot.batting_team} {s.total_runs}/0 in {s.overs} overs)."
                )
            details = "; ".join(snapshot.wickets_fallen)
            return (
                f"{s.wickets} wicket(s) have fallen in innings {snapshot.current_innings}: {details}."
            )

        # 9. Run rate
        if any(phrase in q_lower for phrase in ("run rate", "crr", "rrr", "scoring rate")):
            msg = (
                f"The current run rate for {snapshot.batting_team} is {s.run_rate:.2f} "
                f"runs per over ({s.total_runs}/{s.wickets} in {s.overs} overs)."
            )
            if snapshot.required_run_rate is not None:
                msg += f" Required run rate: {snapshot.required_run_rate:.2f}."
            return msg

        # 10. Who is batting
        if any(phrase in q_lower for phrase in ("who is batting", "current batter", "batters", "batsman")):
            if not snapshot.current_innings_balls:
                return "No deliveries have been bowled yet, so no active batter is recorded."
            active = [b for b in snapshot.batters.values() if not b.dismissed]
            if not active:
                last_b = snapshot.current_innings_balls[-1].batter
                st = snapshot.batters[last_b]
                return f"All batters are out; last batter was {st.name} ({st.runs} off {st.balls})."
            summary = ", ".join(f"{b.name} ({b.runs} off {b.balls})" for b in active[-2:])
            return f"Currently batting for {snapshot.batting_team}: {summary}."

        # 11. Who is bowling
        if any(phrase in q_lower for phrase in ("who is bowling", "current bowler", "bowler")):
            if not snapshot.current_innings_balls:
                return "No deliveries have been bowled yet, so no active bowler is recorded."
            last_bowler = snapshot.current_innings_balls[-1].bowler
            bst = snapshot.bowlers[last_bowler]
            return (
                f"Current bowler is {bst.name} ({bst.overs} overs, "
                f"{bst.runs_conceded} runs, {bst.wickets} wicket(s))."
            )

        # 12. Current score / overs / innings status
        if any(
            phrase in q_lower
            for phrase in ("score", "overs", "innings", "status", "how many runs")
        ):
            return (
                f"{snapshot.batting_team} are currently {s.total_runs}/{s.wickets} "
                f"after {s.overs} overs in innings {snapshot.current_innings} "
                f"(status: {snapshot.status.value}, run rate: {s.run_rate:.2f})."
            )

        # 13. Fallback for unsupported / unavailable questions (never fabricate)
        return (
            "This cannot be determined from the available match data. "
            "Ask the Match can answer questions about the live score, wickets, overs, "
            "run rate, runs required, balls remaining, boundaries, batters, bowlers, "
            "and recent deliveries."
        )


def build_grounded_match_context(db: Session, match_id: str) -> str:
    """Return a concise text summary of the persisted match state (used for diagnostics/tests)."""
    snap = _build_snapshot(db, match_id)
    s = snap.current_summary
    base = (
        f"Match: {snap.match_name} ({snap.status.value}) | "
        f"Innings {snap.current_innings}: {snap.batting_team} {s.total_runs}/{s.wickets} "
        f"in {s.overs} overs (RR {s.run_rate:.2f})"
    )
    if snap.target is not None and snap.runs_required is not None:
        base += (
            f" | Target {snap.target}. {snap.runs_required} runs needed from "
            f"{snap.balls_remaining} balls"
        )
    return base


async def answer_match_question(
    db: Session,
    *,
    match_id: str,
    question: str,
    provider: AIProvider | None = None,
) -> tuple[str, str]:
    """Answer a user's match question using the local Match Intelligence Engine."""
    cleaned = question.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Question cannot be empty.",
        )

    snapshot = _build_snapshot(db, match_id)
    engine = provider or _default_ai_provider
    answer = await engine.answer_question(snapshot, cleaned)
    return answer, "live_match_data"


_default_ai_provider = LocalMatchIntelligenceEngine()


def get_ai_provider() -> AIProvider:
    """FastAPI dependency returning the local Match Intelligence Engine."""
    return _default_ai_provider
