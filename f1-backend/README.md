# F1 Race Replay Backend

Production-ready FastAPI backend for serving F1 telemetry data.

## Project Structure

```
f1-backend/
├── app/
│   ├── __init__.py
│   ├── main.py              # FastAPI application & routes
│   ├── models.py            # Pydantic models
│   └── services/
│       ├── __init__.py
│       └── race_logic.py    # Core F1 data processing
├── computed_data/           # Cached processed race data
├── .fastf1-cache/           # FastF1 raw data cache
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
└── README.md
```

## Quick Start

### Option 1: Docker (Recommended)

```bash
# Build and run with Docker Compose
docker-compose up --build

# API will be available at http://localhost:8000
```

### Option 2: Local Development

```bash
# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Run the server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## API Endpoints

### Health Check
```
GET /health
```

### Get Race Data
```
GET /api/race/{year}/{gp_location}
```

**Parameters:**
- `year`: Race year (2018-2025)
- `gp_location`: Grand Prix identifier (e.g., 'Monaco', 'Monza', 'Bahrain')

**Example:**
```bash
curl http://localhost:8000/api/race/2023/Monaco
```

### Get Race Schedule
```
GET /api/schedule/{year}
```

### Legacy Demo Endpoint
```
GET /api/race-data
```
Returns demo data for frontend testing.

## API Documentation

- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

## CORS Configuration

The API is configured to accept requests from:
- `http://localhost:5173` (Vite)
- `http://localhost:3000` (CRA/Next.js)

## Caching

- **FastF1 Cache**: Raw telemetry data is cached in `.fastf1-cache/`
- **Computed Data**: Processed race data is cached in `computed_data/`

First request for a race may take 1-3 minutes. Subsequent requests are instant.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `FASTF1_CACHE_DIR` | `.fastf1-cache` | FastF1 cache directory |
| `COMPUTED_DATA_DIR` | `computed_data` | Processed data cache |

## License

MIT
