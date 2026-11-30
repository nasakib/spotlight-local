import React from 'react';

export type TierLevel = 'free' | 'plus' | 'pro';

interface BadgeProps {
  tier: TierLevel;
  className?: string;
}

export function Badge({ tier, className = '' }: BadgeProps) {
  if (tier === 'free') return null;

  const getBadgeStyle = () => {
    switch (tier) {
      case 'plus':
        return 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-blue-500/50';
      case 'pro':
        return 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-purple-500/50';
      default:
        return 'bg-gray-500 text-white';
    }
  };

  const label = tier.charAt(0).toUpperCase() + tier.slice(1);

  return (
    <span className={`px-2 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider shadow-sm ${getBadgeStyle()} ${className}`}>
      {label}
    </span>
  );
}

