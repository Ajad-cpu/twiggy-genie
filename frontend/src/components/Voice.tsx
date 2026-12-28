import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Volume2 } from 'lucide-react'
import { Notice } from './Common'

type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onend: () => void
  onerror: (event: { error: string }) => void
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}
const speech = window as SpeechWindow
const Engine = speech.SpeechRecognition ?? speech.webkitSpeechRecognition
type Props = {
  input: string
  onText: (s: string) => void
  recording: boolean
  record: (b: boolean) => void
  spoken: boolean
  speak: (b: boolean) => void
}

export function Voice({ input, onText, recording, record, spoken, speak }: Props) {
  const [lang, setLang] = useState('en-IN'),
    [error, fail] = useState('')
  const current = useRef<Recognition | null>(null)
  useEffect(
    () => () => {
      const mic = current.current
      current.current = null
      mic?.abort()
    },
    [],
  )
  function listen() {
    fail('')
    if (!Engine) return
    if (current.current) {
      current.current.stop()
      return
    }
    try {
      window.speechSynthesis?.cancel()
      const mic = new Engine()
      current.current = mic
      mic.lang = lang
      mic.continuous = false
      mic.interimResults = false
      mic.onresult = (e) => {
        if (current.current !== mic) return
        const draft = Array.from(e.results, (r) => r[0].transcript).join(' ')
        onText([input, draft].join(' ').trim().slice(0, 1500))
      }
      mic.onend = () => {
        if (current.current === mic) {
          current.current = null
          record(false)
        }
      }
      mic.onerror = (e) => {
        if (current.current !== mic) return
        fail(
          ['not-allowed', 'service-not-allowed'].includes(e.error)
            ? 'Microphone permission denied. Allow microphone access or type a message.'
            : e.error === 'no-speech'
              ? 'No speech detected. Try again or type.'
              : 'Voice input unavailable. Check your microphone and connection or type instead.',
        )
        mic.onend()
      }
      mic.start()
      record(true)
    } catch {
      current.current = null
      record(false)
      fail('Could not start the microphone. Check permissions or type instead.')
    }
  }
  return (
    <div>
      <div className="row flex-wrap voice">
        {Engine ? (
          <>
            <button
              type="button"
              className="chip"
              onClick={listen}
              aria-pressed={recording}
              aria-label={recording ? 'Stop recording' : 'Start recording'}
            >
              {recording ? (
                <>
                  <Square fill="currentColor" /> Stop
                </>
              ) : (
                <>
                  <Mic /> Voice
                </>
              )}
            </button>
            <select
              aria-label="Recognition language"
              disabled={recording}
              value={lang}
              onChange={(e) => setLang(e.target.value)}
            >
              <option value="en-IN">English</option>
              <option value="hi-IN">हिन्दी</option>
            </select>
          </>
        ) : (
          <small>Voice unavailable · Type a message</small>
        )}
        {'speechSynthesis' in window && (
          <label className="row">
            <input
              type="checkbox"
              checked={spoken}
              onChange={(e) => {
                speak(e.target.checked)
                if (!e.target.checked) window.speechSynthesis.cancel()
              }}
            />
            <Volume2 /> Read replies
          </label>
        )}
      </div>
      {recording && <small role="status">Recording… Review the text before sending.</small>}
      <Notice error={error} />
    </div>
  )
}
