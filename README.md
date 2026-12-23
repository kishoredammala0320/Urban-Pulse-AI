# Urban Pulse AI — ICCC Spatial Engine (SIH 2026)

An edge-AI road hazard detection and smart-city **Integrated Command and Control Center (ICCC)** platform. Moving vehicles run local YOLOv8 pothole detection, stream road-snapped GPS telemetry and cropped hazard snapshots to a FastAPI spatial backend, and display real-time role-isolated alerts on an interactive React + Leaflet GIS dashboard.

---

## Features

- **Edge AI Pothole Detection (`detect_real.py`)**
  - Runs YOLOv8 pothole detection on dashcam video (`road_sample.mp4`) or a live webcam (`--video 0`).
  - Streams road-snapped moving vehicle telemetry (`BUS-101`) and cropped JPEG snapshots instead of raw video, reducing network bandwidth.
- **FastAPI Spatial & RBAC Backend (`backend/main.py`)**
  - **Haversine Spatial Deduplication**: Clusters repeat sightings within 85 meters and escalates severity (`LOW` → `MEDIUM` → `HIGH`, `CRITICAL` for traffic/accidents).
  - **Strict Role Isolation**: Separates `MUNICIPAL` (potholes, garbage, road damage) and `TRAFFIC` (accidents, blockages, signals, crashes) tickets at both the query and resolution endpoints.
  - **Hazard-Aware Route Scoring (`POST /api/iccc/route`)**: Evaluates OSRM road routes against active open hazards to recommend the safest path.
  - **Urban Pulse AI Assistant (`POST /api/iccc/chat`)**: Uses Gemini (`gemini-2.5-flash`) with multi-key rotation from `.env` and a local rule-based fallback.
- **Interactive React + Leaflet Portal (`frontend/src/App.jsx`)**
  - **Municipal Officer** (`muni_officer` / `muni123`): Views and resolves municipal infrastructure/garbage tickets.
  - **Traffic Police** (`traffic_cop` / `traffic123`): Views and resolves traffic/accident tickets.
  - **Public Citizen** (`citizen` / `citizen123`): Views all active alerts, plans the **Best Safe Route**, reports incidents (GPS or click-on-map + optional photo) with Emergency SOS links, confirms active hazards, filters by category, and tracks **My Reports**.

---

## Project Structure

```text
SIH/
├── backend/
│   ├── main.py              # FastAPI server, SQLite spatial engine, RBAC & routing
│   ├── .env.example         # Environment variable template
│   └── snapshots/           # Saved cropped hazard images (gitignored)
├── frontend/
│   ├── index.html
│   ├── package.json
│   └── src/
│       ├── App.jsx          # React + Leaflet GIS dashboard
│       └── main.jsx
├── weights/
│   └── best.pt              # Fallback local YOLO weights
├── detect_real.py           # Edge AI pothole detector + road-snapped GPS telemetry
├── road_sample.mp4          # Sample road footage for demo
└── .gitignore
```

---

## Setup & Running Locally

### 1. Configure Environment Variables
Copy `backend/.env.example` to `backend/.env` and add your Gemini API key(s):

```powershell
Copy-Item backend\.env.example backend\.env
```

Edit `backend/.env`:
```env
GEMINI_API_KEYS=your_gemini_api_key_1,your_gemini_api_key_2
```

### 2. Start the Backend (FastAPI)
From `backend/`:
```powershell
cd backend
uvicorn main:app --reload
```
Backend runs at `http://127.0.0.1:8000`.

### 3. Start the Frontend (React + Vite)
From `frontend/`:
```powershell
cd frontend
npm install
npm run dev
```
Open the local URL printed by Vite (typically `http://localhost:5173`).

### 4. Start the Edge AI Video Stream
From the project root:
```powershell
python detect_real.py
```
Optional flags:
- Live webcam: `python detect_real.py --video 0`
- Custom video / vehicle ID: `python detect_real.py --video road_sample.mp4 --vehicle-id BUS-101`
