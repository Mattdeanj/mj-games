// Cold gas has a separate budget from spray, smoke and dust. One instanced quad
// batch holds the attached jets, detached wake and ground layer, in that order
// of decreasing brightness. A tile of random samples costs 16 KiB.
import * as T from "../vendor/three.module.min.js";
import { SURFACES } from "./surfaces.js";

const vertexShader = `
attribute vec4 originSize, spanAlpha, shape;
uniform vec3 car, back, upAxis;
uniform vec2 ends;
uniform float night;
uniform vec3 daylight;
varying vec4 colour;
varying vec4 detail;
varying vec2 coord;
varying float height;
void main() {
  vec3 origin = originSize.xyz;
  float width = originSize.w;
  vec3 mid = (viewMatrix * vec4(origin,1.)).xyz;
  vec3 direction = (viewMatrix * vec4(spanAlpha.xyz,0.)).xyz;
  vec2 span = direction.xy;
  float len = length(span);
  vec2 axis = len > .0001 ? span / len : vec2(0.,1.);
  vec2 side = vec2(axis.y,-axis.x);
  // Keep both ends of the plume at their true depth, even looking
  // down the strip. A constant-depth quad can run into the asphalt.
  vec3 offset = vec3(side * position.x + axis * position.y * shape.w,0.) * width + direction * position.y;
  vec3 vertical = viewMatrix[1].xyz;
  if (shape.w > .49 && shape.w < .6) {
    // Flatten a camera-facing puff along world up so it still has a
    // round footprint when seen from above. Tuck its foot into the fog.
    offset = vec3(position.xy * width,0.);
    float scale = position.y < 0. ? min(.51,2.3*shape.z/width) : .51;
    offset -= vertical * dot(offset,vertical) * (1.-scale);
  }
  float fade = smoothstep(.45,1.25,-mid.z / width);
  if (fade < .005) { gl_Position=vec4(2.,2.,2.,1.); return; }
  gl_Position = projectionMatrix * vec4(mid + offset,1.);
  coord = position.xy;
  height = shape.z + dot(offset,vertical);
  detail = vec4(shape.xy,shape.z > -10. ? 1. : 0.,shape.w);
  vec3 rel = origin - car;
  float z = dot(back,rel), y = dot(upAxis,rel), x = dot(cross(upAxis,back),rel);
  float f = ends.x-z;
  float headlights = smoothstep(-.45,.45,f) * (1.-smoothstep(.55,1.4,max(abs(x)-.2*f,abs(y)-.1*f))) / (1.+.022*f*f);
  vec3 d = vec3(max(0.,abs(x)-.76),y-.4,z-ends.y);
  float red = 1./(1.+9.*dot(d,d));
  // Vapour is white at night too: a cool work light at the nozzles carries a few
  // metres, so the plumes and the ring stand out from the sky. The tail lamps only warm it.
  float glow = 1./(1.+.07*dot(rel,rel));
  vec3 lights = vec3(.075,.085,.108) + glow * vec3(.5,.525,.575) + headlights * vec3(.6,.62,.68) + vec3(.3,.012,.005)*red;
  colour=vec4(mix(daylight,lights,night),spanAlpha.w*fade);
  if(shape.x<0.) colour.rgb*=vec3(.71,.51,.32);
}`;
const fragmentShader = `
uniform sampler2D grain;
varying vec4 colour;
varying vec4 detail;
varying vec2 coord;
varying float height;
float noise(vec2 p){ return texture2D(grain,p/128.).r; }
void main() {
  vec2 q=coord*2.;
  float axial=q.y*.5+.5;
  bool stream=detail.w < .49;
  bool core=detail.w < .24;
  if(stream) {
    q.x /= (core?.38:.14) + .82*axial;
    q.y = max(0.,q.y);
  }
  float r=dot(q,q);
  if(r>1.43) discard;
  vec2 p=q*vec2(3.3,stream?8.:3.3)+detail.x;
  float n=noise(p)*.54+noise(p*2.48+detail.y)*.29+noise(p*6.1-detail.y)*.17;
  float edge = r + (n-.5)*(core?.15:.85);
  float alpha = (1.-smoothstep(.14,1.,edge))*colour.a;
  if(stream) alpha *= smoothstep(0.,.045,axial) * (1.-smoothstep(.62,1.,axial+.3*(n-.5)));
  // A column thins into the ground bank over most of a metre; cut short, it ends in a ruled line.
  if(detail.z>.5) alpha *= detail.w>.9 ? smoothstep(0.,.85,height+.5*(n-.5)) : smoothstep(.015,.28,height+.14*(n-.5));
  if(alpha<.01) discard;
  float folds=.84+1.04*(n-.5)+.15*q.y-.24*r;
  vec3 col=colour.rgb*folds;
  if(core) col=colour.rgb*vec3(1.4,1.53,1.75)*(1.+.38*sin(axial*22.-detail.y));
  gl_FragColor=vec4(col,min(1.,alpha));
  #include <colorspace_fragment>
}`;

