import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from scoring import risk_score, risk_level


def test_delivered_is_zero():
    assert risk_score(5000, 20000, "MSC", -10, "Delivered") == 0


def test_overdue_delayed_is_high():
    s = risk_score(10000, 24000, "MSC", -24, "Delayed")
    assert s >= 65 and risk_level(s) == "High"


def test_short_reliable_trip_is_low():
    s = risk_score(500, 1000, "DHL Freight", 72, "InTransit")
    assert risk_level(s) == "Low"
