import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';

interface AudioRecorderConfig {
    sampleRate: number;
    channels: number;
    bitDepth: number; // 16
}

type AudioDataCallback = (base64: string) => void;

class AudioRecorder {
    private recording: Audio.Recording | null = null;
    private isRecording: boolean = false;
    private intervalId: NodeJS.Timeout | null = null;
    private fileUri: string | null = null;
    private lastPosition: number = 0;
    private onAudioData: AudioDataCallback | null = null;

    // OpenAI Realtime API default recommendation: 24kHz, 1 channel, PCM16
    private config: AudioRecorderConfig = {
        sampleRate: 24000,
        channels: 1,
        bitDepth: 16,
    };

    constructor() { }

    setOnAudioData(callback: AudioDataCallback) {
        this.onAudioData = callback;
    }

    async requestPermissions() {
        const { status } = await Audio.requestPermissionsAsync();
        return status === 'granted';
    }

    async start() {
        if (this.isRecording) return;

        try {
            await Audio.setAudioModeAsync({
                allowsRecordingIOS: true,
                playsInSilentModeIOS: true,
                staysActiveInBackground: true, // Keep connection alive
            });

            const recordingOptions: Audio.RecordingOptions = {
                android: {
                    extension: '.wav',
                    outputFormat: Audio.AndroidOutputFormat.DEFAULT, // PCM
                    audioEncoder: Audio.AndroidAudioEncoder.DEFAULT,
                    sampleRate: this.config.sampleRate,
                    numberOfChannels: this.config.channels,
                    bitRate: this.config.sampleRate * this.config.channels * this.config.bitDepth,
                },
                ios: {
                    extension: '.wav',
                    audioQuality: Audio.IOSAudioQuality.HIGH,
                    sampleRate: this.config.sampleRate,
                    numberOfChannels: this.config.channels,
                    bitRate: this.config.sampleRate * this.config.channels * this.config.bitDepth,
                    linearPCMBitDepth: this.config.bitDepth,
                    linearPCMIsBigEndian: false,
                    linearPCMIsFloat: false,
                },
                web: {
                    mimeType: 'audio/wav',
                    bitsPerSecond: 128000,
                },
            };

            const { recording } = await Audio.Recording.createAsync(recordingOptions);
            this.recording = recording;
            this.fileUri = recording.getURI();
            this.isRecording = true;
            this.lastPosition = 0;

            // Start polling the file for new data
            this.startPolling();

            console.log('Recording started', this.fileUri);
        } catch (error) {
            console.error('Failed to start recording', error);
            this.isRecording = false;
        }
    }

    private startPolling() {
        const POLL_INTERVAL = 100; // ms
        this.intervalId = setInterval(async () => {
            if (!this.isRecording || !this.fileUri) return;

            try {
                const info = await FileSystem.getInfoAsync(this.fileUri);
                if (!info.exists) return;

                const fileSize = info.size;

                // Wait for some data (skip header if just started? WAV header is 44 bytes)
                // We want raw PCM16 for OpenAI?
                // Actually, OpenAI Realtime API supports "input_audio_buffer.append" with base64 encoded audio.
                // It expects raw PCM16 audio (no header), or G.711. 
                // If we record to WAV, the file has a header. 
                // We should skip the header (first 44 bytes) when reading.
                // And we should only read new bytes.

                if (fileSize > this.lastPosition) {
                    const readPosition = Math.max(this.lastPosition, 44); // Skip WAV header
                    const length = fileSize - readPosition;

                    if (length > 0) {
                        const data = await FileSystem.readAsStringAsync(this.fileUri, {
                            encoding: 'base64',
                            position: readPosition,
                            length: length,
                        });

                        if (this.onAudioData) {
                            this.onAudioData(data);
                        }

                        this.lastPosition = fileSize;
                    }
                }
            } catch (e) {
                console.error('Polling error', e);
            }
        }, POLL_INTERVAL);
    }

    async stop() {
        if (!this.isRecording) return;

        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }

        try {
            await this.recording?.stopAndUnloadAsync();
            await Audio.setAudioModeAsync({
                allowsRecordingIOS: false,
            });
        } catch (error) {
            console.error('Failed to stop recording', error);
        }

        this.recording = null;
        this.isRecording = false;
        // We don't clean up the file immediately in case we want to debug, but in prod we should.
    }
}

export default new AudioRecorder();
