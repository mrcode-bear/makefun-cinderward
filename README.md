# makefun-cinderward

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mrcode-bear/makefun-cinderward/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mrcode-bear/makefun-cinderward/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Cinderward** — an original turn-based tactics game in the browser. Five
wardens hold a lantern shrine and the only bridge over a black river against
eight things made of ash: Bram the oathbound knight, Wren the thorn scout,
Sella the longbow, Orin the ember adept and Mira the lantern cleric, against
cinder husks, gloam spitters, a pale wraith that drifts over rough ground, a
slag brute, and the Ashlord who cleaves any crowd foolish enough to surround
him.

Every warden walks the blue road the ground allows — pinewood and hills cost
more and protect more — then strikes in red reach, spends an ability on
cooldown (cleave, swiftstep, skyfall volley, ember nova, mend), or waits.
Hovering a foe shows the honest forecast: damage after armour and ground,
hit and crit chances, and the counter-blow coming back. The turn-order
ribbon across the top dims as each soul spends its round; the enemy AI picks
its best bargain, finishes the wounded, silences the cleric when it can, and
pushes over the bridge. Win by scattering the whole ash-host and earn a rank
from D to S; lose every warden and the lantern goes out. Three difficulties,
synthesized sound with a wind-and-ember bed, full keyboard play
(arrows/WASD, Enter, Tab, Space, 1/2/3, Esc, R, M, H), and no network
request of any kind — the whole pass is painted in code.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The rules engine (`game/src/engine.js`) is DOM-free, so whole battles can be
driven headlessly; `game/src/data.js` holds the map and every soul on it,
`game/src/art.js` paints the pass, and `game/src/main.js` is input,
animation and interface.

---

<sub>Entered on [make.fun](https://make.fun/?ref=72g0pjvz&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
