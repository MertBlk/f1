// Telemetry data interface for individual driver position (legacy format)
export interface TelemetryData {
  timestamp: number;
  driver_id: number;
  x: number;
  y: number;
  speed: number;
}

// New API format - Driver frame data
export interface DriverFrame {
  x: number;
  y: number;
  position: number;
  lap: number;
  tyre: number;
  speed: number;
  gear: number;
  drs: boolean;
  dist?: number; // Race distance for sorting
}

// New API format - Race frame containing all drivers at a point in time
export interface RaceFrame {
  time: number;
  drivers: Record<string, DriverFrame>;
}

// New API format - Complete race data response
export interface RaceDataResponse {
  frames: RaceFrame[];
  driver_colors: Record<string, string>;
  track_name: string;
  year: number;
  total_frames: number;
  fps: number;
  track_path?: { x: number[]; y: number[] };
}

// Race info from schedule endpoint
export interface RaceInfo {
  round: number;
  name: string;
  country: string;
  location: string;
  date: string;
}

// Schedule response
export interface RaceScheduleResponse {
  year: number;
  races: RaceInfo[];
}

// Driver information for display
export interface Driver {
  id: number;
  name: string;
  team: string;
  color: string;
}

// Race data containing all telemetry points
export interface RaceData {
  telemetry: TelemetryData[];
  drivers?: Driver[];
}

// Canvas dimensions
export interface CanvasDimensions {
  width: number;
  height: number;
}

// Scaling configuration for coordinate transformation
export interface ScaleConfig {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  padding: number;
}

// Props for RaceCanvas component
export interface RaceCanvasProps {
  raceData: RaceDataResponse | null;
  isPlaying?: boolean;
  playbackSpeed?: number;
}

// F1 Team colors mapping
export const F1_TEAM_COLORS: Record<number, string> = {
  1: '#E8002D',   // Ferrari Red
  2: '#00D2BE',   // Mercedes Teal
  3: '#0600EF',   // Red Bull Blue
  4: '#FF8700',   // McLaren Orange
  5: '#006F62',   // Aston Martin Green
  6: '#2293D1',   // Alpine Blue
  7: '#C92D4B',   // Alfa Romeo Maroon
  8: '#5E8FAA',   // AlphaTauri Blue
  9: '#27F4D2',   // Kick Sauber Cyan
  10: '#64C4FF',  // Williams Blue
  11: '#E8002D',  // Ferrari (second driver)
  12: '#00D2BE',  // Mercedes (second driver)
  13: '#0600EF',  // Red Bull (second driver)
  14: '#FF8700',  // McLaren (second driver)
  15: '#006F62',  // Aston Martin (second driver)
  16: '#2293D1',  // Alpine (second driver)
  17: '#C92D4B',  // Alfa Romeo (second driver)
  18: '#5E8FAA',  // AlphaTauri (second driver)
  19: '#27F4D2',  // Kick Sauber (second driver)
  20: '#64C4FF',  // Williams (second driver)
};

// Default driver color if not found
export const DEFAULT_DRIVER_COLOR = '#FFFFFF';
