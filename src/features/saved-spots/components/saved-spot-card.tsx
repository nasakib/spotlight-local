'use client';

import { ResultCard } from '@/features/search';
import type { Establishment } from '@/lib/types';

type SavedSpotCardProps = {
  spot: Establishment;
  onDelete: (spotId: string) => void;
};

export const SavedSpotCard = ({ spot, onDelete }: SavedSpotCardProps) => (
  <ResultCard
    result={spot}
    isSavedView={true}
    onDelete={() => onDelete(spot.id || spot.placeId || spot.name.replace(/[\\/\[\]*~]/g, ''))}
  />
);

