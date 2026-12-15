from datetime import datetime, timezone

CARRIER_RELIABILITY = {
    "DHL Freight": 0.95, "FedEx": 0.94, "Maersk": 0.92, "MSC": 0.88, "Local Haulage": 0.75,
}


def hours_until(eta_iso: str, now: datetime | None = None) -> float:
    now = now or datetime.now(timezone.utc)
    eta = datetime.fromisoformat(eta_iso.replace("Z", "+00:00"))
    if eta.tzinfo is None:
        eta = eta.replace(tzinfo=timezone.utc)
    return (eta - now).total_seconds() / 3600


def risk_score(distance_km: float, weight_kg: float, carrier: str, hours_to_eta: float, status: str) -> float:
    """Delay-risk score from 0 (safe) to 100 (very likely late)."""
    if status == "Delivered":
        return 0.0
    score = 10.0
    score += min(distance_km / 200, 30)
    score += min(weight_kg / 1000, 15)
    score += (1 - CARRIER_RELIABILITY.get(carrier, 0.8)) * 100
    if hours_to_eta < 0:
        score += 30
    elif hours_to_eta < 24:
        score += 15
    if status == "Delayed":
        score += 20
    return round(min(score, 100.0), 1)


def risk_level(score: float) -> str:
    return "Low" if score < 35 else "Medium" if score < 65 else "High"
