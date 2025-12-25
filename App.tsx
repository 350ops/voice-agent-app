import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, Alert } from 'react-native';
import { useEffect, useState } from 'react';
import AudioRecorder from './services/AudioRecorder';
import OpenAIService from './services/OpenAIService';

export default function App() {
  const [hasPermission, setHasPermission] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    (async () => {
      const allowed = await AudioRecorder.requestPermissions();
      setHasPermission(allowed);
      if (!allowed) {
        Alert.alert('Permission Denied', 'Microphone access is required to use this app.');
      }
    })();
  }, []);

  const handleToggleConnection = async () => {
    if (!hasPermission) {
      Alert.alert('No Permission', 'Please enable microphone access safely.');
      return;
    }

    if (isConnected) {
      OpenAIService.disconnect();
      setIsConnected(false);
    } else {
      try {
        await OpenAIService.connect();
        // OpenAIService handles starting recording internally or we call it?
        // OpenAIService methods: connect(), startRecording().
        // We should call startRecording after connect?
        // Wait, OpenAIService.connect uses WebSocket. It doesn't auto start recording unless we tell it.
        // My OpenAIService implementation has startRecording().

        await OpenAIService.startRecording();
        setIsConnected(true);
      } catch (e) {
        Alert.alert('Connection Failed', 'Could not connect to OpenAI.');
        console.error(e);
      }
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="auto" />
      <View style={styles.content}>
        <Text style={styles.title}>OpenAI Voice Agent</Text>
        <Text style={styles.subtitle}>Realtime Speech-to-Speech</Text>

        <View style={styles.statusContainer}>
          <Text style={styles.statusLabel}>Status:</Text>
          <Text style={[styles.statusValue, { color: isConnected ? 'green' : 'gray' }]}>
            {isConnected ? 'Connected & Listening' : 'Disconnected'}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.button, isConnected ? styles.buttonStop : styles.buttonStart]}
          onPress={handleToggleConnection}
        >
          <Text style={styles.buttonText}>
            {isConnected ? 'End Session' : 'Start Conversation'}
          </Text>
        </TouchableOpacity>

        {!hasPermission && (
          <Text style={styles.warning}>Microphone permission is required.</Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 40,
  },
  statusContainer: {
    flexDirection: 'row',
    marginBottom: 40,
    alignItems: 'center',
  },
  statusLabel: {
    fontSize: 18,
    marginRight: 8,
  },
  statusValue: {
    fontSize: 18,
    fontWeight: '600',
  },
  button: {
    width: 200,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  buttonStart: {
    backgroundColor: '#007AFF',
  },
  buttonStop: {
    backgroundColor: '#FF3B30',
  },
  buttonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  warning: {
    marginTop: 20,
    color: 'red',
  },
});
