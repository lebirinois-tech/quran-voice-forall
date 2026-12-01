export const HIFZ_RECORDING_TAIL_MS = 1500;

/** Keep the final pronunciation, then flush the recorder before constructing the file. */
export function finishHifzRecording(recorder: Pick<MediaRecorder, 'state' | 'requestData' | 'stop'>, done: () => void): () => void {
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    if (recorder.state === 'recording') {
      try { recorder.requestData(); } catch { /* stop still delivers buffered data */ }
      recorder.stop();
    }
    done();
  };
  const timer = setTimeout(close, HIFZ_RECORDING_TAIL_MS);
  return close;
}