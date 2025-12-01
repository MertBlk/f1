import { useState, useEffect, useCallback } from 'react';
import RaceCanvas from './components/RaceCanvas';
import RaceSelector from './components/RaceSelector';
import type { RaceDataResponse } from './types/RaceTypes';
import './App.css';

// API base URL
const API_BASE = 'http://localhost:8000';

function App() {
  const [raceData, setRaceData] = useState<RaceDataResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [showSelector, setShowSelector] = useState<boolean>(true);

  // Fetch race data for specific race
  const fetchRaceData = useCallback(async (year: number, gpLocation: string) => {
    try {
      setIsLoading(true);
      setIsPlaying(false); // Pause while loading

      const response = await fetch(`${API_BASE}/api/race/${year}/${encodeURIComponent(gpLocation)}`);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: RaceDataResponse = await response.json();
      setRaceData(data);
      setIsPlaying(true); // Auto-play after load
      setShowSelector(false); // Hide selector after successful load
    } catch (err) {
      console.error('Failed to fetch race data:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load demo data on mount
  const loadDemoData = useCallback(() => {
    setRaceData(generateMockData());
    setShowSelector(true);
  }, []);

  // Handle race selection from selector
  const handleRaceSelect = (year: number, gpLocation: string) => {
    fetchRaceData(year, gpLocation);
  };

  useEffect(() => {
    // Load demo data initially
    loadDemoData();
  }, [loadDemoData]);

  // Generate mock data for testing without backend (new format)
  const generateMockData = (): RaceDataResponse => {
    const numDrivers = 20;
    const numFrames = 200;
    const centerX = 5000;
    const centerY = 3000;
    const trackRadius = 2000;

    const driverCodes = [
      'VER', 'HAM', 'LEC', 'NOR', 'SAI',
      'PER', 'RUS', 'ALO', 'STR', 'GAS',
      'OCO', 'ALB', 'TSU', 'MAG', 'HUL',
      'BOT', 'ZHO', 'RIC', 'SAR', 'PIA'
    ];

    const driverColors: Record<string, string> = {
      VER: '#1E41FF', PER: '#1E41FF',
      HAM: '#00D2BE', RUS: '#00D2BE',
      LEC: '#DC0000', SAI: '#DC0000',
      NOR: '#FF8700', PIA: '#FF8700',
      ALO: '#006F62', STR: '#006F62',
      GAS: '#0090FF', OCO: '#0090FF',
      BOT: '#900000', ZHO: '#900000',
      TSU: '#2B4562', RIC: '#2B4562',
      MAG: '#FFFFFF', HUL: '#FFFFFF',
      ALB: '#005AFF', SAR: '#005AFF',
    };

    const frames = [];

    for (let frame = 0; frame < numFrames; frame++) {
      const time = frame * 0.1; // seconds
      const drivers: Record<string, { x: number; y: number; position: number; lap: number; tyre: number; speed: number; gear: number; drs: boolean }> = {};

      for (let i = 0; i < numDrivers; i++) {
        const code = driverCodes[i];
        const angle = ((frame * 0.05 + (i * Math.PI * 2) / numDrivers) % (Math.PI * 2));
        const radiusVariation = Math.sin(angle * 3) * 300;
        const driverOffset = i * 50;

        const x = centerX + (trackRadius + radiusVariation + driverOffset) * Math.cos(angle) * 1.5;
        const y = centerY + (trackRadius + radiusVariation + driverOffset) * Math.sin(angle);

        drivers[code] = {
          x: Math.round(x),
          y: Math.round(y),
          position: i + 1,
          lap: 1 + Math.floor(frame / 50),
          tyre: i % 2 === 0 ? 0 : 1,
          speed: 200 + Math.random() * 100,
          gear: Math.floor(Math.random() * 8) + 1,
          drs: Math.random() > 0.7,
        };
      }

      frames.push({ time, drivers });
    }

    return {
      frames,
      driver_colors: driverColors,
      track_name: 'Demo Circuit',
      year: 2024,
      total_frames: frames.length,
      fps: 60,
    };
  };

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case ' ':
          e.preventDefault();
          setIsPlaying((prev) => !prev);
          break;
        case 'ArrowUp':
          e.preventDefault();
          setPlaybackSpeed((prev) => Math.min(prev + 0.5, 5));
          break;
        case 'ArrowDown':
          e.preventDefault();
          setPlaybackSpeed((prev) => Math.max(prev - 0.5, 0.5));
          break;
        case 's':
        case 'S':
          setShowSelector((prev) => !prev);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handlePlayPause = () => {
    setIsPlaying((prev) => !prev);
  };

  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
  };

  const toggleSelector = () => {
    setShowSelector((prev) => !prev);
  };

  return (
    <div className="app-fullscreen">
      {showSelector && (
        <RaceSelector
          onRaceSelect={handleRaceSelect}
          isLoading={isLoading}
          isPlaying={isPlaying}
          onPlayPause={handlePlayPause}
          playbackSpeed={playbackSpeed}
          onSpeedChange={handleSpeedChange}
        />
      )}
      
      {isLoading && (
        <div className="loading-overlay">
          <div className="loading-spinner" />
          <p className="loading-text">Loading race data...</p>
        </div>
      )}

      <RaceCanvas
        raceData={raceData}
        isPlaying={isPlaying}
        playbackSpeed={playbackSpeed}
      />

      {/* Toggle button when selector is hidden */}
      {!showSelector && (
        <button
          className="toggle-selector-btn"
          onClick={toggleSelector}
          title="Show Controls (S)"
        >
          ⚙️
        </button>
      )}
    </div>
  );
}

export default App;
