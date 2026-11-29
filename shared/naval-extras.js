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

  /** Cruisers that would fire at an aircraft attacking from (row, col), with shots left this turn. */
  function getInterceptingCruisers(state, aircraft, isEnemy) {
    if (!aircraft || !aircraft.isAircraft) return [];
    const turnKey = `${state.turn}:${state.activePlayer}`;
    return (state.units || []).filter((unit) =>
      isActiveCruiser(unit) &&
      isEnemy(unit.owner, aircraft.owner) &&
      distanceBetween(unit, aircraft.row, aircraft.col) <= CRUISER_RADAR &&
      (unit.interceptTurnKey !== turnKey || (unit.interceptsUsed || 0) < CRUISER_INTERCEPTS_PER_TURN));
  }

  /**
   * Fire every cruiser in range at the attacking aircraft. Changes state in place.
   * consumeFlare(state, unit, damage) returns true when flares soak the hit.
   * Returns the ids of attackers that were shot down before they could strike.
   */
  function interceptAircraft(state, attackers, isEnemy, consumeFlare, onShot, random = Math.random) {
    const downed = new Set();
    const turnKey = `${state.turn}:${state.activePlayer}`;
    (attackers || []).forEach((aircraft) => {
      getInterceptingCruisers(state, aircraft, isEnemy).forEach((cruiser) => {
        if (aircraft.hp <= 0) return;
        if (cruiser.interceptTurnKey !== turnKey) {
          cruiser.interceptTurnKey = turnKey;
          cruiser.interceptsUsed = 0;
        }
        cruiser.interceptsUsed += 1;
        if (onShot) onShot(cruiser, aircraft);
        const who = `Player ${cruiser.owner} cruiser${cruiser.name ? ` ${formatShipName(cruiser)}` : ''}`;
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
  const RADAR_SHIP_TYPES = new Set(['carrier', 'battleship', 'cruiser', 'destroyer', 'frigate', 'swcc', 'amphibious']);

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

  return {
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
  };
});
