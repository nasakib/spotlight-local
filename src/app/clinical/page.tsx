'use client';

import { useState, useEffect } from 'react';
import { BrainCircuit, Activity, Database, Users, AlertTriangle, Fingerprint, Waves } from 'lucide-react';
import { cn } from '@/shared/utils';

interface BiometricStream {
    id: string;
    hrv_rmssd: string;
    hrv_lfhf: string;
    gsr_scl: string;
    gsr_scr_freq: string;
    arousal: number;
    dampening: number;
    chaos: number;
    repair: number;
    stateLabel: string;
    geohash: string;
    timestamp: string;
}

const generateMockStream = (): BiometricStream => {
    // Determine physiological state based on research
    const states = ["Baseline Flow", "Hyper-Arousal", "Global Suppression", "Polypharmacy Conflict"];
    const r = Math.random();
    let stateLabel = states[0];
    if (r > 0.85) stateLabel = states[3];
    else if (r > 0.6) stateLabel = states[1];
    else if (r > 0.4) stateLabel = states[2];

    let rmssd, lfhf, scl, scr_freq, arousal, dampening, chaos, repair;

    switch (stateLabel) {
        case "Baseline Flow":
            rmssd = 60 + Math.random() * 20; // High RMSSD
            lfhf = 0.5 + Math.random() * 0.5; // Low LF/HF
            scl = 1.0 + Math.random() * 0.5; // Stable
            scr_freq = Math.random() * 0.5; // Rare
            arousal = 0.2; dampening = 0.1; chaos = 0.05; repair = 0.9;
            break;
        case "Hyper-Arousal":
            rmssd = 15 + Math.random() * 15; // Low RMSSD
            lfhf = 2.0 + Math.random() * 2.0; // High LF/HF
            scl = 3.0 + Math.random() * 2.0; // High
            scr_freq = 5.0 + Math.random() * 5.0; // Frequent
            arousal = 0.9; dampening = 0.0; chaos = 0.6; repair = 0.1;
            break;
        case "Global Suppression":
            rmssd = 40 + Math.random() * 10;
            lfhf = 0.8 + Math.random() * 0.4;
            scl = 0.2 + Math.random() * 0.3; // Low SCL
            scr_freq = 0; // No SCR
            arousal = 0.0; dampening = 0.9; chaos = 0.1; repair = 0.4;
            break;
        case "Polypharmacy Conflict":
            rmssd = 10 + Math.random() * 30; // Unpredictable
            lfhf = 1.0 + Math.random() * 3.0; // Chaotic
            scl = 1.5 + Math.random() * 2.5; 
            scr_freq = 2.0 + Math.random() * 6.0; 
            arousal = 0.8; dampening = 0.7; chaos = 0.95; repair = 0.0;
            break;
        default:
            rmssd = 40; lfhf = 1; scl = 1; scr_freq = 1;
            arousal = 0; dampening = 0; chaos = 0; repair = 0;
    }

    // Add noise
    arousal = Math.min(1, Math.max(0, arousal + (Math.random() * 0.1 - 0.05)));
    chaos = Math.min(1, Math.max(0, chaos + (Math.random() * 0.1 - 0.05)));
    repair = Math.min(1, Math.max(0, repair + (Math.random() * 0.1 - 0.05)));

    return {
        id: Math.random().toString(36).substring(7),
        hrv_rmssd: rmssd.toFixed(1),
        hrv_lfhf: lfhf.toFixed(2),
        gsr_scl: scl.toFixed(2),
        gsr_scr_freq: scr_freq.toFixed(1),
        arousal, dampening, chaos, repair,
        stateLabel,
        geohash: "9q8yy" + Math.floor(Math.random() * 10),
        timestamp: new Date().toLocaleTimeString()
    };
};

