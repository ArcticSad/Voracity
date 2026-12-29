# Status

User decisions: planet-conquest runs, hand-laid veins, classic RTS controls, npm three/vite/vitest/playwright approved,
no more questions, work until 6:00 AM (weekly limit resets then; 5-hour limit resets 2:30 AM).
Opus orchestrates, Sonnet subagents write code. Commands should stay short; run independent checks in parallel.

- [x] Contract (docs/CONTRACT.md)
- [ ] Wave 1 (7 workers): config+mapgen+run / sim core / units+combat / engine+terrain / models+views / ui+input / fx+audio
- [ ] Wave 2: src/sim/ai/ai.js (rival + balance bot), src/game.js + src/main.js integration
- 02:15: config, sim core, units/combat, fx+audio finished. Running (resume by SendMessage if they die):
  integrator ac717f2c0a2a4fdc7, terrain round 2 afc344e096e3bc979, models round 2 aa407e52dfd2e1ca9,
  rival AI a07235493f39d3d53, UI afc710d0fecae9ab9
- [ ] Browser playtest, balance harness, polish, single-file build
