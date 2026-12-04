# Omens

Omens grades odd public signals ("tells") against prediction markets that already settled. This power gives Kiro the `what_is_lining_up` tool and two skills: **ask-the-board** (answer "did the tankers / fresh wallets / pizza index call the strike?" from the record) and **add-a-tell** (turn one sentence into a new tell).

## Set up once

The tool runs from a clone of the repository, because the data and the server live there.

```bash
git clone https://github.com/danielasaboro/kiroween.git
cd kiroween
pnpm install            # Node 24 and pnpm needed
export OMENS_REPO="$PWD"  # set this where Kiro starts, then restart Kiro
```

If `OMENS_REPO` is not set, the server stops with a message that says so. The command uses `sh`, so on Windows use WSL or Git Bash.

## What it never does

It never gives trading advice. It reports signals, their records and the gap to the market. The reader decides what that means.
