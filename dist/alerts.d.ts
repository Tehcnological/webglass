/** The trainer's advisory as the TMR/REF timer counts down to zero; the PFD posts it itself, after the host's `alerts`. */
export declare const TIMER_EXPIRED = "TIMER EXPIRD - Timer has expired.";
/** `seen`: the messages acknowledged. A message is unread until acknowledged; a text shown more times than seen is unread. */
export declare function alertsKey(alerts: readonly string[], seen: readonly string[]): {
    label: "ALERTS" | "ADVISORY";
    unread: boolean;
};
/** The messages read: all of them when `ack`; else those still posted, so a message removed is unread if posted again
 * (a copy removed likewise). */
export declare function seenAlerts(alerts: readonly string[], seen: readonly string[], ack: boolean): string[];
