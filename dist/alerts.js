// The PFD's last softkey. Opening ALERTS acknowledges its messages. Later arrivals require a new key press.
/** The trainer's advisory as the TMR/REF timer counts down to zero; the PFD posts it itself, after the host's `alerts`. */
export const TIMER_EXPIRED = "TIMER EXPIRD - Timer has expired.";
// Match at most one posted message per acknowledgement, including identical periodic reminders.
function consume(messages) {
    const left = new Map();
    for (const m of messages)
        left.set(m, (left.get(m) ?? 0) + 1);
    return (m) => {
        const n = left.get(m);
        if (!n)
            return false;
        left.set(m, n - 1);
        return true;
    };
}
/** `seen`: the messages acknowledged. A message is unread until acknowledged; a text shown more times than seen is unread. */
export function alertsKey(alerts, seen) {
    const unread = alerts.length > seen.length || (alerts.length > 0 && !alerts.every(consume(seen)));
    return { label: unread ? "ADVISORY" : "ALERTS", unread };
}
/** The messages read: all of them when `ack`; else those still posted, so a message removed is unread if posted again
 * (a copy removed likewise). */
export function seenAlerts(alerts, seen, ack) {
    return ack ? [...alerts] : seen.length ? seen.filter(consume(alerts)) : [];
}
