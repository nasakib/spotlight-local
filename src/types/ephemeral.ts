import { Timestamp } from 'firebase/firestore';

export interface EphemeralMessage {
  id?: string;
  userId: string;
  geohash: string;
  content: string;
  createdAt: Timestamp;
  expiresAt: Timestamp;
}

export interface UserPresence {
  state: 'online' | 'offline';
  lastActive: number;
  geohash: string;
}

