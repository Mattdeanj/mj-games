const Module = require('module');
const crypto = require('crypto');
const bcryptShim = {
  hashSync: (pw) => 'shim$' + crypto.createHash('sha256').update(String(pw)).digest('hex'),
  compareSync: (pw, hash) => bcryptShim.hashSync(pw) === hash,
  hash: async (pw) => bcryptShim.hashSync(pw),
  compare: async (pw, hash) => bcryptShim.compareSync(pw, hash),
};
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'bcrypt') return bcryptShim;
  if (request === 'better-sqlite3') throw new Error('native module unavailable in harness');
  return origLoad.apply(this, arguments);
};
