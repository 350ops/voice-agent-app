import AudioRecorder from './AudioRecorder';
import AudioPlayer from './AudioPlayer';

const OPENAI_API_KEY = process.env.EXPO_PUBLIC_OPENAI_API_KEY; // Ensure this is set in .env

class OpenAIService {
    private ws: WebSocket | null = null;
    private isConnected: boolean = false;

    constructor() { }

    async connect() {
        if (this.isConnected) return;

        if (!OPENAI_API_KEY) {
            console.error('OpenAI API Key is missing. Please set EXPO_PUBLIC_OPENAI_API_KEY in .env');
            return;
        }

        const url = 'wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-10-01';

        // React Native WebSocket supports headers as 2nd arg (protocols) or options? 
        // Standard: new WebSocket(url, protocols)
        // React Native specific: new WebSocket(url, protocols, { headers: ... })
        // We need "openai-beta: realtime-v1" header

        this.ws = new (WebSocket as any)(url, [], {
            headers: {
                'Authorization': `Bearer ${OPENAI_API_KEY}`,
                'openai-beta': 'realtime-v1',
            },
        });

        this.ws.onopen = () => {
            console.log('Connected to OpenAI Realtime API');
            this.isConnected = true;
            this.sendSessionUpdate();
        };

        this.ws.onmessage = (event) => {
            try {
                const message = JSON.parse(event.data as string);
                this.handleMessage(message);
            } catch (e) {
                console.error('Error parsing message', e);
            }
        };

        this.ws.onerror = (error) => {
            console.error('WebSocket error', error);
        };

        this.ws.onclose = () => {
            console.log('Disconnected from OpenAI');
            this.isConnected = false;
            this.ws = null;
        };

        // Hook up audio recorder
        AudioRecorder.setOnAudioData((base64) => {
            if (this.isConnected) {
                this.sendAudio(base64);
            }
        });
    }

    // Configure session (voice, instructions)
    private sendSessionUpdate() {
        const event = {
            type: 'session.update',
            session: {
                modalities: ['text', 'audio'],
                instructions: 'You are a helpful and friendly voice assistant. Respond concisely.',
                voice: 'alloy',
                input_audio_format: 'pcm16', // We are sending PCM16 24kHz (as per recorder config, verify if OpenAI accepts pcm16 with 24kHz or just 24kHz pcm16)
                // OpenAI Realtime usually expects 24kHz PCM16.
                output_audio_format: 'pcm16',
                turn_detection: {
                    type: 'server_vad',
                    threshold: 0.5,
                    prefix_padding_ms: 300,
                    silence_duration_ms: 200, // Quick response
                }
            },
        };
        this.send(event);
    }

    private sendAudio(base64: string) {
        this.send({
            type: 'input_audio_buffer.append',
            audio: base64,
        });
    }

    private handleMessage(message: any) {
        switch (message.type) {
            case 'session.created':
                console.log('Session created', message.session.id);
                break;
            case 'response.audio.delta':
                // Received audio chunk
                AudioPlayer.addAudioChunk(message.delta);
                break;
            case 'response.audio.done':
                console.log('Audio response done');
                break;
            case 'error':
                console.error('OpenAI Error', message.error);
                break;
            default:
                // console.log('Unhandled event', message.type);
                break;
        }
    }

    private send(data: any) {
        if (this.ws && dummyOpenCheck(this.ws)) { // ws.readyState === WebSocket.OPEN
            this.ws.send(JSON.stringify(data));
        }
    }

    async startRecording() {
        await AudioRecorder.start();
    }

    async stopRecording() {
        await AudioRecorder.stop();
    }

    disconnect() {
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
        this.isConnected = false;
        AudioRecorder.stop();
    }
}

function dummyOpenCheck(ws: WebSocket) {
    return ws.readyState === WebSocket.OPEN;
}

export default new OpenAIService();
