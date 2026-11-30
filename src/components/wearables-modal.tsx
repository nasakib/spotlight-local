'use client';

import { useState } from 'react';
import { Activity, Watch, ShieldAlert } from 'lucide-react';
import { cn } from '@/shared/utils';

export default function WearablesModal({ isOpen, onClose }: { isOpen: boolean, onClose: () => void }) {
    const [isPairing, setIsPairing] = useState(false);
    const [paired, setPaired] = useState(false);
    const [showToast, setShowToast] = useState(false);

    if (!isOpen) return null;

    const handlePair = () => {
        setIsPairing(true);
        // Simulate pairing delay
        setTimeout(() => {
            setIsPairing(false);
            setPaired(true);
            setShowToast(true);
            
            // Auto hide toast
            setTimeout(() => setShowToast(false), 5000);
        }, 2000);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
            <div className="relative w-full max-w-md p-6 bg-card border border-border shadow-2xl rounded-3xl overflow-hidden">
                
                <button 
                    onClick={onClose}
                    className="absolute top-4 right-4 p-2 text-muted-foreground hover:text-foreground transition-colors"
                >
                    ✕
                </button>

                <div className="flex flex-col items-center text-center space-y-4">
                    <div className="p-4 bg-primary/10 rounded-2xl border border-primary/20">
                        <Watch className="w-12 h-12 text-primary" />
                    </div>
                    
                    <div>
                        <h2 className="text-2xl font-bold tracking-tight">Connect Device</h2>
                        <p className="text-sm text-muted-foreground mt-2">
                            Pair your Oura Ring or Apple Watch to stream anonymized biometric telemetry to the Mycos ecosystem.
                        </p>
                    </div>

                    <div className="w-full bg-secondary/30 rounded-xl p-4 text-left border border-border mt-4">
                        <h3 className="text-sm font-bold flex items-center gap-2 mb-2">
                            <ShieldAlert className="w-4 h-4 text-yellow-500" />
                            Community Pulse Opt-In
                        </h3>
                        <p className="text-xs text-muted-foreground">
                            By pairing a device, you grant <span className="font-bold text-foreground">BabelForge Wearables SDK</span> permission to process anonymized biometric data (like heart rate variance) to contribute to the local community pulse and energy level.
                        </p>
                    </div>

                    <button 
                        onClick={handlePair}
                        disabled={isPairing || paired}
                        className={cn(
                            "w-full py-4 rounded-xl font-bold transition-all duration-300",
                            paired ? "bg-green-500/20 text-green-500 border border-green-500/50" : 
                            isPairing ? "bg-primary/50 cursor-not-allowed text-primary-foreground" : "bg-primary text-primary-foreground hover:bg-primary/90 hover:scale-[1.02]"
                        )}
                    >
                        {paired ? "Device Paired" : isPairing ? "Pairing..." : "Initialize Bluetooth Pairing"}
                    </button>
                </div>

                {/* Feature Coming Soon Toast */}
                <div className={cn(
                    "absolute bottom-4 left-4 right-4 bg-yellow-500/10 border border-yellow-500/50 text-yellow-500 p-3 rounded-xl flex items-center gap-3 transition-all duration-500",
                    showToast ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0 pointer-events-none"
                )}>
                    <Activity className="w-5 h-5 animate-pulse" />
                    <p className="text-xs font-semibold">
                        [Wearables] Feature Coming Soon! Pending hardware SDK integration. Foundation is active.
                    </p>
                </div>

            </div>
        </div>
    );
}

