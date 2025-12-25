import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import { Buffer } from 'buffer'; // We might need this, or just use base64-js string manipulation
// React Native doesn't have Buffer global by default unless polyfilled.
// I'll stick to string manipulation if possible or use a util.
// Actually standard atob/btoa exists in RN 0.74+?
// I will just rely on FileSystem writing base64 directly.

// We need a way to construct valid WAV files from raw chunks if we want to play them with expo-av.
// Or we can just try to write the chunk to a file and play it? 
// Playback of raw PCM with expo-av is tricky. It expects a container (WAV/MP3).
// So for every chunk I receive (which is raw PCM16), I need to wrap it in a WAV header to play it.

class AudioPlayer {
    private isPlaying: boolean = false;
    private queue: string[] = [];
    private sound: Audio.Sound | null = null;
    private sampleRate: number = 24000;

    constructor() { }

    // Add base64 PCM16 audio to queue
    async addAudioChunk(base64Audio: string) {
        this.queue.push(base64Audio);
        this.processQueue();
    }

    private async processQueue() {
        if (this.isPlaying || this.queue.length === 0) return;

        this.isPlaying = true;
        const chunk = this.queue.shift();
        if (!chunk) {
            this.isPlaying = false;
            return;
        }

        try {
            const fileUri = await this.createWavFile(chunk);
            await this.playFile(fileUri);
        } catch (error) {
            console.error("Error playing chunk", error);
        } finally {
            this.isPlaying = false;
            this.processQueue();
        }
    }

    private async createWavFile(base64PCM: string): Promise<string> {
        // Fix for missing types in expo-file-system v19+
        const fileSystemAny = FileSystem as any;
        const folder = ((fileSystemAny.cacheDirectory || fileSystemAny.documentDirectory) as string) + 'audio_chunks/';
        await FileSystem.makeDirectoryAsync(folder, { intermediates: true });

        // Create unique filename
        const filename = `chunk_${Date.now()}_${Math.random().toString(36).substring(7)}.wav`;
        const uri = folder + filename;

        // Convert base64 PCM to Buffer
        const pcmBuffer = Buffer.from(base64PCM, 'base64');

        // Generate WAV Header
        const header = this.createWavHeader(pcmBuffer.length, this.sampleRate);

        // Concatenate Header and PCM Data
        const wavBuffer = Buffer.concat([header, pcmBuffer]);

        // Convert back to base64 to write to file
        const wavBase64 = wavBuffer.toString('base64');

        await FileSystem.writeAsStringAsync(uri, wavBase64, {
            encoding: 'base64',
        });

        return uri;
    }

    private createWavHeader(dataLength: number, sampleRate: number): Buffer {
        const numChannels = 1;
        const bitsPerSample = 16;
        const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
        const blockAlign = (numChannels * bitsPerSample) / 8;

        const buffer = Buffer.alloc(44);

        // RIFF chunk descriptor
        buffer.write('RIFF', 0);
        buffer.writeUInt32LE(36 + dataLength, 4); // ChunkSize
        buffer.write('WAVE', 8);

        // fmt sub-chunk
        buffer.write('fmt ', 12);
        buffer.writeUInt32LE(16, 16); // Subchunk1Size (16 for PCM)
        buffer.writeUInt16LE(1, 20); // AudioFormat (1 for PCM)
        buffer.writeUInt16LE(numChannels, 22);
        buffer.writeUInt32LE(sampleRate, 24);
        buffer.writeUInt32LE(byteRate, 28);
        buffer.writeUInt16LE(blockAlign, 32);
        buffer.writeUInt16LE(bitsPerSample, 34);

        // data sub-chunk
        buffer.write('data', 36);
        buffer.writeUInt32LE(dataLength, 40);

        return buffer;
    }

    private async playFile(uri: string) {
        const { sound } = await Audio.Sound.createAsync({ uri });
        this.sound = sound;
        await sound.playAsync();

        // Wait for finish
        return new Promise<void>((resolve) => {
            sound.setOnPlaybackStatusUpdate((status) => {
                if (status.isLoaded && status.didJustFinish) {
                    sound.unloadAsync();
                    resolve();
                }
            });
        });
    }
}

export default new AudioPlayer();
