"""
F1 Race Data Processing Service

This module handles fetching and processing F1 telemetry data using FastF1.
It includes interpolation logic to synchronize driver positions across a common timeline.
"""

import os
import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import fastf1
import fastf1.plotting
import numpy as np

# Configure logging
logger = logging.getLogger(__name__)

# --- Configuration ---
CACHE_DIR = os.getenv("FASTF1_CACHE_DIR", ".fastf1-cache")
COMPUTED_DATA_DIR = os.getenv("COMPUTED_DATA_DIR", "computed_data")
FPS = 25  # Standard FPS for smooth animation
DT = 1 / FPS
MAX_FRAMES = 50000  # Limit for reasonable file size


def _ensure_directories() -> None:
    """Ensure cache and computed data directories exist."""
    Path(CACHE_DIR).mkdir(parents=True, exist_ok=True)
    Path(COMPUTED_DATA_DIR).mkdir(parents=True, exist_ok=True)
    
    # Enable FastF1 cache
    fastf1.Cache.enable_cache(CACHE_DIR)


def get_tyre_compound_int(compound_str: Optional[str]) -> int:
    """
    Convert tyre compound string to integer representation.
    
    Args:
        compound_str: Tyre compound name (e.g., 'SOFT', 'MEDIUM', 'HARD')
        
    Returns:
        Integer representation of the compound (0-5)
    """
    mapping = {
        "SOFT": 0,
        "MEDIUM": 1,
        "HARD": 2,
        "INTERMEDIATE": 3,
        "WET": 4,
        "TEST": 5,
    }
    return mapping.get(str(compound_str).upper(), 0)


def _get_track_path(session: fastf1.core.Session) -> Dict[str, List[float]]:
    """
    Get track path from fastest lap telemetry (like Python's example_lap).
    
    Args:
        session: FastF1 session object
        
    Returns:
        Dictionary with 'x' and 'y' coordinate arrays
    """
    try:
        # Get fastest lap telemetry
        fastest_lap = session.laps.pick_fastest()
        if fastest_lap is None or fastest_lap.empty:
            # Fallback to first valid lap
            for _, lap in session.laps.iterlaps():
                tel = lap.get_telemetry()
                if not tel.empty:
                    fastest_lap = lap
                    break
        
        if fastest_lap is None:
            return {"x": [], "y": []}
            
        telemetry = fastest_lap.get_telemetry()
        if telemetry.empty:
            return {"x": [], "y": []}
        
        x = telemetry["X"].to_numpy()
        y = telemetry["Y"].to_numpy()
        
        # Send all points - frontend will interpolate to 2000 points for smoothness
        # This matches Python's approach where example_lap telemetry is used directly
        logger.info(f"Track path extracted: {len(x)} points from fastest lap")
        return {"x": x.tolist(), "y": y.tolist()}
        
    except Exception as e:
        logger.warning(f"Could not extract track path: {e}")
        return {"x": [], "y": []}


def get_driver_colors(session: fastf1.core.Session) -> Dict[str, str]:
    """
    Get official F1 driver colors from FastF1.
    
    Args:
        session: FastF1 session object
        
    Returns:
        Dictionary mapping driver codes to hex color strings
    """
    fastf1.plotting.setup_mpl()
    colors = {}
    
    # Get driver info from results to get abbreviations
    try:
        results = session.results
        for _, row in results.iterrows():
            driver_code = row.get('Abbreviation', '')
            if driver_code:
                try:
                    style = fastf1.plotting.get_driver_style(
                        identifier=driver_code, 
                        style=['color'], 
                        session=session
                    )
                    colors[driver_code] = style['color']
                except Exception as e:
                    logger.warning(f"Could not get color for driver {driver_code}: {e}")
                    colors[driver_code] = "#FFFFFF"
    except Exception as e:
        logger.warning(f"Could not get driver colors from results: {e}")
        # Fallback: use default team colors
        default_colors = {
            'VER': '#3671C6', 'PER': '#3671C6',  # Red Bull
            'HAM': '#27F4D2', 'RUS': '#27F4D2',  # Mercedes
            'LEC': '#E8002D', 'SAI': '#E8002D',  # Ferrari
            'NOR': '#FF8000', 'PIA': '#FF8000',  # McLaren
            'ALO': '#229971', 'STR': '#229971',  # Aston Martin
            'GAS': '#FF87BC', 'OCO': '#FF87BC',  # Alpine
            'BOT': '#C92D4B', 'ZHO': '#C92D4B',  # Alfa Romeo
            'TSU': '#6692FF', 'RIC': '#6692FF', 'LAW': '#6692FF',  # RB
            'MAG': '#B6BABD', 'HUL': '#B6BABD',  # Haas
            'ALB': '#64C4FF', 'SAR': '#64C4FF', 'COL': '#64C4FF',  # Williams
        }
        colors = default_colors
            
    return colors


