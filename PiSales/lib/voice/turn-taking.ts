/**
 * Turn-Taking Logic
 * Orchestrates the conversation flow between humans and Diana
 */

import { DianaBrain, ProjectContext } from './diana-brain';
import { DeepgramSTT } from './deepgram-stt';
import { CartesiaTTS } from './cartesia-tts';
import { SkribbyBot } from './skribby-bot';

export type DianaState = 'LISTENING' | 'THINKING' | 'SPEAKING' | 'INTERRUPTED' | 'IDLE';

export interface TurnTakingConfig {
  dianaBrain: DianaBrain;
  deepgramSTT: DeepgramSTT;
  cartesiaTTS: CartesiaTTS;
  skribbyBot: SkribbyBot;
}

export type StateChangeCallback = (state: DianaState) => void;
export type TranscriptCallback = (speaker: string, text: string, isFinal: boolean) => void;
export type DianaSpeakingCallback = (text: string) => void;
export type ErrorCallback = (error: Error) => void;

export class TurnTaking {
  private dianaBrain: DianaBrain;
  private deepgramSTT: DeepgramSTT;
  private cartesiaTTS: CartesiaTTS;
  private skribbyBot: SkribbyBot;
  
  private state: DianaState = 'IDLE';
  private currentDianaResponse = '';
  private speakerMap: Map<number, string> = new Map();
  private lastSpeaker = 'Unknown';
  
  // Callbacks
  private onStateChangeCallback: StateChangeCallback | null = null;
  private onTranscriptCallback: TranscriptCallback | null = null;
  private onDianaSpeakingCallback: DianaSpeakingCallback | null = null;
  private onErrorCallback: ErrorCallback | null = null;

  constructor(config: TurnTakingConfig) {
    this.dianaBrain = config.dianaBrain;
    this.deepgramSTT = config.deepgramSTT;
    this.cartesiaTTS = config.cartesiaTTS;
    this.skribbyBot = config.skribbyBot;
    
    this.setupCallbacks();
  }

  /**
   * Set up all the callbacks between services
   */
  private setupCallbacks(): void {
    // Deepgram transcript events
    this.deepgramSTT.onTranscript((result) => {
      const speaker = this.getSpeakerName(result.speaker);
      this.onTranscriptCallback?.(speaker, result.text, result.isFinal);
      
      // Check for interruption while Diana is speaking
      if (this.state === 'SPEAKING' && result.isFinal) {
        this.interruptDiana();
      }
    });

    this.deepgramSTT.onSpeechEnd((fullText, speakerId) => {
      const speaker = this.getSpeakerName(speakerId);
      this.lastSpeaker = speaker;
      
      // Add to Diana's transcript memory
      this.dianaBrain.addTranscript(speaker, fullText);
      
      // Check if Diana should respond
      if (this.state === 'LISTENING' && this.dianaBrain.shouldRespond(fullText, speaker)) {
        this.generateResponse(fullText);
      }
    });

    this.deepgramSTT.onError((error) => {
      this.onErrorCallback?.(error);
    });

    // Cartesia TTS events
    this.cartesiaTTS.onAudioChunk((audioData) => {
      // Send audio to the meeting via Skribby
      if (this.state === 'SPEAKING') {
        this.skribbyBot.sendAudio(audioData).catch((err) => {
          console.error('Failed to send audio to meeting:', err);
        });
      }
    });

    this.cartesiaTTS.onSpeakingStart(() => {
      this.setState('SPEAKING');
    });

    this.cartesiaTTS.onSpeakingEnd(() => {
      if (this.state === 'SPEAKING') {
        // Add Diana's response to transcript
        if (this.currentDianaResponse) {
          this.dianaBrain.addTranscript('Diana', this.currentDianaResponse);
          this.onTranscriptCallback?.('Diana', this.currentDianaResponse, true);
        }
        this.currentDianaResponse = '';
        this.setState('LISTENING');
      }
    });

    this.cartesiaTTS.onError((error) => {
      this.onErrorCallback?.(error);
      this.setState('LISTENING');
    });

    // Skribby bot events
    this.skribbyBot.on('audioChunk', (audioData: Uint8Array) => {
      // Forward audio to Deepgram for transcription
      if (this.deepgramSTT.isActive()) {
        this.deepgramSTT.sendAudio(audioData);
      }
    });

    this.skribbyBot.on('joined', () => {
      this.setState('LISTENING');
    });

    this.skribbyBot.on('left', () => {
      this.setState('IDLE');
    });

    this.skribbyBot.on('error', (error: Error) => {
      this.onErrorCallback?.(error);
    });
  }

