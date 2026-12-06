/* Mud, Steel & Glory: online play over the MJ Games server (Socket.IO namespace "/msg").
   The server owns the game and rolls the dice; this file connects, sends actions and passes each
   new state to the UI. MSGOnline.connect(onState, onError) -> Promise; .call(ev, payload) -> Promise */
(function (root) {
  "use strict";
  var sock = null, base = null, handlers = { state: null, error: null };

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
    if (sock && sock.connected) return Promise.resolve(sock);
    return loadClient().then(function () {
      return new Promise(function (res, rej) {
        sock = root.io(location.origin + "/msg", { path: basePath() + "/socket.io", auth: { token: auth.token }, transports: ["websocket", "polling"] });
        var done = false;
        sock.on("connect", function () { if (!done) { done = true; res(sock); } });
        sock.on("connect_error", function (e) {
          if (!done) { done = true; rej(new Error(/Unauthorized/.test(e && e.message) ? "Your sign-in expired. Sign in again on the Naval Warfare tab." : "Can't reach the game server.")); }
        });
        sock.on("msg:state", function (st) { if (handlers.state) handlers.state(st); });
        sock.on("msg:error", function (m) { if (handlers.error) handlers.error(m); });
      });
    });
  }
  function call(ev, payload) {
    return new Promise(function (res) {
      if (!sock) return res({ error: "Not connected." });
      var t = setTimeout(function () { res({ error: "The server didn't answer. Check your connection." }); }, 8000);
      sock.emit("msg:" + ev, payload || {}, function (r) { clearTimeout(t); res(r || {}); });
    });
  }
  root.MSGOnline = { connect: connect, call: call, signedIn: function () { return !!token(); }, user: function () { var t = token(); return t && t.username; } };
})(typeof self !== "undefined" ? self : this);