export class Vapour {
  constructor(game) {
    this.g = game;
    this.reduced = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.capacity = ({ low: 400, medium: 1200, high: 2000 }[game.settings.quality] || 1200) / (this.reduced ? 2 : 1);
    const geo = new T.InstancedBufferGeometry(),
      quad = new T.PlaneGeometry();
    geo.index = quad.index;
    geo.setAttribute("position", quad.attributes.position);
    this.buffer = new T.InstancedInterleavedBuffer(new Float32Array(this.capacity * 12), 12);
    this.buffer.setUsage(T.DynamicDrawUsage);
    ["originSize", "spanAlpha", "shape"].forEach((name, i) =>
      geo.setAttribute(name, new T.InterleavedBufferAttribute(this.buffer, 4, i * 4)),
    );
    let seed = 315;
    const data = Uint8Array.from({ length: 128 * 128 }, () => (seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 24);
    this.tile = new T.DataTexture(data, 128, 128, T.RedFormat);
    this.tile.wrapS = this.tile.wrapT = T.RepeatWrapping;
    this.tile.minFilter = this.tile.magFilter = T.LinearFilter;
    this.tile.needsUpdate = true;
    this.u = {
      grain: { value: this.tile },
      car: { value: new T.Vector3() },
      back: { value: new T.Vector3() },
      upAxis: { value: new T.Vector3() },
      ends: { value: new T.Vector2() },
      daylight: { value: new T.Color() },
      night: { value: 0 },
    };
    this.mesh = new T.Mesh(
      geo,
      new T.ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader, transparent: true, depthWrite: false }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    game.scene.add(this.mesh);
    this.time = 0;
    this.next = 0;
    this.wash = 0;
    this.bank = [];
    this.wake = [];
    this.free = [];
    this.outlets = [];
    this.bankLimit = Math.min(this.reduced ? 34 : 68, Math.floor(this.capacity * 0.13));
    this.wakeLimit = this.capacity - this.bankLimit - 18;
  }

  // Old parcels stay in world space. Only the short core and column use the current pose.
  parcel(list, limit, x, y, z, vx, vy, vz, life, size) {
    const p = list.length === limit ? list.shift() : this.free.pop() || {};
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = life;
    p.age = 0;
    p.size = size;
    p.seed = Math.random() * 67;
    p.soil = 0;
    list.push(p);
    return p;
  }

  put(x, y, z, w, dx, dy, dz, alpha, seed, phase, h = -20, stretch = 1) {
    const a = this.buffer.array,
      i = this.count++ * 12;
    a[i] = x;
    a[i + 1] = y;
    a[i + 2] = z;
    a[i + 3] = w;
    a[i + 4] = dx;
    a[i + 5] = dy;
    a[i + 6] = dz;
    a[i + 7] = alpha;
    a[i + 8] = seed;
    a[i + 9] = phase;
    a[i + 10] = h;
    a[i + 11] = stretch;
  }

  drift(dt, list, ground) {
    const world = this.g.world;
    let keep = 0;
    for (const p of list) {
      p.age += dt;
      if (p.age >= p.life) {
        this.free.push(p);
        continue;
      }
      list[keep++] = p;
      const t = p.age / p.life,
        fade = 1 - t * t,
        phase = p.age * 2 + p.seed;
      const drag = Math.exp(-(ground ? 1.05 : 3.7) * dt);
      p.x += dt * (p.vx + 0.21 * Math.sin(phase));
      p.z += dt * (p.vz + 0.24 * Math.cos(phase * 0.81));
      p.y += dt * (p.vy + 0.12);
      p.vx *= drag;
      p.vy *= drag;
      p.vz *= drag;
      if (ground) {
        const w = p.size + 1.6 * Math.sqrt(t),
          h = 0.19 + 0.21 * Math.sin(t * Math.PI) + 0.06 * Math.sin(phase);
        p.y = world.ground(p.x, p.z) + h;
        this.put(p.x, p.y, p.z, w, 0, 0, 0, 0.88 * fade, p.soil ? -p.seed : p.seed, phase, h, 0.51);
      } else {
        const w = p.size + 1.09 * t;
        const y = p.y + 0.09 * Math.sin(phase);
        if (y - p.floor > -0.5 * w) this.put(p.x, y, p.z, w, 0, 0, 0, fade * (0.89 - 0.59 * t), p.seed, phase, y - p.floor);
      }
    }
    list.length = keep;
  }

  update(dt, J, rear, lift, roll) {
    const g = this.g,
      v = g.veh,
      m = v.m,
      u = this.u;
    this.count = 0;
    this.time += dt;
    const firing = rear || lift || roll;
    if (!firing && !this.bank.length && !this.wake.length) {
      this.mesh.visible = false;
      return;
    }
    u.car.value.fromArray(v.p);
    u.back.value.fromArray(m, 6);
    u.upAxis.value.fromArray(m, 3);
    u.ends.value.set(v.noseZ, v.tailZ);
    u.night.value = g.night?.on ? 1 : 0;
    u.daylight.value.setRGB(1.12, 1.14, 1.17).lerp(g.parts.mat.uniforms.uTint.value, 0.17);
    this.drift(dt, this.bank, true);
    this.drift(dt, this.wake, false);
    const launch = lift && !this.wasLift,
      landing = this.airborne && !v.man;
    this.wasLift = lift;
    this.airborne = !!v.man;
    // A stationary column needs very few detached parcels. Increase sampling
    // during a turn or at speed, and retain the last emitted point between ticks.
    const stationary = lift && !roll && Math.hypot(...v.v) < 1.5;
    // Spend the low preset's reserve during the brief roll. At steady
    // throttle keep enough room for four seconds of world-space trail.
    const interval = (roll ? 0.026 : stationary ? 0.115 : 0.024) * (this.reduced ? 2 : 1);
    const period = roll ? interval : Math.max(interval, 17.2 / this.wakeLimit);
    this.next -= dt;
    this.wash -= dt;
    const emit = this.next <= 0;
    if (emit) this.next = Math.max(0, this.next + period);
    const wash = this.wash <= 0 || launch || landing;
    if (wash) this.wash = (4.5 * 4) / this.bankLimit;
    let index = 0;
    for (const group of [J.lift, J.roll, J.rear]) {
      const down = group === J.lift,
        side = group === J.roll,
        active = down ? lift : side ? roll : rear;
      for (const point of group) {
        const p = (this.outlets[index] ||= []);
        index++;
        if (!active && !(landing && down)) {
          p.live = false;
          continue;
        }
        const axis = down ? 3 : side ? 0 : 6,
          sign = down ? -1 : side ? Math.sign(point[0]) : 1;
        const dx = m[axis] * sign,
          dy = m[axis + 1] * sign,
          dz = m[axis + 2] * sign;
        const oldX = p.lastX,
          oldY = p.lastY,
          oldZ = p.lastZ;
        const [x, y, z] = v.toWorld(point[0], point[1] - v.cgH, point[2], p);
        const gap = down ? Math.max(0, y - g.world.ground(x, z)) : Infinity;
        const impact = dy < -0.6 && gap < 3.95 ? gap / -dy : Infinity;
        if (down && wash && impact < 4.4) {
          const burst = landing || launch;
          const soil = SURFACES[g.world.surface(x + dx * impact, z + dz * impact)]?.dust > 0.2;
          for (let i = 0; i < (burst ? 3 : 1); i++) {
            const angle = this.time * 7 + index * 2.4 + i * 2.1,
              speed = 1.8 + Math.random() * 3.9;
            const cloud = this.parcel(
              this.bank,
              this.bankLimit,
              x + dx * impact,
              y - gap,
              z + dz * impact,
              Math.cos(angle) * speed,
              0,
              Math.sin(angle) * speed,
              4 + Math.random() * 2,
              burst ? 2.3 : 1.96,
            );
            cloud.soil = soil && Math.random() < 0.27;
          }
        }
        if (!active) {
          p.live = false;
          continue;
        }
        const length = Math.min(impact + 0.08, roll ? 1.28 : down ? 4.1 : side ? 1.7 : 3.8);
        const phase = this.reduced ? 0 : this.time * 27 + index;
        const cone = roll ? 0.62 : down ? 0.84 : side ? 0.5 : 0.61;
        this.put(
          x + dx * length * 0.5,
          y + dy * length * 0.5,
          z + dz * length * 0.5,
          cone,
          dx * length,
          dy * length,
          dz * length,
          1.32,
          index * 3,
          phase * 0.26,
          -20,
          0.41,
        );
        const core = Math.min(length, 0.62);
        this.put(
          x + dx * core * 0.5,
          y + dy * core * 0.5,
          z + dz * core * 0.5,
          0.175 + 0.015 * Math.sin(phase),
          dx * core,
          dy * core,
          dz * core,
          1.4,
          index,
          phase,
          -20,
          0.18,
        );
        if (emit && impact > 1.25) {
          const speed = roll ? 6.5 : down ? 8 : 12;
          const moving = p.live && !stationary ? Math.hypot(x - oldX, y - oldY, z - oldZ) : 0;
          const samples = Math.min(this.reduced || this.capacity <= 400 ? 1 : 3, Math.max(1, Math.ceil(moving / 0.5)));
          for (let i = 0; i < samples; i++) {
            const a = i / samples;
            const puff = this.parcel(
              this.wake,
              this.wakeLimit,
              x + dx * 0.29 + (a ? (oldX - x) * a : 0),
              y + dy * 0.29 + (a ? (oldY - y) * a : 0),
              z + dz * 0.29 + (a ? (oldZ - z) * a : 0),
              dx * speed,
              dy * speed,
              dz * speed,
              3.55 + Math.random() * 1.42,
              (roll ? 0.68 : 0.52) + Math.random() * 0.21,
            );
            // Cache the landing plane at release, avoiding a terrain query per
            // old puff every frame. The spreading ground bank tracks it live.
            puff.floor = g.world.ground(puff.x, puff.z);
          }
          p.lastX = x;
          p.lastY = y;
          p.lastZ = z;
          p.live = true;
        }
      }
    }
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.instanceCount = this.count;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count * 12);
    this.buffer.needsUpdate = true;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.tile.dispose();
  }
}
