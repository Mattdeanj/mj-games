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
    var winch = motion.winch && !failed;
    var duration = failed ? 1580 : winch ? 1540 : 1140;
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
      if (winch) t = Math.max(0, (t - .18) / .82);
      return distance * (t * t * (3 - 2 * t) - 1);
    }
    function contact(wheel, dx) { return origin + dx + (wheel.x - 160) * unit; }
    function rise(wheel, dx, t) {
      var x = contact(wheel, dx), phase = x / unit, type = terrain(x);
      var wave = Math.sin(phase / 14) + .45 * Math.cos(phase / 7);
      var effort = Math.sin(t * Math.PI);
      // Both axles sample the same ledges at different times. Soft ground
      // compresses under load, especially when a tire is spinning in place.
      if (type === "R") return -(21 * Math.pow(.5 + .5 * Math.sin(phase / 27), 3) + wave * 2) * effort;
      var sink = type === "M" ? (failed ? 17 : 10) : type === "N" ? 6 : type === "S" ? 4 : 1;
      return (sink + wave * (type === "W" ? .6 : 2.4)) * effort;
    }
    // Leave two offset, broken tread impressions. Rebuild from world coordinates
    // so the marks stay put if a dice selection interrupts the animation.
    function tracks(dx, t) {
      var rear = car.wheels[0], x0 = contact(rear, -distance), x1 = contact(rear, dx);
      var step = Math.max(3, unit * 15);
      ctx.save();
      ctx.globalAlpha = Math.min(.8, (1 - t) * 5);
      ctx.lineWidth = Math.max(.9, unit * 5);
      for (var x = x0; x < x1; x += step) {
        var type = terrain(x);
        if (type !== "M" && type !== "N" && type !== "S") continue;
        ctx.strokeStyle = type === "N" ? "#6586a0" : type === "M" ? "#391e12" : "#ad6f31";
        ctx.beginPath();
        for (var i = 0; i < 2; i++) {
          var y = baseY - i * unit * 15;
          ctx.moveTo(x, y - step * .35);
          ctx.lineTo(x + step * .38, y);
          ctx.lineTo(x, y + step * .35);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    function wake(wheel, dx, t) {
      var x = contact(wheel, dx), y = baseY + rise(wheel, dx, t) * unit;
      var type = terrain(x), r = unit * wheel.r;
      if (type !== "W" && type !== "M" && type !== "N") return;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(r, r);
      ctx.globalAlpha = Math.min(1, Math.sin(t * Math.PI) * 3);
      ctx.lineWidth = .16;
      if (type === "W") {
        for (var k = 0; k < 3; k++) {
          var age = (t * 2 + k / 3) % 1;
          ctx.globalAlpha = (1-age) * Math.sin(t*Math.PI);
          ctx.strokeStyle = "#e5ffff";
          ctx.beginPath();
          ctx.ellipse(-age * 2, .1, 1 + age * 3, .2 + age * .42, 0, 0, 2 * Math.PI);
          ctx.stroke();
        }
        ctx.globalAlpha = Math.sin(t*Math.PI);
      }
      // A curling lip ahead of the tire, with the lower sidewall submerged.
      ctx.fillStyle = type === "W" ? "#3e919e" : type === "M" ? "#64351e" : "#d2e5f2";
      ctx.strokeStyle = type === "M" ? "#bd8151" : "#fffffb";
      ctx.beginPath();
      ctx.moveTo(-1.6, .08);
      ctx.bezierCurveTo(-.9,-.4,-.4,.08,.39,-.32);
      ctx.quadraticCurveTo(.93,-.56,1.4,-1.25);
      ctx.quadraticCurveTo(1.13,-.37,2,.06);
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
    function cable(dx, nose, t) {
      var front = car.wheels[1], x = contact(front,dx) + front.r * unit * 1.35;
      var y = baseY + (nose - front.r * 1.35) * unit;
      var anchor = Math.min(width-5, contact(front,0) + unit * 125);
      var slack = Math.max(0, 1 - t * 5) * unit * 50;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 18, (1-t)*9);
      ctx.lineCap = "round";
      var endY = baseY - unit * 24;
      ctx.strokeStyle = "#352919";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(anchor-2,baseY);
      ctx.lineTo(anchor+2,endY-5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.quadraticCurveTo((x+anchor)/2,(y+endY)/2+slack,anchor,endY);
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = "#ffe5a2";
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = "#ed7626";
      ctx.beginPath();
      ctx.arc(anchor,endY,3,0,2*Math.PI);
      ctx.fill();
      ctx.restore();
    }
    // Reconstruct each particle from its contact time, independent of frame rate.
    // No game RNG, particle arrays or timers survive the run.
    function spray(t, dx, nose) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      tracks(dx,t);
      car.wheels.forEach(function (wheel) { wake(wheel,dx,t); });
      if (winch) cable(dx,nose,t);
      var size = Math.max(.55, Math.min(height / 60, unit * 4));
      var count = 176;
      for (var i = Math.max(0, Math.floor((t - .28) * count)); i < t * count; i++) {
        var born = i / count, age = (t - born) / .28;
        if (born > .94 || age > 1) continue;
        var wheel = car.wheels[i % 4 === 0 ? 1 : 0];
        var x = contact(wheel, travel(born)), type = terrain(x);
        if (!colors[type] || (type === "R" && i % 3)) continue;
        var a = (i * 37 % 83) / 83, b = (i * 17 % 53) / 53;
        var dust = type === "S" || type === "N", water = type === "W";
        var speed = Math.sin(born * Math.PI) * (failed ? 1.2 : winch ? .55 : 1);
        var lift = water ? 23 : type === "M" ? 22 : type === "R" ? 8 : 17;
        // The bow throws water forward with the rig's momentum. Rear
        // wheels eject loose material backwards from the tread.
        var bow = water && wheel === car.wheels[1];
        var drift = (bow ? 1 : -1) * (15 + 44 * b);
        if (bow) x += travel(t) - travel(born) + unit * wheel.r;
        var px = x + size * (drift * age * speed + (a - .5) * 6);
        var py = baseY + rise(wheel, travel(born), born) * unit - size * (lift * (.35 + a) * speed * age * (dust ? 1.7 : 3.9) - (dust ? 5 : lift * 3.6) * age * age);
        if (py > baseY + 2) continue;
        var radius = (.75 + 1.6 * b) * size * (dust ? 1.4 + 4 * age : 1);
        ctx.globalAlpha = (1 - age) * (dust ? .68 : .98);
        ctx.fillStyle = colors[type][i % 3];
        ctx.beginPath();
        if (type === "M" || type === "R") {
          ctx.moveTo(px-radius,py);
          ctx.lineTo(px-radius*.5,py-radius*1.4);
          ctx.lineTo(px+radius,py-radius*.6);
          ctx.lineTo(px+radius*.6,py+radius);
        } else ctx.ellipse(px, py, radius, radius * (water ? 1.7 : .8), bow ? age : -age, 0, Math.PI * 2);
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
        // An integral number of extra turns keeps the stopped spokes aligned.
        var soft = terrain(contact(w,-distance/2));
        var slip = !winch && (soft === "M" || soft === "S") ? 360 * t*t*(3-2*t) : 0;
        var angle = failed ? 1440 * (t - Math.sin(4 * Math.PI * t) / (4 * Math.PI)) :
          dx / (unit * w.r) * 180 / Math.PI + slip;
        w.node.setAttribute("transform", "translate(0 " + (w === rear ? back : nose) + ") rotate(" + angle + " " + w.x + " " + w.y + ")");
      });
      spray(t,dx,nose);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  root.MSGTrailMotion = animate;
})(window);
