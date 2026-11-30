// @ts-nocheck
import React, { useState } from 'react';
import { TouchableOpacity, Text, View, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { usePostHog } from 'posthog-react-native';

interface TipButtonProps {
  recipientId: string;
  preferredNetwork: 'base' | 'solana';
}

export function TipButton({ recipientId, preferredNetwork }: TipButtonProps) {
  const [loading, setLoading] = useState(false);
  const posthog = usePostHog();

  const handleTip = async () => {
    setLoading(true);
    try {
      // In a full implementation, this triggers the web3 SDK or wallet adapter
      // to sign and send the transaction on the preferred network.
      console.log(`Sending tip to ${recipientId} via ${preferredNetwork}`);
      
      // Simulate network delay
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      posthog.capture('micropayment_sent', { network: preferredNetwork, amount: 1 });
      Alert.alert("Success", `Sent tip via ${preferredNetwork.toUpperCase()}`);
    } catch (err) {
      console.error(err);
      Alert.alert("Error", "Failed to send tip");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity 
        style={[styles.button, preferredNetwork === 'solana' ? styles.solanaBtn : styles.baseBtn]} 
        onPress={handleTip}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : (
          <Text style={styles.text}>Tip 1 USDC ({preferredNetwork})</Text>
        )}
      </TouchableOpacity>
      <Text style={styles.feeText}>Platform Fee 2% ($0.02)</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
    alignItems: 'center',
  },
  button: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  baseBtn: {
    backgroundColor: '#0052FF',
  },
  solanaBtn: {
    backgroundColor: '#14F195',
  },
  text: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  feeText: {
    color: '#888',
    fontSize: 10,
    marginTop: 4,
  }
});