// Cognition Movement Visualizer
function CognitionMovement({ stream }: { stream: BiometricStream | null }) {
    if (!stream) {
        return <div className="h-48 flex items-center justify-center border border-border/50 rounded-3xl bg-black/20 text-muted-foreground">Awaiting Topology Data...</div>;
    }

    const { chaos, arousal, repair, stateLabel } = stream;
    
    // Map topology to CSS animations
    const animationDuration = `${Math.max(0.5, 3 - (arousal * 2))}s`;
    const blurAmount = `${chaos * 10}px`;
    const pulseScale = 1 + (arousal * 0.5);
    
    let ringColor = "border-blue-500/50";
    if (stateLabel === "Hyper-Arousal") ringColor = "border-red-500/80";
    if (stateLabel === "Global Suppression") ringColor = "border-slate-500/50";
    if (stateLabel === "Polypharmacy Conflict") ringColor = "border-purple-500/80 border-dashed";
    if (stateLabel === "Baseline Flow") ringColor = "border-green-500/60";

    return (
        <div className="h-64 flex flex-col items-center justify-center border border-border/50 rounded-3xl bg-black/40 relative overflow-hidden shadow-inner">
            <h3 className="absolute top-4 left-6 text-sm font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                <Waves className="w-4 h-4" />
                Cognition Topology
            </h3>
            
            <div className="relative flex items-center justify-center w-32 h-32">
                {/* Inner Core */}
                <div 
                    className={cn("absolute w-12 h-12 rounded-full z-10 transition-colors duration-1000", stateLabel === "Baseline Flow" ? "bg-green-400" : stateLabel === "Hyper-Arousal" ? "bg-red-500" : stateLabel === "Polypharmacy Conflict" ? "bg-purple-500" : "bg-slate-600")}
                    style={{ 
                        filter: `blur(${blurAmount})`,
                        transform: `scale(${pulseScale})`,
                        transition: 'transform 1s cubic-bezier(0.4, 0, 0.2, 1), filter 1s ease-in-out'
                    }}
                />
                {/* Oscillating Rings */}
                <div 
                    className={cn("absolute w-full h-full rounded-full border-4 animate-ping", ringColor)}
                    style={{ animationDuration }}
                />
                <div 
                    className={cn("absolute w-24 h-24 rounded-full border-2 animate-spin", ringColor)}
                    style={{ animationDuration: `${Math.max(1, 5 - chaos * 4)}s` }}
                />
            </div>
            <div className="absolute bottom-4 right-6 text-right">
                <p className="text-xs text-muted-foreground font-mono">ρ: {repair.toFixed(2)} | χ: {chaos.toFixed(2)}</p>
                <p className={cn("text-sm font-bold", stateLabel === "Baseline Flow" && "text-green-400", stateLabel === "Hyper-Arousal" && "text-red-400", stateLabel === "Polypharmacy Conflict" && "text-purple-400")}>
                    {stateLabel}
                </p>
            </div>
        </div>
    );
}

// Topological Anomaly Tracker (New Component)
function AnomalyTracker({ streams }: { streams: BiometricStream[] }) {
    const anomalies = streams.filter(s => s.chaos > 0.7 || s.stateLabel === "Polypharmacy Conflict" || s.stateLabel === "Hyper-Arousal");
    
    return (
        <div className="bg-red-500/10 border border-red-500/20 rounded-3xl p-6 shadow-xl max-h-64 overflow-y-auto">
            <h2 className="text-lg font-bold flex items-center gap-2 mb-4 text-red-500">
                <AlertTriangle className="w-5 h-5" />
                Topological Anomalies
            </h2>
            <div className="space-y-3">
                {anomalies.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic">No severe topological fracturing detected.</p>
                ) : anomalies.map(a => (
                    <div key={a.id} className="p-3 bg-red-500/10 rounded-xl border border-red-500/30">
                        <div className="flex justify-between items-center mb-1">
                            <span className="font-bold text-sm text-red-400">{a.stateLabel}</span>
                            <span className="text-xs font-mono text-muted-foreground">{a.timestamp}</span>
                        </div>
                        <p className="text-xs text-red-300">
                            Geohash: {a.geohash} | Chaos Index: {(a.chaos * 100).toFixed(0)}%
                        </p>
                    </div>
                ))}
            </div>
        </div>
    );
}


