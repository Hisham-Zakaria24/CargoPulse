"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { api, getToken, setToken } from "../lib/api";

type Row = {
  id: string; origin: string; destination: string; carrier: string; status: string;
  weightKg: number; distanceKm: number; etaUtc: string; risk: number; level: "Low" | "Medium" | "High";
};
type Data = { total: number; byStatus: Record<string, number>; avgRisk: number; highRisk: number; shipments: Row[] };

const STATUSES = ["Booked", "InTransit", "Delayed", "Delivered"];
const CARRIERS = ["Maersk", "MSC", "DHL Freight", "FedEx", "Local Haulage"];
const label = (s: string) => (s === "InTransit" ? "In transit" : s);

function eta(iso: string) {
  const h = (new Date(iso).getTime() - Date.now()) / 36e5;
  if (h < 0) return `${Math.round(-h / 24) || "<1"} day(s) overdue`;
  return h < 48 ? `in ${Math.round(h)} h` : `in ${Math.round(h / 24)} days`;
}

export default function Home() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api<Data>("/api/dashboard"));
      setError("");
    } catch (e) {
      if ((e as Error).message === "unauthorized") setAuthed(false);
      else setError((e as Error).message);
    }
  }, []);

  useEffect(() => { setAuthed(!!getToken()); }, []);
  useEffect(() => {
    if (!authed) return;
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [authed, load]);

  if (authed === null) return null;
  if (!authed) return <Login onDone={() => setAuthed(true)} />;

  async function setStatus(id: string, status: string) {
    try { await api(`/api/shipments/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); load(); }
    catch (e) { setError((e as Error).message); }
  }

  return (
    <main className="wrap">
      <header className="top">
        <h1>CargoPulse</h1>
        <button className="ghost" onClick={() => { setToken(""); setAuthed(false); }}>Sign out</button>
      </header>

      {error && <p className="error" role="alert">{error}</p>}

      {data && (
        <>
          <section className="tally" aria-label="Fleet summary">
            <div><b>{data.total}</b><span>shipments</span></div>
            <div><b>{data.byStatus.InTransit ?? 0}</b><span>in transit</span></div>
            <div className={data.highRisk ? "warn" : ""}><b>{data.highRisk}</b><span>likely to be late</span></div>
            <div><b>{data.avgRisk}</b><span>average delay risk</span></div>
          </section>

          <section className="board">
            <table>
              <thead>
                <tr><th>Shipment</th><th>Route</th><th>Carrier</th><th>Arrival</th><th>Delay risk</th><th>Status</th></tr>
              </thead>
              <tbody>
                {data.shipments.map((s) => (
                  <tr key={s.id}>
                    <td className="id">{s.id}</td>
                    <td>{s.origin} to {s.destination}<small>{s.distanceKm.toLocaleString()} km, {(s.weightKg / 1000).toFixed(1)} t</small></td>
                    <td>{s.carrier}</td>
                    <td>{s.status === "Delivered" ? "Delivered" : eta(s.etaUtc)}</td>
                    <td>
                      <div className={`bar ${s.level}`} role="img" aria-label={`${s.level} risk, ${s.risk} out of 100`}>
                        <i style={{ width: `${s.risk}%` }} />
                      </div>
                      <small>{s.level}, {s.risk}</small>
                    </td>
                    <td>
                      <select value={s.status} onChange={(e) => setStatus(s.id, e.target.value)} aria-label={`Status of ${s.id}`}>
                        {STATUSES.map((st) => <option key={st} value={st}>{label(st)}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <NewShipment onCreated={load} onError={setError} />
        </>
      )}
    </main>
  );
}

function NewShipment({ onCreated, onError }: { onCreated: () => void; onError: (m: string) => void }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const form = e.currentTarget;
    try {
      await api("/api/shipments", {
        method: "POST",
        body: JSON.stringify({
          origin: f.get("origin"), destination: f.get("destination"), carrier: f.get("carrier"),
          weightKg: Number(f.get("weightKg")), distanceKm: Number(f.get("distanceKm")),
        }),
      });
      form.reset();
      onCreated();
    } catch (err) { onError((err as Error).message); }
  }
  return (
    <form className="new" onSubmit={submit}>
      <h2>Book a shipment</h2>
      <label>From<input name="origin" required /></label>
      <label>To<input name="destination" required /></label>
      <label>Carrier<select name="carrier">{CARRIERS.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label>Weight (kg)<input name="weightKg" type="number" min="1" required /></label>
      <label>Distance (km)<input name="distanceKm" type="number" min="1" required /></label>
      <button type="submit">Book shipment</button>
    </form>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [err, setErr] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const { token } = await api<{ token: string }>("/auth/login", {
        method: "POST", body: JSON.stringify({ username: f.get("username"), password: f.get("password") }),
      });
      setToken(token);
      onDone();
    } catch (e2) { setErr((e2 as Error).message); }
  }
  return (
    <main className="login">
      <form onSubmit={submit}>
        <h1>CargoPulse</h1>
        <p>See which shipments are at risk of arriving late.</p>
        <label>Username<input name="username" defaultValue="admin" required /></label>
        <label>Password<input name="password" type="password" defaultValue="admin123" required /></label>
        {err && <p className="error" role="alert">{err}</p>}
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}
