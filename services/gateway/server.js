import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";

const {
  PORT = 4000,
  JWT_SECRET = "dev-secret-change-me",
  SHIPMENT_URL = "http://localhost:5001",
  ANALYTICS_URL = "http://localhost:8000",
  ADMIN_USER = "admin",
  ADMIN_PASS = "admin123",
} = process.env;

const app = express();
app.use(cors());
app.use(express.json());

const requireAuth = (req, res, next) => {
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Sign in to continue" });
  }
};

async function forward(res, url, init) {
  try {
    const upstream = await fetch(url, init);
    const body = await upstream.text();
    res.status(upstream.status).type("application/json").send(body || "{}");
  } catch {
    res.status(502).json({ error: "A backend service is unavailable" });
  }
}

const json = (method, body) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

app.get("/health", (_req, res) => res.json({ status: "ok", service: "gateway" }));

app.post("/auth/login", (req, res) => {
  const { username, password } = req.body ?? {};
  if (username !== ADMIN_USER || password !== ADMIN_PASS) {
    return res.status(401).json({ error: "Wrong username or password" });
  }
  const token = jwt.sign({ sub: username, role: "admin" }, JWT_SECRET, { expiresIn: "8h" });
  res.json({ token });
});

app.get("/api/dashboard", requireAuth, (_req, res) => forward(res, `${ANALYTICS_URL}/summary`));
app.get("/api/shipments/:id/risk", requireAuth, (req, res) => forward(res, `${ANALYTICS_URL}/risk/${encodeURIComponent(req.params.id)}`));
app.post("/api/shipments", requireAuth, (req, res) => forward(res, `${SHIPMENT_URL}/api/shipments`, json("POST", req.body)));
app.patch("/api/shipments/:id/status", requireAuth, (req, res) =>
  forward(res, `${SHIPMENT_URL}/api/shipments/${encodeURIComponent(req.params.id)}/status`, json("PATCH", req.body)));

app.listen(PORT, () => console.log(`gateway listening on :${PORT}`));
