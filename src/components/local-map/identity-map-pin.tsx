'use client';

import { Calendar, Megaphone, MessageSquare, Map as MapIcon, Sparkles, Star } from 'lucide-react';

interface MapPinMarker {
  type?: string;
}

function GenericPin({ type }: { type: string }) {
  if (type === 'plan') {
    return (
      <div className="flex flex-col items-center">
        <div className="bg-blue-500 text-white p-2 rounded-xl shadow-sm border border-white/20">
          <MapIcon className="w-3.5 h-3.5" />
        </div>
        <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-blue-500" />
      </div>
    );
  }

  if (type === 'ad_campaign') {
    return (
      <div className="flex flex-col items-center">
        <div className="bg-amber-500 text-white p-2 rounded-xl shadow-sm border border-white/20">
          <Megaphone className="w-3.5 h-3.5" />
        </div>
        <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-amber-500" />
      </div>
    );
  }

  if (type === 'recommendation') {
    return (
      <div className="flex flex-col items-center">
        <div className="bg-emerald-500 text-white p-2 rounded-xl shadow-sm border border-white/20">
          <Star className="w-3.5 h-3.5" />
        </div>
        <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-emerald-500" />
      </div>
    );
  }

  if (type === 'pulse_event') {
    return (
      <div className="flex flex-col items-center animate-in fade-in zoom-in duration-500">
        <div className="bg-orange-500 text-white p-2 rounded-xl shadow-sm border border-white/20 ring-2 ring-orange-400/40 ring-offset-1 ring-offset-black/20">
          <Calendar className="w-3.5 h-3.5" />
        </div>
        <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-orange-500" />
      </div>
    );
  }

  if (type === 'pulse_deal') {
    return (
      <div className="flex flex-col items-center animate-in fade-in zoom-in duration-500">
        <div className="bg-pink-500 text-white p-2 rounded-xl shadow-sm border border-white/20 ring-2 ring-pink-400/40 ring-offset-1 ring-offset-black/20">
          <Sparkles className="w-3.5 h-3.5" />
        </div>
        <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-pink-500" />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="bg-primary text-primary-foreground p-2 rounded-xl shadow-sm border border-primary-foreground/20">
        <MessageSquare className="w-3.5 h-3.5" />
      </div>
      <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-primary" />
    </div>
  );
}

export function IdentityMapPin({ marker }: { marker: MapPinMarker }) {
  const type = marker.type || 'post';
  return <GenericPin type={type} />;
}

