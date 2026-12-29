# Status

User decisions: planet-conquest runs, hand-laid veins, classic RTS controls, npm three/vite/vitest/playwright approved,
no more questions, work until 6:00 AM (weekly limit resets then; 5-hour limit resets 2:30 AM).
Opus orchestrates, Sonnet subagents write code. Commands should stay short; run independent checks in parallel.

- [x] Contract (docs/CONTRACT.md)
- [ ] Wave 1 (7 workers): config+mapgen+run / sim core / units+combat / engine+terrain / models+views / ui+input / fx+audio
- [ ] Wave 2: src/sim/ai/ai.js (rival + balance bot), src/game.js + src/main.js integration
- 02:30: wave 1 + integration done and committed; game playable. Running:
  playtest+UX abb21e018db12dd8b, visual polish abe66795cd33cd94d, rival AI a07235493f39d3d53
  next: balance with duel.mjs, content depth (boss, elites, hazards), final build
- [ ] Browser playtest, balance harness, polish, single-file build
