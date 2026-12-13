import type { AfcsTone } from "./afcs.js";
/** A real-time player. Create on a user gesture, pass the same ms as Afcs.update, and destroy on mute or unmount.
 * The host owns the context. The optional destination allows mixing or recording the sound. */
export declare class AfcsAudio {
    private ctx;
    private destination;
    private buffer;
    private tone;
    private release?;
    constructor(ctx: BaseAudioContext, destination?: AudioNode);
    update(tone: AfcsTone | null, now: number): void;
    destroy(): void;
}
