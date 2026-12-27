import type { FactionId, RoomKind, RunNode, RunTree } from "./types";

type Random = () => number;

const pick = (max: number, random: Random) => Math.floor(random() * max);

function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

type Layout = { links: number[][]; score: number };

/** Every monotone walk covers both rows: advance the source, target, or both. */
function layerLayouts(sources: number, targets: number): Layout[] {
  const results: Layout[] = [];
  const rows: number[][] = Array.from({ length: sources }, () => []);
  const incoming: number[] = Array(targets).fill(0);
  function visit(source: number, target: number, distance: number) {
    if (rows[source]!.length >= 3 || incoming[target]! >= 3) return;
    const separation = Math.abs((source + 1) / (sources + 1) - (target + 1) / (targets + 1));
    if (separation > 0.35) return;
    rows[source]!.push(target);
    incoming[target]!++;
    const travel = distance + separation ** 2;
    if (source === sources - 1 && target === targets - 1) {
      const branches = rows.filter(row => row.length > 1).length;
      const merges = incoming.filter(count => count > 1).length;
      const triples = rows.filter(row => row.length === 3).length + incoming.filter(count => count === 3).length;
      results.push({ links: rows.map(row => [...row]), score: 1.5 * branches + 0.9 * merges - 0.6 * triples - 2 * travel });
    } else {
      if (source + 1 < sources) visit(source + 1, target, travel);
      if (target + 1 < targets) visit(source, target + 1, travel);
      if (source + 1 < sources && target + 1 < targets) visit(source + 1, target + 1, travel);
    }
    rows[source]!.pop();
    incoming[target]!--;
  }
  visit(0, 0, 0);
  return results;
}

const LAYOUTS = new Map([2, 3, 4].flatMap(sources => [2, 3, 4].map(targets =>
  [sources * 10 + targets, layerLayouts(sources, targets)] as const)));

function weighted<T>(choices: readonly T[], weights: readonly number[], random: Random): T {
  let threshold = random() * weights.reduce((total, weight) => total + weight, 0);
  for (const [index, choice] of choices.entries()) {
    threshold -= weights[index]!;
    if (threshold < 0) return choice;
  }
  return choices.at(-1)!;
}

function wireNonCrossingLevels(levels: RunNode[][], random: Random) {
  const boss = levels[9]![0]!;
  const approach = levels[8]!;
  for (const node of approach) node.links.push(boss.id);

  // Work backwards so a narrow exit can be balanced by an earlier choice.
  // The boss entrance is compulsory and does not start a forced-route streak.
  let forced = approach.map(() => 0);
  let futureBranches = approach.map(() => 0);
  for (let index = 7; index >= 0; index--) {
    const from = levels[index]!, to = levels[index + 1]!;
    const layouts = LAYOUTS.get(from.length * 10 + to.length)!;
    const weights = layouts.map(layout => {
      const penalty = layout.links.reduce((sum, row) => {
        if (row.length > 1) return sum;
        const child = row[0]!;
        return sum + 0.37 * forced[child]! + 2 * Math.max(0, forced[child]! - 1)
          + 0.13 * Math.max(0, 3 - futureBranches[child]!);
      }, 0);
      return Math.exp(layout.score - penalty);
    });
    const { links } = weighted(layouts, weights, random);
    forced = links.map(row => row.length > 1 ? 0 : 1 + forced[row[0]!]!);
    futureBranches = links.map(row => Number(row.length > 1) + Math.min(...row.map(child => futureBranches[child]!)));
    for (const [source, row] of links.entries()) from[source]!.links = row.map(target => to[target]!.id);
  }
}

function shuffled<T>(entries: readonly T[], random: Random): T[] {
  const result = [...entries];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = pick(index + 1, random);
    [result[index], result[other]] = [result[other]!, result[index]!];
  }
  return result;
}

/** Replace at most one ordinary fight per eligible level. */
export function placeSpecial(
  levels: RunNode[][],
  kind: RoomKind,
  amount: number,
  eligible: readonly number[],
  random: Random = Math.random,
  chooseRoom = (rooms: RunNode[]) => rooms[pick(rooms.length, random)]!,
) {
  if (amount <= 0) return;
  let placed = 0;
  for (const floor of shuffled([...new Set(eligible)], random)) {
    const free = levels[floor - 1]?.filter((node) => node.kind === "fight");
    if (!free?.length) continue;
    chooseRoom(free).kind = kind;
    if (++placed >= amount) break;
  }
}

const SPECIAL_LEVELS = [2, 3, 4, 5, 6, 7, 8, 9];
const DEEP_LEVELS = SPECIAL_LEVELS.slice(2);

/** Build a connected ten-level scout map with irregular, replayable branches. */
export function createRunTree(faction: FactionId, seed = pick(2 ** 32, Math.random)): RunTree {
  const random = seededRandom(seed);
  const levels: RunNode[][] = Array.from({ length: 10 }, (_, index) => {
    const level = index + 1;
    const count = level === 10 ? 1 : 2 + pick(3, random);
    const kind: RoomKind = level === 10 ? "boss" : "fight";
    return Array.from({ length: count }, (_, room) => ({
      id: `L${level}-${room + 1}`,
      level,
      kind,
      links: [],
      hidden: false,
    }));
  });

  wireNonCrossingLevels(levels, random);

  // Prefer rooms that give a different route access to services or rewards.
  // Random room weights still allow two opportunities along the same path.
  const nodes = levels.flat();
  const reachable = new Map<string, Set<string>>();
  for (const node of [...nodes].reverse()) {
    reachable.set(node.id, new Set(node.links.flatMap(id => [id, ...reachable.get(id)!])));
  }
  const chooseRoom = (rooms: RunNode[]) => weighted(rooms, rooms.map(room => {
    const concentration = nodes.reduce((sum, other) => {
      if (other.kind === "fight" || other.kind === "boss") return sum;
      const gap = Math.abs(room.level - other.level);
      const sharedRoute = reachable.get(room.id)!.has(other.id) || reachable.get(other.id)!.has(room.id);
      return sum + (sharedRoute ? 1 / Math.max(1, gap) : 0);
    }, 0);
    return 1 / (1 + 2 * concentration);
  }), random);

  // With at least two fights on each of eight eligible levels, even nine
  // previous placements can fill only four levels before treasure is placed.
  placeSpecial(levels, "elite", 1 + pick(3, random), DEEP_LEVELS, random, chooseRoom);
  placeSpecial(levels, "rest", 1 + pick(3, random), SPECIAL_LEVELS, random, chooseRoom);
  placeSpecial(levels, "store", 1 + pick(3, random), SPECIAL_LEVELS, random, chooseRoom);
  placeSpecial(levels, "treasure", 1 + pick(2, random), SPECIAL_LEVELS, random, chooseRoom);

  const hiddenCount = 1 + pick(3, random);
  for (const node of shuffled(levels.slice(3, 9).flat(), random).slice(0, hiddenCount)) node.hidden = true;

  return { faction, nodes, currentLevel: 0, currentNodeId: null, selectedNodeId: null, completedNodeIds: [] };
}

export function roomLabel(kind: RoomKind): string {
  return ({ fight: "Fight", elite: "Elite", rest: "Rest", store: "Store", treasure: "Treasure", boss: "Boss" })[kind];
}

export function roomMark(kind: RoomKind): string {
  return ({ fight: "F", elite: "E", rest: "R", store: "S", treasure: "T", boss: "B" })[kind];
}