def _collect_driver_telemetry(
    session: fastf1.core.Session,
    drivers: list,
    driver_codes: Dict[str, str]
) -> Tuple[Dict[str, dict], Optional[float], Optional[float]]:
    """
    Collect telemetry data for all drivers.
    
    Returns:
        Tuple of (driver_data dict, global_t_min, global_t_max)
    """
    driver_data = {}
    global_t_min = None
    global_t_max = None

    logger.info(f"Collecting telemetry for {len(drivers)} drivers...")
    
    for idx, driver_no in enumerate(drivers):
        code = driver_codes[driver_no]
        logger.info(f"Processing driver {idx+1}/{len(drivers)}: {code}")
        laps_driver = session.laps.pick_drivers(driver_no)

        if laps_driver.empty:
            logger.info(f"No lap data for driver {code}")
            continue

        # Data collection lists
        t_all, x_all, y_all, dist_all = [], [], [], []
        lap_all, tyre_all = [], []
        speed_all, gear_all, drs_all = [], [], []
        total_dist_so_far = 0.0

        for _, lap in laps_driver.iterlaps():
            try:
                lap_tel = lap.get_telemetry()
                if lap_tel.empty:
                    continue

                # Convert to numpy arrays
                t_lap = lap_tel["SessionTime"].dt.total_seconds().to_numpy()
                x_lap = lap_tel["X"].to_numpy()
                y_lap = lap_tel["Y"].to_numpy()
                d_lap = lap_tel["Distance"].to_numpy()
                
                # Speed, Gear, DRS
                speed_lap = lap_tel["Speed"].to_numpy() if "Speed" in lap_tel.columns else np.zeros_like(t_lap)
                gear_lap = lap_tel["nGear"].to_numpy() if "nGear" in lap_tel.columns else np.zeros_like(t_lap)
                drs_lap = lap_tel["DRS"].to_numpy() if "DRS" in lap_tel.columns else np.zeros_like(t_lap)

                # Make distance cumulative (race total distance)
                d_lap = d_lap - d_lap.min()
                lap_length = d_lap.max()
                race_d_lap = total_dist_so_far + d_lap
                total_dist_so_far += lap_length

                # Append to lists
                t_all.append(t_lap)
                x_all.append(x_lap)
                y_all.append(y_lap)
                dist_all.append(race_d_lap)
                lap_all.append(np.full_like(t_lap, lap.LapNumber))
                tyre_all.append(np.full_like(t_lap, get_tyre_compound_int(lap.Compound)))
                speed_all.append(speed_lap)
                gear_all.append(gear_lap)
                drs_all.append(drs_lap)

            except Exception as e:
                logger.debug(f"Error processing lap for {code}: {e}")
                continue

        if not t_all:
            continue

        # Concatenate all laps
        driver_data[code] = {
            "t": np.concatenate(t_all),
            "x": np.concatenate(x_all),
            "y": np.concatenate(y_all),
            "dist": np.concatenate(dist_all),
            "lap": np.concatenate(lap_all),
            "tyre": np.concatenate(tyre_all),
            "speed": np.concatenate(speed_all),
            "gear": np.concatenate(gear_all),
            "drs": np.concatenate(drs_all),
        }

        # Find global time bounds
        t_min = driver_data[code]["t"].min()
        t_max = driver_data[code]["t"].max()

        if global_t_min is None or t_min < global_t_min:
            global_t_min = t_min
        if global_t_max is None or t_max > global_t_max:
            global_t_max = t_max

    return driver_data, global_t_min, global_t_max


