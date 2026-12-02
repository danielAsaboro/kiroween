// Live probe (not part of the build): ask each relay the same REQ the Forward panel sends.
// Run: pnpm exec tsx tools/forward-probe.mts [limit]
import { nip19 } from 'nostr-tools';
import { verifyEvent } from 'nostr-tools/pure';

const NPUB = 'npub1c4y8cuqz58mv6e3mwvjwrc5tz3e8a0fd5nd4e7p0pnlumyqtqrfqkgwthu';
const pubkey = nip19.decode(NPUB).data as string;
const limit = Number(process.argv[2] ?? 50);
const relays = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];
const iso = (t: number): string => new Date(t * 1000).toISOString();

async function probe(url: string): Promise<void> {
  const t0 = Date.now();
  const ev = new Map<string, number>();
  const notes: string[] = [];
  let bad = 0;
  let eoseAt: number | undefined;
  await new Promise<void>((done) => {
    const ws = new WebSocket(url);
    const end = setTimeout(() => {
      ws.close();
      done();
    }, 12000);
    ws.onopen = () => {
      notes.push(`open +${Date.now() - t0}ms`);
      ws.send(JSON.stringify(['REQ', 'omens-forward', { kinds: [1], authors: [pubkey], limit }]));
    };
    ws.onmessage = (m) => {
      const msg = JSON.parse(String(m.data)) as unknown[];
      if (msg[0] === 'EVENT') {
        const e = msg[2] as { id: string; created_at: number; content: string };
        if (verifyEvent(e as never) && /^[0-9a-f]{64}$/i.test(e.content.trim()))
          ev.set(e.id, e.created_at);
        else bad++;
      } else if (msg[0] === 'EOSE') {
        eoseAt = Date.now() - t0;
        notes.push(`EOSE +${eoseAt}ms after ${ev.size} events`);
        // Keep listening 3 s to see whether the relay keeps the sub open and sends more.
        setTimeout(() => {
          clearTimeout(end);
          ws.close();
          done();
        }, 3000);
      } else notes.push(`${String(msg[0])} ${JSON.stringify(msg.slice(1)).slice(0, 160)}`);
    };
    ws.onerror = () => notes.push('error');
    ws.onclose = (e) => {
      notes.push(`close ${e.code}`);
    };
  });
  const times = [...ev.values()].sort((a, b) => b - a);
  console.log(`\n${url}  limit=${limit}`);
  console.log(
    `  events ${ev.size} (rejected ${bad}); newest ${times[0] === undefined ? '-' : iso(times[0])}; oldest ${times.at(-1) === undefined ? '-' : iso(times.at(-1) as number)}`,
  );
  console.log(`  ${notes.join(' | ')}`);
}

for (const r of relays) await probe(r);
