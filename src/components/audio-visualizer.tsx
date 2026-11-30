'use client';

import { useState, useEffect, useRef } from 'react';
import { Play, Pause, Maximize2, Expand } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/shared/utils';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';


interface AudioVisualizerProps {
  url: string;
  className?: string;
  variant?: 'default' | 'compact';
}

export function AudioVisualizer({ url, className, variant = 'default' }: AudioVisualizerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);


  // Fake visualizer bars for UI purposes (fallback)
  const [bars, setBars] = useState<number[]>(Array(40).fill(10));
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.load();
      setIsPlaying(false);
      setProgress(0);
    }
  }, [url]);

  useEffect(() => {
    if (isPlaying && audioRef.current && !audioContextRef.current) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        const analyser = audioContext.createAnalyser();
        const source = audioContext.createMediaElementSource(audioRef.current);
        
        analyser.fftSize = 64;
        source.connect(analyser);
        analyser.connect(audioContext.destination);
        
        audioContextRef.current = audioContext;
        analyserRef.current = analyser;
        sourceRef.current = source;
      } catch (err) {
        console.error('Failed to initialize AudioContext:', err);
      }
    }

    if (isPlaying && audioContextRef.current?.state === 'suspended') {
      audioContextRef.current.resume();
    }

    if (isPlaying && analyserRef.current) {
      const bufferLength = analyserRef.current.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      
      const updateBars = () => {
        analyserRef.current?.getByteFrequencyData(dataArray);
        const newBars = Array.from(dataArray).map(val => Math.max(10, (val / 255) * 100));
        // Pad or slice to 40 bars
        const paddedBars = [...newBars];
        while (paddedBars.length < 40) paddedBars.push(10);
        setBars(paddedBars.slice(0, 40));
        animationFrameRef.current = requestAnimationFrame(updateBars);
      };
      
      updateBars();
    } else {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      setBars(Array(40).fill(10));
    }

    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      setProgress((audio.currentTime / audio.duration) * 100);
    };

    const handleLoadedMetadata = () => {
      setDuration(audio.duration);
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setProgress(0);
      audio.currentTime = 0;
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
    };
  }, []);



  const togglePlay = async () => {
    if (audioRef.current) {
      if (audioContextRef.current?.state === 'suspended') {
        await audioContextRef.current.resume();
      }

      if (isPlaying) {
        audioRef.current.pause();
      } else {
        try {
          await audioRef.current.play();
        } catch (err) {
          console.error("Playback failed:", err);
        }
      }
      setIsPlaying(!isPlaying);
    }
  };



  const formatTime = (time: number) => {
    if (isNaN(time)) return '0:00';
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const isCompact = variant === 'compact';

  const handleFullscreen = () => {
    const el = document.getElementById('visualizer-fullscreen-container');
    if (el) {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(console.error);
      } else {
        el.requestFullscreen().catch(console.error);
      }
    }
  };

  const VisualizerContent = ({ expanded = false }: { expanded?: boolean }) => (
    <div className={cn("flex-1 flex flex-col min-w-0 justify-center", expanded ? "h-full w-full gap-4 px-4" : "gap-1.5")}>
      <div className={cn("flex items-center justify-between gap-0.5 px-1 overflow-hidden", expanded ? "h-64 sm:h-96" : "h-6")}>
        {bars.map((height, i) => (
          <div 
            key={i} 
            className={cn(
              "rounded-full transition-all duration-150 ease-in-out",
              isPlaying ? "bg-primary" : "bg-primary/30",
              expanded ? "w-4 sm:w-8" : "w-1"
            )}
            style={{ 
              height: `${height}%`,
              opacity: i < (progress / 100) * bars.length ? 1 : 0.4
            }}
          />
        ))}
      </div>

      <div className="flex items-center justify-between px-0.5">
        <span className={cn("font-bold text-primary/60 font-mono tracking-tighter", expanded ? "text-sm sm:text-base" : "text-[10px]")}>
          {formatTime(audioRef.current?.currentTime || 0)}
        </span>
        <span className={cn("font-bold text-primary/60 font-mono tracking-tighter", expanded ? "text-sm sm:text-base" : "text-[10px]")}>
          {formatTime(duration)}
        </span>
      </div>
    </div>
  );

  return (
    <div className={cn("flex flex-col p-3 bg-card rounded-2xl border border-primary/20 shadow-sm animate-in fade-in duration-500", 
      isCompact ? "gap-2" : "gap-3 p-4 rounded-3xl shadow-lg", 
      className)}>
      <audio ref={audioRef} src={url} preload="metadata" crossOrigin="anonymous" />

      <div className={cn("flex items-center", isCompact ? "gap-2" : "gap-3")}>
        <Button 
          variant="secondary" 
          size="icon" 
          onClick={togglePlay}
          className={cn("shrink-0 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 shadow-md hover:scale-105 active:scale-95 transition-all duration-200",
            isCompact ? "h-8 w-8" : "h-12 w-12"
          )}
        >
          {isPlaying ? <Pause className={cn("fill-current", isCompact ? "h-3 w-3" : "h-5 w-5")} /> : <Play className={cn("fill-current ml-1", isCompact ? "h-3 w-3" : "h-5 w-5")} />}
        </Button>

        <VisualizerContent />

        <Dialog>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" className={cn("shrink-0 rounded-full hover:bg-primary/10 text-primary", isCompact ? "h-6 w-6" : "h-8 w-8")}>
              <Expand className={cn(isCompact ? "h-3 w-3" : "h-4 w-4")} />
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-4xl w-[90vw] h-[80vh] flex flex-col p-0 overflow-hidden bg-background border-primary/20">
            <div id="visualizer-fullscreen-container" className="w-full h-full bg-background flex flex-col items-center justify-center p-8 relative">
              <Button 
                variant="ghost" 
                size="icon" 
                onClick={handleFullscreen}
                className="absolute top-4 right-4 z-50 text-muted-foreground hover:text-primary bg-background/50 backdrop-blur-sm"
              >
                <Maximize2 className="h-5 w-5" />
              </Button>
              <div className="w-full max-w-3xl flex-1 flex flex-col justify-center">
                <VisualizerContent expanded={true} />
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="px-1">
        <Slider 
          value={[progress]} 
          max={100} 
          step={0.1}
          onValueChange={(vals) => {
            if (audioRef.current) {
              const newTime = (vals[0] / 100) * duration;
              audioRef.current.currentTime = newTime;
              setProgress(vals[0]);
            }
          }}
          className={cn("cursor-pointer", isCompact && "h-1.5")}
        />
      </div>
    </div>
  );
}