def _interpolate_and_build_frames(
    driver_data: Dict[str, dict],
    global_t_min: float,
    global_t_max: float
) -> List[dict]:
    """
    Interpolate driver data to common timeline and build frames.
    
    Returns:
        List of frame dictionaries with synchronized driver positions
    """
    # Create common timeline
    timeline = np.arange(global_t_min, global_t_max, DT)
    
    # Limit frames if too many
    if len(timeline) > MAX_FRAMES:
        step = len(timeline) // MAX_FRAMES
        timeline = timeline[::step]
        logger.info(f"Reduced timeline to {len(timeline)} frames (step={step})")
    
    logger.info(f"Processing {len(timeline)} frames for {len(driver_data)} drivers...")
    
    # Pre-process: resample all drivers to common timeline
    resampled_drivers = {}
    for code, data in driver_data.items():
        resampled_drivers[code] = {
            "x": np.interp(timeline, data["t"], data["x"]),
            "y": np.interp(timeline, data["t"], data["y"]),
            "dist": np.interp(timeline, data["t"], data["dist"]),
            "lap": np.interp(timeline, data["t"], data["lap"]),
            "tyre": np.interp(timeline, data["t"], data["tyre"]),
            "speed": np.interp(timeline, data["t"], data["speed"]),
            "gear": np.interp(timeline, data["t"], data["gear"]),
            "drs": np.interp(timeline, data["t"], data["drs"]),
        }

    # Build frames using vectorized approach
    logger.info("Building frame packets...")
    frames = []
    driver_codes = list(resampled_drivers.keys())
    num_frames = len(timeline)
    
    # Pre-compute all distances for position sorting
    all_dists = np.array([resampled_drivers[c]["dist"] for c in driver_codes])
    
    for i in range(num_frames):
        if i % 1000 == 0:
            logger.info(f"Processing frame {i}/{num_frames}...")
        
        # Get distances at this frame for position calculation
        frame_dists = all_dists[:, i]
        sorted_indices = np.argsort(frame_dists)[::-1]  # Descending
        
        drivers_dict = {}
        for pos, idx in enumerate(sorted_indices):
            code = driver_codes[idx]
            d = resampled_drivers[code]
            drivers_dict[code] = {
                "x": float(d["x"][i]),
                "y": float(d["y"][i]),
                "position": pos + 1,
                "lap": int(d["lap"][i]),
                "tyre": int(d["tyre"][i]),
                "speed": float(d["speed"][i]),
                "gear": int(d["gear"][i]),
                "drs": int(d["drs"][i]) > 8,  # DRS > 8 means open
                "dist": float(d["dist"][i]),  # Race distance for sorting
            }

        frames.append({
            "time": float(timeline[i] - global_t_min),
            "drivers": drivers_dict,
        })

    logger.info(f"Frame building complete! {len(frames)} frames created.")
    return frames


def process_race_data(year: int, gp_identifier: str) -> Dict[str, Any]:
    """
    Fetch and process F1 race telemetry data.
    
    This function fetches race data from FastF1, processes it through
    interpolation to synchronize all driver positions, and returns
    a dictionary ready for JSON serialization.
    
    Args:
        year: Race year (e.g., 2023)
        gp_identifier: Grand Prix identifier (e.g., 'Monaco', 'Monza', 1)
        
    Returns:
        Dictionary containing:
            - frames: List of synchronized frame data
            - driver_colors: Dict of driver codes to hex colors
            - track_name: Name of the track/event
            
    Raises:
        ValueError: If the race session cannot be loaded
        RuntimeError: If no driver data is available
    """
    _ensure_directories()

    # Build cache file path
    event_name = f"{year}_{gp_identifier}_R".replace(" ", "_")
    computed_file = Path(COMPUTED_DATA_DIR) / f"{event_name}.json"

    # Check for pre-computed cache
    if computed_file.exists():
        logger.info(f"Loading from cache: {computed_file}")
        with open(computed_file, "r") as f:
            return json.load(f)

    logger.info(f"Downloading and computing: {year} {gp_identifier}...")

    # Load FastF1 session
    try:
        session = fastf1.get_session(year, gp_identifier, "R")
        session.load(telemetry=True, weather=False, messages=True)
    except Exception as e:
        logger.error(f"Failed to load session: {e}")
        raise ValueError(f"Could not load race session: {str(e)}")

    drivers = session.drivers
    driver_codes = {
        num: session.get_driver(num)["Abbreviation"] 
        for num in drivers
    }

    # Collect driver telemetry
    driver_data, global_t_min, global_t_max = _collect_driver_telemetry(
        session, drivers, driver_codes
    )

    if not driver_data:
        raise RuntimeError("No driver telemetry data available")

    if global_t_min is None or global_t_max is None:
        raise RuntimeError("Could not determine race timeline bounds")

    # Interpolate and build frames
    frames = _interpolate_and_build_frames(
        driver_data, global_t_min, global_t_max
    )

    # Get track path from fastest lap (like Python's example_lap)
    track_path = _get_track_path(session)

    # Build final response
    final_data = {
        "frames": frames,
        "driver_colors": get_driver_colors(session),
        "track_name": session.event.EventName,
        "year": year,
        "total_frames": len(frames),
        "fps": FPS,
        "track_path": track_path,
    }

    # Save to cache
    with open(computed_file, "w") as f:
        json.dump(final_data, f)

    logger.info(f"Processing complete! {len(frames)} frames generated.")
    return final_data


def get_available_races(year: int) -> List[Dict[str, Any]]:
    """
    Get list of available races for a given year.
    
    Args:
        year: Season year
        
    Returns:
        List of race information dictionaries
    """
    _ensure_directories()
    
    try:
        schedule = fastf1.get_event_schedule(year)
        races = []
        
        for _, event in schedule.iterrows():
            if event["EventFormat"] != "testing":
                races.append({
                    "round": int(event["RoundNumber"]),
                    "name": event["EventName"],
                    "country": event["Country"],
                    "location": event["Location"],
                    "date": str(event["EventDate"]),
                })
                
        return races
    except Exception as e:
        logger.error(f"Failed to get schedule for {year}: {e}")
        raise ValueError(f"Could not load schedule for year {year}")
