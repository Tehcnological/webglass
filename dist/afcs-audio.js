// Original synthesis. The v13.02 trainer chime measured 350 Hz then 250 Hz for 416 ms each,
// followed by about 10 ms of silence. Short tapers and a conservative level are playback choices.
function chime(ctx) {
    const rate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, Math.round(.842 * rate), rate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
        const t = i / rate;
        const phase = t < .416 ? t : t - .416;
        const envelope = Math.max(0, Math.min(1, phase / .003, (.416 - phase) / .003));
        samples[i] = .12 * envelope * Math.sin(2 * Math.PI * (t < .416 ? 350 : 250) * phase);
    }
    return buffer;
}
/** A real-time player. Create on a user gesture, pass the same ms as Afcs.update, and destroy on mute or unmount.
 * The host owns the context. The optional destination allows mixing or recording the sound. */
export class AfcsAudio {
    ctx;
    destination;
    buffer;
    tone = null;
    release;
    constructor(ctx, destination = ctx.destination) {
        this.ctx = ctx;
        this.destination = destination;
        this.buffer = chime(ctx);
    }
    update(tone, now) {
        if (tone === this.tone)
            return;
        this.destroy();
        if (!tone || (tone.end !== null && now >= tone.end))
            return;
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffer;
        src.loop = tone.kind !== "preflight";
        // The two-second cut and a pilot acknowledgement can both land in the middle of a sine cycle.
        const gain = this.ctx.createGain();
        src.connect(gain).connect(this.destination);
        const at = this.ctx.currentTime;
        const start = at + Math.max(0, (tone.start - now) / 1000);
        const end = tone.end === null ? Infinity : at + (tone.end - now) / 1000;
        const fade = Math.min(.003, (end - start) / 2);
        const level = gain.gain;
        level.setValueAtTime(0, start);
        level.linearRampToValueAtTime(1, start + fade);
        // Joining late (for example, switching sound on during a disconnect) preserves phase and the original end.
        const offset = Math.max(0, (now - tone.start) / 1000) % this.buffer.duration;
        src.start(start, offset);
        if (end !== Infinity) {
            level.setValueAtTime(1, end - fade);
            level.linearRampToValueAtTime(0, end);
            src.stop(end);
        }
        this.tone = tone;
        const release = () => {
            const t = this.ctx.currentTime;
            if (t >= end - fade)
                return;
            const current = level.value;
            level.cancelScheduledValues(t);
            level.setValueAtTime(t < start ? 0 : current, t);
            level.linearRampToValueAtTime(0, t + fade);
            src.stop(t + fade);
        };
        this.release = release;
        src.onended = () => {
            src.disconnect();
            gain.disconnect();
            if (this.release === release)
                this.release = undefined;
        };
    }
    destroy() {
        this.tone = null;
        this.release?.();
        this.release = undefined;
    }
}
