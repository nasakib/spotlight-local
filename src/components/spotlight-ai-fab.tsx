'use client';

import { useState, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { Sparkles, X, Loader2 } from 'lucide-react';
import { cn } from '@/shared/utils';
import { motion, AnimatePresence } from 'framer-motion';

const AiConciergeContent = dynamic(() => import('@/app/ai-concierge/concierge-content'), {
  ssr: false,
  loading: () => (
    <div className="flex flex-col items-center justify-center min-h-[300px] gap-3">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  ),
});

export default function SpotlightAIFab() {
    const pathname = usePathname();
    const [isOpen, setIsOpen] = useState(false);
    
    // Don't show the FAB if we are already on the AI page
    if (pathname === '/ai-concierge') {
        return null;
    }

    return (
        <div className="fixed bottom-6 right-6 z-50 md:bottom-10 md:right-10 pointer-events-none flex flex-col items-end justify-end">
            <AnimatePresence>
                {isOpen && (
                    <motion.div 
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 20 }}
                        className="absolute bottom-20 right-0 w-[90vw] md:w-[450px] max-h-[80vh] overflow-y-auto bg-background border-2 border-border shadow-2xl rounded-3xl pointer-events-auto z-50"
                    >
                        <div className="sticky top-0 right-0 z-50 flex justify-end p-4 pb-0 bg-background/80 backdrop-blur-sm">
                            <button onClick={() => setIsOpen(false)} className="p-2 rounded-full bg-muted hover:bg-muted/80 text-foreground transition-colors shadow-sm">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="px-2 pb-6 pt-0">
                            <Suspense fallback={
                              <div className="flex flex-col items-center justify-center min-h-[300px] gap-3">
                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                              </div>
                            }>
                                <AiConciergeContent />
                            </Suspense>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <motion.div
                drag
                dragMomentum={false}
                className="pointer-events-auto relative mt-4"
            >
                <div className="relative group">
                    <div className="absolute -inset-1 bg-gradient-to-r from-primary via-blue-500 to-purple-600 rounded-full blur opacity-40 group-hover:opacity-75 transition duration-500 group-hover:duration-200 animate-pulse"></div>
                    <button 
                        onClick={() => setIsOpen(!isOpen)}
                        className={cn(
                            "relative flex items-center justify-center w-14 h-14 bg-background border-2 border-primary/50 text-primary rounded-full shadow-2xl transition-all duration-300",
                            "hover:scale-110 hover:shadow-primary/50 active:scale-95 cursor-grab active:cursor-grabbing"
                        )}
                    >
                        {isOpen ? <X className="w-6 h-6" /> : <Sparkles className="w-6 h-6 animate-pulse" />}
                    </button>
                </div>
            </motion.div>
        </div>
    );
}

