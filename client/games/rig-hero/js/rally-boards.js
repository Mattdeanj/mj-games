// The boards beside a rally stage, each drawn in a 256 px square: the control boards every rally uses (a yellow one warns, a
// red one is the place itself), the organiser's arrows, and the distances painted after a jump.
export const BOARDS = ["control", "go", "warn", "flag", "stopAhead", "stop", "left", "right", "hairL", "hairR", "d20", "d30", "d40", "d50", "d60"];
export function fillLabel(x, kind) {
  const bg = { control: "#c81f1b", go: "#c81f1b", warn: "#f2c319", flag: "#c81f1b", stopAhead: "#f2c319", stop: "#c81f1b" }[kind] || (kind[0] === "d" ? "#f4f3ee" : "#ffd21f"), ink = bg === "#c81f1b" ? "#fff" : "#141414";
  x.fillStyle = bg; x.fillRect(0, 0, 256, 256); x.strokeStyle = ink; x.fillStyle = ink; x.lineWidth = 9; x.strokeRect(9, 9, 238, 238); x.lineCap = "round"; x.lineJoin = "round"; x.textAlign = "center"; x.textBaseline = "middle";
  const text = (t, px, y = 134) => { x.font = "800 " + px + "px system-ui, sans-serif"; x.fillText(t, 128, y); };
  if (kind === "control") { x.lineWidth = 13; x.beginPath(); x.arc(128, 128, 74, 0, 7); x.stroke(); x.beginPath(); x.moveTo(128, 80); x.lineTo(128, 128); x.lineTo(164, 150); x.stroke(); }
  else if (kind === "go") { x.lineWidth = 14; x.beginPath(); x.moveTo(82, 212); x.lineTo(82, 48); x.stroke(); x.beginPath(); x.moveTo(82, 50); x.lineTo(190, 62); x.lineTo(170, 96); x.lineTo(190, 132); x.lineTo(82, 126); x.closePath(); x.fill(); }
  else if (kind === "warn" || kind === "flag") { x.lineWidth = 12; x.beginPath(); x.moveTo(66, 214); x.lineTo(66, 46); x.stroke(); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? bg : ink; x.fillRect(72 + i * 26, 48 + j * 25, 26, 25); } x.lineWidth = 5; x.strokeRect(72, 48, 130, 100); }
  else if (kind === "stop" || kind === "stopAhead") text("STOP", 82);
  else if (kind[0] === "d") { x.fillStyle = "#c81f1b"; text(kind.slice(1), 128, 122); x.font = "700 34px system-ui, sans-serif"; x.fillText("m", 128, 214); }
  else {      // an arrow: up the road, then the way it goes
    const hair = kind.startsWith("hair"), sd = kind === "right" || kind === "hairR" ? 1 : -1; x.translate(128, 0); x.scale(sd, 1); x.lineWidth = 26; x.lineCap = "butt"; x.beginPath();
    if (hair) { x.moveTo(-52, 214); x.lineTo(-52, 108); x.arc(-2, 108, 50, Math.PI, 0); x.lineTo(48, 150); x.stroke(); x.beginPath(); x.moveTo(48, 208); x.lineTo(8, 146); x.lineTo(88, 146); }
    else { x.moveTo(-46, 214); x.lineTo(-46, 132); x.quadraticCurveTo(-46, 92, -6, 92); x.lineTo(30, 92); x.stroke(); x.beginPath(); x.moveTo(92, 92); x.lineTo(28, 50); x.lineTo(28, 134); }
    x.closePath(); x.fill();
  }
}
