'use client';

import { Bot, Phone, Video } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { ChatPresence } from './chat-presence';
import { Button } from '@/components/ui/button';
import { useToast } from '@/shared/hooks/use-toast';

interface ChatHeaderProps {
  title: string;
  threadType: string | null;
  activeActor: { id: string; name: string; type: string; image?: string } | null;
  threadAiEnabled: boolean;
  isTogglingAi: boolean;
  onToggleAi: (checked: boolean) => void;
  threadId: string;
}

export function ChatHeader({
  title,
  threadType,
  activeActor,
  threadAiEnabled,
  isTogglingAi,
  onToggleAi,
  threadId,
}: ChatHeaderProps) {
  const { toast } = useToast();

  const handleCall = (type: 'video' | 'voice') => {
    toast({
      title: 'Incoming pulse.',
      description: `Future ${type} calling feature coming soon.`,
    });
  };

  return (
    <header className="p-3 border-b bg-muted flex items-center justify-between rounded-t-3xl">
      <div className="flex items-center">
        <div>
          <h3 className="font-semibold text-sm flex items-center">{title}</h3>
          <p className="text-[10px] text-muted-foreground">
            Chatting as {activeActor?.name || 'Guest'}
          </p>
        </div>
        <ChatPresence threadId={threadId} />
      </div>
      
      <div className="flex items-center gap-3">
        {/* Call Buttons Placeholder */}
        <div className="flex items-center gap-1 border-r pr-3 mr-1 border-border/40">
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10" onClick={() => handleCall('voice')} title="Voice Call">
            <Phone className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10" onClick={() => handleCall('video')} title="Video Call">
            <Video className="h-4 w-4" />
          </Button>
        </div>

        {/* AI Toggle for GROUP threads */}
        {threadType === 'GROUP' && activeActor && (
          <div className="flex items-center gap-2">
            <Bot className="h-3.5 w-3.5 text-primary/70" />
            <span className="text-[10px] font-semibold text-muted-foreground hidden sm:inline">Summon AI (@spotlight)</span>
            <Switch
              checked={threadAiEnabled}
              disabled={isTogglingAi}
              className="scale-75"
              onCheckedChange={onToggleAi}
            />
          </div>
        )}
        {/* AI status indicator for tribe threads */}
        {threadType === 'TRIBE' && (
          <div className="flex items-center gap-1.5 hidden sm:flex">
            <Bot className="h-3.5 w-3.5 text-primary/70" />
            <span className="text-[10px] font-medium text-primary/70">AI Active</span>
          </div>
        )}
      </div>
    </header>
  );
}

