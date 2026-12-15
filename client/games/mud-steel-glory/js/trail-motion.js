/* Short, presentation-only trail runs. All distances are taken from the live
   SVG so different wheelbases, responsive layouts and zoom use the same math. */
(function (root) {
  "use strict";
  var ns = "http://www.w3.org/2000/svg";
  var still = root.matchMedia("(prefers-reduced-motion: reduce)");
  var colors = {
    M: ["#492614", "#874322", "#cc8a55"],
    S: ["#e4a658", "#f1d294", "#ffebba"],
    W: ["#b5eff4", "#63bacb", "#fffaf0"],
    N: ["#ffffff", "#d6efff", "#f3f8ff"],
    R: ["#594435", "#b68c68", "#dfbc91"]
  };

  function group(parent, cls) {
    var g = document.createElementNS(ns, "g");
    g.setAttribute("class", cls);
    parent.append(g);
    return g;
  }

  // Keep hub covers with their wheels. The spare and the fenders move with the body.
  function suspension(rig) {
    var tires = rig.querySelectorAll(".trail-tire"), frame = tires[0].parentNode;
    var body = group(frame, "trail-body"), wheels = [], target = body;
    Array.from(frame.children).forEach(function (part) {
      if (part === body || part.matches(".ground-shadow")) return;
      if (part.matches(".trail-tire")) {
        target = group(frame, "trail-wheel");
        var hub = part.transform.baseVal.getItem(0).matrix;
        wheels.push({ node: target, x: hub.e, y: hub.f, r: 150 - hub.f });
      }
      target.append(part);
    });
    return { body: body, wheels: wheels, frame: frame };
  }

  function animate(box, rig, stages, motion) {
    if (root.MSG_REDUCED || still.matches) return;
    var failed = motion.failed, start = motion.start;
    var duration = failed ? 1580 : 1140;
    var canvas, ctx, car, width, height, unit, origin, distance, baseY;
    function terrain(x) {
      return stages[Math.max(0, Math.min(stages.length - 1, Math.floor(x * stages.length / width)))].terrain;
    }
    function setup() {
      car = suspension(rig);
      width = box.clientWidth;
      height = box.clientHeight;
      var matrix = car.frame.getScreenCTM(), rect = box.getBoundingClientRect();
      unit = matrix.a;
      baseY = matrix.f + 150 * unit - rect.top;
      origin = matrix.e + 160 * unit - rect.left;
      distance = failed ? 0 : motion.steps * width / stages.length;
      canvas = document.createElement("canvas");
      canvas.className = "trail-spray";
      var scale = Math.min(3, root.devicePixelRatio || 1);
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      box.append(canvas);
      ctx = canvas.getContext("2d");
      if (ctx) ctx.scale(scale, scale);
    }
    // Smooth pull-away and braking. A bogged rig lunges twice and slips back.
    function travel(t) {
      if (failed) return Math.sin(t * Math.PI * 4) * Math.sin(t * Math.PI) * 14 * unit;
      return distance * (t * t * (3 - 2 * t) - 1);
    }
    function contact(wheel, dx) { return origin + dx + (wheel.x - 160) * unit; }
    function rise(wheel, dx, t) {
      var x = contact(wheel, dx), phase = x / unit;
      var wave = Math.sin(phase / 14) + .45 * Math.cos(phase / 7);
      var bump = terrain(x) === "R" ? 11 * Math.pow(.5 + .5 * Math.sin(phase / 25), 3) + wave * 2 : wave * 1.7;
      return -bump * Math.sin(t * Math.PI);
    }
    // Reconstruct each particle from its contact time, independent of frame rate.
    // No game RNG, particle arrays or timers survive the run.
    function spray(t) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      var size = Math.max(.55, Math.min(height / 60, unit * 4));
      for (var i = Math.max(0, Math.floor((t - .28) * 95)); i < t * 95; i++) {
        var born = i / 95, age = (t - born) / .28;
        if (born > .94 || age > 1) continue;
        var wheel = car.wheels[i % 4 === 0 ? 1 : 0];
        var x = contact(wheel, travel(born)), type = terrain(x);
        if (!colors[type] || (type === "R" && i % 3)) continue;
        var a = (i * 37 % 83) / 83, b = (i * 17 % 53) / 53;
        var dust = type === "S" || type === "N", water = type === "W";
        var speed = Math.sin(born * Math.PI) * (failed ? 1.2 : 1);
        var lift = water ? 28 : type === "M" ? 20 : type === "R" ? 9 : 15;
        var drift = (water && wheel === car.wheels[1] ? 1 : -1) * (9 + 34 * b);
        var px = x + size * (drift * age * speed + (a - .5) * 6);
        var py = baseY - size * (lift * (.35 + a) * speed * age * (dust ? 1.7 : 3.9) - (dust ? 5 : lift * 3.6) * age * age);
        if (py > baseY + 2) continue;
        var radius = (.7 + 1.65 * b) * size * (dust ? 1 + 3.2 * age : 1);
        ctx.globalAlpha = (1 - age) * (dust ? .52 : .98);
        ctx.fillStyle = colors[type][i % 3];
        ctx.beginPath();
        ctx.ellipse(px, py, radius, radius * (water ? 1.7 : .8), -age, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    function finish() {
      rig.style.transform = "";
      if (!car) return;
      car.body.removeAttribute("transform");
      car.wheels.forEach(function (wheel) { wheel.node.removeAttribute("transform"); });
      canvas.remove();
    }
    function frame(now) {
      if (!box.isConnected) return;
      var t = Math.max(0, (now - start) / duration);
      if (t >= 1 || still.matches || root.MSG_REDUCED || !box.clientWidth || !box.clientHeight ||
          (car && (width !== box.clientWidth || height !== box.clientHeight))) return finish();
      if (!car) setup();
      if (!unit) return finish();
      var dx = travel(t), effort = Math.sin(t * Math.PI);
      rig.style.transform = "translateX(" + dx + "px)";
      var rear = car.wheels[0], front = car.wheels[1];
      var back = rise(rear, dx, t), nose = rise(front, dx, t);
      var pitch = Math.atan2(nose - back, front.x - rear.x) * 44;
      var bounce = (back + nose) * .36 + effort * Math.sin(t * Math.PI * (failed ? 23 : 9)) * (failed ? 4 : 1.8);
      car.body.setAttribute("transform", "translate(0 " + bounce + ") rotate(" +
        (pitch - effort * (failed ? 3.5 : 1.5) * Math.sin(4 * Math.PI * t)) + " 160 124)");
      car.wheels.forEach(function (w) {
        var angle = failed ? 1440 * (t - Math.sin(4 * Math.PI * t) / (4 * Math.PI)) :
          dx / (unit * w.r) * 180 / Math.PI;
        w.node.setAttribute("transform", "translate(0 " + (w === rear ? back : nose) + ") rotate(" + angle + " " + w.x + " " + w.y + ")");
      });
      spray(t);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  root.MSGTrailMotion = animate;
})(window);
