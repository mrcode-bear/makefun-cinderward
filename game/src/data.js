// Cinderward data: the map, the terrain, and every soul on the field.
// Pure data only — the engine reads it, the art paints it, nothing here
// touches the DOM, so a headless test can import the same tables.

export const COLS = 12;
export const ROWS = 9;

// The shrine pass. A river cuts the field north to south; three planks of
// bridge are the only dry crossing, and the lantern shrine stands on the
// west bank where the wardens make their stand.
//   .  meadow        F  pinewood       H  hill
//   ~  river         B  bridge         #  ruined wall
//   S  lantern shrine (heals the warden who ends a round on it)
export const MAP = [
  ".F...##..F..",
  "...H..~....F",
  "F...F.~.H...",
  "..H...B..F..",
  "...F.SB...H.",
  ".H....B.F...",
  "..F.H.~...F.",
  "F.....~.H...",
  "...F.##..F..",
];

export const TERRAIN = {
  ".": { name: "Meadow",      cost: 1,        def: 0, evade: 0,  blurb: "Open ground. No cover, no hindrance." },
  F:   { name: "Pinewood",    cost: 2,        def: 2, evade: 15, blurb: "+2 DEF, +15 evasion. Costs 2 to enter." },
  H:   { name: "Hill",        cost: 2,        def: 1, evade: 10, blurb: "+1 DEF, +10 evasion; +1 ATK and +10 hit from above. Costs 2." },
  "~": { name: "River",       cost: Infinity, def: 0, evade: 0,  blurb: "Too deep and too cold. Nobody crosses here." },
  B:   { name: "Bridge",      cost: 1,        def: 0, evade: 0,  blurb: "Old planks over black water. The ash-host must come this way." },
  "#": { name: "Ruined wall", cost: Infinity, def: 0, evade: 0,  blurb: "Fallen shrine masonry. Impassable." },
  S:   { name: "Lantern shrine", cost: 1,     def: 1, evade: 5,  blurb: "+1 DEF. A warden ending the round here mends 5 HP." },
};

// Five wardens. Each carries one ability on a cooldown, so a turn is a
// choice between the plain strike and the saved-up trick.
export const WARDENS = [
  {
    id: "bram", name: "Bram", title: "Oathbound Knight", kind: "knight",
    hp: 36, atk: 11, def: 5, mov: 4, range: [1, 1], crit: 10, x: 2, y: 4,
    cloak: "#31556e", trim: "#d9b45c", skin: "#e0ac82",
    ability: { id: "cleave", name: "Cleave", cd: 3, blurb: "Strike every adjacent enemy at once." },
    line: "The bridge holds while I stand on it.",
  },
  {
    id: "wren", name: "Wren", title: "Thorn Scout", kind: "scout",
    hp: 25, atk: 9, def: 3, mov: 6, range: [1, 1], crit: 25, x: 2, y: 2,
    cloak: "#3d6142", trim: "#b7d977", skin: "#c98a5e",
    ability: { id: "swiftstep", name: "Swiftstep", cd: 2, blurb: "Move again, ignoring terrain costs." },
    line: "Catch me first, ash-breath.",
  },
  {
    id: "sella", name: "Sella", title: "Longbow of the Pass", kind: "archer",
    hp: 23, atk: 10, def: 2, mov: 4, range: [2, 3], crit: 15, x: 1, y: 6,
    cloak: "#6e3f5c", trim: "#e8c9d8", skin: "#e8bc96",
    ability: { id: "volley", name: "Skyfall Volley", cd: 3, blurb: "One shot at range 2–4 with +3 ATK." },
    line: "Count the arrows. Then count yourselves.",
  },
  {
    id: "orin", name: "Orin", title: "Ember Adept", kind: "mage",
    hp: 21, atk: 12, def: 1, mov: 4, range: [1, 2], crit: 10, x: 1, y: 2,
    cloak: "#7a3324", trim: "#ffb35c", skin: "#a9714b",
    ability: { id: "nova", name: "Ember Nova", cd: 4, blurb: "Blast a 3×3 patch at range 1–2; friend and foe alike." },
    line: "Ash remembers being fire. So do I.",
  },
  {
    id: "mira", name: "Mira", title: "Lantern Cleric", kind: "cleric",
    hp: 24, atk: 7, def: 2, mov: 4, range: [1, 2], crit: 5, x: 0, y: 4,
    cloak: "#8a7a3a", trim: "#ffe9a8", skin: "#e8bc96",
    ability: { id: "mend", name: "Mend", cd: 2, blurb: "Restore 14 HP to a warden at range 0–2." },
    line: "Hold the light. I will hold you.",
  },
];

// The ash-host: eight of them, and the thing that leads them.
export const ASH_HOST = [
  { id: "husk1", name: "Cinder Husk", kind: "husk",    hp: 20, atk: 8,  def: 2, mov: 4, range: [1, 1], crit: 5,  x: 9,  y: 3, cloak: "#4a4038", trim: "#ff7a3c" },
  { id: "husk2", name: "Cinder Husk", kind: "husk",    hp: 20, atk: 8,  def: 2, mov: 4, range: [1, 1], crit: 5,  x: 9,  y: 5, cloak: "#4a4038", trim: "#ff7a3c" },
  { id: "husk3", name: "Cinder Husk", kind: "husk",    hp: 20, atk: 8,  def: 2, mov: 4, range: [1, 1], crit: 5,  x: 8,  y: 7, cloak: "#4a4038", trim: "#ff7a3c" },
  { id: "spit1", name: "Gloam Spitter", kind: "spitter", hp: 16, atk: 8, def: 1, mov: 4, range: [2, 3], crit: 5,  x: 10, y: 2, cloak: "#3c4a3a", trim: "#a8e063" },
  { id: "spit2", name: "Gloam Spitter", kind: "spitter", hp: 16, atk: 8, def: 1, mov: 4, range: [2, 3], crit: 5,  x: 10, y: 6, cloak: "#3c4a3a", trim: "#a8e063" },
  { id: "wraith", name: "Pale Wraith", kind: "wraith",  hp: 18, atk: 10, def: 2, mov: 6, range: [1, 1], crit: 15, x: 8,  y: 4, cloak: "#5a5f72", trim: "#cfd8ff", ghost: true },
  { id: "brute", name: "Slag Brute", kind: "brute",    hp: 38, atk: 12, def: 4, mov: 3, range: [1, 1], crit: 5,  x: 10, y: 4, cloak: "#57402c", trim: "#ff9a3c", big: true },
  { id: "ashlord", name: "The Ashlord", kind: "ashlord", hp: 46, atk: 13, def: 4, mov: 4, range: [1, 2], crit: 10, x: 11, y: 4, cloak: "#2c2320", trim: "#ff5a2a", big: true, boss: true },
];

export const DIFFICULTIES = {
  story:    { name: "Story",    enemyHp: 0.85, enemyAtk: -2, blurb: "A gentler ash-host. Learn the ground." },
  standard: { name: "Standard", enemyHp: 1.0,  enemyAtk: 0,  blurb: "The stand as the wardens remember it." },
  hard:     { name: "Hard",     enemyHp: 1.15, enemyAtk: 2,  blurb: "The host comes hungry. Bring your best ground." },
};

export const OBJECTIVE = "Defeat the whole ash-host. If every warden falls, the lantern goes out.";
