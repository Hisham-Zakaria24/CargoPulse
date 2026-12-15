# CargoPulse

Shipment tracking with delay-risk scoring. Four services, one per stack:

| Service | Stack | Port | Job |
|---|---|---|---|
| web | Next.js 14 (TypeScript) | 3000 | Dashboard, booking form, status updates |
| gateway | Node.js + Express | 4000 | JWT login, single entry point, request routing |
| shipment-service | .NET 8 Minimal API | 5001 | Shipment CRUD and status changes |
| analytics-service | Python FastAPI | 8000 | Delay-risk scoring and fleet summary |

Browser -> gateway -> (shipment-service | analytics-service -> shipment-service)

## Run everything
    docker compose up --build
Open http://localhost:3000 and sign in with `admin` / `admin123`.

## Run without Docker (4 terminals)
    cd services/shipment-service && dotnet run --urls http://localhost:5001
    cd services/analytics-service && pip install -r requirements.txt && uvicorn main:app --port 8000
    cd services/gateway && npm install && npm start
    cd web && npm install && npm run dev

## Tests
    cd services/analytics-service && pytest

## Before production
- Set `JWT_SECRET`, `ADMIN_USER`, `ADMIN_PASS` through environment variables.
- Swap the in-memory `ShipmentStore` for PostgreSQL (EF Core).
- Add rate limiting and HTTPS at the gateway.
