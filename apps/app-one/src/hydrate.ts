import type { BoardData, NoteEntry, ReplayHour, TellRecord, ValOf } from '@kiroween/skeleton';

const REPLAY_START = '2026-02-20T00:00:00Z';
const LIT_GAP = 0.05;

const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;
const points = (x: number): string => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)} pts`;
const usd = (x: number): string =>
  x >= 1000 ? `$${Math.round(x / 1000).toString()}k` : `$${x.toString()}`;
const VERDICT_LABEL: Record<TellRecord['verdict'], string> = {
  killed: 'Killed',
  pending: 'Pending',
  collecting: 'Collecting',
  graded: 'Graded',
};
const NONE = { gap: 'Ungraded', tells: '—', market: '—', lit: false };

/** Tell key in board-data.json for each source id on the tree. */
const TELL_OF: Record<string, string> = {
  'iran.wallets': 'fresh-wallets',
  'iran.tankers': 'tankers',
  'iran.pizza': 'pizza',
};

function hourAt(data: BoardData, playhead: number): ReplayHour | undefined {
  const hours = data.replay?.hours ?? [];
  return hours[Math.max(0, Math.min(hours.length - 1, playhead))];
}

/** The fire line quoted in the tell's rule text, e.g. "fired at >= $10k". */
function fireLine(rule: string | undefined): string {
  const m = rule === undefined ? null : /fired at >= (\$[\d.,]+k?)/i.exec(rule);
  return m?.[1] ?? '—';
}

/**
 * valOf over board-data.json. Every number shown comes from the file.
 * The lead question reads the replay hour at the playhead; sources and their
 * nodes show the tell's verdict. Questions with no graded data show Ungraded.
 */
export function hydrateAppOne(data: BoardData): ValOf {
  return (id, playhead) => {
    if (id === 'iran') {
      const h = hourAt(data, playhead);
      if (h === undefined) return NONE;
      return {
        gap: points(h.gap),
        tells: pct(h.fused),
        market: pct(h.market),
        lit: h.wallet_fired || h.gap >= LIT_GAP,
      };
    }
    const sourceId = id.split('.').slice(0, 2).join('.');
    const tellKey = TELL_OF[sourceId];
    const tell = tellKey === undefined ? undefined : data.tells[tellKey];
    if (tell === undefined) return NONE;
    const h = hourAt(data, playhead);
    const isWallets = tellKey === 'fresh-wallets';
    return {
      gap: VERDICT_LABEL[tell.verdict],
      tells: isWallets && h !== undefined ? usd(h.fresh_wallet_usd_72h) : '—',
      market: isWallets ? fireLine(tell.rule) : '—',
      lit: isWallets && tell.verdict !== 'killed' && h?.wallet_fired === true,
    };
  };
}

/** Margin notes from board-data.json, placed on the replay hour they were first seen. */
export function notesAppOne(data: BoardData): NoteEntry[] {
  const t0 = Date.parse(REPLAY_START);
  return (data.notes ?? []).map((n) => {
    const at = new Date(n.at);
    const hh = String(at.getUTCHours()).padStart(2, '0');
    const mm = String(at.getUTCMinutes()).padStart(2, '0');
    const month = at.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    return {
      p: Math.max(0, Math.floor((at.getTime() - t0) / 3_600_000)),
      nodeId: n.node,
      text: `${n.text} (${n.source})`,
      ...(n.kind === 'press'
        ? { pressTime: `${month} ${at.getUTCDate().toString()} ${hh}:${mm}` }
        : {}),
    };
  });
}
