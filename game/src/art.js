// Cinderward art: the whole pass is painted in code — meadow, pinewood,
// river, ruined wall, and thirteen little souls with cloaks and weapons.
// Deterministic speckles keep a tile the same on every visit, so the
// ground feels placed rather than shuffled.

function hash(x, y, n = 0) {
  let h = (x * 374761393 + y * 668265263 + n * 1442695041) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function paintTile(ctx, glyph, px, py, size, gx, gy, time, { bare = false } = {}) {
  const u = size / 68; // design unit: tiles were drawn at 68px
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(u, u);
  const checker = (gx + gy) % 2 === 0;

  if (glyph === "~" || glyph === "B") {
    // River: deep slate water with slow light crawling over it.
    const grad = ctx.createLinearGradient(0, 0, 0, 68);
    grad.addColorStop(0, "#274b5e");
    grad.addColorStop(1, "#17303f");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 68, 68);
    ctx.strokeStyle = "rgba(168,216,234,.5)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = 12 + i * 22 + Math.sin(time / 900 + gx + i * 2) * 2;
      ctx.beginPath();
      ctx.moveTo(6 + hash(gx, gy, i) * 14, wy);
      ctx.quadraticCurveTo(34, wy - 5, 52 + hash(gy, gx, i) * 10, wy);
      ctx.stroke();
    }
    if (glyph === "B") {
      // Bridge planks, rope rails, iron nails.
      ctx.fillStyle = "#7a5a36";
      ctx.fillRect(2, 8, 64, 52);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? "#84643c" : "#75552f";
        ctx.fillRect(4 + i * 10.4, 10, 9, 48);
        ctx.fillStyle = "rgba(40,26,12,.55)";
        ctx.fillRect(4 + i * 10.4, 10, 1.6, 48);
        ctx.beginPath();
        ctx.arc(8 + i * 10.4, 16, 1.6, 0, 7);
        ctx.arc(8 + i * 10.4, 52, 1.6, 0, 7);
        ctx.fill();
      }
      ctx.strokeStyle = "#a8834f";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 9); ctx.lineTo(68, 9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 59); ctx.lineTo(68, 59); ctx.stroke();
    }
  } else if (glyph === "#") {
    ctx.fillStyle = checker ? "#4c4438" : "#453d31";
    ctx.fillRect(0, 0, 68, 68);
    // Broken masonry: staggered stones, one toppled in front.
    const stones = [[4, 26, 28, 16], [34, 26, 30, 16], [10, 10, 26, 15], [38, 10, 24, 15], [18, 44, 30, 14]];
    for (const [sx, sy, sw, sh] of stones) {
      ctx.fillStyle = "#6d6250";
      rr(ctx, sx, sy, sw, sh, 3); ctx.fill();
      ctx.fillStyle = "rgba(255,240,200,.16)";
      ctx.fillRect(sx + 2, sy + 2, sw - 4, 3);
      ctx.fillStyle = "rgba(0,0,0,.28)";
      ctx.fillRect(sx + 2, sy + sh - 4, sw - 4, 3);
    }
    ctx.strokeStyle = "rgba(20,16,10,.6)";
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(24, 12); ctx.lineTo(30, 26); ctx.lineTo(26, 40); ctx.stroke();
  } else {
    // Meadow base under forest, hill, shrine and plain alike. On the
    // title screen the same painting stands bare against the dusk.
    if (!bare) {
      ctx.fillStyle = checker ? "#5d7040" : "#55683b";
      ctx.fillRect(0, 0, 68, 68);
    }
    for (let i = 0; i < (bare ? 0 : 26); i++) {
      const sx = hash(gx, gy, i) * 64 + 2, sy = hash(gy, gx, i + 40) * 64 + 2;
      ctx.fillStyle = i % 5 === 0 ? "rgba(214,196,120,.5)" : "rgba(30,44,20,.45)";
      ctx.fillRect(sx, sy, 2.2, 3.4);
    }
    if (glyph === "F") {
      // Three pines, back pair first, snowless and dusk-dark.
      const pine = (cx, cy, s, tone) => {
        ctx.fillStyle = "#4a3520";
        ctx.fillRect(cx - 2 * s, cy + 12 * s, 4 * s, 9 * s);
        ctx.fillStyle = tone;
        for (let layer = 0; layer < 3; layer++) {
          const w = (22 - layer * 5) * s, top = cy - 22 * s + layer * 11 * s;
          ctx.beginPath();
          ctx.moveTo(cx - w / 2, top + 16 * s);
          ctx.lineTo(cx, top);
          ctx.lineTo(cx + w / 2, top + 16 * s);
          ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = "rgba(255,190,110,.22)";
        ctx.beginPath();
        ctx.moveTo(cx, cy - 22 * s);
        ctx.lineTo(cx + 5 * s, cy - 6 * s);
        ctx.lineTo(cx, cy - 6 * s);
        ctx.closePath(); ctx.fill();
      };
      pine(18, 30, 0.92, "#2c4a2e");
      pine(50, 26, 0.8, "#33552f");
      pine(34, 44, 1.08, "#24402a");
    } else if (glyph === "H") {
      // A grassy shoulder of the pass with a worn crest.
      ctx.fillStyle = "#6d7a44";
      ctx.beginPath();
      ctx.ellipse(34, 48, 32, 22, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#7d8a4e";
      ctx.beginPath();
      ctx.ellipse(34, 44, 24, 17, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = "rgba(232,214,150,.65)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(34, 44, 24, 17, 0, Math.PI * 1.12, Math.PI * 1.72);
      ctx.stroke();
      ctx.fillStyle = "#8b8d7a";
      ctx.beginPath(); ctx.ellipse(16, 54, 6, 4, 0.4, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(54, 56, 5, 3.4, -0.3, 0, 7); ctx.fill();
    } else if (glyph === "S") {
      // The lantern shrine: stone dais, two posts, one brave flame.
      ctx.fillStyle = "#7d7462";
      ctx.beginPath(); ctx.ellipse(34, 56, 26, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#8d8270";
      ctx.beginPath(); ctx.ellipse(34, 52, 21, 7.5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#5c4a30";
      ctx.fillRect(18, 18, 4.5, 34);
      ctx.fillRect(45.5, 18, 4.5, 34);
      ctx.fillRect(13, 12, 42, 6);
      ctx.beginPath();
      ctx.moveTo(10, 13); ctx.lineTo(34, 3); ctx.lineTo(58, 13); ctx.closePath();
      ctx.fillStyle = "#6e3b2a"; ctx.fill();
      const flicker = 1 + Math.sin(time / 130) * 0.08 + Math.sin(time / 47) * 0.04;
      const glow = ctx.createRadialGradient(34, 34, 2, 34, 34, 30 * flicker);
      glow.addColorStop(0, "rgba(255,214,130,.85)");
      glow.addColorStop(0.35, "rgba(255,166,66,.38)");
      glow.addColorStop(1, "rgba(255,140,40,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(34, 34, 30 * flicker, 0, 7); ctx.fill();
      ctx.fillStyle = "#3a2c1c";
      rr(ctx, 27, 25, 14, 19, 3); ctx.fill();
      ctx.fillStyle = "#ffd98a";
      rr(ctx, 30, 28, 8, 13, 2); ctx.fill();
      ctx.fillStyle = "#fff3cf";
      ctx.beginPath(); ctx.ellipse(34, 35, 2.6, 4.6 * flicker, 0, 0, 7); ctx.fill();
    }
  }
  if (!bare) {
    ctx.strokeStyle = "rgba(18,14,8,.34)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, 67, 67);
  }
  ctx.restore();
}

// One little soul. Drawn facing the viewer with a class weapon, a team
// ring underfoot, and enough trim that a judge can tell Bram from Wren
// at screenshot size. `pose` leans the figure into a strike.
export function paintUnit(ctx, unit, cx, cy, size, { time = 0, pose = 0, dimmed = false, portrait = false } = {}) {
  const s = size / 68 * (unit.big ? 1.18 : 1);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  if (dimmed) ctx.globalAlpha = 0.55;
  const bob = portrait ? 0 : Math.sin(time / 620 + unit.x * 1.7 + unit.y) * 1.1;
  const lean = pose * 7;
  ctx.translate(lean, bob);

  if (!portrait) {
    ctx.fillStyle = "rgba(10,8,5,.38)";
    ctx.beginPath(); ctx.ellipse(-lean, 24, 17, 5.5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = unit.side === "warden" ? "rgba(94,234,212,.9)" : "rgba(255,110,64,.92)";
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(-lean, 24, 18, 6, 0, 0, 7); ctx.stroke();
  }

  // Cloak: a bell of cloth, darker at the hem, trim at the collar.
  const cloakGrad = ctx.createLinearGradient(0, -14, 0, 24);
  cloakGrad.addColorStop(0, unit.cloak);
  cloakGrad.addColorStop(1, shade(unit.cloak, -42));
  ctx.fillStyle = cloakGrad;
  ctx.beginPath();
  ctx.moveTo(-13, 23);
  ctx.quadraticCurveTo(-15, -2, -7, -13);
  ctx.lineTo(7, -13);
  ctx.quadraticCurveTo(15, -2, 13, 23);
  ctx.quadraticCurveTo(0, 27, -13, 23);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = unit.trim;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-7, -12); ctx.lineTo(0, -5); ctx.lineTo(7, -12);
  ctx.stroke();
  // Belt and clasp.
  ctx.fillStyle = "rgba(24,16,8,.75)";
  ctx.fillRect(-10, 7, 20, 3.4);
  ctx.fillStyle = unit.trim;
  ctx.beginPath(); ctx.arc(0, 8.7, 2.4, 0, 7); ctx.fill();

  // Head, hair or hood, and two determined eyes.
  const skin = unit.skin ?? (unit.side === "ash" ? "#8d7c6a" : "#e0ac82");
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -20, 8.2, 0, 7); ctx.fill();
  if (unit.kind === "knight") {
    ctx.fillStyle = "#9aa4ae";
    ctx.beginPath(); ctx.arc(0, -21, 8.8, Math.PI, 0); ctx.fill();
    ctx.fillRect(-8.8, -21, 17.6, 3);
    ctx.fillStyle = "#31556e";
    ctx.beginPath();
    ctx.moveTo(-1.5, -30); ctx.quadraticCurveTo(8, -34, 11, -26); ctx.quadraticCurveTo(4, -27, 1.5, -25);
    ctx.closePath(); ctx.fill();
  } else if (unit.kind === "ashlord") {
    ctx.fillStyle = "#1d1713";
    ctx.beginPath(); ctx.arc(0, -21, 9, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = "#ff5a2a";
    ctx.lineWidth = 2.4;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 6, -27);
      ctx.quadraticCurveTo(dir * 14, -34, dir * 12, -24);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffb35c";
    ctx.beginPath(); ctx.arc(0, -29, 2.6, 0, 7); ctx.fill();
  } else if (unit.kind === "wraith") {
    ctx.fillStyle = "rgba(207,216,255,.85)";
    ctx.beginPath();
    ctx.moveTo(-9, -16);
    ctx.quadraticCurveTo(-10, -30, 0, -30);
    ctx.quadraticCurveTo(10, -30, 9, -16);
    ctx.quadraticCurveTo(4, -20, 0, -17);
    ctx.quadraticCurveTo(-4, -20, -9, -16);
    ctx.closePath(); ctx.fill();
  } else if (unit.side === "ash") {
    ctx.fillStyle = shade(unit.cloak, -25);
    ctx.beginPath(); ctx.arc(0, -22, 8.6, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "#ff8a4a";
    ctx.beginPath(); ctx.arc(-3.4, -28.5, 1.5, 0, 7); ctx.arc(3.8, -27.5, 1.2, 0, 7); ctx.fill();
  } else {
    const hair = { scout: "#5a3a22", archer: "#2e2118", mage: "#c9c2b4", cleric: "#8a5a2e" }[unit.kind] ?? "#4a3520";
    ctx.fillStyle = hair;
    ctx.beginPath(); ctx.arc(0, -22, 8.6, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    if (unit.kind === "mage") { // a tall, slightly singed hat
      ctx.beginPath();
      ctx.moveTo(-9, -25); ctx.lineTo(2, -44); ctx.lineTo(9, -25); ctx.closePath(); ctx.fillStyle = "#5c2a1e"; ctx.fill();
      ctx.fillStyle = "#ffb35c"; ctx.fillRect(-9, -27, 18, 3);
    }
    if (unit.kind === "cleric") { // lantern circlet
      ctx.strokeStyle = "#ffe9a8"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, -23, 8.4, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    }
  }
  // Eyes: ember-bright for the host, dark and steady for wardens.
  ctx.fillStyle = unit.side === "ash" ? "#ffb35c" : "#241a12";
  ctx.beginPath();
  ctx.arc(-3, -19.5, 1.25, 0, 7);
  ctx.arc(3, -19.5, 1.25, 0, 7);
  ctx.fill();

  paintWeapon(ctx, unit, pose);
  ctx.restore();
}

function paintWeapon(ctx, unit, pose) {
  ctx.save();
  ctx.translate(11, 2);
  ctx.rotate(pose * 0.7);
  const steel = "#c7ced6", darkSteel = "#7d8791", wood = "#6e4f2c";
  switch (unit.kind) {
    case "knight":
    case "husk":
    case "wraith": {
      ctx.strokeStyle = steel; ctx.lineWidth = 3.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(7, -18); ctx.stroke();
      ctx.strokeStyle = darkSteel; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-4, 2); ctx.lineTo(5, 7); ctx.stroke();
      if (unit.kind === "knight") { // the oath-shield on the other arm
        ctx.fillStyle = "#31556e";
        ctx.beginPath();
        ctx.moveTo(-24, -6); ctx.lineTo(-13, -6); ctx.lineTo(-13, 6);
        ctx.quadraticCurveTo(-18.5, 13, -24, 6);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#d9b45c"; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.fillStyle = "#ffd98a";
        ctx.beginPath(); ctx.arc(-18.5, 1, 2.6, 0, 7); ctx.fill();
      }
      break;
    }
    case "scout": {
      ctx.strokeStyle = steel; ctx.lineWidth = 2.8; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(6, -9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-20, 8); ctx.lineTo(-26, -4); ctx.stroke();
      break;
    }
    case "archer": {
      ctx.strokeStyle = wood; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(2, -4, 15, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = "rgba(240,230,210,.85)"; ctx.lineWidth = 1.2;
      const top = [2 + 15 * Math.cos(-1.25), -4 + 15 * Math.sin(-1.25)];
      const bot = [2 + 15 * Math.cos(1.25), -4 + 15 * Math.sin(1.25)];
      ctx.beginPath(); ctx.moveTo(...top); ctx.lineTo(-4, -4); ctx.lineTo(...bot); ctx.stroke();
      ctx.strokeStyle = steel; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(15, -4); ctx.stroke();
      break;
    }
    case "mage":
    case "cleric":
    case "ashlord": {
      ctx.strokeStyle = wood; ctx.lineWidth = 3.2; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(3, -20); ctx.stroke();
      const orb = unit.kind === "cleric" ? "#ffe9a8" : unit.kind === "ashlord" ? "#ff5a2a" : "#ffb35c";
      const glow = ctx.createRadialGradient(3, -24, 1, 3, -24, 11);
      glow.addColorStop(0, orb);
      glow.addColorStop(1, "rgba(255,150,50,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(3, -24, 11, 0, 7); ctx.fill();
      ctx.fillStyle = orb;
      ctx.beginPath(); ctx.arc(3, -24, 3.6, 0, 7); ctx.fill();
      break;
    }
    case "spitter": {
      ctx.fillStyle = "#a8e063";
      ctx.beginPath(); ctx.ellipse(4, -2, 6, 8, 0.3, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(220,255,170,.8)";
      ctx.beginPath(); ctx.arc(2, -6, 2, 0, 7); ctx.fill();
      break;
    }
    case "brute": {
      ctx.strokeStyle = wood; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(6, -12); ctx.stroke();
      ctx.fillStyle = "#5c554c";
      rr(ctx, -2, -24, 17, 13, 3); ctx.fill();
      ctx.fillStyle = "#ff9a3c";
      ctx.beginPath(); ctx.arc(6, -18, 2.4, 0, 7); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

// Lighten or darken a #rrggbb colour by a flat amount.
export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amount), g = clamp(((n >> 8) & 255) + amount), b = clamp((n & 255) + amount);
  return `rgb(${r},${g},${b})`;
}
