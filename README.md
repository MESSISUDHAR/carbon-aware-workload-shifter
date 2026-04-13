# Carbon-Aware Workload Shifter (AWS-based)

MVP-grade full-stack system that schedules workloads across AWS regions and time windows to reduce carbon emissions while balancing latency, cost, and deadlines.

## Stack

- Backend: Node.js + Express
- Database: PostgreSQL
- Frontend: React (Vite) + Recharts

## Modules Implemented

- Data ingestion service (Electricity Maps API with resilient mock fallback)
- PostgreSQL storage for regions, carbon time-series, workloads, and simulation results
- Two-stage decision engine (region + time selection)
- Workload simulation (baseline vs optimized)
- API layer for recommendations, simulation, metadata, and reporting
- Professional dashboard UI for inputs, recommendations, charts, and results table

## Database Tables

- `regions`
- `carbon_data`
- `workloads`
- `simulation_results`

Schema is auto-created on backend startup.

## Run Locally

### 1) Prerequisites

- Node.js 18+
- PostgreSQL running locally

### 2) Configure backend env

Copy `backend/.env.example` to `backend/.env` and update values.

### 3) Start backend

```bash
npm run backend:dev
```

Backend starts on `http://localhost:4000`.

### 4) Start frontend

```bash
npm run frontend:dev
```

Frontend starts on `http://localhost:5173`.

## Core API Endpoints

- `GET /health`
- `GET /api/meta/regions`
- `GET /api/meta/carbon-timeseries`
- `POST /api/workloads/recommend`
- `POST /api/workloads/simulate`
- `GET /api/workloads/results`

## Decision Logic

For each candidate `(region, time)`:

`score = w1*normalized(carbon) + w2*normalized(latency) + w3*normalized(cost)`

Default weights:

- Carbon: `0.60`
- Latency: `0.25`
- Cost: `0.15`

Constraints reject options when:

- workload completion exceeds deadline
- latency exceeds workload threshold
- type is `api` (treated as real-time, no delay slots)
