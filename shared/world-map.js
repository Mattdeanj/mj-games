/* World map: a classic world-conquest board laid out on the 34x34 sea grid.
 * Each letter is one land territory; '.' is open water. Land territories
 * act as single big "tiles" for troops (moving inside a territory is free,
 * crossing a border costs one move), while ships use the square sea grid.
 * Shared by the server (require) and the browser (window.WorldMap).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WorldMap = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const GRID_SIZE = 34;
  const ROWS = {
    7: "...........cccc...................",
    8: ".aaabbbbbb..cccc.....ooo.AABBBCCDD",
    9: ".aaabbbbbbb..ccc....oooo.AABBBCCDD",
    10: ".aaaddddeeeff.c.nn...ooo.AABBBCCDD",
    11: "..aaddddeeefff.......ootAABBEECDD.",
    12: "....ddddeeefff...pp.qqttAAAEEEED..",
    13: "....gggghhhhff...pp.qqttAAAFFFF..G",
    14: "....gggghhhh........qqtttHHFFFF..G",
    15: ".....ggghhhh......rrsssttHHHKKKK.G",
    16: "......gghhh.......rrsss.IIHHKKKKK.",
    17: ".......iii........rr....IIIKKKKK..",
    18: "........iii......uuuuvvvIIJJKKLL..",
    19: ".........iii.....uuuuuwwwIIJJJLLL.",
    20: "..........jjjj....uuuxwwww.JJJ.LL.",
    21: "..........jjjjj...xxxxwww...J.....",
    22: ".........kkllll....xxxwww.....MM..",
    23: ".........kkllll....yyyy.zz....M.NN",
    24: ".........kkklll....yyyy.zz........",
    25: "..........kmlll....yyy........OOP.",
    26: "..........mmm.......y........OOPPP",
    27: "..........mmm................OOOPP",
    28: "...........mm................OOPPP",
    29: "...........m......................",
  };
  const LEGEND = {
    "a": {"id": "alaska", "name": "Alaska", "continent": "north-america", "abbr": "AK", "value": 1},
    "b": {"id": "northwest", "name": "Northwest Territory", "continent": "north-america", "abbr": "NWT", "value": 1},
    "c": {"id": "greenland", "name": "Greenland", "continent": "north-america", "abbr": "GR", "value": 2},
    "d": {"id": "alberta", "name": "Alberta", "continent": "north-america", "abbr": "AB", "value": 1},
    "e": {"id": "ontario", "name": "Ontario", "continent": "north-america", "abbr": "ON", "value": 2},
    "f": {"id": "quebec", "name": "Quebec", "continent": "north-america", "abbr": "QC", "value": 1},
    "g": {"id": "western_us", "name": "Western United States", "continent": "north-america", "abbr": "WUS", "value": 1},
    "h": {"id": "eastern_us", "name": "Eastern United States", "continent": "north-america", "abbr": "EUS", "value": 1},
    "i": {"id": "central_america", "name": "Central America", "continent": "north-america", "abbr": "CA", "value": 1},
    "j": {"id": "venezuela", "name": "Venezuela", "continent": "south-america", "abbr": "VE", "value": 1},
    "k": {"id": "peru", "name": "Peru", "continent": "south-america", "abbr": "PE", "value": 1},
    "l": {"id": "brazil", "name": "Brazil", "continent": "south-america", "abbr": "BR", "value": 2},
    "m": {"id": "argentina", "name": "Argentina", "continent": "south-america", "abbr": "AR", "value": 1},
    "n": {"id": "iceland", "name": "Iceland", "continent": "europe", "abbr": "IC", "value": 1},
    "o": {"id": "scandinavia", "name": "Scandinavia", "continent": "europe", "abbr": "SC", "value": 1},
    "p": {"id": "great_britain", "name": "Great Britain", "continent": "europe", "abbr": "GB", "value": 1},
    "q": {"id": "northern_europe", "name": "Northern Europe", "continent": "europe", "abbr": "NE", "value": 1},
    "r": {"id": "western_europe", "name": "Western Europe", "continent": "europe", "abbr": "WE", "value": 1},
    "s": {"id": "southern_europe", "name": "Southern Europe", "continent": "europe", "abbr": "SE", "value": 1},
    "t": {"id": "ukraine", "name": "Ukraine", "continent": "europe", "abbr": "UKR", "value": 2},
    "u": {"id": "north_africa", "name": "North Africa", "continent": "africa", "abbr": "NAF", "value": 2},
    "v": {"id": "egypt", "name": "Egypt", "continent": "africa", "abbr": "EG", "value": 1},
    "w": {"id": "east_africa", "name": "East Africa", "continent": "africa", "abbr": "EAF", "value": 2},
    "x": {"id": "congo", "name": "Congo", "continent": "africa", "abbr": "CG", "value": 1},
    "y": {"id": "south_africa", "name": "South Africa", "continent": "africa", "abbr": "SAF", "value": 2},
    "z": {"id": "madagascar", "name": "Madagascar", "continent": "africa", "abbr": "MD", "value": 1},
    "A": {"id": "ural", "name": "Ural", "continent": "asia", "abbr": "UR", "value": 1},
    "B": {"id": "siberia", "name": "Siberia", "continent": "asia", "abbr": "SI", "value": 2},
    "C": {"id": "yakutsk", "name": "Yakutsk", "continent": "asia", "abbr": "YA", "value": 1},
    "D": {"id": "kamchatka", "name": "Kamchatka", "continent": "asia", "abbr": "KA", "value": 2},
    "E": {"id": "irkutsk", "name": "Irkutsk", "continent": "asia", "abbr": "IR", "value": 1},
    "F": {"id": "mongolia", "name": "Mongolia", "continent": "asia", "abbr": "MO", "value": 1},
    "G": {"id": "japan", "name": "Japan", "continent": "asia", "abbr": "JP", "value": 1},
    "H": {"id": "afghanistan", "name": "Afghanistan", "continent": "asia", "abbr": "AFG", "value": 1},
    "I": {"id": "middle_east", "name": "Middle East", "continent": "asia", "abbr": "ME", "value": 1},
    "J": {"id": "india", "name": "India", "continent": "asia", "abbr": "IN", "value": 1},
    "K": {"id": "china", "name": "China", "continent": "asia", "abbr": "CH", "value": 2},
    "L": {"id": "siam", "name": "Siam", "continent": "asia", "abbr": "SM", "value": 1},
    "M": {"id": "indonesia", "name": "Indonesia", "continent": "australia", "abbr": "ID", "value": 1},
    "N": {"id": "new_guinea", "name": "New Guinea", "continent": "australia", "abbr": "NG", "value": 1},
    "O": {"id": "western_australia", "name": "Western Australia", "continent": "australia", "abbr": "WA", "value": 1},
    "P": {"id": "eastern_australia", "name": "Eastern Australia", "continent": "australia", "abbr": "EA", "value": 1},
  };
  const CONTINENTS = {
    'north-america': { name: 'North America', color: '#e2c24a', label: { row: 5, col: 2 } },
    'south-america': { name: 'South America', color: '#d8663b', label: { row: 31, col: 1.5 } },
    europe: { name: 'Europe', color: '#6d8fd0', label: { row: 6, col: 17 } },
    africa: { name: 'Africa', color: '#c38b4c', label: { row: 28, col: 17 } },
    asia: { name: 'Asia', color: '#7da75a', label: { row: 6, col: 26 } },
    australia: { name: 'Australia', color: '#9a6ab8', label: { row: 30.8, col: 26 } },
  };
  // Classic dashed sea routes, purely decorative (troops still need a ship).
  const SEA_ROUTES = [
    ['greenland', 'northwest'], ['greenland', 'quebec'], ['greenland', 'iceland'],
    ['iceland', 'great_britain'], ['iceland', 'scandinavia'], ['great_britain', 'northern_europe'],
    ['great_britain', 'western_europe'], ['brazil', 'north_africa'], ['east_africa', 'madagascar'],
    ['south_africa', 'madagascar'], ['siam', 'indonesia'], ['indonesia', 'new_guinea'],
    ['indonesia', 'western_australia'], ['new_guinea', 'eastern_australia'], ['japan', 'kamchatka'],
    ['japan', 'mongolia'], ['alaska', '<west'], ['kamchatka', '>east'],
  ];
  const SHIPYARDS = { 1: { row: 17, col: 1 }, 2: { row: 17, col: 32 } };

  let territories = null;
  function buildTerritories() {
    if (territories) return territories;
    const byLetter = {};
    Object.keys(ROWS).forEach((rowKey) => {
      const row = Number(rowKey);
      ROWS[rowKey].split('').forEach((letter, col) => {
        if (letter === '.') return;
        (byLetter[letter] = byLetter[letter] || []).push({ row, col });
      });
    });
    territories = Object.keys(LEGEND).map((letter) => {
      const info = LEGEND[letter];
      const cells = byLetter[letter] || [];
      const centerRow = cells.reduce((sum, cell) => sum + cell.row, 0) / cells.length;
      const centerCol = cells.reduce((sum, cell) => sum + cell.col, 0) / cells.length;
      // Anchor: the cell closest to the territory's middle (labels, captures).
      const anchor = cells.slice().sort((a, b) =>
        Math.hypot(a.row - centerRow, a.col - centerCol) - Math.hypot(b.row - centerRow, b.col - centerCol))[0];
      return {
        territoryId: info.id,
        territoryName: info.name,
        territoryAbbr: info.abbr,
        continent: info.continent,
        value: info.value,
        row: anchor.row,
        col: anchor.col,
        labelRow: centerRow,
        labelCol: centerCol,
        cells,
      };
    });
    return territories;
  }

  function getTerritories() {
    return buildTerritories().map((territory) => ({
      territoryId: territory.territoryId,
      territoryName: territory.territoryName,
      territoryAbbr: territory.territoryAbbr,
      continent: territory.continent,
      value: territory.value,
      row: territory.row,
      col: territory.col,
      cells: territory.cells.map((cell) => ({ row: cell.row, col: cell.col })),
    }));
  }

  /* ---------- Territory lookups on a live game state ---------- */
  const lookupCache = new WeakMap();
  function getCellTerritoryLookup(state) {
    const islands = state && state.islands;
    if (!islands) return null;
    let entry = lookupCache.get(islands);
    if (!entry) {
      const byKey = new Map();
      const adjacency = new Map();
      let isWorld = false;
      islands.forEach((island) => {
        if (!island.territoryId || !island.continent) return;
        isWorld = true;
        (island.cells || []).forEach((cell) => byKey.set(cell.row + ',' + cell.col, island.territoryId));
      });
      byKey.forEach((territoryId, key) => {
        const [row, col] = key.split(',').map(Number);
        // Borders count only where territories share an edge, not a corner.
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => {
          const other = byKey.get((row + dr) + ',' + (col + dc));
          if (!other || other === territoryId) return;
          if (!adjacency.has(territoryId)) adjacency.set(territoryId, new Set());
          adjacency.get(territoryId).add(other);
        });
      });
      entry = { isWorld, byKey, adjacency };
      lookupCache.set(islands, entry);
    }
    return entry.isWorld ? entry : null;
  }

  function getTerritoryAt(state, row, col) {
    const lookup = getCellTerritoryLookup(state);
    return lookup ? lookup.byKey.get(row + ',' + col) || null : null;
  }

  const TROOP_TYPES = new Set(['marine', 'marine_raider', 'seal']);

  /** Step cost for troops walking over land: 0 inside a territory, 1 across a border. */
  function getLandStepCost(unit, fromRow, fromCol, toRow, toCol, state) {
    if (!unit || !TROOP_TYPES.has(unit.type) || unit.transportedByUnitId) return null;
    const from = getTerritoryAt(state, fromRow, fromCol);
    const to = getTerritoryAt(state, toRow, toCol);
    if (!from || !to) return null;
    if (from === to) return 0;
    // Crossing a border diagonally (corner to corner) is not a shared border.
    return Math.abs(fromRow - toRow) === 1 && Math.abs(fromCol - toCol) === 1 ? 2 : 1;
  }

  /**
   * Troops on land fight anything on land in their own or a bordering
   * territory, however many squares apart, like neighbouring Risk territories.
   */
  function getTerritoryAttackRange(unit, target, state) {
    if (!unit || !target || !state || !TROOP_TYPES.has(unit.type) || unit.transportedByUnitId) return null;
    const lookup = getCellTerritoryLookup(state);
    if (!lookup) return null;
    const from = lookup.byKey.get(unit.row + ',' + unit.col);
    const to = lookup.byKey.get(target.row + ',' + target.col);
    if (!from || !to) return null;
    if (from !== to && !(lookup.adjacency.get(from) && lookup.adjacency.get(from).has(to))) return null;
    return Math.abs(unit.row - target.row) + Math.abs(unit.col - target.col);
  }

  return {
    GRID_SIZE,
    ROWS,
    CONTINENTS,
    SEA_ROUTES,
    SHIPYARDS,
    getTerritories,
    getCellTerritoryLookup,
    getTerritoryAt,
    getLandStepCost,
    getTerritoryAttackRange,
  };
});
