import type { Result } from '@chess/core';

/** 4:05, and tenths in the last 20 seconds. */
export function formatTime(ms: number): string {
  if (ms < 20_000) return `0:${(Math.floor(ms / 100) / 10).toFixed(1).padStart(4, '0')}`;
  const s = Math.ceil(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

/** The dry fact, for screen readers and under the epilogue. */
export function resultFact({ winner, reason }: Result, names: Record<'w' | 'b', string>): string {
  const how: Record<Result['reason'], string> = {
    checkmate: 'by checkmate', resign: 'by resignation', timeout: 'on time', stalemate: 'Draw by stalemate',
    repetition: 'Draw by repetition', 'fifty-move': 'Draw by the fifty-move rule', material: 'Draw: too few pieces to win',
    agreement: 'Draw by agreement',
  };
  // A side's name may start small ("the House of Evening").
  if (winner) return `${names[winner].charAt(0).toUpperCase()}${names[winner].slice(1)} won ${how[reason]}`;
  return reason === 'timeout' || reason === 'resign' ? `Draw: nobody left could win (${reason === 'timeout' ? 'time' : 'resignation'})` : how[reason];
}
