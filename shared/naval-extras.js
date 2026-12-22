/**
 * Ship names, combat credit (kills/damage), ramming and prize crews.
 * Shared by the server (require) and the browser client (window.NavalExtras),
 * so online and local games follow exactly the same rules.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.NavalExtras = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  /* ---------- Real U.S. Navy names by hull type ---------- */
  const SHIP_NAMES = {
    carrier: [
      'Nimitz', 'Dwight D. Eisenhower', 'Carl Vinson', 'Theodore Roosevelt', 'Abraham Lincoln', 'George Washington',
      'John C. Stennis', 'Harry S. Truman', 'Ronald Reagan', 'George H.W. Bush', 'Gerald R. Ford', 'John F. Kennedy',
      'Enterprise', 'Doris Miller', 'Yorktown', 'Hornet', 'Lexington', 'Saratoga', 'Essex', 'Intrepid', 'Midway',
      'Forrestal', 'Ranger', 'Independence', 'Kitty Hawk', 'Constellation', 'Coral Sea', 'Franklin', 'Bunker Hill',
      'Ticonderoga', 'Oriskany', 'Shangri-La', 'Langley', 'Franklin D. Roosevelt', 'Princeton', 'Leyte',
    ],
    battleship: [
      'Iowa', 'New Jersey', 'Missouri', 'Wisconsin', 'North Carolina', 'Washington', 'South Dakota', 'Indiana',
      'Massachusetts', 'Alabama', 'Texas', 'Arizona', 'Nevada', 'Oklahoma', 'Pennsylvania', 'Tennessee', 'California',
      'Maryland', 'West Virginia', 'Colorado', 'Mississippi', 'New Mexico', 'Idaho', 'New York', 'Arkansas', 'Wyoming',
      'Utah', 'Florida',
    ],
    destroyer: [
      'Arleigh Burke', 'Barry', 'John Paul Jones', 'Curtis Wilbur', 'Stout', 'John S. McCain', 'Mitscher', 'Laboon',
      'Russell', 'Paul Hamilton', 'Ramage', 'Fitzgerald', 'Stethem', 'Carney', 'Benfold', 'Gonzalez', 'Cole',
      'The Sullivans', 'Milius', 'Hopper', 'Ross', 'Mahan', 'Decatur', 'McFaul', 'Donald Cook', 'Higgins', "O'Kane",
      'Porter', 'Oscar Austin', 'Roosevelt', 'Winston S. Churchill', 'Lassen', 'Howard', 'Bulkeley', 'McCampbell',
      'Shoup', 'Mason', 'Preble', 'Mustin', 'Chafee', 'Pinckney', 'Momsen', 'Chung-Hoon', 'Nitze', 'James E. Williams',
      'Bainbridge', 'Halsey', 'Forrest Sherman', 'Farragut', 'Kidd', 'Gridley', 'Sampson', 'Truxtun', 'Sterett',
      'Dewey', 'Stockdale', 'Gravely', 'Wayne E. Meyer', 'Jason Dunham', 'William P. Lawrence', 'Spruance',
      'Michael Murphy', 'Rafael Peralta', 'Thomas Hudner', 'Paul Ignatius', 'Daniel Inouye', 'Delbert D. Black',
      'Frank E. Petersen Jr.', 'Lenah Sutcliffe Higbee', 'Jack H. Lucas', 'Carl M. Levin', 'John Basilone',
      'Zumwalt', 'Michael Monsoor', 'Lyndon B. Johnson', 'Fletcher', 'Johnston', 'Hoel', 'Laffey', 'Heermann',
      'Kimberly', 'Callaghan', 'Hazelwood',
    ],
    submarine: [
      'Virginia', 'Texas', 'Hawaii', 'North Carolina', 'New Hampshire', 'New Mexico', 'Missouri', 'California',
      'Mississippi', 'Minnesota', 'North Dakota', 'John Warner', 'Illinois', 'Washington', 'Colorado', 'Indiana',
      'South Dakota', 'Delaware', 'Vermont', 'Oregon', 'Montana', 'Hyman G. Rickover', 'Seawolf', 'Connecticut',
      'Jimmy Carter', 'Los Angeles', 'Columbia', 'Annapolis', 'Greeneville', 'Key West', 'Olympia', 'Alexandria',
      'Jefferson City', 'Albuquerque', 'Asheville', 'Springfield', 'Topeka', 'San Francisco', 'Boise', 'Toledo',
      'Helena', 'Ohio', 'Michigan', 'Georgia', 'Nautilus', 'Triton', 'Scorpion', 'Thresher', 'Wahoo', 'Tang', 'Barb',
      'Gato', 'Parche', 'Archerfish', 'Harder',
    ],
    cruiser: [
      'Ticonderoga', 'Yorktown', 'Vincennes', 'Valley Forge', 'Thomas S. Gates', 'Bunker Hill', 'Mobile Bay',
      'Antietam', 'Leyte Gulf', 'San Jacinto', 'Lake Champlain', 'Princeton', 'Normandy', 'Monterey', 'Chancellorsville',
      'Cowpens', 'Gettysburg', 'Chosin', 'Hue City', 'Anzio', 'Vicksburg', 'Lake Erie', 'Cape St. George', 'Vella Gulf',
      'Port Royal', 'Shiloh', 'Philippine Sea',
    ],
    frigate: [
      'Constellation', 'Congress', 'Chesapeake', 'Lafayette', 'Hull', 'Oliver Hazard Perry', 'McInerney', 'Wadsworth',
      'Duncan', 'Clark', 'George Philip', 'Samuel Eliot Morison', 'John H. Sides', 'Estocin', 'Clifton Sprague',
      'John A. Moore', 'Antrim', 'Flatley', 'Fahrion', 'Lewis B. Puller', 'Jack Williams', 'Copeland', 'Gallery',
      'Mahlon S. Tisdale', 'Boone', 'Stephen W. Groves', 'Reid', 'Stark', 'John L. Hall', 'Jarrett', 'Aubrey Fitch',
      'Underwood', 'Crommelin', 'Curts', 'Doyle', 'Halyburton', 'McClusky', 'Klakring', 'Thach', 'De Wert', 'Rentz',
      'Nicholas', 'Vandegrift', 'Robert G. Bradley', 'Taylor', 'Gary', 'Carr', 'Hawes', 'Elrod', 'Simpson',
      'Rodney M. Davis', 'Ingraham', 'Kauffman', 'Samuel B. Roberts',
    ],
    amphibious: [
      'Wasp', 'Kearsarge', 'Boxer', 'Bataan', 'Bonhomme Richard', 'Iwo Jima', 'Makin Island', 'America', 'Tripoli',
      'Bougainville', 'Tarawa', 'Saipan', 'Belleau Wood', 'Nassau', 'Peleliu', 'San Antonio', 'New Orleans',
      'Mesa Verde', 'Green Bay', 'San Diego', 'Anchorage', 'Arlington', 'Somerset', 'John P. Murtha', 'Portland',
      'Fort Lauderdale', 'Richard M. McCool Jr.', 'Whidbey Island', 'Germantown', 'Fort McHenry', 'Gunston Hall',
      'Comstock', 'Tortuga', 'Rushmore', 'Ashland', 'Harpers Ferry', 'Carter Hall', 'Oak Hill', 'Pearl Harbor',
    ],
    swcc: [
      'Viper', 'Cobra', 'Mako', 'Barracuda', 'Stingray', 'Marlin', 'Kingfish', 'Moray', 'Piranha', 'Hammerhead',
      'Sailfish', 'Tarpon', 'Bonefish', 'Wolf Eel', 'Lionfish', 'Wahoo', 'Dorado', 'Snook', 'Cutlass', 'Trident',
    ],
  };

  const isPlayerOwner = (owner) => owner === 1 || owner === 2 || owner === 3 || owner === 4;

  function formatShipName(unit) {
    if (!unit?.name) return '';
    return unit.type === 'swcc' ? `Craft ${unit.name}` : `USS ${unit.name}`;
  }

  /**
   * Gives every player-owned ship without a name a real U.S. Navy name for its
   * hull type. Names are not reused within a game, even after a ship sinks.
   */
  function assignShipNames(state, random = Math.random) {
    if (!state || !Array.isArray(state.units)) return state;
    const used = new Set(Array.isArray(state.usedShipNames) ? state.usedShipNames : []);
    state.units.forEach((unit) => { if (unit.name) used.add(unit.name); });
    let changed = false;
    state.units.forEach((unit) => {
      const pool = SHIP_NAMES[unit.type];
      if (unit.name || !pool || !isPlayerOwner(unit.owner)) return;
      const free = pool.filter((name) => !used.has(name));
      let name;
      if (free.length) {
        name = free[Math.floor(random() * free.length)];
      } else {
        // Every name taken: start a second generation ("Nimitz II").
        let generation = 2;
        while (!name) {
          const suffix = generation === 2 ? 'II' : generation === 3 ? 'III' : `${generation}`;
          const candidate = pool.map((base) => `${base} ${suffix}`).find((value) => !used.has(value));
          if (candidate) name = candidate;
          generation += 1;
        }
      }
      unit.name = name;
      used.add(name);
      changed = true;
    });
    if (changed || !Array.isArray(state.usedShipNames)) state.usedShipNames = [...used];
    return state;
  }

  /* ---------- Combat credit ---------- */
  /**
   * Credits damage and kills from one action. Damage done to the other side goes
   * to the lead attacker; anything the attackers lose to return fire goes to the
   * defender. Units in `selfLossIds` (a ship that rammed) give no credit.
   */
  function creditCombat(previousState, nextState, { actorIds = [], defenderId = null, selfLossIds = [] } = {}) {
    if (!previousState || !nextState || !actorIds.length) return;
    const nextById = new Map(nextState.units.map((unit) => [unit.id, unit]));
    const previousById = new Map(previousState.units.map((unit) => [unit.id, unit]));
    const leadBefore = previousById.get(actorIds[0]);
    if (!leadBefore) return;
    const actorOwner = leadBefore.owner;
    const actorSet = new Set(actorIds);
    const selfLoss = new Set(selfLossIds);
    const credit = (unitId, damage, kills, killedTypes = []) => {
      const unit = nextById.get(unitId);
      if (!unit || (!damage && !kills)) return;
      unit.damageDealt = (unit.damageDealt || 0) + damage;
      unit.kills = (unit.kills || 0) + kills;
      // Kill markers: what this unit has sunk or shot down, newest last (kept short).
      if (killedTypes.length) unit.killMarks = [...(unit.killMarks || []), ...killedTypes].slice(-12);
    };
    const typeOf = (id) => previousById.get(id)?.type;
    let toLead = { damage: 0, kills: 0, types: [] };
    let toDefender = { damage: 0, kills: 0, types: [] };
    previousState.units.forEach((before) => {
      if (selfLoss.has(before.id) || before.hp <= 0) return;
      const after = nextById.get(before.id);
      const lost = Math.max(0, before.hp - (after && after.owner === before.owner ? Math.max(0, after.hp) : 0));
      const killed = !after;
      if (!lost && !killed) return;
      if (before.owner !== actorOwner) {
        toLead = { damage: toLead.damage + lost, kills: toLead.kills + (killed ? 1 : 0), types: killed ? [...toLead.types, before.type] : toLead.types };
      } else if (defenderId && (actorSet.has(before.id) || before.owner === actorOwner)) {
        toDefender = { damage: toDefender.damage + lost, kills: toDefender.kills + (killed ? 1 : 0), types: killed ? [...toDefender.types, before.type] : toDefender.types };
      }
    });
    // Gun volleys record who caused what; otherwise the lead attacker gets it all.
    const perAttacker = nextState.attackCredits;
    if (perAttacker && Object.keys(perAttacker).length) {
      Object.entries(perAttacker).forEach(([unitId, entry]) => credit(unitId, entry.damage, entry.kills, (entry.killedIds || []).map(typeOf).filter(Boolean)));
    } else {
      credit(actorIds[0], toLead.damage, toLead.kills, toLead.types);
    }
    delete nextState.attackCredits;
    if (defenderId) credit(defenderId, toDefender.damage, toDefender.kills, toDefender.types);
  }

  /* ---------- Escorts soak hits, one at a time ---------- */
  /**
   * Destroyers on the target's tile take hits first, spread one at a time,
   * and only while afloat: once every escort has sunk, the remaining hits go on
   * to the target. Changes state in place. Returns the hits left for the target.
   * includeTarget: a destroyer target shares the hits with its fellow escorts
   * (guns); otherwise escorts only shield non-destroyers (torpedo, missile, splash).
   * onAbsorb(escort, hits) is called per escort that took hits.
   */
  function soakHitsWithEscorts(state, target, hits, { includeTarget = true, onAbsorb } = {}) {
    if (!(hits > 0) || !target) return 0;
    if (!includeTarget && target.type === 'destroyer') return hits;
    const escorts = (state.units || []).filter((unit) =>
      unit.hp > 0 &&
      unit.type === 'destroyer' &&
      unit.owner === target.owner &&
      unit.row === target.row &&
      unit.col === target.col &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId &&
      (includeTarget || unit.id !== target.id));
    if (!escorts.length) return hits;
    const absorbed = new Map();
    let remaining = hits;
    let turn = 0;
    while (remaining > 0) {
      const afloat = escorts.filter((unit) => unit.hp > 0);
      if (!afloat.length) break;
      const escort = afloat[turn % afloat.length];
      escort.hp -= 1;
      remaining -= 1;
      turn += 1;
      absorbed.set(escort.id, (absorbed.get(escort.id) || 0) + 1);
    }
    if (onAbsorb) absorbed.forEach((count, id) => onAbsorb(escorts.find((unit) => unit.id === id), count));
    // A destroyer target took its share as an escort; nothing is left over for it.
    if (escorts.some((unit) => unit.id === target.id)) return 0;
    return remaining;
  }

  /** Damage and kills each attacker caused, recorded by resolveAttack for creditCombat. */
  function recordAttackCredit(state, attackerId, before, after) {
    const credits = state.attackCredits || (state.attackCredits = {});
    const entry = credits[attackerId] || (credits[attackerId] = { damage: 0, kills: 0, killedIds: [] });
    before.forEach((hpBefore, unitId) => {
      const unit = after.get(unitId);
      const hpAfter = unit ? Math.max(0, unit.hp) : 0;
      const lost = Math.max(0, hpBefore - hpAfter);
      entry.damage += lost;
      if (lost > 0 && hpAfter <= 0) {
        entry.kills += 1;
        (entry.killedIds || (entry.killedIds = [])).push(unitId);
      }
    });
  }

  /* ---------- Ramming ---------- */
  const RAM_TYPES = new Set(['destroyer', 'amphibious', 'battleship']);
  const SHIP_TYPES = new Set(['carrier', 'battleship', 'cruiser', 'destroyer', 'frigate', 'submarine', 'amphibious', 'swcc']);

  const isAdjacent = (a, b) => Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
  const turnKey = (state) => `${state.turn}:${state.activePlayer}`;

  function isFloatingShip(unit) {
    return Boolean(unit) && SHIP_TYPES.has(unit.type) && unit.hp > 0 && !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId && !(unit.type === 'submarine' && unit.submerged);
  }

  /** A damaged destroyer, amphibious ship or battleship that hasn't attacked yet. */
  function canUnitRam(unit, state) {
    if (!unit || !state || !RAM_TYPES.has(unit.type) || !isPlayerOwner(unit.owner)) return false;
    if (unit.hp <= 0 || unit.hp >= (unit.maxHp || unit.hp + 1)) return false;
    if (unit.attackedThisTurn || unit.hasActed || unit.dockedOnCarrierId || unit.transportedByUnitId) return false;
    return state.ramUsedBy?.[unit.owner] !== turnKey(state);
  }

  /** Enemy ships directly next to the rammer. `isEnemy(ownerA, ownerB)` comes from the caller. */
  function getRamTargets(unit, state, isEnemy) {
    if (!canUnitRam(unit, state)) return [];
    return state.units.filter((target) => isFloatingShip(target) && isEnemy(unit.owner, target.owner) && isAdjacent(unit, target));
  }

  function getRamEscort(target, state) {
    if (target.type === 'destroyer') return null;
    return state.units.find((unit) => unit.id !== target.id && unit.owner === target.owner && unit.type === 'destroyer' &&
      unit.hp > 0 && unit.row === target.row && unit.col === target.col && !unit.transportedByUnitId) || null;
  }

  /** What a ram would do, for previews: { damage, escort } */
  function previewRam(rammer, target, state) {
    const escort = getRamEscort(target, state);
    return { damage: rammer.hp, escort, sinksTarget: !escort && rammer.hp >= target.hp };
  }

  /**
   * Applies a ram to `state` in place: the rammer sinks and deals damage equal to
   * the hit points it had left. An escort destroyer sharing the target's tile
   * throws itself in the way and is sunk instead. The caller removes destroyed
   * units and checks for a winner afterwards.
   */
  function applyRam(state, rammerId, targetId, isEnemy) {
    const rammer = state.units.find((unit) => unit.id === rammerId);
    const target = state.units.find((unit) => unit.id === targetId);
    if (!rammer || !target || !getRamTargets(rammer, state, isEnemy).some((unit) => unit.id === targetId)) {
      return { ok: false, error: 'That ram is not available.' };
    }
    const damage = rammer.hp;
    const escort = getRamEscort(target, state);
    const shipLabel = (unit) => `Player ${unit.owner} ${unit.type}${unit.name ? ` (${formatShipName(unit)})` : ''}`;
    if (escort) {
      escort.hp = 0;
      state.log.push(`${shipLabel(rammer)} rammed toward Player ${target.owner} ${target.type}; escort ${shipLabel(escort)} took the blow.`);
      state.log.push(`Player ${escort.owner} destroyer was destroyed.`);
    } else {
      target.hp -= damage;
      state.log.push(`${shipLabel(rammer)} rammed ${shipLabel(target)} for ${damage} damage.`);
      if (target.hp <= 0) state.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
    }
    rammer.hp = 0;
    rammer.attackedThisTurn = true;
    rammer.hasActed = true;
    state.log.push(`Player ${rammer.owner} ${rammer.type} was destroyed.`);
    state.ramUsedBy = { ...(state.ramUsedBy || {}), [rammer.owner]: turnKey(state) };
    // Lets every client play the ram cinematic, whoever made the move.
    state.lastRam = {
      seq: ((state.lastRam && state.lastRam.seq) || 0) + 1,
      rammerId: rammer.id,
      targetId: target.id,
      escortId: escort ? escort.id : null,
      damage: escort ? 0 : damage,
      from: { row: rammer.row, col: rammer.col },
      to: { row: target.row, col: target.col },
      targetSunk: !escort && target.hp <= 0,
    };
    return { ok: true, damage, escortId: escort?.id || null };
  }

  /* ---------- Prize crews (boarding) ---------- */
  const BOARDER_TYPES = new Set(['marine', 'marine_raider']);

  function canUnitBoard(unit) {
    return Boolean(unit) && BOARDER_TYPES.has(unit.type) && isPlayerOwner(unit.owner) && unit.hp > 0 &&
      !unit.attackedThisTurn && !unit.hasActed && !unit.dockedOnCarrierId;
  }

  /** Crippled (1 HP) enemy ships next to the marines, or next to the ship carrying them. Not carriers. */
  function getBoardTargets(unit, state, isEnemy) {
    if (!canUnitBoard(unit)) return [];
    return state.units.filter((target) => {
      if (!isFloatingShip(target) || target.type === 'carrier' || target.hp !== 1) return false;
      if (!isEnemy(unit.owner, target.owner) || !isAdjacent(unit, target)) return false;
      // Escorts or anything else sharing its tile keep a boarding party off.
      const tileShared = state.units.some((other) => other.id !== target.id && other.row === target.row && other.col === target.col &&
        other.transportedByUnitId !== target.id && other.dockedOnCarrierId !== target.id);
      if (tileShared) return false;
      // Their own marines or SEALs aboard fight off the boarding party.
      return !state.units.some((cargo) => cargo.transportedByUnitId === target.id && cargo.owner === target.owner &&
        (BOARDER_TYPES.has(cargo.type) || cargo.type === 'seal'));
    });
  }

  /**
   * Owner, 2026-12-22: Marines (or Raiders) that land on an island nobody holds take it for
   * their fleet. No harbor comes with it: the island pays nothing until one is built (by an
   * assault ship, or in the build phase while Marines are on it). Frozen, rocky, Harbor Town and tower islands are never taken this way, and world-map
   * land keeps its own troop rule (pass isWorld). Returns the islands taken.
   */
  function applyMarineLandings(state, movedUnits, isWorld) {
    if (isWorld || !state || !Array.isArray(state.islands)) return [];
    const taken = [];
    (movedUnits || []).forEach((unit) => {
      if (!unit || (unit.type !== 'marine' && unit.type !== 'marine_raider')) return;
      if (unit.hp <= 0 || unit.transportedByUnitId || unit.dockedOnCarrierId) return;
      if (!state.units.some((other) => other.id === unit.id)) return;
      const island = state.islands.find((candidate) => {
        const cells = Array.isArray(candidate.cells) && candidate.cells.length ? candidate.cells : [candidate];
        return cells.some((cell) => cell.row === unit.row && cell.col === unit.col);
      });
      if (!island || (island.owner !== null && island.owner !== undefined)) return;
      if (island.isFrozen || island.isRocky || island.isHarborTown || island.hasTower || island.hasDock) return;
      if (state.units.some((other) => (other.type === 'tower' || other.type === 'dock') && other.row === island.row && other.col === island.col)) return;
      island.owner = unit.owner;
      island.heldByMarines = unit.owner;
      const raided = island.storedResources || 0;
      island.storedResources = 0;
      if (raided && state.players && state.players[unit.owner]) state.players[unit.owner].bank += raided;
      taken.push(island);
      if (state.log) {
        state.log.push('Player ' + unit.owner + ' Marines took ' + (island.territoryName || 'island (' + island.row + ', ' + island.col + ')') +
          (raided ? ' and seized ' + raided + ' stored resources.' : '.'));
      }
    });
    return taken;
  }

  /**
   * Owner, 2026-12-22: an island taken by a Marine landing has no harbor. Its holder may build
   * one (or a tower) in the build phase like on any island it holds, but only while its Marines
   * (or Raiders) are standing on it. True when such an island has none of them ashore.
   */
  function islandNeedsMarinesToBuild(state, island, player) {
    if (!state || !island || island.hasDock) return false;
    if (island.heldByMarines === undefined || island.heldByMarines === null || island.heldByMarines !== island.owner) return false;
    const cells = Array.isArray(island.cells) && island.cells.length ? island.cells : [island];
    return !state.units.some((unit) => unit.owner === player && unit.hp > 0 &&
      (unit.type === 'marine' || unit.type === 'marine_raider') &&
      !unit.transportedByUnitId && !unit.dockedOnCarrierId &&
      cells.some((cell) => cell.row === unit.row && cell.col === unit.col));
  }

  /**
   * Marines take a crippled enemy ship: it changes sides with 1 HP and can't act
   * this turn. The boarding party becomes its crew (the marine unit is used up).
   * Anything the enemy had aboard is lost.
   */
  function applyBoarding(state, marineId, targetId, isEnemy) {
    const marine = state.units.find((unit) => unit.id === marineId);
    const target = state.units.find((unit) => unit.id === targetId);
    if (!marine || !target || !getBoardTargets(marine, state, isEnemy).some((unit) => unit.id === targetId)) {
      return { ok: false, error: 'That ship cannot be boarded.' };
    }
    const previousOwner = target.owner;
    const carrierOfMarine = marine.transportedByUnitId ? state.units.find((unit) => unit.id === marine.transportedByUnitId) : null;
    const lostCargo = new Set(state.units
      .filter((cargo) => cargo.transportedByUnitId === target.id || cargo.dockedOnCarrierId === target.id)
      .map((cargo) => cargo.id));
    state.units = state.units.filter((unit) => unit.id !== marine.id && !lostCargo.has(unit.id));
    if (target.carryingFlagOwner) {
      // A captured ship drops any flag it was carrying where it lies.
      const flag = (state.flags || []).find((candidate) => candidate.carriedByUnitId === target.id);
      if (flag) {
        flag.carriedByUnitId = undefined;
        flag.row = target.row;
        flag.col = target.col;
      }
      target.carryingFlagOwner = undefined;
    }
    target.owner = marine.owner;
    target.hasActed = true;
    target.movedThisTurn = true;
    target.attackedThisTurn = true;
    target.remainingMove = undefined;
    target.submerged = false;
    target.capturedFrom = previousOwner;
    state.log.push(`Player ${marine.owner} marines boarded and captured Player ${previousOwner} ${target.type}${target.name ? ` (${formatShipName(target)})` : ''}.`);
    return { ok: true, creditUnitId: carrierOfMarine?.id || null, previousOwner };
  }

  /** Veteran bonus dice: +1 at 3 kills, +2 at 6. */
  const VETERAN_KILLS = 3;
  const ACE_KILLS = 6;
  function getVeteranDiceBonus(unit) {
    const kills = (unit && unit.kills) || 0;
    if (kills >= ACE_KILLS) return 2;
    if (kills >= VETERAN_KILLS) return 1;
    return 0;
  }

  /* ---------- Air-defense cruiser ----------
   * Its radar sees enemy aircraft within 2 squares, stealth included: its side
   * can target them from range and they lose their immunity to return fire.
   * Before an enemy aircraft's strike lands, each cruiser within 2 squares of
   * the attacker takes a free shot at it (50%), up to 2 shots per enemy turn.
   * A plane shot down never delivers its strike. */
  const CRUISER_RADAR = 2;
  // No limit: an air-defence cruiser fires on every aircraft that strikes in its radar, all turn.
  const CRUISER_INTERCEPTS_PER_TURN = Infinity;
  const CRUISER_INTERCEPT_HIT = 0.5;

  // A silent cruiser has no air-search radar: no radar coverage and no intercepts.
  function isActiveCruiser(unit) {
    return Boolean(unit) && unit.type === 'cruiser' && unit.hp > 0 && !unit.transportedByUnitId && !unit.dockedOnCarrierId && unit.radarOn !== false;
  }

  function distanceBetween(a, row, col) {
    return Math.abs(a.row - row) + Math.abs(a.col - col);
  }

  /** Is (row, col) inside the radar of a cruiser that isFriend(cruiser) accepts? */
  function hasCruiserRadarCoverage(state, isFriend, row, col) {
    return (state.units || []).some((unit) => isActiveCruiser(unit) && isFriend(unit) && distanceBetween(unit, row, col) <= CRUISER_RADAR);
  }

  // F-22 combat air patrol: a Raptor engages enemy aircraft that strike its own square
  // or a square next to it, before the strike lands. Stealth does not hide them from it.
  const F22_PATROL_RADIUS = 1;

  function isPatrollingRaptor(unit) {
    return Boolean(unit) && unit.type === 'f22' && unit.hp > 0 && !unit.dockedOnCarrierId && !unit.transportedByUnitId;
  }

  /**
   * Who fires at an aircraft before its strike lands: enemy cruisers whose radar covers
   * the attacker, and enemy F-22s on or next to the square being attacked (target).
   */
  function getInterceptingCruisers(state, aircraft, isEnemy, target = null) {
    if (!aircraft || !aircraft.isAircraft) return [];
    const turnKey = `${state.turn}:${state.activePlayer}`;
    return (state.units || []).filter((unit) => {
      if (unit.id === aircraft.id || !isEnemy(unit.owner, aircraft.owner)) return false;
      if (isActiveCruiser(unit)) {
        return distanceBetween(unit, aircraft.row, aircraft.col) <= CRUISER_RADAR &&
          (unit.interceptTurnKey !== turnKey || (unit.interceptsUsed || 0) < CRUISER_INTERCEPTS_PER_TURN);
      }
      return Boolean(target) && isPatrollingRaptor(unit) && distanceBetween(unit, target.row, target.col) <= F22_PATROL_RADIUS;
    });
  }

  /**
   * Fire every cruiser in range at the attacking aircraft. Changes state in place.
   * consumeFlare(state, unit, damage) returns true when flares soak the hit.
   * Returns the ids of attackers that were shot down before they could strike.
   */
  function interceptAircraft(state, attackers, isEnemy, consumeFlare, onShot, random = Math.random, target = null) {
    const downed = new Set();
    const turnKey = `${state.turn}:${state.activePlayer}`;
    (attackers || []).forEach((aircraft) => {
      getInterceptingCruisers(state, aircraft, isEnemy, target).forEach((cruiser) => {
        if (aircraft.hp <= 0) return;
        if (cruiser.interceptTurnKey !== turnKey) {
          cruiser.interceptTurnKey = turnKey;
          cruiser.interceptsUsed = 0;
        }
        cruiser.interceptsUsed += 1;
        if (onShot) onShot(cruiser, aircraft);
        const who = cruiser.type === 'f22'
          ? `Player ${cruiser.owner} F-22 on patrol`
          : `Player ${cruiser.owner} cruiser${cruiser.name ? ` ${formatShipName(cruiser)}` : ''}`;
        const target = `Player ${aircraft.owner} ${aircraft.type}`;
        if (random() >= CRUISER_INTERCEPT_HIT) {
          state.log.push(`Intercept: ${who} fired at the incoming ${target} and missed.`);
          return;
        }
        if (consumeFlare && consumeFlare(state, aircraft, 1)) {
          state.log.push(`Intercept: ${who} locked on, but ${target} burned flares.`);
          return;
        }
        aircraft.hp -= 1;
        if (aircraft.hp <= 0) {
          downed.add(aircraft.id);
          cruiser.kills = (cruiser.kills || 0) + 1;
          cruiser.killMarks = [...(cruiser.killMarks || []), aircraft.type].slice(-12);
          state.log.push(`Intercept: ${who} shot down ${target} before it could strike.`);
        } else {
          state.log.push(`Intercept: ${who} hit ${target} for 1 damage.`);
        }
      });
    });
    return downed;
  }

  /* ---------- Emissions control: ship radar on / off ---------- */
  // Surface ships carry search radar. Subs, aircraft, troops and NPCs do not.
  // SWCC boats are stealth craft: no search radar to light up or silence.
  const RADAR_SHIP_TYPES = new Set(['carrier', 'battleship', 'cruiser', 'destroyer', 'frigate', 'amphibious']);

  function hasShipRadar(unit) {
    return Boolean(unit) && RADAR_SHIP_TYPES.has(unit.type);
  }

  /** Radar is on unless the ship has been set silent. */
  function isRadarOn(unit) {
    return hasShipRadar(unit) && unit.radarOn !== false;
  }

  const radarTurnKey = (state) => `${state.turn}:${state.activePlayer}`;

  /** One switch per ship per turn: you can't light up, shoot, and go dark again. */
  function canSwitchRadar(state, unit) {
    return hasShipRadar(unit) && unit.hp > 0 && unit.radarSwitchTurnKey !== radarTurnKey(state);
  }

  /** Flip a ship's radar. Changes state in place. Returns false if not allowed. */
  function setRadar(state, unit, on) {
    if (!canSwitchRadar(state, unit) || isRadarOn(unit) === Boolean(on)) return false;
    unit.radarOn = Boolean(on);
    unit.radarSwitchTurnKey = radarTurnKey(state);
    return true;
  }

  /**
   * Gun range with radar: +1 if the firing ship's radar is on, -1 if off; and
   * +1 / -1 again when the target is a ship whose radar is on / off. Never below 1.
   * Only applies to ship guns (the firing unit must carry radar).
   */
  function applyRadarToGunRange(baseRange, attacker, target) {
    if (!hasShipRadar(attacker) || !(baseRange > 0)) return baseRange;
    let range = baseRange + (isRadarOn(attacker) ? 1 : -1);
    if (hasShipRadar(target)) range += isRadarOn(target) ? 1 : -1;
    return Math.max(1, range);
  }

  /** How far a unit sees in fog: radar on adds 1. */
  function getRadarSightBonus(unit) {
    return isRadarOn(unit) ? 1 : 0;
  }

  /** A lit ship is spotted from 1 further; a silent one only from 1 closer (always when adjacent). */
  function getSpotDistance(viewerRadius, target) {
    if (!hasShipRadar(target)) return viewerRadius;
    return Math.max(1, viewerRadius + (isRadarOn(target) ? 1 : -1));
  }

  // ------------------------------------------------------------------
  // Special weapons: one loaded store per aircraft or cruiser, fired once and
  // reloaded at the shipyard. The SM-6 is a two-missile salvo: two different targets.
  // ------------------------------------------------------------------
  const SPECIAL_WEAPONS = {
    cruiser: {
      key: 'sm6', name: 'SM-6', label: 'SM-6 salvo', charges: 2, range: 5, dice: 1, maxDamage: 1,
      targets: 'surface', projectile: 'sm6', reloadCost: 3, salvo: true,
      summary: 'Two SM-6 missiles at two different ships up to 5 away: 1 die and 1 damage each, no return fire.',
    },
    plane: {
      key: 'harpoon', name: 'Harpoon', label: 'Harpoon', charges: 1, range: 2, dice: 0, autoDamage: 1,
      targets: 'surface', projectile: 'harpoon', reloadCost: 2,
      summary: 'An anti-ship missile at a ship up to 2 away: 1 damage that always lands, no return fire.',
    },
    stealth_bomber: {
      key: 'jassm', name: 'JASSM', label: 'JASSM salvo', charges: 1, range: 5, dice: 3,
      targets: 'surface', projectile: 'jassm', reloadCost: 4,
      summary: 'Stealthy cruise missiles: 3 dice at a ship up to 5 away, no return fire.',
    },
    f35: {
      key: 'sensor_link', name: 'Sensor link', label: 'Sensor link', charges: 1, range: 3, dice: 0,
      targets: 'any', link: true, reloadCost: 2,
      summary: 'Marks an enemy up to 3 away: every friendly attack on it this turn rolls +1 die. Does not use the F-35\'s own attack.',
    },
  };

  function getSpecialWeapon(unit) {
    return (unit && SPECIAL_WEAPONS[unit.type]) || null;
  }

  function getSpecialWeaponCharges(type) {
    return SPECIAL_WEAPONS[type]?.charges || 0;
  }

  function specialTurnKey(state) {
    return `${state.turn}:${state.activePlayer}`;
  }

  function isSpecialTargetType(weapon, target) {
    if (!target || target.hp <= 0 || target.dockedOnCarrierId || target.transportedByUnitId) return false;
    if (['mine', 'flag_bridge', 'iceberg'].includes(target.type)) return false;
    if (weapon.targets === 'air') return Boolean(target.isAircraft);
    if (weapon.targets === 'surface') return !target.isAircraft && !(target.type === 'submarine' && target.submerged);
    return true;
  }

  /** True when this unit could fire its special now (ammo, turn, and its attack unused). */
  function canFireSpecial(state, unit, canAttackNow) {
    const weapon = getSpecialWeapon(unit);
    if (!weapon || !state || state.phase !== 'action' || unit.owner !== state.activePlayer) return false;
    if ((unit.specialCharges || 0) <= 0 || unit.dockedOnCarrierId || unit.transportedByUnitId) return false;
    if (weapon.link) return true;
    // The second SM-6 of a salvo may follow the first in the same turn.
    if (weapon.salvo && unit.specialTurnKey === specialTurnKey(state)) return true;
    return Boolean(canAttackNow(unit));
  }

  function getSpecialTargets(state, unit, ctx) {
    const weapon = getSpecialWeapon(unit);
    if (!weapon || !canFireSpecial(state, unit, ctx.canAttackNow)) return [];
    const already = unit.specialTurnKey === specialTurnKey(state) ? (unit.specialTargetIds || []) : [];
    return state.units.filter((target) => {
      if (!ctx.isEnemy(unit.owner, target.owner) || !isSpecialTargetType(weapon, target)) return false;
      if (already.includes(target.id)) return false;
      if (ctx.isVisible && !ctx.isVisible(unit.owner, target)) return false;
      // Stealthy targets: next door only, unless a drone or (aircraft) cruiser radar strips them.
      if (ctx.isStealthBlocked && ctx.isStealthBlocked(unit, target)) return false;
      // Zombie fleets only strike next door, missiles included (as their guns, torpedoes, Tomahawks).
      if (ctx.isZombie && ctx.isZombie(unit.owner) && Math.abs(target.row - unit.row) + Math.abs(target.col - unit.col) > 1) return false;
      return Math.abs(target.row - unit.row) + Math.abs(target.col - unit.col) <= weapon.range;
    });
  }

  /**
   * Fires a unit's special weapon on a cloned state. ctx: isEnemy(a, b), isVisible,
   * canAttackNow(unit), hitChance(attacker, target), consumeFlare(state, unit, damage),
   * removeDestroyed(state), markAttacked(state, unit), random(); optional isZombie(owner) and
   * infect(state, actor, target) for zombie mode. Returns an error string
   * or null.
   */
  function fireSpecial(state, actorId, targetId, ctx) {
    const actor = state.units.find((unit) => unit.id === actorId);
    const target = state.units.find((unit) => unit.id === targetId);
    const weapon = getSpecialWeapon(actor);
    if (!actor || !target || !weapon) return 'That special weapon is not available.';
    if (!getSpecialTargets(state, actor, ctx).some((unit) => unit.id === targetId)) {
      return `${weapon.label}: no valid target there.`;
    }
    const key = specialTurnKey(state);
    const firstOfTurn = actor.specialTurnKey !== key;
    actor.specialCharges = Math.max(0, (actor.specialCharges || 0) - 1);
    actor.specialTargetIds = [...(firstOfTurn ? [] : actor.specialTargetIds || []), target.id];
    actor.specialTurnKey = key;

    if (weapon.link) {
      state.sensorLinks = [...(state.sensorLinks || []).filter((link) => link.turnKey === key), { targetId: target.id, side: actor.owner, turnKey: key }];
      state.log.push(`Player ${actor.owner} ${actor.type} sensor-linked Player ${target.owner} ${target.type}: friendly attacks on it roll +1 die this turn.`);
      state.pendingProjectileAnimations = [...(state.pendingProjectileAnimations || []), {
        type: 'link', attackerRow: actor.row, attackerCol: actor.col, targetRow: target.row, targetCol: target.col,
        attackerOwner: actor.owner, targetOwner: target.owner, missed: false,
      }];
      return null;
    }

    let hits = 0;
    const chance = ctx.hitChance(actor, target);
    const rolls = [];
    if (weapon.autoDamage) hits = weapon.autoDamage; // Harpoon: no roll, it always lands.
    for (let die = 0; die < weapon.dice; die += 1) {
      const roll = ctx.random();
      rolls.push(roll);
      if (roll >= chance) hits += 1;
    }
    const damage = Math.min(hits, weapon.maxDamage || hits);
    state.log.push(`Player ${actor.owner} fired ${weapon.label === 'SM-6 salvo' ? 'an SM-6' : `a ${weapon.label}`} from ${actor.type} at Player ${target.owner} ${target.type}.`);
    rolls.forEach((roll, index) => state.log.push(`${weapon.name} roll ${index + 1}: ${roll >= chance ? 'hit' : 'miss'} (${roll.toFixed(2)}).`));
    if (weapon.autoDamage) state.log.push(`${weapon.name}: automatic hit.`);
    for (let shot = 0; shot < Math.max(1, weapon.dice); shot += 1) {
      state.pendingProjectileAnimations = [...(state.pendingProjectileAnimations || []), {
        type: weapon.projectile, attackerRow: actor.row, attackerCol: actor.col, targetRow: target.row, targetCol: target.col,
        attackerOwner: actor.owner, targetOwner: target.owner, missed: shot >= hits, sequenceIndex: shot, sequenceCount: Math.max(1, weapon.dice),
      }];
    }
    // Missiles like any other: destroyers sharing a non-destroyer target's tile take the hits
    // first, one at a time while afloat; only what they can't soak reaches the target.
    const soakedEscortIds = [];
    const reaching = damage > 0 ? soakHitsWithEscorts(state, target, damage, {
      includeTarget: false,
      onAbsorb: (escort, count) => {
        soakedEscortIds.push(escort.id);
        actor.damageDealt = (actor.damageDealt || 0) + count;
        state.log.push(`Escort rule: destroyer ${escort.id} absorbed ${count} ${weapon.name} damage.`);
      },
    }) : 0;
    soakedEscortIds.forEach((escortId) => {
      const escort = state.units.find((unit) => unit.id === escortId);
      if (!escort || escort.hp > 0) return;
      state.log.push(`Player ${escort.owner} destroyer was destroyed.`);
      actor.kills = (actor.kills || 0) + 1;
      actor.killMarks = [...(actor.killMarks || []), escort.type].slice(-12);
    });
    let landed = 0;
    if (reaching > 0 && !ctx.consumeFlare(state, target, reaching)) {
      landed = Math.min(reaching, Math.max(0, target.hp));
      target.hp -= reaching;
      state.log.push(`Player ${actor.owner} ${actor.type} hit Player ${target.owner} ${target.type} for ${reaching} damage.`);
    } else if (reaching > 0) {
      state.log.push(`Player ${target.owner} ${target.type} burned flares and escaped the ${weapon.name}.`);
    }
    // A zombie's kill rises as a zombie, as with its guns (ctx.infect returns true when it did).
    const originalOwner = target.owner;
    if (target.hp <= 0 && ctx.infect && ctx.infect(state, actor, target)) {
      state.log.push(`Player ${actor.owner} ${actor.type} infected Player ${originalOwner} ${target.type}.`);
      actor.kills = (actor.kills || 0) + 1;
      actor.killMarks = [...(actor.killMarks || []), target.type].slice(-12);
    } else if (target.hp <= 0) {
      state.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
      actor.kills = (actor.kills || 0) + 1;
      actor.killMarks = [...(actor.killMarks || []), target.type].slice(-12);
    }
    if (landed > 0) actor.damageDealt = (actor.damageDealt || 0) + landed;
    state.log.push('Counterattack: none (stand-off weapon).');
    if (firstOfTurn) ctx.markAttacked(state, actor);
    ctx.removeDestroyed(state);
    return null;
  }

  /** +1 die when attacking a target that a friendly F-35 has sensor-linked this turn. */
  function getSensorLinkBonus(state, attacker, target, isAllied) {
    if (!state || !attacker || !target || !state.sensorLinks) return 0;
    const key = specialTurnKey(state);
    return state.sensorLinks.some((link) => link.turnKey === key && link.targetId === target.id && isAllied(link.side, attacker.owner)) ? 1 : 0;
  }

  function isSensorLinked(state, target) {
    if (!state?.sensorLinks || !target) return false;
    const key = specialTurnKey(state);
    return state.sensorLinks.some((link) => link.turnKey === key && link.targetId === target.id);
  }

  /*
   * The battle log grows by a few lines every action and used to be kept forever:
   * long games sent, stored and re-rendered thousands of lines. Keep the newest
   * LOG_KEEP lines once it passes LOG_MAX; logTrimmed counts what was cut, so
   * "what's new since the last state" still works across a trim.
   */
  /*
   * What each unit actually shoots with: the name shown on the battle card and
   * the projectile the board animates. Both engines use this, so online and
   * local games look the same.
   */
  function getBasicAttackWeapon(attacker, target, options = {}) {
    const air = Boolean(target?.isAircraft);
    const sub = target?.type === 'submarine';
    const onLand = Boolean(options.targetOnLand);
    const distance = attacker && target && Number.isFinite(attacker.row) && Number.isFinite(target.row)
      ? Math.abs(attacker.row - target.row) + Math.abs(attacker.col - target.col)
      : null;
    switch (attacker?.type) {
      case 'battleship': return { name: 'Railgun', projectile: 'railgun' };
      case 'destroyer': return sub ? { name: 'ASROC torpedo', projectile: 'mk54' } : { name: '5-inch gun', projectile: 'shell' };
      case 'cruiser': return air ? { name: 'SM-2 missile', projectile: 'sm2' } : { name: '5-inch gun', projectile: 'shell' };
      case 'frigate': return sub ? { name: 'Mk 54 torpedo', projectile: 'mk54' } : { name: '57 mm gun', projectile: 'autocannon' };
      // The big-deck amphib fights with its embarked Viper gunships ashore and Phalanx at sea.
      case 'amphibious':
        if (air) return { name: 'RAM missile', projectile: 'essm' };
        return onLand ? { name: 'Viper rocket run', projectile: 'hydra' } : { name: 'Phalanx CIWS', projectile: 'ciws' };
      case 'carrier': return sub ? { name: 'Helo torpedo', projectile: 'mk54' } : { name: 'Sea Sparrow', projectile: 'essm' };
      // Close in it fires a Mk 48; further out a Sub-Harpoon breaks the surface and skims in.
      case 'submarine':
        return distance !== null && distance > 2
          ? { name: 'Sub-Harpoon', projectile: 'subharpoon' }
          : { name: 'Mk 48 torpedo', projectile: 'heavytorpedo' };
      case 'swcc': return { name: 'Twin .50 cal', projectile: 'bullets' };
      case 'plane': return air ? { name: 'AIM-9X Sidewinder', projectile: 'aam' } : { name: 'Maverick missile', projectile: 'agm' };
      case 'f35': return air ? { name: 'AIM-120 AMRAAM', projectile: 'aam' } : { name: 'StormBreaker bomb', projectile: 'glidebomb' };
      case 'f22': return air ? { name: 'AIM-120 AMRAAM', projectile: 'aam' } : { name: 'Small Diameter Bomb', projectile: 'glidebomb' };
      case 'stealth_bomber': return { name: 'JDAM bombs', projectile: 'bomb' };
      case 'helicopter': return sub ? { name: 'Mk 54 torpedo', projectile: 'mk54' } : { name: 'Hellfire missile', projectile: 'hellfire' };
      case 'marine': return { name: 'Rifle fire', projectile: 'rifles' };
      case 'marine_raider': return { name: 'Carl Gustaf rocket', projectile: 'rocket' };
      case 'seal': return { name: 'Suppressed carbines', projectile: 'rifles' };
      case 'tower': return { name: 'Coastal gun', projectile: 'shell' };
      case 'pirate': return { name: 'Deck guns', projectile: 'autocannon' };
      default: return { name: 'Guns', projectile: 'bullets' };
    }
  }
  /** Rapid-fire weapons animate three rounds per die. */
  function getProjectilesPerDie(type) {
    if (type === 'ciws') return 5;
    if (type === 'hydra') return 2;
    return type === 'bullets' || type === 'rifles' || type === 'autocannon' ? 3 : 1;
  }
  /** The missile an interceptor fires at an incoming aircraft. */
  function getInterceptProjectile(shooter) {
    return shooter?.type === 'f22' ? 'aam' : 'sm2';
  }

  const LOG_MAX = 600;
  const LOG_KEEP = 400;
  function trimLog(state) {
    if (!state || !Array.isArray(state.log) || state.log.length <= LOG_MAX) return false;
    const cut = state.log.length - LOG_KEEP;
    state.log = state.log.slice(cut);
    state.logTrimmed = (state.logTrimmed || 0) + cut;
    return true;
  }
  /** Log lines added between two states, even if the log was trimmed in between. */
  function getNewLogLines(previousState, nextState) {
    const next = nextState?.log || [];
    if (!previousState) return next;
    const seenTotal = (previousState.logTrimmed || 0) + (previousState.log || []).length;
    const start = seenTotal - (nextState.logTrimmed || 0);
    return start <= 0 ? next : next.slice(start);
  }

  return {
    getBasicAttackWeapon,
    getInterceptProjectile,
    getProjectilesPerDie,
    trimLog,
    getNewLogLines,
    SPECIAL_WEAPONS,
    getSpecialWeapon,
    getSpecialWeaponCharges,
    canFireSpecial,
    getSpecialTargets,
    fireSpecial,
    getSensorLinkBonus,
    isSensorLinked,
    soakHitsWithEscorts,
    recordAttackCredit,
    RADAR_SHIP_TYPES,
    hasShipRadar,
    isRadarOn,
    canSwitchRadar,
    setRadar,
    applyRadarToGunRange,
    getRadarSightBonus,
    getSpotDistance,
    hasCruiserRadarCoverage,
    getInterceptingCruisers,
    interceptAircraft,
    CRUISER_RADAR,
    F22_PATROL_RADIUS,
    CRUISER_INTERCEPTS_PER_TURN,
    getVeteranDiceBonus,
    SHIP_NAMES,
    formatShipName,
    assignShipNames,
    creditCombat,
    canUnitRam,
    getRamTargets,
    previewRam,
    applyRam,
    canUnitBoard,
    getBoardTargets,
    applyBoarding,
    applyMarineLandings,
    islandNeedsMarinesToBuild,
  };
});
