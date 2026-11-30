'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type ColorblindMode = 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';

interface AccessibilityContextType {
  colorblindMode: ColorblindMode;
  setColorblindMode: (mode: ColorblindMode) => void;
  borderless: boolean;
  setBorderless: (value: boolean) => void;
}

const AccessibilityContext = createContext<AccessibilityContextType | undefined>(undefined);

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [colorblindMode, setColorblindModeState] = useState<ColorblindMode>('none');
  const [borderless, setBorderlessState] = useState<boolean>(false);

  useEffect(() => {
    // Load from local storage
    const savedMode = localStorage.getItem('colorblindMode') as ColorblindMode;
    if (savedMode && ['none', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'].includes(savedMode)) {
      setColorblindModeState(savedMode);
    }
    const savedBorderless = localStorage.getItem('borderlessMode');
    if (savedBorderless === 'true') {
      setBorderlessState(true);
    }
  }, []);

  const setColorblindMode = (mode: ColorblindMode) => {
    setColorblindModeState(mode);
    localStorage.setItem('colorblindMode', mode);
  };

  const setBorderless = (value: boolean) => {
    setBorderlessState(value);
    localStorage.setItem('borderlessMode', value ? 'true' : 'false');
  };

  useEffect(() => {
    // We no longer rely on html.classList for colorblind modes as it can be
    // inconsistent across browser routing. Instead, we use inline filters on a wrapper.
  }, [colorblindMode]);

  // Toggle the global `.borderless` class on the document element so accessibility
  // styling cascades to portaled content (dialogs, dropdowns) that lives outside
  // the wrapper div below.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (borderless) {
      root.classList.add('borderless');
    } else {
      root.classList.remove('borderless');
    }
  }, [borderless]);

  return (
    <AccessibilityContext.Provider value={{ colorblindMode, setColorblindMode, borderless, setBorderless }}>
      <svg style={{ width: 0, height: 0, position: 'absolute', pointerEvents: 'none' }} aria-hidden="true">
        <defs>
          {/* Daltonization filters to shift indistinguishable colors */}
          <filter id="filter-protanopia">
            <feColorMatrix type="matrix" values="0.567, 0.433, 0, 0, 0  0.558, 0.442, 0, 0, 0  0, 0.242, 0.758, 0, 0  0, 0, 0, 1, 0" result="sim" />
            <feComposite operator="arithmetic" k2="-1" k3="1" in="SourceGraphic" in2="sim" result="err" />
            <feColorMatrix type="matrix" values="0, 0, 0, 0, 0  0.7, 1, 0, 0, 0  0.7, 0, 1, 0, 0  0, 0, 0, 1, 0" in="err" result="shift" />
            <feComposite operator="arithmetic" k2="1" k3="1" in="SourceGraphic" in2="shift" />
          </filter>
          <filter id="filter-deuteranopia">
            <feColorMatrix type="matrix" values="0.625, 0.375, 0, 0, 0  0.7, 0.3, 0, 0, 0  0, 0.3, 0.7, 0, 0  0, 0, 0, 1, 0" result="sim" />
            <feComposite operator="arithmetic" k2="-1" k3="1" in="SourceGraphic" in2="sim" result="err" />
            <feColorMatrix type="matrix" values="0, 0, 0, 0, 0  0.7, 1, 0, 0, 0  0.7, 0, 1, 0, 0  0, 0, 0, 1, 0" in="err" result="shift" />
            <feComposite operator="arithmetic" k2="1" k3="1" in="SourceGraphic" in2="shift" />
          </filter>
          <filter id="filter-tritanopia">
            <feColorMatrix type="matrix" values="0.95, 0.05, 0, 0, 0  0, 0.433, 0.567, 0, 0  0, 0.475, 0.525, 0, 0  0, 0, 0, 1, 0" result="sim" />
            <feComposite operator="arithmetic" k2="-1" k3="1" in="SourceGraphic" in2="sim" result="err" />
            <feColorMatrix type="matrix" values="0, 0, 0, 0, 0  0, 1, 0, 0, 0  0, 1, 1, 0, 0  0, 0, 0, 1, 0" in="err" result="shift" />
            <feComposite operator="arithmetic" k2="1" k3="1" in="SourceGraphic" in2="shift" />
          </filter>
          {/* Achromatopsia simulation — full grayscale using ITU-R BT.601 luminance weights. */}
          <filter id="filter-achromatopsia">
            <feColorMatrix type="matrix" values="0.299, 0.587, 0.114, 0, 0  0.299, 0.587, 0.114, 0, 0  0.299, 0.587, 0.114, 0, 0  0, 0, 0, 1, 0" />
          </filter>
        </defs>
      </svg>
      <div 
        className="h-full w-full relative" 
        style={{ 
          filter: colorblindMode !== 'none' ? `url('#filter-${colorblindMode}')` : 'none',
        }}
      >
        {children}
      </div>
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (context === undefined) {
    throw new Error('useAccessibility must be used within an AccessibilityProvider');
  }
  return context;
}

