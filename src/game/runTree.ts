import type { FactionId, RoomKind, RunNode, RunTree } from "./types";

const pick = (max: number) => Math.floor(Math.random() * max);

function partition(total: number, groups: number): number[] {
  const sizes = Array.from({ length: groups }, () => 1);
  for (let extra = groups; extra < total; extra += 1) sizes[pick(groups)]! += 1;
  return sizes;
}

function wireNonCrossingLevels(levels: RunNode[][]) {
  for (let index = 0; index < levels.length - 1; index += 1) {
    const from = levels[index]!;
    const to = levels[index + 1]!;
    if (!from.length || !to.length) continue;
    const addLink = (source: number, target: number) => {
      const targetId = to[target]!.id;
      if (!from[source]!.links.includes(targetId)) from[source]!.links.push(targetId);
    };

    if (from.length <= to.length) {
      const targetGroups = partition(to.length, from.length);
      let targetStart = 0;
      from.forEach((_, sourceIndex) => {
        const groupSize = targetGroups[sourceIndex]!;
        const targetEnd = targetStart + groupSize - 1;
        for (let target = targetStart; target <= targetEnd; target += 1) addLink(sourceIndex, target);
        if (targetEnd < to.length - 1 && Math.random() < 0.38) addLink(sourceIndex, targetEnd + 1);
        targetStart = targetEnd + 1;
      });
    } else {
      const sourceGroups = partition(from.length, to.length);
      let sourceStart = 0;
      to.forEach((_, targetIndex) => {
        const groupSize = sourceGroups[targetIndex]!;
        const sourceEnd = sourceStart + groupSize - 1;
        for (let source = sourceStart; source <= sourceEnd; source += 1) {
          addLink(source, targetIndex);
        }
        // Only the rightmost source can branch across this boundary without
        // crossing a primary route. Preserve the group's old chance of branching.
        if (targetIndex < to.length - 1 && Math.random() < 1 - 0.72 ** groupSize) addLink(sourceEnd, targetIndex + 1);
        sourceStart = sourceEnd + 1;
      });
    }
  }
}

function shuffled<T>(entries: readonly T[]): T[] {
  const result = [...entries];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = pick(index + 1);
    [result[index], result[other]] = [result[other]!, result[index]!];
  }
  return result;
}

/** Replace at most one ordinary fight per eligible level. */
export function placeSpecial(levels: RunNode[][], kind: RoomKind, amount: number, eligible: readonly number[]) {
  if (amount <= 0) return;
  let placed = 0;
  for (const floor of shuffled([...new Set(eligible)])) {
    const free = levels[floor - 1]?.filter((node) => node.kind === "fight");
    if (!free?.length) continue;
    free[pick(free.length)]!.kind = kind;
    if (++placed >= amount) break;
  }
}

const SPECIAL_LEVELS = [2, 3, 4, 5, 6, 7, 8, 9];
const DEEP_LEVELS = SPECIAL_LEVELS.slice(2);

/** Build a connected ten-level scout map with irregular, replayable branches. */
export function createRunTree(faction: FactionId): RunTree {
  const levels: RunNode[][] = Array.from({ length: 10 }, (_, index) => {
    const level = index + 1;
    const count = level === 10 ? 1 : 2 + pick(3);
    const kind: RoomKind = level === 10 ? "boss" : "fight";
    return Array.from({ length: count }, (_, room) => ({
      id: `L${level}-${room + 1}`,
      level,
      kind,
      links: [],
      hidden: false,
    }));
  });

  // With at least two fights on each of eight eligible levels, even nine
  // previous placements can fill only four levels before treasure is placed.
  placeSpecial(levels, "elite", 1 + pick(3), DEEP_LEVELS);
  placeSpecial(levels, "rest", 1 + pick(3), SPECIAL_LEVELS);
  placeSpecial(levels, "store", 1 + pick(3), SPECIAL_LEVELS);
  placeSpecial(levels, "treasure", 1 + pick(2), SPECIAL_LEVELS);

  const hiddenCount = 1 + pick(3);
  for (const node of shuffled(levels.slice(3, 9).flat()).slice(0, hiddenCount)) node.hidden = true;

  // Random contiguous partitions vary the branches without allowing crossings.
  wireNonCrossingLevels(levels);

  return { faction, nodes: levels.flat(), currentLevel: 0, currentNodeId: null, selectedNodeId: null, completedNodeIds: [] };
}

export function roomLabel(kind: RoomKind): string {
  return ({ fight: "Fight", elite: "Elite", rest: "Rest", store: "Store", treasure: "Treasure", boss: "Boss" })[kind];
}

export function roomMark(kind: RoomKind): string {
  return ({ fight: "F", elite: "E", rest: "R", store: "S", treasure: "T", boss: "B" })[kind];
}