export default function ClinicalDashboard() {
    const [biometricStreams, setBiometricStreams] = useState<BiometricStream[]>([]);

    useEffect(() => {
        // Mock streaming from BabelForge Clinical Engine using verified algorithms
        const interval = setInterval(() => {
            setBiometricStreams(prev => {
                return [generateMockStream(), ...prev].slice(0, 15); // Keep last 15
            });
        }, 1500);

        return () => clearInterval(interval);
    }, []);

    const latestStream = biometricStreams[0] || null;

    return (
        <div className="min-h-screen bg-background text-foreground p-8">
            <div className="max-w-7xl mx-auto space-y-8">
                
                <header className="flex items-center justify-between border-b border-border/50 pb-6">
                    <div>
                        <h1 className="text-3xl font-black flex items-center gap-3 tracking-tight">
                            <BrainCircuit className="w-8 h-8 text-primary" />
                            BabelForge Clinical
                        </h1>
                        <p className="text-muted-foreground mt-2 font-medium">
                            Neuroscience Data Lake & Topological Ingestion
                        </p>
                    </div>
                    <div className="flex gap-4">
                        <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 text-center">
                            <p className="text-xs text-primary uppercase font-bold tracking-wider">Active Streams</p>
                            <p className="text-2xl font-black text-foreground">1,024</p>
                        </div>
                        <div className="bg-secondary/10 border border-secondary/20 rounded-xl p-4 text-center">
                            <p className="text-xs text-secondary uppercase font-bold tracking-wider">Coherence</p>
                            <p className="text-2xl font-black text-foreground">88.4%</p>
                        </div>
                    </div>
                </header>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column: Visualizer & Anomalies */}
                    <div className="space-y-6">
                        <CognitionMovement stream={latestStream} />
                        <AnomalyTracker streams={biometricStreams} />
                        
                        <div className="bg-card/50 backdrop-blur-md border border-border rounded-3xl p-6 shadow-xl">
                            <h2 className="text-lg font-bold flex items-center gap-2 mb-4">
                                <Database className="w-5 h-5 text-blue-500" />
                                Pipeline Status
                            </h2>
                            <ul className="space-y-4 text-sm">
                                <li className="flex justify-between items-center border-b border-border/50 pb-2">
                                    <span className="text-muted-foreground">Source</span>
                                    <span className="font-semibold">Spotlight Local Wearables</span>
                                </li>
                                <li className="flex justify-between items-center border-b border-border/50 pb-2">
                                    <span className="text-muted-foreground">Middleware</span>
                                    <span className="font-semibold text-primary">Mycos Router</span>
                                </li>
                                <li className="flex justify-between items-center pt-2">
                                    <span className="text-muted-foreground">Topological Engine</span>
                                    <span className="font-bold">BabelForge</span>
                                </li>
                            </ul>
                        </div>
                    </div>

                    {/* Right Column: Main Telemetry Feed */}
                    <div className="lg:col-span-2 space-y-6">
                        <div className="bg-card/50 backdrop-blur-md border border-border rounded-3xl p-6 shadow-xl h-full">
                            <h2 className="text-xl font-bold flex items-center gap-2 mb-6">
                                <Fingerprint className="w-5 h-5 text-green-500" />
                                High-Dimensional Boundary Signals (HRV/GSR)
                            </h2>
                            
                            <div className="space-y-3">
                                {biometricStreams.map((stream) => (
                                    <div key={stream.id} className="flex items-center justify-between p-4 bg-background/50 rounded-2xl border border-border/50 hover:border-primary/50 transition-colors">
                                        <div className="flex items-center gap-4">
                                            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                                            <div className="flex flex-col">
                                                <span className="font-mono text-sm text-foreground">{stream.timestamp}</span>
                                                <span className="font-mono text-[10px] text-muted-foreground uppercase">loc:{stream.geohash}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            {/* HRV Metrics */}
                                            <div className="text-right border-r border-border/50 pr-4">
                                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">HRV (RMSSD)</p>
                                                <p className="font-mono text-sm">{stream.hrv_rmssd} ms</p>
                                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mt-1">LF/HF Ratio</p>
                                                <p className="font-mono text-sm">{stream.hrv_lfhf}</p>
                                            </div>
                                            {/* GSR Metrics */}
                                            <div className="text-right border-r border-border/50 pr-4">
                                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">GSR (SCL)</p>
                                                <p className="font-mono text-sm">{stream.gsr_scl} µS</p>
                                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mt-1">Phasic SCR</p>
                                                <p className="font-mono text-sm">{stream.gsr_scr_freq} peaks/m</p>
                                            </div>
                                            {/* State */}
                                            <div className="w-32 text-right">
                                                <span className={cn("text-xs font-bold px-2 py-1 rounded-full",
                                                    stream.stateLabel === "Baseline Flow" ? "bg-green-500/10 text-green-500" :
                                                    stream.stateLabel === "Hyper-Arousal" ? "bg-red-500/10 text-red-500" :
                                                    stream.stateLabel === "Polypharmacy Conflict" ? "bg-purple-500/10 text-purple-500" :
                                                    "bg-slate-500/10 text-slate-500"
                                                )}>
                                                    {stream.stateLabel}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {biometricStreams.length === 0 && (
                                    <div className="p-8 text-center text-muted-foreground">
                                        Awaiting high-dimensional streams from Mycos Broker...
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                </div>

            </div>
        </div>
    );
}


