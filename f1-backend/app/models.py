"""
Pydantic models for F1 Race Replay API responses.
"""

from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class DriverFrame(BaseModel):
    """Driver position data for a single frame."""
    
    x: float = Field(..., description="X coordinate on track")
    y: float = Field(..., description="Y coordinate on track")
    position: int = Field(..., ge=1, le=20, description="Race position (1-20)")
    lap: int = Field(..., ge=0, description="Current lap number")
    tyre: int = Field(..., ge=0, le=5, description="Tyre compound (0=Soft, 1=Medium, 2=Hard, 3=Inter, 4=Wet)")


class RaceFrame(BaseModel):
    """A single frame of race data containing all driver positions."""
    
    time: float = Field(..., ge=0, description="Time since race start in seconds")
    drivers: Dict[str, DriverFrame] = Field(..., description="Driver data keyed by driver code")


class RaceDataResponse(BaseModel):
    """Complete race data response."""
    
    frames: List[RaceFrame] = Field(..., description="List of all race frames")
    driver_colors: Dict[str, str] = Field(..., description="Driver codes mapped to hex colors")
    track_name: str = Field(..., description="Name of the track/event")
    year: int = Field(..., description="Race year")
    total_frames: int = Field(..., ge=0, description="Total number of frames")
    fps: int = Field(default=25, description="Frames per second")

    model_config = {
        "json_schema_extra": {
            "example": {
                "frames": [
                    {
                        "time": 0.0,
                        "drivers": {
                            "VER": {"x": 1234.5, "y": 5678.9, "position": 1, "lap": 1, "tyre": 0},
                            "HAM": {"x": 1200.0, "y": 5600.0, "position": 2, "lap": 1, "tyre": 1},
                        }
                    }
                ],
                "driver_colors": {"VER": "#1E41FF", "HAM": "#00D2BE"},
                "track_name": "Monaco Grand Prix",
                "year": 2023,
                "total_frames": 45000,
                "fps": 25
            }
        }
    }


class RaceInfo(BaseModel):
    """Basic race information."""
    
    round: int = Field(..., ge=1, description="Round number in the season")
    name: str = Field(..., description="Event name")
    country: str = Field(..., description="Country")
    location: str = Field(..., description="Circuit location")
    date: str = Field(..., description="Event date")


class RaceScheduleResponse(BaseModel):
    """Response containing race schedule for a season."""
    
    year: int = Field(..., description="Season year")
    races: List[RaceInfo] = Field(..., description="List of races in the season")


class ErrorResponse(BaseModel):
    """Error response model."""
    
    detail: str = Field(..., description="Error message")
    error_code: Optional[str] = Field(default=None, description="Error code for client handling")


class HealthResponse(BaseModel):
    """Health check response."""
    
    status: str = Field(default="healthy")
    version: str = Field(default="1.0.0")
    service: str = Field(default="f1-race-replay-api")
