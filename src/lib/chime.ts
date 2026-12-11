"use client";
/**
 * Notification sounds. Browsers only let a page start audio after the user has
 * interacted with it, so the audio context is created (or resumed) from a
 * click or key press: `unlockAudio` is called by the sound toggle and by the
 * first interaction after a reload while sound is on.
 */
let ctx: AudioContext | null = null;
export function unlockAudio() {
  try {
    if (typeof AudioContext === "undefined") return;
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {}
}
function tone(frequency: number, start: number, length: number) {
  if (!ctx) return;
  const oscillator = ctx.createOscillator(),
    gain = ctx.createGain(),
    at = ctx.currentTime + start;
  gain.gain.setValueAtTime(0.05, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  oscillator.frequency.value = frequency;
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(at);
  oscillator.stop(at + length + 0.02);
}
/** A short beep for a corner card, a rising two-note chime for a centre card. */
export function chime(strong: boolean) {
  try {
    if (!ctx || ctx.state !== "running") return;
    if (strong) {
      tone(523, 0, 0.18);
      tone(784, 0.16, 0.28);
    } else tone(660, 0, 0.18);
    navigator.vibrate?.(strong ? [90, 60, 90] : 60);
  } catch {}
}
