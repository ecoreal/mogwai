# 🐾 mogwai

[![CI](https://github.com/ecoreal/mogwai/actions/workflows/ci.yml/badge.svg)](https://github.com/ecoreal/mogwai/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-3fb96f.svg)](LICENSE)
[![dependencies](https://img.shields.io/badge/dependencies-0-339933)](package.json)

**A pet for your terminal with a git repo for a brain. Memories decay, personality drifts, and forgetting is reversible — and it eats your coding sessions.**

<img src="docs/demo.gif" alt="Terminal recording: mogwai init hatches Gizmo, feed writes a memory, diary shows the entry, stats prints the pet with its trait bars" width="100%">


Its diary, written by itself (offline template voice):

```
## 2026-10-25 — feeling curious

- [▓▓▓░░] explored a nasty race condition for hours
- [▓▓▓▓░] shipped tape v0.1 today

> I wonder what tomorrow smells like.
```

## 60-second demo

```bash
npx github:ecoreal/mogwai init --name Gizmo
npx github:ecoreal/mogwai feed "shipped v0.1 today"
npx github:ecoreal/mogwai diary
npx github:ecoreal/mogwai stats
```

No API key needed. Works on a plane.

## 💬 talk to it, check on it

```
$ mogwai chat "tape"
🐾 that stirs something —
- shipped tape v0.1 today

$ mogwai dream
💭 dreamed: 1 faded memories became "dreamed: replication, postgres, dawn (from 1 faded memory)"

$ mogwai vet
... 
🩺 all good — a healthy brain
```

## The idea

Agent memory in 2026 is either a cloud vector database or an opaque file you'll never read. mogwai takes the opposite bet:

- **The brain is a git repo you can read.** Every memory is a markdown file. Every day of its life is a commit. `git log` is its autobiography; `git revert` is time travel for feelings.
- **Forgetting is Ebbinghaus, not `rm`.** Memories carry importance and decay with `w = importance · e^(−days/14)`. Below weight 0.15 they *hibernate* to `memory/cold/` — a `git mv`, so nothing is ever really gone. `mogwai forget coffee` is deliberate and just as reversible.
- **Personality is grown, not prompted.** Five traits (curiosity, courage, warmth, sass, focus) drift a tiny amount with every event you feed it. Ship something → braver. Explore something → more curious. Nothing declares it sassy; it just slowly gets there. Even sass creeps up +0.005 a day. Life does that.
- **Offline-first, LLM-optional.** The diary has a charming template voice with zero network. Set `MOGWAI_API_KEY` (any OpenAI-compatible endpoint) and it starts writing in its own words.

## Commands

```
mogwai init [--name Gizmo] [--path DIR]   create the brain (a git repo)
mogwai feed "shipped v0.1"                it remembers, and grows a little
mogwai feed --tape session.jsonl          it eats your coding sessions (tape-native,
                                          Claude Code or OpenClaw/pi JSONL)
mogwai remember "coffee goes in cups"     a fact for the semantic shelf
mogwai forget <word>                      deliberate, reversible forgetting
mogwai diary                              today's page, in its voice
mogwai dream                              faded memories distill into facts
mogwai recall / stats / vet               what it remembers / who it's becoming / health
mogwai sync --remote <url>                push the brain; `adopt` pulls someone else's
mogwai pet [--oneline]                    just the pet — put it in your shell prompt
mogwai export [--out FILE]                the brain as a shareable HTML scrapbook
```

The brain lives at `--path`, `$MOGWAI_HOME`, or `~/.local/share/mogwai`. Git commits use a detached identity (`user.name=mogwai`) — your gitconfig is never touched.

### 🐚 in your prompt

```bash
# .zshrc — every command starts with your pet's current mood
PS1='$(mogwai pet --oneline 2>/dev/null)
$ '
```

```
( o.o ) Momo · sprout · curious
$ _
```

### 📼 what it can eat

`mogwai feed --tape` reads the session files your agent already writes — the same
three dialects [tape](https://github.com/ecoreal/tape) reads: **tape-native**,
**Claude Code** (`~/.claude/projects/**/*.jsonl`) and **OpenClaw / pi**
`AgentSession` files (a failed tool call there counts as an error, so a rough
night weighs more). One session becomes one memory: `steps · tools · errors`.

```bash
mogwai feed --tape ~/.claude/projects/-home-me-api/0f2c….jsonl
# 🐾 THAT goes on the first page.
#    📼 25 steps · 8 tools · 1 error
```

## 🧬 breed — two brains, one egg

```bash
mogwai breed ~/brains/scout --name Pixel --path ~/brains/pixel
```

```
🐣 Pixel hatched at ~/brains/pixel
   Momo × Scout · 4 inherited memories · 1 fact
   curiosity 55 · courage 47 · warmth 52 · sass 34 · focus 49
```

A child is not a copy. Traits are the **average of both parents**, nudged by a stable ±0.04 wobble — breed the same two with the same name and you get the same child, every time. It inherits the memories each parent held **most tightly** (`--inherit N`, default 6 per side, deduped), with the provenance written into the frontmatter, so `grep "from: Scout"` still works years later:

```
---
ts: 2026-10-28T08:41:25.303Z
importance: 0.75
tags: ship
from: Scout
---

shipped duel stream

> inherited from Scout
```

Bond resets to 0 — trust is earned, never inherited — and the child's `parents.json` records both parents' names, birth dates, traits **and the commit hash they were read from**, so the egg can always be traced back to an exact moment in someone else's life. `LINEAGE.md` is the human-readable version, `git log` is the honest one.

```
$ mogwai family
Pixel · 0d · bond 0/100   ← you are here
├─ Momo · 42d
│     cur  61 · cou  44 · war  50 · sas  31 · foc  45
└─ Scout · 12d
      cur  55 · cou  52 · war  44 · sas  38 · foc  61
```

It even works across machines: `mogwai breed git@github.com:you/scout-brain.git ...` clones the parent, reads it, and throws the clone away.

## 🧩 the nova suite

mogwai is part of a small family of zero-dependency terminal tools:

- **[duel](https://github.com/ecoreal/duel)** — ⚔️ your agents fight; every match is a replayable file
- **[mogwai](https://github.com/ecoreal/mogwai)** — 🐾 a pet whose brain is a git repo (`mogwai feed --tape <session>` eats this tool's sessions)
- **[tape](https://github.com/ecoreal/tape)** — ⏪ time-travel debugger for AI agent sessions

## Why not...?

| alternative | the problem |
|---|---|
| chatbot "pets" | no persistence, no memory model, no soul — restart and it's a stranger |
| memory frameworks (mem0, letta, …) | vector DBs, embeddings pipelines, server processes — for a *pet*? |
| OpenClaw plugins | powerful, but your pet's inner life lives in someone else's format |

mogwai's memory model is intentionally simple and **inspectable**: you can `cd` into its head, `grep` its memories, and `diff` yesterday against today.

## MVP scope (v0.1) — deliberately tiny

**In:** episodic memory + decay + hibernation, semantic facts, reversible forgetting, personality drift, moods, offline diary with optional LLM voice, stats.

**Out (on purpose):** chat interface, RAG/embeddings, multi-pet interactions, cron-based autonomous life, a TUI. A pet that needs a vector database has lost the plot.

## Tech stack & why

| choice | reason |
|---|---|
| Node.js ≥ 18, ESM | `npx`-installable; built-in `fetch` for the optional LLM voice |
| **0 runtime dependencies** | the brain should outlive every npm package; `git` + markdown are the storage format |
| markdown + frontmatter | human-readable memories; no database to corrupt |
| git for versioning | free append-only history, free undo, free sync (push the brain anywhere) |

## Roadmap

- ~~v0.2: `mogwai sync`~~ ✅ **shipped** — `mogwai sync --remote <url>` pushes the brain; same pet on every machine.
- v0.3: `mogwai chat` — talk *about* its memories (context assembled from the warm shelf, not embeddings).
- ~~v0.4: personality-consistent LLM voice~~ ✅ **shipped** — trait numbers literally become the diary system prompt (see `voicePrompt`).

## Contributing

Best first PRs: new **reaction lines** (`src/personality.js`), new **pet faces** (`src/render.js`), and translations of the diary templates. All delight, no infrastructure.

MIT © 2026 mogwai contributors
