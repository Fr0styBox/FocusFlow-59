let context: AudioContext | undefined;

export async function unlockAudio() {
  try {
    const Audio = window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return;
    if (!context || context.state === 'closed') context = new Audio();
    const current = context;
    // WebKit can also report "interrupted" after a call or screen lock.
    if (current.state !== 'running') await current.resume();
    if (current === context) return current;
  } catch {
    // A gesture may be required, or the device may have no audio output.
  }
}

export async function playNotificationSound() {
  const current = await unlockAudio();
  if (!current) return;
  let tone: OscillatorNode | undefined;
  let gain: GainNode | undefined;
  function disconnect() {
    for (const node of [tone, gain]) {
      try {
        node?.disconnect();
      } catch {
        // A device change may already have disconnected the node.
      }
    }
  }
  try {
    tone = current.createOscillator();
    gain = current.createGain();
    const now = current.currentTime;
    tone.frequency.setValueAtTime(660, now);
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    tone.connect(gain);
    gain.connect(current.destination);
    tone.onended = disconnect;
    tone.start();
    tone.stop(now + 0.5);
  } catch {
    disconnect();
  }
}

export async function disposeAudio() {
  const current = context;
  context = undefined;
  try {
    await current?.close();
  } catch {
    // The browser may have already released the device.
  }
}
