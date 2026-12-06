/* Mud, Steel & Glory: gear cards. One dark machined frame: a group band (colour + label + when
   it can be played), the drawn icon, the name and the rules text; and the fanned hand.
   MSGHand.card(id, opts) -> element; MSGHand.hand(ids, opts) -> element */
(function (root) {
  "use strict";
  function card(id, opts) {
    opts = opts || {};
    var c = root.MSGData.gear[id];
    var b = document.createElement(opts.button ? "button" : "div");
    b.className = "gcard" + (opts.small ? " small" : "") + (opts.cls ? " " + opts.cls : "");
    var grp = (root.MSGGearArt && root.MSGGearArt.GROUPS[c.group]) || { label: "Gear", color: "#ffb22e" };
    var WHEN = { attempt: "During a roll", fail: "When you'd fail", any: "Any time" };
    b.style.setProperty("--grp", grp.color);
    b.innerHTML = "<span class='gcard-band'><i></i><b></b></span><span class='gcard-art'><img alt='' loading='lazy'></span><span class='gcard-title'></span><span class='gcard-text'></span>";
    b.querySelector(".gcard-band i").textContent = grp.label;
    b.querySelector(".gcard-band b").textContent = WHEN[c.when] || "";
    b.querySelector("img").src = c.art;
    b.querySelector(".gcard-title").textContent = c.name;
    b.querySelector(".gcard-text").textContent = c.text;
    if (opts.button) b.setAttribute("aria-label", c.name + ": " + c.text);
    if (opts.onclick) b.addEventListener("click", opts.onclick);
    return b;
  }
  function hand(ids, opts) {
    var wrap = document.createElement("div");
    wrap.className = "hand";
    var n = ids.length, spread = Math.min(10, 40 / Math.max(1, n));
    ids.forEach(function (id, i) {
      var off = i - (n - 1) / 2;
      var el = card(id, { button: true, small: true, cls: i >= n - (opts.fresh || 0) ? "fresh" : "", onclick: function () { opts.open(id); } });
      el.style.setProperty("--rot", (off * spread * 0.5) + "deg");
      el.style.setProperty("--lift", (Math.abs(off) * Math.abs(off) * 2) + "px");
      el.style.zIndex = String(i + 1);
      wrap.append(el);
    });
    return wrap;
  }
  root.MSGHand = { card: card, hand: hand };
})(typeof self !== "undefined" ? self : this);
