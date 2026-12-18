import { useCallback, useEffect, useRef, useState } from 'react';
import type { OutputLanguage } from '../types/analysis';

export const SPEECH_LANG_MAP: Record<OutputLanguage, string> = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Kannada: 'kn-IN',
  Telugu: 'te-IN',
};

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResult;
  };
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

type SpeechCtor = new () => SpeechRecognitionInstance;

export function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function mapSpeechError(errorCode: string, language: OutputLanguage): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Allow microphone access in your browser settings or type manually.';
    case 'audio-capture':
      return 'No working microphone could be accessed. Check your audio input device or type manually.';
    case 'language-not-supported':
      return `Speech recognition for ${language} (${SPEECH_LANG_MAP[language]}) is not supported by this browser. Please type or paste in ${language} manually.`;
    case 'no-speech':
      return 'No speech was detected. Please speak closer to the microphone and try again, or type manually.';
    case 'network':
      return 'Browser speech recognition service encountered a network error. You can continue typing manually.';
    default:
      return `Speech recognition failed (${errorCode}). Please review your transcript or type manually.`;
  }
}

export function useSpeechInput(language: OutputLanguage) {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [uncertaintyWarning, setUncertaintyWarning] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const intentionalStopRef = useRef(false);
  const hasErroredRef = useRef(false);
  const supported = getSpeechRecognitionCtor() !== null;

  const stop = useCallback(() => {
    intentionalStopRef.current = true;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
      recognitionRef.current = null;
    }
    setIsRecording(false);
    setInterimText('');
  }, []);

  const discard = useCallback(() => {
    stop();
    setTranscript('');
    setInterimText('');
    setError(null);
    setUncertaintyWarning(null);
  }, [stop]);

  const start = useCallback(() => {
    setError(null);
    setUncertaintyWarning(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        'Browser speech recognition is unavailable in this browser. Please use manual text input below.'
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = SPEECH_LANG_MAP[language] || 'en-IN';
      rec.continuous = true;
      rec.interimResults = true;
      intentionalStopRef.current = false;
      hasErroredRef.current = false;

      rec.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        let lowConfidence = false;

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const alt = result[0];
          const piece = alt?.transcript || '';
          if (typeof alt?.confidence === 'number' && alt.confidence > 0 && alt.confidence < 0.72) {
            lowConfidence = true;
          }
          if (result.isFinal) {
            finalChunk += piece + ' ';
          } else {
            interimChunk += piece;
          }
        }

        setInterimText(interimChunk);
        if (lowConfidence) {
          setUncertaintyWarning(
            'Speech recognition reported low confidence on part of the audio. Please review and edit the transcript carefully before applying.'
          );
        }
        if (finalChunk.trim()) {
          setTranscript((prev) => {
            const sep = prev && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : '';
            return `${prev}${sep}${finalChunk.trim()}`;
          });
        }
      };

      rec.onerror = (ev) => {
        hasErroredRef.current = true;
        if (ev.error !== 'aborted') {
          setError(mapSpeechError(ev.error, language));
        }
        setIsRecording(false);
        setInterimText('');
        recognitionRef.current = null;
      };

      rec.onend = () => {
        const stoppedUnexpectedly = !intentionalStopRef.current && !hasErroredRef.current;
        setIsRecording(false);
        setInterimText('');
        recognitionRef.current = null;
        if (stoppedUnexpectedly) {
          setError(
            'Browser stopped speech recognition unexpectedly. Your captured transcript is preserved below — review/edit it or click Record to continue.'
          );
        }
      };

      recognitionRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      setError(
        `Could not start speech recognition for ${language}. Please check microphone permissions or type manually.`
      );
      setIsRecording(false);
      recognitionRef.current = null;
    }
  }, [language]);

  useEffect(() => {
    return () => {
      intentionalStopRef.current = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  return {
    supported,
    speechLocale: SPEECH_LANG_MAP[language] || 'en-IN',
    isRecording,
    transcript,
    setTranscript,
    interimText,
    error,
    uncertaintyWarning,
    start,
    stop,
    discard,
    clearError: () => setError(null),
  };
}
