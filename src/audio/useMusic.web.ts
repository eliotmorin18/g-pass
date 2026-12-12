import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type * as Native from './useMusic';

/**
 * The music: public/audio/theme.mp3, copied as is into the web export. Replace that file
 * to change the music (any length; it loops).
 */
const MUSIC_URL = '/audio/theme.mp3';

/**
 * Web version of useMusic: a single looping <audio> element, created once.
 *
 * Browsers, Safari above all, only let a page start sound from a tap. So the music starts
 * on the first tap anywhere: on iOS, the tap that enables the compass. It pauses when the
 * page is hidden and resumes on return if the sound is on; if the browser refuses then,
 * the next tap resumes it. Muting just pauses it. If the file is missing or can't be
 * played, the hook returns null (no sound button) and nothing else changes.
 */
export function useMusic(): Native.Music | null {
  const [on, setOn] = useState(true);
  const [failed, setFailed] = useState(false);
  const player = useRef<{ toggle: () => boolean } | null>(null);

  useEffect(() => {
    if (typeof Audio === 'undefined') {
      setFailed(true);
      return;
    }

    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'auto';
    let soundOn = true;
    let started = false; // the first tap happened
    let foreground = AppState.currentState !== 'background';
    let disposed = false;

    const update = () => {
      if (!(started && soundOn && foreground)) {
        audio.pause();
        return;
      }
      if (!audio.paused) return;
      audio.play().catch((error: unknown) => {
        const name = (error as { name?: unknown } | null)?.name;
        // Refused without a tap (e.g. on return to the foreground): the next tap resumes.
        if (name === 'NotAllowedError') listenForTap();
        // AbortError: paused before it started. A bad file also fires 'error' (below).
        else if (__DEV__ && name !== 'AbortError') console.warn('[compass] music:', error);
      });
    };

    // Document capture: runs during the tap itself (a user gesture, so play() is allowed),
    // after the compass's own tap listener on window, which it leaves alone.
    const onTap = () => {
      stopListeningForTap();
      started = true;
      update();
    };
    const listenForTap = () => {
      if (disposed) return;
      document.addEventListener('touchend', onTap, true);
      document.addEventListener('click', onTap, true);
    };
    const stopListeningForTap = () => {
      document.removeEventListener('touchend', onTap, true);
      document.removeEventListener('click', onTap, true);
    };

    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState === 'background') foreground = false;
      if (appState === 'active') foreground = true;
      update();
    });

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      player.current = null;
      stopListeningForTap();
      subscription.remove();
      audio.removeEventListener('error', onError);
      audio.pause();
      audio.removeAttribute('src');
      audio.load(); // drops the download
    };

    // Missing file (404), unsupported format, or the download failed: no music this session.
    function onError() {
      if (audio.error?.code === MediaError.MEDIA_ERR_ABORTED) return;
      if (__DEV__) console.warn('[compass] music unavailable:', MUSIC_URL, audio.error?.code);
      dispose();
      setFailed(true);
    }
    audio.addEventListener('error', onError);
    audio.src = MUSIC_URL;

    player.current = {
      toggle: () => {
        soundOn = !soundOn;
        started = true;
        update();
        return soundOn;
      },
    };
    listenForTap();
    return dispose;
  }, []);

  const toggle = useCallback(() => {
    if (player.current) setOn(player.current.toggle());
  }, []);

  return failed ? null : { on, toggle };
}

useMusic satisfies typeof Native.useMusic;
