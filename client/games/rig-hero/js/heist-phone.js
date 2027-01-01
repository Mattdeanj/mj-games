// Detective Quill's call in the corner of the driving screen (the rules of it: js/heist-quill.js): her face, what she says, and at most one key. It goes
// away by itself. Her face is drawn here: silver hair, a turned-up collar, one eyebrow higher than the other.
import { QUILL } from "./heist-jobs.js";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const FACE = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="#243447"/><path d="M6 64c1-13 9-18 26-18s25 5 26 18z" fill="#8a6b45"/><path d="M17 48l15 13 15-13-4-9H21z" fill="#a58456"/><path d="M25 42h14v9l-7 7-7-7z" fill="#c98f6b"/><path d="M19 27c0-12 5-17 13-17s13 5 13 17c0 11-6 20-13 20s-13-9-13-20z" fill="#dda47e"/><path d="M15 34c-3-17 4-28 18-28 12 0 19 9 16 28-2-3-3-7-4-13-8 0-15-2-20-6-2 7-6 12-10 19z" fill="#cdd3da"/><path d="M21 24.5l8 1M35 23.5l8-3" stroke="#5d646d" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="25.6" cy="29.4" rx="2.1" ry="1.7" fill="#1c2530"/><ellipse cx="38.6" cy="29" rx="2.1" ry="1.7" fill="#1c2530"/><path d="M32 30l-1.6 5.6h3" stroke="#b37a58" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M27 40.5c3 1.6 7 1 10-1.3" stroke="#8d3b34" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M14 64l7-19 6 9zM50 64l-7-19-6 9z" fill="#6f5535"/></svg>`;
export const quillFace = () => { const e = el("span", "qface"); e.innerHTML = FACE; return e; };

export class Phone {
  // quill: js/heist-quill.js; into: where on the screen it goes
  constructor(quill, into) {
    this.q = quill; const b = this.box = el("div", "panel qcall"), t = el("div", "q-txt"); b.setAttribute("role", "status"); this.text = el("span"); this.state = el("i"); t.append(el("b", null, QUILL), this.text); this.keys = el("div", "q-keys"); this.ask = el("button", "key key-small key-amber", "Keep her talking"); this.ask.type = "button"; this.ask.title = "She may say too much. She hears where you are meanwhile. (8)"; this.ask.onclick = () => quill.talk(); this.no = el("button", "key key-small", "Hang up"); this.no.type = "button"; this.no.onclick = () => quill.hang(); this.keys.append(this.ask, this.no); this.bar = el("div", "q-bar"); this.bar.append(el("i")); b.append(quillFace(), t, this.keys, this.bar); into.append(b); this.show();
  }
  show() { const C = this.q.call; if (!C) return this.dispose(); this.text.textContent = C.text; this.ask.hidden = C.on || !C.ask || !!this.q.slip; this.no.hidden = !C.on; this.keys.hidden = this.ask.hidden && this.no.hidden; this.box.classList.toggle("on", C.on); }
  tick() { const C = this.q.call; if (C && C.on) this.bar.firstChild.style.width = Math.min(100, C.talk / 6 * 100).toFixed(0) + "%"; }
  dispose() { this.box.remove(); this.gone = true; }
}
