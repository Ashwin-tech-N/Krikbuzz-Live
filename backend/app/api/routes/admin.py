from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.api.deps import require_admin
from app.models.user import User

router = APIRouter(prefix="/admin", tags=["Admin Operations"])


class SimulatorTriggerRequest(BaseModel):
    match_id: str = Field(default="ind-aus-3rd-t20", min_length=1)
    deliveries: int = Field(default=1, ge=1, le=6)


@router.post("/simulator/trigger")
def trigger_match_simulator(
    payload: SimulatorTriggerRequest = SimulatorTriggerRequest(),
    admin_user: User = Depends(require_admin),
) -> dict:
    """Admin-only endpoint to trigger the live match ball-by-ball simulator."""
    return {
        "status": "triggered",
        "match_id": payload.match_id,
        "deliveries_simulated": payload.deliveries,
        "triggered_by": {
            "id": admin_user.id,
            "email": admin_user.email,
            "role": admin_user.role.value,
        },
    }


@router.get("/operations")
def get_match_operations(admin_user: User = Depends(require_admin)) -> dict:
    """Admin-only endpoint to inspect match operations state."""
    return {
        "status": "operational",
        "admin_id": admin_user.id,
        "active_simulators": ["ind-aus-3rd-t20"],
    }
