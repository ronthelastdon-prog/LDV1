/**
 * Web Audio API synthesizer for surgical low-latency terminal sound effects.
 * "All three simultaneously: Desktop notification, Audio alert, Telemetry entry."
 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  // Resume if suspended (browsers block audio until interaction)
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

export function playSound(type: "sweep" | "tagged" | "confirmed" | "invalidated" | "expired") {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    switch (type) {
      case "sweep": {
        // High-pitch sci-fi double ping
        const osc1 = ctx.createOscillator();
        const gainNode = ctx.createGain();
        osc1.type = "sine";
        osc1.frequency.setValueAtTime(880, now); // A5
        osc1.frequency.exponentialRampToValueAtTime(1200, now + 0.08); // High chime

        gainNode.gain.setValueAtTime(0.15, now);
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

        osc1.connect(gainNode);
        gainNode.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.15);
        break;
      }

      case "tagged": {
        // Upward major arpeggio / success cue
        const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gainNode = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, now + idx * 0.04);

          gainNode.gain.setValueAtTime(0.12, now + idx * 0.04);
          gainNode.gain.exponentialRampToValueAtTime(0.005, now + idx * 0.04 + 0.2);

          osc.connect(gainNode);
          gainNode.connect(ctx.destination);
          osc.start(now + idx * 0.04);
          osc.stop(now + idx * 0.04 + 0.22);
        });
        break;
      }

      case "confirmed": {
        // Heavy, clean validation chime (C6 + C7 duet)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gainNode = ctx.createGain();

        osc1.type = "sine";
        osc1.frequency.setValueAtTime(1046.50, now); // C6
        osc1.frequency.exponentialRampToValueAtTime(1318.51, now + 0.2); // E6

        osc2.type = "sine";
        osc2.frequency.setValueAtTime(2093.00, now); // C7
        
        gainNode.gain.setValueAtTime(0.18, now);
        gainNode.gain.setValueAtTime(0.18, now + 0.05);
        gainNode.gain.exponentialRampToValueAtTime(0.005, now + 0.45);

        osc1.connect(gainNode);
        osc2.connect(gainNode);
        gainNode.connect(ctx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.5);
        osc2.stop(now + 0.5);
        break;
      }

      case "invalidated": {
        // Low downward warning buzz
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, now); // A3
        osc.frequency.linearRampToValueAtTime(110, now + 0.35); // downward sweep

        gainNode.gain.setValueAtTime(0.15, now);
        gainNode.gain.exponentialRampToValueAtTime(0.005, now + 0.38);

        // Filter out harsh highs for high-end feeling
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(500, now);

        osc.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 0.4);
        break;
      }

      case "expired": {
        // Subtle soft dual click
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(180, now);
        
        gainNode.gain.setValueAtTime(0.05, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

        osc.connect(gainNode);
        gainNode.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.05);
        break;
      }
    }
  } catch (error) {
    console.warn("Audio Context playback warning:", error);
  }
}

// Request permission for Desktop notifications
export function requestNotificationPermission() {
  if (typeof window !== "undefined" && "Notification" in window) {
    if (Notification.permission === "default") {
      Notification.requestPermission();
    }
  }
}

// Send Desktop Notification
export function sendNotification(title: string, body: string) {
  if (typeof window !== "undefined" && "Notification" in window) {
    if (Notification.permission === "granted") {
      try {
        new Notification(title, {
          body,
          icon: "/favicon.ico",
        });
      } catch (e) {
        console.warn("Notification error:", e);
      }
    }
  }
}
