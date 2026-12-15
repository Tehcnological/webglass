"""L4 receiver simulation (research prototype). Independent of L1 to L3: it only consumes, per update and per
candidate station on the tuned frequency, a signal margin (dB, continuous, from L1 or a stand-in), a guidance
quality flag (L2), a published-restriction flag (L3), the station identity, and its bearing.

Rules (sources in REPORT.md; numbers marked * are unsourced assumptions):
- acquisition after the margin stays >= ACQ_DB for ACQ_S seconds*; loss after it stays below ACQ_DB - HYST_DB* for
  LOSS_S seconds*; reacquisition starts the acquisition timer again. Signal behavior stays continuous: the margin
  is never rounded to in/out by L4.
- ident: decoded after the station has been tracked for IDENT_S seconds* (one keying cycle; AIM 1-1-3 gives no
  interval for VOR, about 30 s is given only for the DME tone), whatever the guidance state. Ident depends on the
  carrier (1020 Hz tone, AIM 1-1-3), not on course quality, so it stays available in a published unusable sector
  (inference; no FAA or Garmin text found that says either way).
- guidance valid = tracked and not restricted and L2 ok and no interference and no equipment failure. The
  restriction and failure terms act on the current update with no smoothing or hysteresis, so they can never be
  overridden by signal history (criterion B4).
- co-channel: the strongest station is tracked; if the next one is within DU_DB (20 dB, ICAO via Order 6050.32B),
  guidance is invalid (interference). A bearing always comes from exactly one station (criterion B3).
"""
from dataclasses import dataclass, field

ACQ_DB, HYST_DB = 0.0, 3.0
ACQ_S, LOSS_S, IDENT_S = 1.0, 0.5, 10.0
DU_DB = 20.0


@dataclass
class Cand:
    sid: str
    margin_db: float
    bearing: float = 0.0
    guidance_ok: bool = True      # L2
    restricted: bool = False      # L3 published unusable


@dataclass
class Out:
    tracked: str = None
    signal_valid: bool = False
    ident: str = None
    guidance_valid: bool = False
    bearing: float = None
    reason: str = 'no signal'


@dataclass
class Receiver:
    failed: bool = False          # independent equipment failure, injected by the caller
    _sid: str = None
    _acq_t: float = 0.0
    _low_t: float = 0.0
    _track_t: float = 0.0
    _cand_sid: str = None
    log: list = field(default_factory=list)

    def update(self, dt, cands):
        o = Out()
        cs = sorted(cands, key=lambda c: -c.margin_db)
        best = cs[0] if cs else None
        if self._sid is not None:
            cur = next((c for c in cs if c.sid == self._sid), None)
            if cur is None or cur.margin_db < ACQ_DB - HYST_DB:
                self._low_t += dt
                if self._low_t >= LOSS_S:
                    self._sid, self._track_t = None, 0.0
            else:
                self._low_t = 0.0
            if cur is not None and best.sid != self._sid and best.margin_db - cur.margin_db >= DU_DB:
                self._sid, self._track_t = None, 0.0   # captured by another station: reacquire, never blend
        if self._sid is None:
            if best is not None and best.margin_db >= ACQ_DB:
                self._acq_t = self._acq_t + dt if self._cand_sid == best.sid else dt
                self._cand_sid = best.sid
                if self._acq_t >= ACQ_S:
                    self._sid, self._low_t, self._track_t = best.sid, 0.0, 0.0
            else:
                self._acq_t, self._cand_sid = 0.0, None
        if self._sid is None:
            return o
        cur = next(c for c in cs if c.sid == self._sid) if any(c.sid == self._sid for c in cs) else None
        self._track_t += dt
        o.tracked, o.signal_valid = self._sid, True
        if self._track_t >= IDENT_S:
            o.ident = self._sid
        others = [c for c in cs if c.sid != self._sid]
        interf = cur is None or (others and cur.margin_db - others[0].margin_db < DU_DB and others[0].margin_db > ACQ_DB - HYST_DB - 20)
        if self.failed:
            o.reason = 'equipment failure'
        elif cur is not None and cur.restricted:
            o.reason = 'published unusable'
        elif interf:
            o.reason = 'interference'
        elif cur is not None and not cur.guidance_ok:
            o.reason = 'guidance quality'
        else:
            o.guidance_valid, o.bearing, o.reason = True, cur.bearing, 'valid'
        return o


def self_test():
    # acquisition delay, hysteresis, loss and reacquisition
    r = Receiver()
    outs = [r.update(0.1, [Cand('A', 2.0)]) for _ in range(20)]
    assert not outs[5].signal_valid and outs[-1].signal_valid
    outs = [r.update(0.1, [Cand('A', -2.0)]) for _ in range(20)]       # inside hysteresis band: kept
    assert all(o.signal_valid for o in outs)
    outs = [r.update(0.1, [Cand('A', -4.0)]) for _ in range(20)]       # below: lost after LOSS_S
    assert outs[2].signal_valid and not outs[-1].signal_valid
    # B4: a restriction invalidates guidance on the first update, whatever the signal history
    r = Receiver()
    for _ in range(200):
        r.update(0.1, [Cand('A', 30.0, 90.0)])
    o = r.update(0.1, [Cand('A', 30.0, 91.0, restricted=True)])
    assert o.signal_valid and not o.guidance_valid and o.reason == 'published unusable' and o.ident == 'A'
    # B3: co-channel within 20 dB flags, never a blended bearing; a 25 dB stronger station is captured cleanly
    r = Receiver()
    for _ in range(200):
        o = r.update(0.1, [Cand('A', 20.0, 10.0), Cand('B', 10.0, 200.0)])
    assert not o.guidance_valid and o.bearing is None and o.reason == 'interference'
    r = Receiver()
    for _ in range(200):
        o = r.update(0.1, [Cand('A', 30.0, 10.0), Cand('B', 5.0, 200.0)])
    assert o.guidance_valid and o.bearing == 10.0
    seen = set()
    for k in range(400):  # B overtakes A by more than 20 dB: reacquisition, bearings only ever 10 or 200
        o = r.update(0.1, [Cand('A', 30.0 - 0.2 * k, 10.0), Cand('B', 5.0 + 0.2 * k, 200.0)])
        if o.bearing is not None:
            seen.add(o.bearing)
    assert seen <= {10.0, 200.0}
    # independent equipment failure
    r = Receiver(failed=True)
    for _ in range(50):
        o = r.update(0.1, [Cand('A', 30.0)])
    assert not o.guidance_valid and o.reason == 'equipment failure'
    return True


if __name__ == '__main__':
    print('L4 self-test', self_test())
