# `.agent-sync/` — Cross-Machine Agent Memory & Conversation Archive

This folder stores the portable **project memory** and **Gemini + Claude Code conversation transcripts** for `esercitazione-MD` so you can continue working seamlessly from your university PC.

## Contents

- `MEMORY.md` — concise, complete project handoff & architecture memory for both **Gemini (`agy`)** and **Claude Code (`claude`)**.
- `gemini/b5e26506-63e7-4e27-90be-37fc61d782a8/` — full Gemini (Antigravity CLI) conversation transcripts (`transcript.jsonl` and `transcript_full.jsonl`).
- `claude/sessions/` — all 11 Claude Code milestone `.jsonl` session transcripts (`M0`–`M8`).
- `claude/memory/MEMORY.md` — copy of `MEMORY.md` ready for Claude Code auto-memory.
- `restore_on_pc.sh` — one-command restore script for your university PC.

## Continuing on Your University PC

```bash
git clone https://github.com/Upipp0/esercitazione-MD.git   # or: git pull
cd esercitazione-MD
bash .agent-sync/restore_on_pc.sh
```

Then:
- **With Gemini (`agy`):** start a session in this folder and mention `.agent-sync/MEMORY.md` (and `.agent-sync/gemini/b5e26506-63e7-4e27-90be-37fc61d782a8/transcript.jsonl` if you want exact earlier details).
- **With Claude Code (`claude`):** auto-memory loads `MEMORY.md` automatically, or resume any session with `claude --resume <uuid>` (latest M8 session: `4425eb51-fe29-412e-89fc-c0b362c08da4`).

> **Note:** No credentials, OAuth tokens, `.credentials.json`, or live SQLite `.db` files are stored here.
