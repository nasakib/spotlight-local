'use client';

import { useState, useRef, useEffect } from 'react';
import { Mic, Square, Trash2, Play, Pause, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/utils';

interface VoiceRecorderProps {
  onStop: (file: File) => void;
  onCancel: () => void;
  className?: string;
}

export function VoiceRecorder({ onStop, onCancel, className }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Initialize Audio Context and Analyser for visualization
  const startVisualization = (stream: MediaStream) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const analyser = audioContext.createAnalyser();
    const source = audioContext.createMediaStreamSource(stream);
    
    analyser.fftSize = 256;
    source.connect(analyser);
    
    audioContextRef.current = audioContext;
    analyserRef.current = analyser;
    
    draw();
  };

  const draw = () => {
    if (!canvasRef.current || !analyserRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    const bufferLength = analyserRef.current.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    const renderFrame = () => {
      animationFrameRef.current = requestAnimationFrame(renderFrame);
      analyserRef.current?.getByteFrequencyData(dataArray);
      
      const width = canvas.width;
      const height = canvas.height;
      
      ctx.clearRect(0, 0, width, height);
      
      const barWidth = (width / bufferLength) * 2.5;
      let x = 0;
      
      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * height;
        
        const gradient = ctx.createLinearGradient(0, height, 0, 0);
        gradient.addColorStop(0, 'rgba(var(--primary), 0.2)');
        gradient.addColorStop(1, 'rgba(var(--primary), 1)');
        
        ctx.fillStyle = `rgb(59, 130, 246)`; // Default primary color if css variable fails
        // Try to use Tailwind primary color if possible
        const primaryColor = getComputedStyle(document.documentElement).getPropertyValue('--primary');
        if (primaryColor) {
           ctx.fillStyle = `hsl(${primaryColor})`;
        }

        ctx.fillRect(x, height - barHeight, barWidth, barHeight);
        x += barWidth + 1;
      }
    };
    
    renderFrame();
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      let mimeType = '';
      if (MediaRecorder.isTypeSupported('audio/webm')) {
        mimeType = 'audio/webm';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        mimeType = 'audio/mp4';
      }

      const mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        const type = mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type });
        setAudioBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
        
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
        
        if (audioContextRef.current) {
          audioContextRef.current.close();
        }
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
      startVisualization(stream);
      
      timerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);
      
    } catch (err) {
      console.error('Error accessing microphone:', err);
      alert('Could not access microphone. Please check permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const handleCancel = () => {
    if (isRecording) {
      stopRecording();
    }
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    onCancel();
  };

  const handleSend = () => {
    if (audioBlob) {
      const ext = audioBlob.type.includes('mp4') ? 'mp4' : 'webm';
      const file = new File([audioBlob], `voice-message-${Date.now()}.${ext}`, { type: audioBlob.type });
      onStop(file);
    }
  };

  const togglePlayback = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (audioContextRef.current) audioContextRef.current.close();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  return (
    <div className={cn("flex flex-col gap-3 p-4 bg-background border rounded-3xl shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-300", className)}>
      {!previewUrl ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn("h-3 w-3 rounded-full bg-destructive", isRecording && "animate-pulse")} />
              <span className="text-sm font-mono font-bold">
                {formatDuration(recordingDuration)}
              </span>
              <span className="text-xs text-muted-foreground">
                {isRecording ? "Recording..." : "Ready to record"}
              </span>
            </div>
            {isRecording && (
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10" onClick={handleCancel}>
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
          
          <div className="h-16 w-full bg-muted rounded-2xl overflow-hidden flex items-center justify-center">
            {isRecording ? (
              <canvas ref={canvasRef} width={300} height={60} className="w-full h-full" />
            ) : (
              <Mic className="h-8 w-8 text-muted-foreground/30" />
            )}
          </div>
          
          <div className="flex justify-center">
            {!isRecording ? (
              <Button 
                onClick={startRecording}
                className="h-16 w-16 rounded-full bg-primary hover:bg-primary/90 shadow-lg hover:scale-105 transition-all"
              >
                <Mic className="h-8 w-8" />
              </Button>
            ) : (
              <Button 
                onClick={stopRecording}
                className="h-16 w-16 rounded-full bg-destructive hover:bg-destructive/90 shadow-lg hover:scale-105 transition-all"
              >
                <Square className="h-6 w-6 fill-current" />
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Preview Recording</span>
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={() => setPreviewUrl(null)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
          
          <div className="flex items-center gap-3 bg-muted p-3 rounded-2xl">
            <Button size="icon" variant="default" className="h-10 w-10 rounded-full" onClick={togglePlayback}>
              {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current ml-1" />}
            </Button>
            <div className="flex-1">
              <div className="h-1 bg-primary/20 rounded-full w-full overflow-hidden">
                <div 
                  className="h-full bg-primary transition-all duration-100" 
                  style={{ width: isPlaying ? '100%' : '0%', transitionDuration: isPlaying ? `${recordingDuration}s` : '0s' }} 
                />
              </div>
            </div>
            <span className="text-xs font-mono">{formatDuration(recordingDuration)}</span>
          </div>
          
          <audio 
            ref={audioRef} 
            src={previewUrl} 
            onEnded={() => setIsPlaying(false)} 
            onPause={() => setIsPlaying(false)}
            onPlay={() => setIsPlaying(true)}
          />
          
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1 rounded-2xl" onClick={handleCancel}>
              <Trash2 className="h-4 w-4 mr-2" /> Discard
            </Button>
            <Button className="flex-2 rounded-2xl" onClick={handleSend}>
              <Send className="h-4 w-4 mr-2" /> Send Message
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

