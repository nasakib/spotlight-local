'use client';

import React, { useState } from 'react';

export function FiatOnramp() {
  const [isOpen, setIsOpen] = useState(false);
  const [amount, setAmount] = useState('50');

  return (
    <div className="w-full mt-6 bg-[#1a2130] rounded-2xl border border-white/5 p-6">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-xl font-bold text-white flex items-center gap-2">
            <svg className="w-6 h-6 text-[#635BFF]" viewBox="0 0 32 32" fill="currentColor">
              <path d="M14.016 14.127v-3.805c0-1.423 1.155-1.921 2.502-1.921 1.636 0 3.326.471 4.542 1.341l1.503-4.57c-1.63-1.042-4.04-1.571-6.425-1.571-4.708 0-8.293 2.507-8.293 7.219 0 7.828 10.595 6.438 10.595 10.421 0 1.688-1.455 2.228-3.085 2.228-2.072 0-4.303-.787-5.836-2.012l-1.632 4.675c1.884 1.258 4.673 1.942 7.42 1.942 4.966 0 8.525-2.455 8.525-7.391 0-8.118-10.816-6.6-10.816-10.556z"/>
            </svg>
            Add Crypto via Stripe
          </h3>
          <p className="text-gray-400 text-sm mt-1">Buy USDC on Base instantly using your credit card or Apple Pay.</p>
        </div>
        <button 
          onClick={() => setIsOpen(!isOpen)}
          className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 px-4 rounded-xl transition-colors"
        >
          {isOpen ? 'Close' : 'Fund Wallet'}
        </button>
      </div>

      {isOpen && (
        <div className="mt-6 pt-6 border-t border-white/10 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="max-w-sm mx-auto bg-white rounded-2xl p-6 text-black shadow-xl">
            <div className="text-center mb-6">
              <h4 className="font-bold text-xl text-gray-800">Buy USDC</h4>
              <p className="text-gray-500 text-sm">Powered by Stripe</p>
            </div>
            
            <div className="mb-4">
              <label className="block text-sm font-bold text-gray-700 mb-2">You Pay (USD)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 font-bold">$</span>
                <input 
                  type="number" 
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full pl-8 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-lg focus:outline-none focus:ring-2 focus:ring-[#635BFF]"
                />
              </div>
            </div>

            <div className="mb-6">
              <label className="block text-sm font-bold text-gray-700 mb-2">You Receive (Est.)</label>
              <div className="w-full px-4 py-3 bg-gray-100 border border-gray-200 rounded-xl font-bold text-lg text-gray-600 flex justify-between">
                <span>{(parseFloat(amount || '0') * 0.98).toFixed(2)}</span>
                <span className="text-gray-400">USDC</span>
              </div>
            </div>

            <button className="w-full bg-[#635BFF] hover:bg-[#5249e5] text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-[#635BFF]/30">
              Continue to Payment
            </button>
            <p className="text-xs text-center text-gray-400 mt-4">
              This is a simulated onramp component for demonstration purposes.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

