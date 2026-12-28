// Getting a menu's 3D picture ready without holding the screen still (camp.js, garage-view.js). Building the shaders is most of
// the work, and a browser can do it beside the game if it is asked ahead and not asked for the answer too soon.
const rest = ms => new Promise(done => setTimeout(done, ms));

// Everything in `what` (all of the scene, or something about to be put in it) has its shaders built. gone(): stop waiting.
export async function shaders(renderer, what, camera, scene, gone) {
  try { renderer.compile(what, camera, scene === what ? null : scene); } catch (e) { return; }      // it is built when it is drawn, then
  const list = renderer.info.programs.slice(), t0 = performance.now(); while (!gone() && performance.now() - t0 < 6000 && !list.every(p => p.isReady())) await rest(16);
}
// The pictures on the things go to the graphics chip a few at a time.
export async function pictures(renderer, scene, gone) {
  const all = new Set(); scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const t of Object.values(m)) if (t && t.isTexture && !t.isRenderTargetTexture && t.image) all.add(t); });
  for (const t of all) { if (gone()) return; try { renderer.initTexture(t); } catch (e) { /* with the first picture, then */ } await rest(4); }
}
// The first picture drawn a few things at a time, each lot finished before the next is asked for. The chip has its own work to do
// the first time it draws a thing, and all of it at once is a stall in whatever is on the screen meanwhile.
export async function inPieces(renderer, scene, camera, gone) {
  const all = [], gl = renderer.getContext(), auto = renderer.shadowMap.autoUpdate; scene.traverseVisible(o => { if (o.isMesh || o.isPoints || o.isLine) all.push(o); }); if (!all.length) return;
  const culled = all.map(o => o.frustumCulled), show = on => all.forEach((o, i) => { o.visible = on(i); }), whole = () => { show(() => true); all.forEach((o, i) => { o.frustumCulled = culled[i]; }); renderer.shadowMap.autoUpdate = auto; };
  for (let k = 0; k < all.length; k += 10) {
    all.forEach(o => { o.frustumCulled = false; }); show(i => i >= k && i < k + 10); renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; try { renderer.render(scene, camera); } finally { whole(); }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now(); gl.flush(); do await rest(12); while (!gone() && sync && performance.now() - t0 < 3000 && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED); if (sync) gl.deleteSync(sync); if (gone()) return;
  }
  renderer.shadowMap.needsUpdate = true;
}
// A new rig let down onto its springs. slow: a few steps at a time, so that whatever is on the screen meanwhile goes on moving.
export async function letDown(vehicle, hold, slow) { let t = performance.now(); for (let i = 0; i < 150; i++) { vehicle.step(1 / 60, hold); if (slow && performance.now() - t > 5) { await rest(4); t = performance.now(); } } }
