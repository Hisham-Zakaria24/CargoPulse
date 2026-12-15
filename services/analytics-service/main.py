import os
from collections import Counter

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from scoring import hours_until, risk_level, risk_score

SHIPMENT_URL = os.getenv("SHIPMENT_URL", "http://localhost:5001")

app = FastAPI(title="CargoPulse Analytics", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def enrich(s: dict) -> dict:
    score = risk_score(s["distanceKm"], s["weightKg"], s["carrier"], hours_until(s["etaUtc"]), s["status"])
    return {**s, "risk": score, "level": risk_level(score)}


async def fetch_shipments() -> list[dict]:
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            r = await client.get(f"{SHIPMENT_URL}/api/shipments")
            r.raise_for_status()
            return r.json()
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="Shipment service unavailable")


@app.get("/health")
def health():
    return {"status": "ok", "service": "analytics-service"}


@app.get("/summary")
async def summary():
    rows = [enrich(s) for s in await fetch_shipments()]
    active = [r for r in rows if r["status"] != "Delivered"]
    return {
        "total": len(rows),
        "byStatus": dict(Counter(r["status"] for r in rows)),
        "avgRisk": round(sum(r["risk"] for r in active) / len(active), 1) if active else 0,
        "highRisk": sum(1 for r in active if r["level"] == "High"),
        "shipments": sorted(rows, key=lambda r: r["risk"], reverse=True),
    }


@app.get("/risk/{shipment_id}")
async def risk(shipment_id: str):
    for s in await fetch_shipments():
        if s["id"] == shipment_id:
            return enrich(s)
    raise HTTPException(status_code=404, detail=f"Shipment {shipment_id} not found")
