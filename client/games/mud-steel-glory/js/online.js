/* Mud, Steel & Glory: online play over the MJ Games server (Socket.IO namespace "/msg").
   The server owns the game and rolls the dice; this file connects, sends actions and passes each
   new state to the UI. MSGOnline.connect(onState, onError) -> Promise; .call(ev, payload) -> Promise */
(function (root) {
  "use strict";
  var sock = null, base = null, handlers = { state: null, error: null, react: null, status: null };
  var ready = null;
  var EMOTES = ["👍", "😂", "😬", "🔥", "👏"];

  function basePath() {
    if (base != null) return base;
    var p = location.pathname, i = p.indexOf("/client/games/");
    base = i >= 0 ? p.slice(0, i) : "";
    return base;
  }
  function token() {
    try { var s = JSON.parse(localStorage.getItem("naval-warfare-auth") || "null"); return s && s.token ? s : null; } catch (e) { return null; }
  }
  function loadClient() {
    if (root.io) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = basePath() + "/socket.io/socket.io.js";
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error("Can't reach the game server.")); };
      document.head.append(s);
    });
  }
  function connect(onState, onError) {
    handlers.state = onState; handlers.error = onError;
    var auth = token();
    if (!auth) return Promise.reject(new Error("Sign in on the Naval Warfare tab first; the same account works here."));
    if (ready) return ready; // connecting, connected, or reconnecting on its own
    ready = loadClient().then(function () {
      return new Promise(function (res, rej) {
        // The sign-in is read on every (re)connection, so a socket that drops after the player signed in
        // again on the Naval Warfare tab comes back with the new sign-in, not the old one.
        sock = root.io(location.origin + "/msg", { path: basePath() + "/socket.io", auth: function (cb) { var t = token(); cb({ token: t ? t.token : "" }); }, transports: ["websocket", "polling"] });
        var done = false, dropped = false;
        sock.on("connect", function () {
          sendVisible();
          if (!done) {
            done = true;
            // back after a refused sign-in: the badge that said so goes
            var old = typeof document !== "undefined" && document.getElementById("net-badge");
            if (old && old.getAttribute("data-signin")) old.remove();
            res(sock); return;
          }
          if (dropped) { dropped = false; if (handlers.status) handlers.status("back"); }
        });
        sock.on("disconnect", function (why) {
          if (why === "io client disconnect") return;
          dropped = true; if (handlers.status) handlers.status("reconnecting");
        });
        sock.on("msg:react", function (r) { if (handlers.react) handlers.react(r); });
        sock.on("connect_error", function (e) {
          var why = /Unauthorized/.test(e && e.message) ? "Your sign-in expired. Sign in again on the Naval Warfare tab." : "Can't reach the game server.";
          if (!done) { done = true; var dead = sock; sock = null; if (dead && dead.disconnect) dead.disconnect(); rej(new Error(why)); return; }
          // After a drop, socket.io keeps retrying a lost network by itself, but a refused sign-in ends
          // it for good: say so (the badge said "Reconnecting" forever) and let the next connect() start over.
          if (sock && sock.active) return;
          var gone = sock; sock = null; ready = null; if (gone && gone.disconnect) gone.disconnect();
          var badge = typeof document !== "undefined" && document.getElementById("net-badge");
          if (badge) { badge.textContent = why; badge.setAttribute("data-signin", "1"); }
          if (handlers.error) handlers.error(why);
        });
        sock.on("msg:state", function (st) { if (handlers.state) handlers.state(st); });
        sock.on("msg:error", function (m) { if (handlers.error) handlers.error(m); });
      });
    });
    ready.catch(function () { ready = null; });
    return ready;
  }
  function sendVisible() { if (sock && sock.connected) sock.emit("msg:visible", { visible: !document.hidden }, function () {}); }
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", sendVisible);
  function call(ev, payload) {
    return new Promise(function (res) {
      if (!sock) return res({ error: "Not connected." });
      if (sock.connected === false) return res({ error: "Reconnecting to the server… try again in a moment." });
      var t = setTimeout(function () { res({ error: "The server didn't answer. Check your connection." }); }, 8000);
      sock.emit("msg:" + ev, payload || {}, function (r) { clearTimeout(t); res(r || {}); });
    });
  }

  // ---- "your turn" reminders: the MJ Games push service, shared with Naval Warfare ----
  function api(path, body) {
    var auth = token();
    return fetch(basePath() + path, body ? { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + (auth && auth.token) }, body: JSON.stringify(body) } : {})
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  }
  function iosTab() {
    var ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var standalone = navigator.standalone || (root.matchMedia && root.matchMedia("(display-mode: standalone)").matches);
    return ios && !standalone;
  }
  function pushOk() { return "serviceWorker" in navigator && "PushManager" in root && "Notification" in root; }
  function registration() { return navigator.serviceWorker.getRegistration("./").then(function (r) { return r || navigator.serviceWorker.register("sw.js", { scope: "./" }); }); }
  function b64(s) {
    var p = (s + "===".slice((s.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/"), raw = atob(p), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  /** "signin" | "ios" | "unsupported" | "denied" | "on" | "off" */
  function reminderState() {
    if (!token()) return Promise.resolve("signin");
    if (root.MSG_STANDALONE) return Promise.resolve("unsupported");
    if (iosTab()) return Promise.resolve("ios");
    if (!pushOk()) return Promise.resolve("unsupported");
    if (Notification.permission === "denied") return Promise.resolve("denied");
    return navigator.serviceWorker.getRegistration("./").then(function (r) { return r ? r.pushManager.getSubscription() : null; })
      .then(function (s) { return s ? "on" : "off"; }, function () { return "off"; });
  }
  /** Turns reminders on or off; resolves with a sentence for a toast. */
  function toggleReminders() {
    return reminderState().then(function (st) {
      if (st === "signin") return "Sign in on Naval Warfare first; reminders follow your MJ Games account.";
      if (st === "ios") return "On iPhone and iPad: Share, then Add to Home Screen, open the game from there and turn reminders on.";
      if (st === "unsupported") return "This browser can't show reminders.";
      if (st === "denied") return "Notifications are blocked for this site in your browser settings.";
      if (st === "on") {
        return registration().then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
          if (!sub) return "Turn reminders are off.";
          return api("/push/unsubscribe", { endpoint: sub.endpoint }).catch(function () {}).then(function () { return sub.unsubscribe(); }).then(function () { return "Turn reminders are off."; });
        });
      }
      return Notification.requestPermission().then(function (perm) {
        if (perm !== "granted") return "Notifications weren't allowed, so reminders stay off.";
        return Promise.all([api("/push/public-key"), registration()]).then(function (x) {
          return x[1].pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(x[0].publicKey) });
        }).then(function (sub) { return api("/push/subscribe", { subscription: sub.toJSON() }); })
          .then(function () { return "Turn reminders are on. You'll get a notification when it's your turn (in Naval Warfare too)."; });
      });
    }).catch(function () { return "Couldn't change turn reminders on this device."; });
  }

  root.MSGOnline = {
    connect: connect, call: call, emotes: EMOTES,
    on: function (ev, fn) { handlers[ev] = fn; },
    connected: function () { return !!(sock && sock.connected); },
    reminderState: reminderState, toggleReminders: toggleReminders,
    signedIn: function () { return !!token(); }, user: function () { var t = token(); return t && t.username; }
  };
})(typeof self !== "undefined" ? self : this);
