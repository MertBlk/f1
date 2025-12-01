import { useState, useEffect } from 'react';
import type { RaceInfo, RaceScheduleResponse } from '../types/RaceTypes';
import './RaceSelector.css';

const API_BASE = 'http://localhost:8000';

// Available years (FastF1 supports 2018+)
const AVAILABLE_YEARS = [2024, 2023, 2022, 2021, 2020, 2019, 2018];

interface RaceSelectorProps {
  onRaceSelect: (year: number, gpLocation: string) => void;
  isLoading: boolean;
  isPlaying: boolean;
  onPlayPause: () => void;
  playbackSpeed: number;
  onSpeedChange: (speed: number) => void;
}

const RaceSelector: React.FC<RaceSelectorProps> = ({ 
  onRaceSelect, 
  isLoading,
  isPlaying,
  onPlayPause,
  playbackSpeed,
  onSpeedChange
}) => {
  const [selectedYear, setSelectedYear] = useState<number>(2024);
  const [races, setRaces] = useState<RaceInfo[]>([]);
  const [selectedRace, setSelectedRace] = useState<string>('');
  const [loadingSchedule, setLoadingSchedule] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch race schedule when year changes
  useEffect(() => {
    const fetchSchedule = async () => {
      setLoadingSchedule(true);
      setError(null);
      setRaces([]);
      setSelectedRace('');

      try {
        const response = await fetch(`${API_BASE}/api/schedule/${selectedYear}`);
        
        if (!response.ok) {
          throw new Error(`Failed to fetch schedule: ${response.status}`);
        }

        const data: RaceScheduleResponse = await response.json();
        setRaces(data.races);
        
        // Auto-select first race
        if (data.races.length > 0) {
          setSelectedRace(data.races[0].name);
        }
      } catch (err) {
        console.error('Failed to fetch schedule:', err);
        setError('Could not load race schedule');
        // Set some default races for demo
        setRaces([
          { round: 1, name: 'Bahrain Grand Prix', country: 'Bahrain', location: 'Sakhir', date: '2024-03-02' },
          { round: 2, name: 'Saudi Arabian Grand Prix', country: 'Saudi Arabia', location: 'Jeddah', date: '2024-03-09' },
          { round: 3, name: 'Australian Grand Prix', country: 'Australia', location: 'Melbourne', date: '2024-03-24' },
          { round: 4, name: 'Japanese Grand Prix', country: 'Japan', location: 'Suzuka', date: '2024-04-07' },
          { round: 5, name: 'Chinese Grand Prix', country: 'China', location: 'Shanghai', date: '2024-04-21' },
        ]);
      } finally {
        setLoadingSchedule(false);
      }
    };

    fetchSchedule();
  }, [selectedYear]);

  const handleYearChange = (year: number) => {
    setSelectedYear(year);
  };

  const handleRaceChange = (raceName: string) => {
    setSelectedRace(raceName);
  };

  const handleLoadRace = () => {
    if (selectedRace) {
      onRaceSelect(selectedYear, selectedRace);
    }
  };

  const selectedRaceInfo = races.find(r => r.name === selectedRace);

  return (
    <div className="race-selector">
      {/* Playback Controls */}
      <div className="playback-controls">
        <button
          className={`playback-btn ${isPlaying ? '' : 'paused'}`}
          onClick={onPlayPause}
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
        >
          {isPlaying ? '⏸' : '▶'}
        </button>
        <div className="speed-controls">
          {[0.5, 1, 2, 4].map((speed) => (
            <button
              key={speed}
              className={`speed-btn ${playbackSpeed === speed ? 'active' : ''}`}
              onClick={() => onSpeedChange(speed)}
            >
              {speed}x
            </button>
          ))}
        </div>
      </div>

      <div className="selector-header">
        <h3>Select Race</h3>
      </div>
      
      <div className="selector-content">
        {/* Year Selection */}
        <div className="selector-group">
          <label className="selector-label">Season</label>
          <div className="year-buttons">
            {AVAILABLE_YEARS.map(year => (
              <button
                key={year}
                className={`year-btn ${selectedYear === year ? 'active' : ''}`}
                onClick={() => handleYearChange(year)}
              >
                {year}
              </button>
            ))}
          </div>
        </div>

        {/* Race Selection */}
        <div className="selector-group">
          <label className="selector-label">Grand Prix</label>
          {loadingSchedule ? (
            <div className="loading-races">Loading races...</div>
          ) : error ? (
            <div className="error-message">{error}</div>
          ) : (
            <select
              className="race-dropdown"
              value={selectedRace}
              onChange={(e) => handleRaceChange(e.target.value)}
              disabled={races.length === 0}
            >
              <option value="">Select a race...</option>
              {races.map(race => (
                <option key={race.round} value={race.name}>
                  R{race.round} - {race.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Race Info */}
        {selectedRaceInfo && (
          <div className="race-info-card">
            <div className="race-info-row">
              <span className="info-label">Location</span>
              <span className="info-value">{selectedRaceInfo.location}, {selectedRaceInfo.country}</span>
            </div>
            <div className="race-info-row">
              <span className="info-label">Date</span>
              <span className="info-value">{new Date(selectedRaceInfo.date).toLocaleDateString()}</span>
            </div>
            <div className="race-info-row">
              <span className="info-label">Round</span>
              <span className="info-value">#{selectedRaceInfo.round}</span>
            </div>
          </div>
        )}

        {/* Load Button */}
        <button
          className="load-race-btn"
          onClick={handleLoadRace}
          disabled={!selectedRace || isLoading}
        >
          {isLoading ? (
            <>
              <span className="btn-spinner" />
              Loading Race Data...
            </>
          ) : (
            <>
              <svg viewBox="0 0 24 24" fill="currentColor" className="play-icon">
                <path d="M8 5v14l11-7z" />
              </svg>
              Load Race
            </>
          )}
        </button>

        <p className="load-hint">
          ⚠️ First load may take 1-3 minutes while data is downloaded and processed.
        </p>
      </div>
    </div>
  );
};

export default RaceSelector;
