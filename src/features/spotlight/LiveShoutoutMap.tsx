'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { GoogleMap, useJsApiLoader, Marker, InfoWindow } from '@react-google-maps/api';
import { getFirestore, collection, query, where, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { PaymentConfirmation } from './PaymentConfirmation';
import { trackEvent } from '../../shared/providers/posthog';
import { addReaction, boostShoutout } from '../../shared/services/shoutouts';
import { relayToConnectome } from '../../app/actions/connectome';

// Use a mock fallback if env isn't provided locally
const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "mock-api-key";

const containerStyle = {
  width: '100%',
  height: '600px',
  borderRadius: '16px'
};

// Default center (could dynamically set to user's location)
const defaultCenter = {
  lat: 40.7128,
  lng: -74.0060
};

interface ShoutoutMarker {
  id: string;
  message: string;
  userId: string;
  geohash: string;
  lat: number;
  lng: number;
  expiresAt: Date;
  isBoosted?: boolean;
  reactions?: Record<string, number>;
}

export function LiveShoutoutMap({ currentGeohash }: { currentGeohash: string }) {
  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: GOOGLE_MAPS_API_KEY
  });

  const [shoutouts, setShoutouts] = useState<ShoutoutMarker[]>([]);
  const [selectedShoutout, setSelectedShoutout] = useState<ShoutoutMarker | null>(null);
  const [isBoosting, setIsBoosting] = useState(false);

  useEffect(() => {
    if (!currentGeohash) return;

    const db = getFirestore();
    const q = query(
      collection(db, 'shoutouts'),
      where('geohash', '==', currentGeohash),
      orderBy('expiresAt', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const now = new Date();
      const loaded: ShoutoutMarker[] = [];
      
      snapshot.forEach(doc => {
        const data = doc.data();
        const expiresAt = data.expiresAt?.toDate();
        // Discard expired messages manually if Firestore TTL hasn't swept yet
        if (expiresAt && expiresAt > now) {
          loaded.push({
            id: doc.id,
            message: data.message,
            userId: data.userId,
            geohash: data.geohash,
            // Assuming the creation payload included explicit lat/lng or decoding from geohash
            lat: data.lat || defaultCenter.lat + (Math.random() - 0.5) * 0.01,
            lng: data.lng || defaultCenter.lng + (Math.random() - 0.5) * 0.01,
            expiresAt,
            isBoosted: data.isBoosted || false,
            reactions: data.reactions || {}
          });
        }
      });

      // Sort client-side: Boosted first, then by expiration
      loaded.sort((a, b) => {
        if (a.isBoosted && !b.isBoosted) return -1;
        if (!a.isBoosted && b.isBoosted) return 1;
        return b.expiresAt.getTime() - a.expiresAt.getTime();
      });

      setShoutouts(loaded);
    });

    return () => unsubscribe();
  }, [currentGeohash]);

  // Visual decay: Fade opacity based on proximity to expiration
  const getMarkerOpacity = (expiresAt: Date) => {
    const timeRemainingMs = expiresAt.getTime() - Date.now();
    const hoursRemaining = timeRemainingMs / (1000 * 60 * 60);
    if (hoursRemaining > 1) return 1.0;
    if (hoursRemaining <= 0) return 0;
    // Fade out over the last hour (0 to 1 opacity)
    return Math.max(0.2, hoursRemaining); 
  };

  const onLoad = useCallback(function callback() {
    // Optional map load logic
  }, []);

  const onUnmount = useCallback(function callback() {
    // Cleanup
  }, []);

  if (!isLoaded) return <div className="text-white p-4">Loading Map...</div>;

  return (
    <GoogleMap
      mapContainerStyle={containerStyle}
      center={defaultCenter}
      zoom={14}
      onLoad={onLoad}
      onUnmount={onUnmount}
      options={{
        styles: [
          { elementType: 'geometry', stylers: [{ color: '#242f3e' }] },
          { elementType: 'labels.text.stroke', stylers: [{ color: '#242f3e' }] },
          { elementType: 'labels.text.fill', stylers: [{ color: '#746855' }] },
          // (Adding more dark mode styles omitted for brevity)
        ]
      }}
    >
      {/* Render Active Shoutouts */}
      {shoutouts.map(shoutout => (
        <Marker
          key={shoutout.id}
          position={{ lat: shoutout.lat, lng: shoutout.lng }}
          onClick={() => setSelectedShoutout(shoutout)}
          opacity={getMarkerOpacity(shoutout.expiresAt)}
          icon={{
            url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${shoutout.isBoosted ? '#FFD700' : '#00ff88'}"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>`),
            scaledSize: new window.google.maps.Size(shoutout.isBoosted ? 50 : 40, shoutout.isBoosted ? 50 : 40),
            anchor: new window.google.maps.Point(shoutout.isBoosted ? 25 : 20, shoutout.isBoosted ? 50 : 40)
          }}
        />
      ))}

      {/* Info Window for Micropayment Escrow */}
      {selectedShoutout && (
        <InfoWindow
          position={{ lat: selectedShoutout.lat, lng: selectedShoutout.lng }}
          onCloseClick={() => {
            setSelectedShoutout(null);
            setIsBoosting(false);
          }}
        >
          <div className="p-2 bg-zinc-900 rounded-md">
            <h3 className="text-white font-bold text-lg mb-2">Shoutout</h3>
            <p className="text-gray-300 mb-4">{selectedShoutout.message}</p>
            <p className="text-xs text-red-400 mb-4">
              Expires: {selectedShoutout.expiresAt.toLocaleTimeString()}
            </p>

            <div className="flex gap-2 mb-4">
              {['🔥', '💯', '👍'].map(emoji => (
                <button 
                  key={emoji}
                  onClick={async () => {
                    // Optimistic update locally
                    const currentCount = selectedShoutout.reactions?.[emoji] || 0;
                    setSelectedShoutout({
                      ...selectedShoutout,
                      reactions: {
                        ...(selectedShoutout.reactions || {}),
                        [emoji]: currentCount + 1
                      }
                    });
                    
                    // Remote call (Firestore increment)
                    try {
                      await addReaction(selectedShoutout.id, emoji as '🔥' | '💯');
                    } catch (err) {
                      console.error("Failed to add reaction", err);
                    }
                  }} 
                  className="flex items-center gap-1 bg-zinc-800 hover:bg-zinc-700 transition-colors rounded-full px-3 py-1"
                >
                  <span>{emoji}</span>
                  <span className="text-xs text-gray-400 font-medium">
                    {selectedShoutout.reactions?.[emoji] || 0}
                  </span>
                </button>
              ))}
            </div>
            
            {!selectedShoutout.isBoosted && !isBoosting && (
              <button 
                className="w-full bg-yellow-500 hover:bg-yellow-600 text-black font-bold py-2 px-4 rounded-md mb-4"
                onClick={() => setIsBoosting(true)}
              >
                Boost This Shoutout
              </button>
            )}

            {isBoosting ? (
              <div className="border-t border-zinc-700 pt-4">
                <PaymentConfirmation 
                  amount="0.99" 
                  recipientAddress="platform_treasury.eth" 
                  isBoost={true}
                  onComplete={async (success) => {
                    if (success) {
                      await boostShoutout(selectedShoutout.id, 'basic');
                      trackEvent('boost_purchased', { network: 'base', amount: 0.99 });
                      
                      // Relay to Vector Core Ecosystem Connectome
                      await relayToConnectome('boost_purchased', selectedShoutout.geohash, 0.99);
                      
                      alert("Boost successful! Your shoutout is now pinned.");
                      setSelectedShoutout(null);
                      setIsBoosting(false);
                    }
                  }}
                />
                <button 
                  className="w-full mt-2 text-sm text-gray-400 hover:text-white"
                  onClick={() => setIsBoosting(false)}
                >
                  Cancel Boost
                </button>
              </div>
            ) : (
              <div className="border-t border-zinc-700 pt-4">
                <PaymentConfirmation 
                  amount="1" 
                  recipientAddress={selectedShoutout.userId} 
                  onComplete={async (success) => {
                    if (success) {
                      trackEvent('micropayment_sent', { network: 'base', amount: 1 });
                      
                      // Relay to Vector Core Ecosystem Connectome
                      await relayToConnectome('micropayment_sent', selectedShoutout.geohash, 1);
                      
                      alert("Tip sent successfully!");
                      setSelectedShoutout(null);
                    }
                  }}
                />
              </div>
            )}
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
}

