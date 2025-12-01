"""
F1 Race Replay API - Main Application

FastAPI application serving F1 telemetry data for race replay visualization.
"""

import logging
from contextlib import asynccontextmanager
from typing import Any, Dict

from fastapi import FastAPI, HTTPException, Path
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.models import (
    ErrorResponse,
    HealthResponse,
    RaceDataResponse,
    RaceScheduleResponse,
)
from app.services.race_logic import get_available_races, process_race_data

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan handler."""
    logger.info("🏎️  F1 Race Replay API starting up...")
    yield
    logger.info("🏁 F1 Race Replay API shutting down...")


# Create FastAPI application
app = FastAPI(
    title="F1 Race Replay API",
    description="API for serving F1 telemetry data for race replay visualization",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    responses={
        404: {"model": ErrorResponse, "description": "Race not found"},
        500: {"model": ErrorResponse, "description": "Internal server error"},
    },
)

# CORS Configuration - Allow frontend origins
ALLOWED_ORIGINS = [
    "http://localhost:5173",  # Vite default
    "http://localhost:5174",  # Vite alternate port
    "http://localhost:3000",  # Create React App / Next.js default
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://127.0.0.1:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.get(
    "/health",
    response_model=HealthResponse,
    tags=["System"],
    summary="Health check endpoint",
)
async def health_check() -> HealthResponse:
    """
    Health check endpoint for container orchestration and monitoring.
    """
    return HealthResponse(
        status="healthy",
        version="1.0.0",
        service="f1-race-replay-api",
    )


@app.get(
    "/api/race/{year}/{gp_location}",
    response_model=RaceDataResponse,
    tags=["Race Data"],
    summary="Get race telemetry data",
    responses={
        200: {"description": "Race data retrieved successfully"},
        404: {"model": ErrorResponse, "description": "Race not found"},
        500: {"model": ErrorResponse, "description": "Failed to process race data"},
    },
)
async def get_race_data(
    year: int = Path(..., ge=2018, le=2025, description="Race year (2018-2025)"),
    gp_location: str = Path(..., min_length=1, description="Grand Prix identifier (e.g., 'Monaco', 'Monza')"),
) -> Dict[str, Any]:
    """
    Get processed F1 race telemetry data for visualization.
    
    This endpoint fetches race data from FastF1, processes it through
    interpolation to synchronize all driver positions, and returns
    frame-by-frame data suitable for animation.
    
    **Note:** First request for a race may take 1-3 minutes as data
    is downloaded and processed. Subsequent requests are cached.
    
    - **year**: Race season year (2018-2025)
    - **gp_location**: Grand Prix identifier (country, city, or round number)
    
    Examples:
    - `/api/race/2023/Monaco`
    - `/api/race/2023/Monza`
    - `/api/race/2024/1` (first race of 2024)
    """
    logger.info(f"Received request for race: {year} {gp_location}")
    
    try:
        race_data = process_race_data(year, gp_location)
        logger.info(f"Successfully processed race: {year} {gp_location}")
        return race_data
        
    except ValueError as e:
        logger.warning(f"Race not found: {year} {gp_location} - {str(e)}")
        raise HTTPException(
            status_code=404,
            detail=f"Race not found: {year} {gp_location}. Please check the year and location.",
        )
        
    except RuntimeError as e:
        logger.error(f"Processing error: {year} {gp_location} - {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to process race data: {str(e)}",
        )
        
    except Exception as e:
        logger.exception(f"Unexpected error processing race: {year} {gp_location}")
        raise HTTPException(
            status_code=500,
            detail=f"An unexpected error occurred: {str(e)}",
        )


@app.get(
    "/api/schedule/{year}",
    response_model=RaceScheduleResponse,
    tags=["Race Data"],
    summary="Get race schedule for a season",
)
async def get_race_schedule(
    year: int = Path(..., ge=2018, le=2025, description="Season year"),
) -> Dict[str, Any]:
    """
    Get the race schedule for a specific F1 season.
    
    Returns a list of all races in the season with their names,
    locations, and dates.
    """
    try:
        races = get_available_races(year)
        return {
            "year": year,
            "races": races,
        }
        
    except ValueError as e:
        raise HTTPException(
            status_code=404,
            detail=str(e),
        )
        
    except Exception as e:
        logger.exception(f"Error getting schedule for {year}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to get schedule: {str(e)}",
        )


@app.get(
    "/api/race-data",
    tags=["Race Data"],
    summary="Legacy endpoint - Get sample race data",
    deprecated=True,
)
async def get_legacy_race_data() -> Dict[str, Any]:
    """
    Legacy endpoint for backward compatibility.
    
    Returns sample/demo data for testing the frontend.
    Use `/api/race/{year}/{gp_location}` for actual race data.
    """
    # Return demo data structure that matches frontend expectations
    demo_frames = []
    import math
    
    num_drivers = 20
    num_frames = 200
    center_x = 5000
    center_y = 3000
    track_radius = 2000
    
    driver_codes = [
        "VER", "HAM", "LEC", "NOR", "SAI", 
        "PER", "RUS", "ALO", "STR", "GAS",
        "OCO", "ALB", "TSU", "MAG", "HUL",
        "BOT", "ZHO", "RIC", "SAR", "PIA"
    ]
    
    driver_colors = {
        "VER": "#1E41FF", "PER": "#1E41FF",
        "HAM": "#00D2BE", "RUS": "#00D2BE",
        "LEC": "#DC0000", "SAI": "#DC0000",
        "NOR": "#FF8700", "PIA": "#FF8700",
        "ALO": "#006F62", "STR": "#006F62",
        "GAS": "#0090FF", "OCO": "#0090FF",
        "BOT": "#900000", "ZHO": "#900000",
        "TSU": "#2B4562", "RIC": "#2B4562",
        "MAG": "#FFFFFF", "HUL": "#FFFFFF",
        "ALB": "#005AFF", "SAR": "#005AFF",
    }
    
    for frame in range(num_frames):
        timestamp = frame * 100
        drivers_dict = {}
        
        for i, code in enumerate(driver_codes):
            angle = (frame * 0.05 + (i * math.pi * 2) / num_drivers) % (math.pi * 2)
            radius_variation = math.sin(angle * 3) * 300
            driver_offset = i * 50
            
            x = center_x + (track_radius + radius_variation + driver_offset) * math.cos(angle) * 1.5
            y = center_y + (track_radius + radius_variation + driver_offset) * math.sin(angle)
            
            drivers_dict[code] = {
                "x": round(x, 1),
                "y": round(y, 1),
                "position": i + 1,
                "lap": 1 + frame // 50,
                "tyre": 0 if i % 2 == 0 else 1,
            }
        
        demo_frames.append({
            "time": float(timestamp) / 1000,
            "drivers": drivers_dict,
        })
    
    return {
        "frames": demo_frames,
        "driver_colors": driver_colors,
        "track_name": "Demo Circuit",
        "year": 2024,
        "total_frames": len(demo_frames),
        "fps": 25,
    }


# Exception handlers
@app.exception_handler(404)
async def not_found_handler(request, exc):
    return JSONResponse(
        status_code=404,
        content={"detail": str(exc.detail) if hasattr(exc, 'detail') else "Not found"},
    )


@app.exception_handler(500)
async def internal_error_handler(request, exc):
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
    )


if __name__ == "__main__":
    import uvicorn
    
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info",
    )
