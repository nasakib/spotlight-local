// @ts-nocheck
import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, SafeAreaView, ActivityIndicator, TouchableOpacity } from 'react-native';
import firestore from '@react-native-firebase/firestore';
import { TipButton } from '../components/TipButton';

interface Shoutout {
  id: string;
  message: string;
  userId: string;
  expiresAt: any;
  isBoosted?: boolean;
}

export function NearbyShoutouts({ userGeohash }: { userGeohash: string }) {
  const [shoutouts, setShoutouts] = useState<Shoutout[]>([]);
  const [loading, setLoading] = useState(true);

  // You would typically consume this from a global Context/Zustand store
  const preferredNetwork = 'solana'; 

  useEffect(() => {
    if (!userGeohash) return;

    // Listen to local shoutouts in real-time
    const unsubscribe = firestore()
      .collection('shoutouts')
      .where('geohash', '==', userGeohash)
      .orderBy('expiresAt', 'desc')
      .limit(50)
      .onSnapshot(
        snapshot => {
          const data = snapshot.docs.map(doc => ({ 
            id: doc.id, 
            ...doc.data() 
          })) as Shoutout[];
          
          // Filter out expired messages client-side to be safe before TTL sweeps them
          const valid = data.filter(msg => msg.expiresAt?.toDate() > new Date());
          
          // Sort client-side: Boosted first, then by expiration
          valid.sort((a, b) => {
            if (a.isBoosted && !b.isBoosted) return -1;
            if (!a.isBoosted && b.isBoosted) return 1;
            return b.expiresAt.toDate().getTime() - a.expiresAt.toDate().getTime();
          });
          
          setShoutouts(valid);
          setLoading(false);
        },
        error => {
          console.error("Error fetching shoutouts:", error);
          setLoading(false);
        }
      );

    return () => unsubscribe();
  }, [userGeohash]);

  const handleReaction = async (id: string, emoji: string) => {
    try {
      await firestore()
        .collection('shoutouts')
        .doc(id)
        .update({
          [`reactions.${emoji}`]: firestore.FieldValue.increment(1)
        });
    } catch (err) {
      console.error(err);
    }
  };

  const handleBoost = async (id: string) => {
    Alert.alert(
      "Confirm Boost",
      "Pay $0.99 to pin this shout-out to the top for 12 hours? (100% Platform Fee)",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Pay $0.99", 
          onPress: async () => {
            try {
              // Simulate payment delay
              setLoading(true);
              await new Promise(resolve => setTimeout(resolve, 1500));
              
              // Calculate expiration (+12 hours)
              const boostExpiresAt = new Date();
              boostExpiresAt.setHours(boostExpiresAt.getHours() + 12);

              await firestore()
                .collection('shoutouts')
                .doc(id)
                .update({
                  isBoosted: true,
                  boostTier: 'basic',
                  boostExpiresAt,
                  expiresAt: boostExpiresAt 
                });
              
              Alert.alert("Success", "Shout-out boosted!");
            } catch (err) {
              console.error(err);
              Alert.alert("Error", "Failed to boost shout-out.");
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#00ff88" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.header}>Nearby Shout-Outs</Text>
      
      {shoutouts.length === 0 ? (
        <Text style={styles.emptyText}>No active shout-outs in your area.</Text>
      ) : (
        <FlatList
          data={shoutouts}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={[styles.card, item.isBoosted && styles.boostedCard]}>
              <Text style={styles.message}>{item.message}</Text>
              <Text style={styles.meta}>
                {item.isBoosted && <Text style={styles.boostedText}>⭐ Pinned • </Text>}
                Expires: {item.expiresAt?.toDate().toLocaleTimeString()}
              </Text>
              
              <View style={styles.reactionRow}>
                <TouchableOpacity onPress={() => handleReaction(item.id, '🔥')} style={styles.reactionBtn}>
                  <Text>🔥</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleReaction(item.id, '💯')} style={styles.reactionBtn}>
                  <Text>💯</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleReaction(item.id, '👍')} style={styles.reactionBtn}>
                  <Text>👍</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.actionRow}>
                <View style={{ flex: 1 }}>
                  <TipButton 
                    recipientId={item.userId} 
                    preferredNetwork={preferredNetwork} 
                  />
                </View>
                {!item.isBoosted && (
                  <TouchableOpacity style={styles.boostBtn} onPress={() => handleBoost(item.id)}>
                    <Text style={styles.boostBtnText}>Boost ($0.99)</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
  },
  center: {
    flex: 1,
    backgroundColor: '#121212',
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    padding: 20,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  card: {
    backgroundColor: '#1E1E1E',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#333',
  },
  boostedCard: {
    borderColor: '#FFD700',
    borderWidth: 2,
    backgroundColor: '#2A2400',
  },
  boostedText: {
    color: '#FFD700',
    fontWeight: 'bold',
  },
  message: {
    fontSize: 16,
    color: '#E0E0E0',
    marginBottom: 8,
  },
  meta: {
    fontSize: 12,
    color: '#888',
  },
  emptyText: {
    color: '#888',
    textAlign: 'center',
    marginTop: 40,
    fontSize: 16,
  },
  reactionRow: {
    flexDirection: 'row',
    marginVertical: 12,
    gap: 8,
  },
  reactionBtn: {
    backgroundColor: '#333',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  boostBtn: {
    backgroundColor: '#FFD700',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    justifyContent: 'center',
    marginTop: 10,
  },
  boostBtnText: {
    color: '#000',
    fontWeight: 'bold',
    fontSize: 14,
  }
});
