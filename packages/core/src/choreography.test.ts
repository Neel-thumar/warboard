import { describe, expect, it } from 'vitest';
import { ANTICIPATION_MS, createBags, HITSTOP_MS, planCues, ShuffleBag, type Cue, type PlanOptions } from './choreography';
import type { MoveEvent } from './events';

/** Small seeded generator, so failures repeat. */
const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const event = (extra: Partial<MoveEvent> = {}): MoveEvent => ({
  ply: 1, san: 'e4', color: 'w', piece: 'p', id: 'wpe2', from: 'e2', to: 'e4', firsts: [], feats: [], tier: 0, ...extra,
});
const takes = event({ capture: { id: 'bqd8', type: 'q', square: 'e4', enPassant: false }, firsts: ['firstBlood'] });
const plan = (e: MoveEvent, level: 'epic' | 'calm' | 'off' = 'epic', extra: Partial<PlanOptions> = {}) => {
  const rng = seeded();
  return planCues(e, level, rng, { bags: createBags(rng), ...extra });
};
const of = <K extends Cue['kind']>(cues: Cue[], kind: K) => cues.filter((c): c is Extract<Cue, { kind: K }> => c.kind === kind);

describe('ShuffleBag', () => {
  it('draws everything once per round and never repeats', () => {
    const bag = new ShuffleBag([1, 2, 3], seeded(7));
    const draws = Array.from({ length: 300 }, () => bag.next());
    draws.slice(1).forEach((d, i) => expect(d).not.toBe(draws[i]));
    expect(new Set(draws.slice(0, 3)).size).toBe(3);
  });

  it('keeps capture styles from repeating across attackers', () => {
    const rng = seeded(3);
    const bags = createBags(rng);
    const styles = Array.from({ length: 200 }, (_, i) =>
      of(planCues({ ...takes, piece: (['p', 'q', 'r'] as const)[i % 3]! }, 'epic', rng, { bags }), 'impact')[0]!.style);
    styles.slice(1).forEach((s, i) => expect(s).not.toBe(styles[i]));
    expect(new Set(styles).size).toBe(3);
  });
});

describe('planCues', () => {
  it('lands a capture after wind-up, travel and hit-stop', () => {
    const cues = plan(takes);
    const travel = of(cues, 'travel')[0]!;
    expect(travel.strike).toBe(true);
    expect(of(cues, 'impact')[0]!.at).toBe(ANTICIPATION_MS + travel.ms + HITSTOP_MS);
    expect(of(cues, 'impact')[0]).toMatchObject({ big: true, upset: true });
    expect(of(cues, 'shake')).toHaveLength(1);
    cues.forEach((c) => c.kind !== 'banner' && expect(c.at + ('ms' in c && c.kind !== 'travel' ? c.ms : 0)).toBeLessThanOrEqual(800));
  });

  it('keeps calm, off, reduced and dropped moves quiet', () => {
    expect(of(plan(takes, 'calm'), 'shake')).toHaveLength(0);
    expect(of(plan(takes, 'calm'), 'impact')[0]!.style).toBe('puff');
    expect(plan(takes, 'off').map((c) => c.kind).sort()).toEqual(['impact', 'sound', 'sound', 'travel']);
    expect(of(plan(takes, 'epic', { reduced: true }), 'trophy')).toHaveLength(0);
    const dropped = plan(takes, 'epic', { dropped: true });
    expect(of(dropped, 'travel')).toHaveLength(0);
    expect(of(dropped, 'impact')[0]!.at).toBe(0);
  });

  it('shortens the third check, shows Check once and leaves mate to the ending', () => {
    const check = event({ check: { king: 'e8', from: ['b5'] } });
    const shown = new Set<string>();
    expect(of(plan(check, 'epic', { shown }), 'banner')).toHaveLength(1);
    const third = plan(check, 'epic', { shown, checkStreak: 3 });
    expect(of(third, 'banner')).toHaveLength(0);
    expect(of(third, 'checkLines')[0]!.ms).toBe(250);
    const mate = plan({ ...check, end: { kind: 'checkmate', winner: 'w' } });
    expect(mate.map((c) => c.kind).sort()).toEqual(['sound', 'travel']);
  });
});
