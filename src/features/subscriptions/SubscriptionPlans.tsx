'use client';

import React, { useState } from 'react';
import { TierLevel } from './Badge';

export function SubscriptionPlans({ currentTier }: { currentTier: TierLevel }) {
  const [loading, setLoading] = useState(false);

  const handleUpgrade = async (tier: TierLevel) => {
    setLoading(true);
    // In production, this would trigger Stripe checkout
    // For MVP, we simulate a delay
    setTimeout(() => {
      alert(`Upgraded to ${tier.toUpperCase()} successfully! (Mock)`);
      setLoading(false);
      window.location.reload();
    }, 1500);
  };

  const plans = [
    {
      id: 'free',
      name: 'Free',
      price: '$0',
      features: ['Basic Profile', 'Post 1 Gig / week', 'Standard Map Visibility'],
      actionText: currentTier === 'free' ? 'Current Plan' : 'Downgrade',
      disabled: currentTier === 'free'
    },
    {
      id: 'plus',
      name: 'Plus',
      price: '$4.99/mo',
      features: ['Plus Badge', 'Post 5 Gigs / week', 'Priority Map Visibility'],
      actionText: currentTier === 'plus' ? 'Current Plan' : 'Upgrade to Plus',
      disabled: currentTier === 'plus' || currentTier === 'pro',
      highlight: true
    },
    {
      id: 'pro',
      name: 'Pro',
      price: '$9.99/mo',
      features: ['Pro Badge', 'Unlimited Gigs', 'Maximum Map Visibility', '0% Escrow Fees'],
      actionText: currentTier === 'pro' ? 'Current Plan' : 'Upgrade to Pro',
      disabled: currentTier === 'pro'
    }
  ];

  return (
    <div className="w-full mt-8">
      <h3 className="text-2xl font-bold text-white mb-6">Subscription Plans</h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map(plan => (
          <div 
            key={plan.id} 
            className={`p-6 rounded-2xl flex flex-col ${
              plan.highlight ? 'bg-gradient-to-br from-blue-900/40 to-cyan-900/40 border border-blue-500/50 relative' : 'bg-[#1a2130] border border-white/5'
            }`}
          >
            {plan.highlight && (
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-500 text-white text-xs font-bold px-3 py-1 rounded-full">
                RECOMMENDED
              </span>
            )}
            <h4 className="text-xl font-bold text-white">{plan.name}</h4>
            <div className="text-3xl font-black text-white mt-2 mb-6">{plan.price}</div>
            
            <ul className="flex-1 flex flex-col gap-3 mb-8">
              {plan.features.map((feature, i) => (
                <li key={i} className="flex items-center text-sm text-gray-300">
                  <svg className="w-4 h-4 text-green-400 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  {feature}
                </li>
              ))}
            </ul>

            <button
              onClick={() => handleUpgrade(plan.id as TierLevel)}
              disabled={plan.disabled || loading}
              className={`w-full py-3 rounded-xl font-bold transition-all ${
                plan.disabled 
                  ? 'bg-gray-800 text-gray-500 cursor-not-allowed' 
                  : plan.highlight 
                    ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/25'
                    : 'bg-white text-black hover:bg-gray-200'
              }`}
            >
              {loading && !plan.disabled ? 'Processing...' : plan.actionText}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

