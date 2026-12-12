import { useCallback, useEffect, useRef, useState } from 'react';
import type { OutputLanguage } from '../types/analysis';

const SPEECH_LANG_MAP: Record<OutputLanguage, string> = {
  English: 'en-IN',
  Kannada: 'kn-IN',
  Telugu: 'te-IN',
  Hindi: 'hi-IN',
};

interface SpeechRecognitionAlternative {
  transcript: string;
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

function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function useSpeechInput(
  language: OutputLanguage,
  onTranscript: (text: string) => void
) {
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interimText, setInterimText] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const supported = getSpeechRecognitionCtor() !== null;

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsRecording(false);
    setInterimText('');
  }, []);

  const start = useCallback(() => {
    setError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        'Voice input is not supported in this browser. Please type or paste your request manually.'
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = SPEECH_LANG_MAP[language] || 'en-IN';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0]?.transcript || '';
          if (result.isFinal) {
            finalChunk += transcript + ' ';
          } else {
            interimChunk += transcript;
          }
        }
        setInterimText(interimChunk);
        if (finalChunk.trim()) {
          onTranscript(finalChunk.trim());
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed') {
          setError('Microphone permission denied. Please allow access or type your request manually.');
        } else if (ev.error !== 'aborted') {
          setError(`Voice recognition error (${ev.error}). You can continue typing manually.`);
        }
        setIsRecording(false);
        setInterimText('');
      };

      rec.onend = () => {
        setIsRecording(false);
        setInterimText('');
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      setError('Could not start voice recognition. Please use manual text input.');
      setIsRecording(false);
    }
  }, [language, onTranscript]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  return {
    supported,
    isRecording,
    interimText,
    error,
    start,
    stop,
    clearError: () => setError(null),
  };
}
