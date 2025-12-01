import { useRef, useEffect, useCallback, useState } from 'react';
import type { RaceCanvasProps, RaceFrame, DriverFrame } from '../types/RaceTypes';
import { DEFAULT_DRIVER_COLOR } from '../types/RaceTypes';
import './RaceCanvas.css';

// Tyre image paths
const TYRE_IMAGES: Record<number, string> = {
  0: '/tyres/0.0.png', // SOFT
  1: '/tyres/1.0.png', // MEDIUM
  2: '/tyres/2.0.png', // HARD
  3: '/tyres/3.0.png', // INTERMEDIATE
  4: '/tyres/4.0.png', // WET
};

const RaceCanvas: React.FC<RaceCanvasProps> = ({
  raceData,
  isPlaying = true,
  playbackSpeed = 1,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number>(0);
  const frameIndexRef = useRef<number>(0); // Float for smooth playback like Python
  const lastRenderTimeRef = useRef<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [currentLap, setCurrentLap] = useState<number>(1);
  const [selectedDriver, setSelectedDriver] = useState<string | null>(null);
  const [selectedDriverData, setSelectedDriverData] = useState<DriverFrame | null>(null);
  const [tyreImages, setTyreImages] = useState<Record<number, HTMLImageElement>>({});
  const cachedScaleRef = useRef<{ scaleX: number; scaleY: number; offsetX: number; offsetY: number } | null>(null);
  const cachedTrackRef = useRef<{ innerX: number[]; innerY: number[]; outerX: number[]; outerY: number[] } | null>(null);

  const getFrames = useCallback((): RaceFrame[] => {
    if (!raceData || !raceData.frames) return [];
    return raceData.frames;
  }, [raceData]);

  // Reset cache when race data changes
  useEffect(() => {
    cachedScaleRef.current = null;
    cachedTrackRef.current = null;
    frameIndexRef.current = 0;
  }, [raceData]);

  const getDriverColor = useCallback((driverCode: string): string => {
    if (raceData?.driver_colors && raceData.driver_colors[driverCode]) {
      return raceData.driver_colors[driverCode];
    }
    return DEFAULT_DRIVER_COLOR;
  }, [raceData]);

  // Get world bounds from track geometry (like Python's build_track_from_example_lap)
  const getWorldBounds = useCallback(() => {
    const trackData = cachedTrackRef.current;
    if (trackData && trackData.innerX.length > 0) {
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      
      // Include inner and outer track bounds
      for (let i = 0; i < trackData.innerX.length; i++) {
        if (trackData.innerX[i] < minX) minX = trackData.innerX[i];
        if (trackData.innerX[i] > maxX) maxX = trackData.innerX[i];
        if (trackData.innerY[i] < minY) minY = trackData.innerY[i];
        if (trackData.innerY[i] > maxY) maxY = trackData.innerY[i];
        if (trackData.outerX[i] < minX) minX = trackData.outerX[i];
        if (trackData.outerX[i] > maxX) maxX = trackData.outerX[i];
        if (trackData.outerY[i] < minY) minY = trackData.outerY[i];
        if (trackData.outerY[i] > maxY) maxY = trackData.outerY[i];
      }
      return { minX, maxX, minY, maxY };
    }
    
    // Fallback to frame data
    const frames = getFrames();
    if (frames.length === 0) return null;
    
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    const sampleRate = Math.max(1, Math.floor(frames.length / 100));
    
    for (let i = 0; i < frames.length; i += sampleRate) {
      const frame = frames[i];
      for (const driver of Object.values(frame.drivers)) {
        if (driver.x < minX) minX = driver.x;
        if (driver.x > maxX) maxX = driver.x;
        if (driver.y < minY) minY = driver.y;
        if (driver.y > maxY) maxY = driver.y;
      }
    }
    
    if (minX === Infinity) return null;
    return { minX, maxX, minY, maxY };
  }, [getFrames]);

  // Calculate scale using Python-style center-based scaling with Y-axis flip
  const calculateScale = useCallback(
    (canvas: HTMLCanvasElement) => {
      const bounds = getWorldBounds();
      if (!bounds) {
        return { scaleX: 1, scaleY: -1, offsetX: 0, offsetY: 0 };
      }

      const { minX, maxX, minY, maxY } = bounds;
      const padding = 0.05; // 5% padding like Python
      
      const worldW = Math.max(1.0, maxX - minX);
      const worldH = Math.max(1.0, maxY - minY);
      
      // Reserve space for leaderboard on right
      const leaderboardWidth = 200;
      const usableW = (canvas.width - leaderboardWidth) * (1 - 2 * padding);
      const usableH = canvas.height * (1 - 2 * padding);
      
      // Calculate scale to fit (like Python)
      const scaleX = usableW / worldW;
      const scaleY = usableH / worldH;
      const worldScale = Math.min(scaleX, scaleY);
      
      // Center the world in the available screen area (like Python's update_scaling)
      const worldCX = (minX + maxX) / 2;
      const worldCY = (minY + maxY) / 2;
      const screenCX = (canvas.width - leaderboardWidth) / 2;
      const screenCY = canvas.height / 2;
      
      // tx, ty = translation to center
      // In Python (arcade): sy = scale * y + ty (Y up)
      // In Canvas: Y is down, so we flip: screenY = screenCY - scale * (y - worldCY)
      // Which becomes: screenY = -scale * y + (screenCY + scale * worldCY)
      const tx = screenCX - worldScale * worldCX;
      const ty = screenCY + worldScale * worldCY; // Note: + because we flip Y
      
      return { scaleX: worldScale, scaleY: -worldScale, offsetX: tx, offsetY: ty };
    },
    [getWorldBounds]
  );

  // Build track geometry using numpy-style gradient calculation (like Python version)
  const buildTrackFromPath = useCallback((
    pathX: number[],
    pathY: number[],
    trackWidth: number = 200
  ): { innerX: number[]; innerY: number[]; outerX: number[]; outerY: number[] } => {
    const n = pathX.length;
    if (n < 3) return { innerX: [], innerY: [], outerX: [], outerY: [] };

    // Compute gradients (like np.gradient)
    const dx: number[] = new Array(n);
    const dy: number[] = new Array(n);

    // First point: forward difference
    dx[0] = pathX[1] - pathX[0];
    dy[0] = pathY[1] - pathY[0];

    // Middle points: central difference
    for (let i = 1; i < n - 1; i++) {
      dx[i] = (pathX[i + 1] - pathX[i - 1]) / 2;
      dy[i] = (pathY[i + 1] - pathY[i - 1]) / 2;
    }

    // Last point: backward difference
    dx[n - 1] = pathX[n - 1] - pathX[n - 2];
    dy[n - 1] = pathY[n - 1] - pathY[n - 2];

    // Normalize and compute perpendicular normals
    const innerX: number[] = new Array(n);
    const innerY: number[] = new Array(n);
    const outerX: number[] = new Array(n);
    const outerY: number[] = new Array(n);

    for (let i = 0; i < n; i++) {
      let norm = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]);
      if (norm === 0) norm = 1;

      const txNorm = dx[i] / norm;
      const tyNorm = dy[i] / norm;

      // Perpendicular normal (rotate 90 degrees)
      const nx = -tyNorm;
      const ny = txNorm;

      // Inner and outer edges
      outerX[i] = pathX[i] + nx * (trackWidth / 2);
      outerY[i] = pathY[i] + ny * (trackWidth / 2);
      innerX[i] = pathX[i] - nx * (trackWidth / 2);
      innerY[i] = pathY[i] - ny * (trackWidth / 2);
    }

    return { innerX, innerY, outerX, outerY };
  }, []);

  // Interpolate points for smoother track (like Python's np.interp)
  const interpolateTrack = useCallback((
    x: number[],
    y: number[],
    targetCount: number
  ): { x: number[]; y: number[] } => {
    if (x.length < 2) return { x, y };

    const tOld = x.map((_, i) => i / (x.length - 1));
    const tNew: number[] = [];
    for (let i = 0; i < targetCount; i++) {
      tNew.push(i / (targetCount - 1));
    }

    const interpX: number[] = [];
    const interpY: number[] = [];

    for (const t of tNew) {
      // Find surrounding indices
      let idx = 0;
      while (idx < tOld.length - 1 && tOld[idx + 1] < t) {
        idx++;
      }

      if (idx >= tOld.length - 1) {
        interpX.push(x[x.length - 1]);
        interpY.push(y[y.length - 1]);
      } else {
        const t0 = tOld[idx];
        const t1 = tOld[idx + 1];
        const ratio = t1 !== t0 ? (t - t0) / (t1 - t0) : 0;
        interpX.push(x[idx] + ratio * (x[idx + 1] - x[idx]));
        interpY.push(y[idx] + ratio * (y[idx + 1] - y[idx]));
      }
    }

    return { x: interpX, y: interpY };
  }, []);

  // Build and cache track geometry once
  const getTrackGeometry = useCallback(() => {
    // Return cached if available
    if (cachedTrackRef.current) {
      return cachedTrackRef.current;
    }

    // Use track_path from backend if available (fastest lap data)
    if (raceData?.track_path && raceData.track_path.x.length > 10) {
      const { x, y } = raceData.track_path;
      
      // Interpolate for smoothness (like Python's 2000 points)
      const { x: smoothX, y: smoothY } = interpolateTrack(x, y, 2000);
      
      // Build track geometry (like Python's build_track_from_example_lap)
      const trackData = buildTrackFromPath(smoothX, smoothY, 200);
      
      // Cache it
      cachedTrackRef.current = trackData;
      return trackData;
    }

    // Fallback: use first driver's first lap from frames
    const frames = getFrames();
    if (frames.length === 0) return null;

    const firstFrame = frames[0];
    const driverCodes = Object.keys(firstFrame.drivers);
    if (driverCodes.length === 0) return null;

    const firstDriver = driverCodes[0];
    
    // Get ONE lap worth of points (not entire race)
    const fps = raceData?.fps || 25;
    const oneLapFrames = Math.min(fps * 90, frames.length); // ~90 seconds per lap max
    
    const rawPathX: number[] = [];
    const rawPathY: number[] = [];

    for (let i = 0; i < oneLapFrames; i++) {
      const driver = frames[i].drivers[firstDriver];
      if (driver) {
        rawPathX.push(driver.x);
        rawPathY.push(driver.y);
      }
    }

    if (rawPathX.length < 10) return null;

    // Interpolate for smoothness
    const { x: smoothX, y: smoothY } = interpolateTrack(rawPathX, rawPathY, 2000);
    const trackData = buildTrackFromPath(smoothX, smoothY, 200);
    
    cachedTrackRef.current = trackData;
    return trackData;
  }, [raceData, getFrames, buildTrackFromPath, interpolateTrack]);

  const drawTrack = useCallback((
    ctx: CanvasRenderingContext2D,
    scale: { scaleX: number; scaleY: number; offsetX: number; offsetY: number }
  ) => {
    const trackData = getTrackGeometry();
    if (!trackData || trackData.innerX.length < 2) return;

    const { innerX, innerY, outerX, outerY } = trackData;

    // Draw track lines (exactly like Python - just lines, no fill)
    const drawLine = (xArr: number[], yArr: number[], color: string, width: number) => {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const startX = xArr[0] * scale.scaleX + scale.offsetX;
      const startY = yArr[0] * scale.scaleY + scale.offsetY;
      ctx.moveTo(startX, startY);

      for (let i = 1; i < xArr.length; i++) {
        const px = xArr[i] * scale.scaleX + scale.offsetX;
        const py = yArr[i] * scale.scaleY + scale.offsetY;
        ctx.lineTo(px, py);
      }

      // Close the loop
      ctx.lineTo(startX, startY);
      ctx.stroke();
    };

    // Draw inner and outer track edges (like Python's arcade.draw_line_strip)
    const trackColor = '#969696'; // Grey track color like Python
    drawLine(innerX, innerY, trackColor, 4);
    drawLine(outerX, outerY, trackColor, 4);
  }, [getTrackGeometry]);

  const drawDriver = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    isSelected: boolean
  ) => {
    const radius = isSelected ? 8 : 5;

    if (isSelected) {
      // Selection ring
      ctx.beginPath();
      ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
      
      ctx.shadowColor = color;
      ctx.shadowBlur = 15;
    }

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowBlur = 0;
  };

  const drawLeaderboard = (
    ctx: CanvasRenderingContext2D,
    currentFrame: RaceFrame,
    canvasWidth: number
  ) => {
    const startX = canvasWidth - 180;
    const startY = 30;
    const rowHeight = 28;

    ctx.font = 'bold 18px Arial';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Leaderboard', startX, startY);

    // Sort by dist (race distance) descending - leader has highest dist
    const sortedDrivers = Object.entries(currentFrame.drivers)
      .sort(([, a], [, b]) => (b.dist || 0) - (a.dist || 0));

    sortedDrivers.forEach(([code, driver], index) => {
      const y = startY + 30 + index * rowHeight;
      const color = getDriverColor(code);
      const isSelected = selectedDriver === code;
      const position = index + 1; // Position from sorted order

      if (isSelected) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.fillRect(startX - 10, y - 16, 170, rowHeight);
      }

      ctx.font = 'bold 14px Arial';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`${position}.`, startX, y);

      ctx.fillStyle = color;
      ctx.fillText(code, startX + 30, y);

      // Draw tyre image
      const tyreImg = tyreImages[driver.tyre];
      if (tyreImg) {
        ctx.drawImage(tyreImg, startX + 130, y - 12, 20, 20);
      }
    });
  };

  const drawDriverInfo = (
    ctx: CanvasRenderingContext2D,
    driver: DriverFrame,
    driverCode: string
  ) => {
    const startX = 30;
    const startY = 200;
    const width = 200;
    const height = 130;

    ctx.fillStyle = 'rgba(0, 255, 255, 0.8)';
    ctx.fillRect(startX, startY, width, 30);
    
    ctx.fillStyle = 'rgba(0, 50, 50, 0.9)';
    ctx.fillRect(startX, startY + 30, width, height - 30);

    ctx.font = 'bold 16px Arial';
    ctx.fillStyle = '#000000';
    ctx.fillText(`Driver: ${driverCode}`, startX + 10, startY + 20);

    ctx.font = '14px Arial';
    ctx.fillStyle = '#FFFFFF';
    const speed = driver.speed || 0;
    const gear = driver.gear || 0;
    const drs = driver.drs || false;
    ctx.fillText(`Speed: ${speed.toFixed(1)} km/h`, startX + 10, startY + 55);
    ctx.fillText(`Gear: ${gear}`, startX + 10, startY + 80);
    ctx.fillText(`DRS: ${drs ? 'On' : 'Off'}`, startX + 10, startY + 105);
    ctx.fillText(`Current Lap: ${driver.lap}`, startX + 10, startY + 130);
  };

  const drawControls = (ctx: CanvasRenderingContext2D, canvasHeight: number) => {
    const startX = 30;
    const startY = canvasHeight - 120;

    ctx.font = 'bold 14px Arial';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Controls:', startX, startY);

    ctx.font = '12px Arial';
    ctx.fillStyle = '#CCCCCC';
    ctx.fillText('[SPACE]  Pause/Resume', startX, startY + 25);
    ctx.fillText('[←/→]    Rewind / FastForward', startX, startY + 45);
    ctx.fillText('[↑/↓]    Speed +/- (0.5x, 1x, 2x, 4x)', startX, startY + 65);
  };

  const render = useCallback(
    () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const frames = getFrames();
      if (frames.length === 0) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.font = '20px Arial';
        ctx.fillText('Waiting for race data...', canvas.width / 2 - 100, canvas.height / 2);
        animationFrameRef.current = requestAnimationFrame(render);
        return;
      }

      if (isPlaying) {
        const now = performance.now();
        const deltaTime = (now - lastRenderTimeRef.current) / 1000; // seconds
        lastRenderTimeRef.current = now;
        
        // Advance frame index like Python: frame_index += delta_time * FPS * playback_speed
        const fps = raceData?.fps || 25;
        frameIndexRef.current += deltaTime * fps * playbackSpeed;
        
        // Wrap around
        if (frameIndexRef.current >= frames.length) {
          frameIndexRef.current = frames.length - 1;
        }
      }

      const currentFrameIdx = Math.min(Math.floor(frameIndexRef.current), frames.length - 1);
      const currentFrame = frames[currentFrameIdx];
      setCurrentTime(currentFrame.time);

      const leaderCode = Object.entries(currentFrame.drivers)
        .sort(([, a], [, b]) => a.position - b.position)[0]?.[0];
      if (leaderCode) {
        setCurrentLap(currentFrame.drivers[leaderCode].lap);
      }

      if (selectedDriver && currentFrame.drivers[selectedDriver]) {
        setSelectedDriverData(currentFrame.drivers[selectedDriver]);
      }

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Ensure track geometry is built first (needed for bounds calculation)
      getTrackGeometry();
      
      // Cache scale calculation - only recalculate on resize
      if (!cachedScaleRef.current) {
        cachedScaleRef.current = calculateScale(canvas);
      }
      const scale = cachedScaleRef.current;

      drawTrack(ctx, scale);

      // Draw Lap and Race Time - positioned below race selector area
      ctx.font = 'bold 32px Arial';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`Lap: ${currentLap}`, 30, 130);

      ctx.font = '20px Arial';
      ctx.fillStyle = '#FFFFFF';
      const hours = Math.floor(currentTime / 3600);
      const minutes = Math.floor((currentTime % 3600) / 60);
      const seconds = Math.floor(currentTime % 60);
      ctx.fillText(
        `Race Time: ${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`,
        30,
        160
      );

      Object.entries(currentFrame.drivers).forEach(([driverCode, driver]) => {
        const screenX = driver.x * scale.scaleX + scale.offsetX;
        const screenY = driver.y * scale.scaleY + scale.offsetY;
        const color = getDriverColor(driverCode);
        const isSelected = selectedDriver === driverCode;
        drawDriver(ctx, screenX, screenY, color, isSelected);
      });

      drawLeaderboard(ctx, currentFrame, canvas.width);

      // Show driver info - selected driver or leader
      if (selectedDriver && selectedDriverData) {
        drawDriverInfo(ctx, selectedDriverData, selectedDriver);
      } else {
        // Show leader info by default
        const leaderEntry = Object.entries(currentFrame.drivers)
          .sort(([, a], [, b]) => a.position - b.position)[0];
        if (leaderEntry) {
          drawDriverInfo(ctx, leaderEntry[1], leaderEntry[0]);
        }
      }

      drawControls(ctx, canvas.height);

      animationFrameRef.current = requestAnimationFrame(render);
    },
    [raceData, isPlaying, playbackSpeed, calculateScale, getFrames, getDriverColor, selectedDriver, selectedDriverData, currentLap, tyreImages]
  );

  // Load tyre images on mount
  useEffect(() => {
    const loadImages = async () => {
      const images: Record<number, HTMLImageElement> = {};
      const promises = Object.entries(TYRE_IMAGES).map(([key, src]) => {
        return new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            images[Number(key)] = img;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = src;
        });
      });
      await Promise.all(promises);
      setTyreImages(images);
    };
    loadImages();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const frames = getFrames();
      if (frames.length === 0) return;

      const currentFrameIdx = Math.min(Math.floor(frameIndexRef.current), frames.length - 1);
      const currentFrame = frames[currentFrameIdx];
      const scale = calculateScale(canvas);

      const leaderboardX = canvas.width - 180;
      if (x > leaderboardX - 10) {
        const rowHeight = 28;
        const startY = 60;
        const clickedIndex = Math.floor((y - startY) / rowHeight);
        
        const sortedDrivers = Object.entries(currentFrame.drivers)
          .sort(([, a], [, b]) => a.position - b.position);
        
        if (clickedIndex >= 0 && clickedIndex < sortedDrivers.length) {
          const [code] = sortedDrivers[clickedIndex];
          setSelectedDriver(prev => prev === code ? null : code);
          return;
        }
      }

      for (const [driverCode, driver] of Object.entries(currentFrame.drivers)) {
        const screenX = driver.x * scale.scaleX + scale.offsetX;
        const screenY = driver.y * scale.scaleY + scale.offsetY;
        const distance = Math.sqrt((x - screenX) ** 2 + (y - screenY) ** 2);
        
        if (distance < 15) {
          setSelectedDriver(prev => prev === driverCode ? null : driverCode);
          return;
        }
      }

      setSelectedDriver(null);
    };

    canvas.addEventListener('click', handleClick);
    return () => canvas.removeEventListener('click', handleClick);
  }, [getFrames, calculateScale]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleResize = () => {
      const container = canvas.parentElement;
      if (container) {
        canvas.width = container.clientWidth;
        canvas.height = container.clientHeight;
        cachedScaleRef.current = null; // Reset scale cache on resize
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    animationFrameRef.current = requestAnimationFrame(render);
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [render]);

  return (
    <div className="race-canvas-wrapper">
      <canvas ref={canvasRef} className="race-canvas-full" />
    </div>
  );
};

export default RaceCanvas;
