import { useEffect, useRef, useState } from 'react';
import { Pause, Volume2 } from 'lucide-react';
import { useUI } from '../../shared/i18n';

interface Props {
  src?: string;
  advance?: () => void;
  waitingForAnswer: boolean;
  unmute: () => void;
}

export function GuideVoice({ src, advance, waitingForAnswer, unmute }: Props) {
  const t = useUI();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [finished, setFinished] = useState<string>();

  useEffect(() => {
    setFailed(false);
    setFinished(undefined);
  }, [src]);

  useEffect(() => {
    const clip = audio.current;
    if (!clip || !src) {
      setPlaying(false);
      return;
    }
    if (!playing) return;
    let current = true;
    clip.play().catch(() => {
      if (current) {
        setFailed(true);
        setPlaying(false);
      }
    });
    return () => {
      current = false;
      clip.pause();
    };
  }, [playing, src]);

  if (!src) return <span className="ov-volume">{t.stepSubtitlesOnly}</span>;
  const waiting = playing && finished === src;
  return (
    <>
      <audio
        key={src}
        ref={audio}
        src={src}
        onEnded={() => {
          if (advance) advance();
          else if (waitingForAnswer) setFinished(src);
          else setPlaying(false);
        }}
        onPlay={() => setFinished(undefined)}
      />
      <button
        className="ov-volume guide-voice"
        onClick={() => {
          setFailed(false);
          unmute();
          setPlaying(!playing);
        }}
      >
        {playing ? <Pause size={16} /> : <Volume2 size={16} />}
        {failed ? t.retryPlay : waiting ? t.closeAfterAnswer : playing ? t.pauseGuide : t.playGuide}
      </button>
    </>
  );
}