  /**
   * Start the turn-taking system
   */
  async start(): Promise<void> {
    try {
      // Connect to Deepgram
      await this.deepgramSTT.connect();
      
      // Connect to Cartesia
      await this.cartesiaTTS.connect();
      
      this.setState('LISTENING');
    } catch (error) {
      this.onErrorCallback?.(error as Error);
      throw error;
    }
  }

  /**
   * Stop the turn-taking system
   */
  stop(): void {
    this.deepgramSTT.disconnect();
    this.cartesiaTTS.disconnect();
    this.setState('IDLE');
  }

  /**
   * Process a transcript (can be called externally for testing)
   */
  processTranscript(text: string, speaker: string, isFinal: boolean): void {
    this.onTranscriptCallback?.(speaker, text, isFinal);
    
    if (isFinal) {
      this.dianaBrain.addTranscript(speaker, text);
      
      // Check for interruption
      if (this.state === 'SPEAKING') {
        this.interruptDiana();
        return;
      }
      
      // Check if Diana should respond
      if (this.state === 'LISTENING' && this.dianaBrain.shouldRespond(text, speaker)) {
        this.generateResponse(text);
      }
    }
  }

  /**
   * Interrupt Diana immediately
   */
  interruptDiana(): void {
    if (this.state === 'SPEAKING' || this.state === 'THINKING') {
      this.cartesiaTTS.stop();
      this.currentDianaResponse = '';
      this.setState('INTERRUPTED');
      
      // Quickly transition back to listening
      setTimeout(() => {
        if (this.state === 'INTERRUPTED') {
          this.setState('LISTENING');
        }
      }, 100);
    }
  }

  /**
   * Generate Diana's response
   */
  private async generateResponse(question: string): Promise<void> {
    this.setState('THINKING');
    this.currentDianaResponse = '';

    try {
      // Create an async generator for streaming to TTS
      const responseGenerator = async function* (this: TurnTaking) {
        for await (const token of this.dianaBrain.streamResponse(question)) {
          if (this.state !== 'THINKING' && this.state !== 'SPEAKING') {
            // Interrupted, stop generating
            break;
          }
          this.currentDianaResponse += token;
          this.onDianaSpeakingCallback?.(this.currentDianaResponse);
          yield token;
        }
      }.bind(this);

      // Stream the response through TTS
      await this.cartesiaTTS.streamText(responseGenerator());
    } catch (error) {
      this.onErrorCallback?.(error as Error);
      this.setState('LISTENING');
    }
  }

  /**
   * Set Diana's state
   */
  private setState(newState: DianaState): void {
    if (this.state !== newState) {
      this.state = newState;
      this.onStateChangeCallback?.(newState);
    }
  }

  /**
   * Get current state
   */
  getState(): DianaState {
    return this.state;
  }

  /**
   * Set project context
   */
  setContext(context: ProjectContext): void {
    this.dianaBrain.setContext(context);
  }

  /**
   * Map speaker ID to name
   */
  setSpeakerName(speakerId: number, name: string): void {
    this.speakerMap.set(speakerId, name);
  }

  /**
   * Get speaker name from ID
   */
  private getSpeakerName(speakerId: number): string {
    return this.speakerMap.get(speakerId) || `Speaker ${speakerId + 1}`;
  }

  /**
   * Set callback for state changes
   */
  onStateChange(callback: StateChangeCallback): void {
    this.onStateChangeCallback = callback;
  }

  /**
   * Set callback for transcripts
   */
  onTranscript(callback: TranscriptCallback): void {
    this.onTranscriptCallback = callback;
  }

  /**
   * Set callback for Diana speaking
   */
  onDianaSpeaking(callback: DianaSpeakingCallback): void {
    this.onDianaSpeakingCallback = callback;
  }

  /**
   * Set callback for errors
   */
  onError(callback: ErrorCallback): void {
    this.onErrorCallback = callback;
  }

  /**
   * Clear transcript history
   */
  clearHistory(): void {
    this.dianaBrain.clearTranscript();
  }
}
