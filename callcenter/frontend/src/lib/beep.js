// Bips da chamada (Web Audio, sem ficheiros de áudio).
// `beep` marca o início e `beepEnd` marca o fim da chamada no auscultador.
async function play(notes) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const gain = ctx.createGain();
    gain.gain.value = 0.3;
    gain.connect(ctx.destination);
    const total = notes.reduce((sum, note) => sum + note.dur, 0);
    let at = ctx.currentTime;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = note.hz;
      osc.connect(gain);
      osc.start(at);
      osc.stop(at + note.dur);
      at += note.dur;
    }
    await new Promise((resolve) => setTimeout(resolve, total * 1000 + 80));
    await ctx.close();
  } catch {
    /* som bloqueado pelo navegador — a chamada arranca à mesma */
  }
}

export function beep() {
  return play([{ hz: 880, dur: 0.22 }]);
}

export function beepEnd() {
  return play([
    { hz: 660, dur: 0.18 },
    { hz: 440, dur: 0.26 },
  ]);
}
