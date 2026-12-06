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
          if (targetIndex < to.length - 1 && Math.random() < 0.28) addLink(source, targetIndex + 1);
        }
        sourceStart = sourceEnd + 1;
      });
    }
  }
}

function hasCrossingLinks(levels: RunNode[][]): boolean {
  for (let index = 0; index < levels.length - 1; index += 1) {
    const from = levels[index]!;
    const to = levels[index + 1]!;
    const edges = from.flatMap((node, source) => node.links.flatMap((id) => {
      const target = to.findIndex((entry) => entry.id === id);
      return target < 0 ? [] : [{ source, target }];
    }));
    for (const left of edges) {
      for (const right of edges) {
        if (left.source < right.source && left.target > right.target) return true;
      }
    }
  }
  return false;
}

/** Repair crossing links in saved maps while preserving their rooms and progress. */
export function normalizeRunTreeLinks(tree: RunTree): RunTree {
  const currentLevels = Array.from({ length: 10 }, (_, index) => tree.nodes.filter((node) => node.level === index + 1));
  if (!hasCrossingLinks(currentLevels)) return tree;
  const levels = currentLevels.map((level) => level.map((node) => ({ ...node, links: [] as string[] })));
  wireNonCrossingLevels(levels);
  return { ...tree, nodes: levels.flat() };
}

/** Build a connected ten-level scout map with irregular, replayable branches. */
export function createRunTree(faction: FactionId): RunTree {
  const levels: RunNode[][] = Array.from({ length: 10 }, (_, index) => {
    const level = index + 1;
    const count = level === 9 || level === 10 ? 1 : level >= 4 && level <= 8 ? 2 + pick(3) : 1 + pick(4);
    const kind: RoomKind = level === 9 ? "rest" : level === 10 ? "boss" : "fight";
    return Array.from({ length: count }, (_, room) => ({
      id: `L${level}-${room + 1}`,
      level,
      kind,
      links: [],
      hidden: false,
    }));
  });

  const placeSpecial = (kind: RoomKind, amount: number, eligible: number[]) => {
    let placed = 0;
    const floors = eligible.slice().sort(() => Math.random() - 0.5);
    for (const floor of floors) {
      const free = levels[floor - 1]!.filter((node) => node.kind === "fight");
      if (!free.length) continue;
      free[pick(free.length)]!.kind = kind;
      if (++placed === amount) break;
    }
  };

  placeSpecial("elite", 1 + pick(3), [4, 5, 6, 7, 8]);
  // Level nine is always a Rest room and counts toward the run's 1–3 Rest rooms.
  placeSpecial("rest", pick(3), [2, 3, 4, 5, 6, 7]);
  placeSpecial("store", 1 + pick(3), [2, 3, 4, 5, 6, 7, 8]);
  placeSpecial("treasure", 1 + pick(2), [2, 3, 4, 5, 6, 7, 8]);

  // Mask one to three rooms total across levels four through eight.
  const eligibleToHide = levels.slice(3, 8).flat().sort(() => Math.random() - 0.5);
  const hiddenCount = 1 + pick(Math.min(3, eligibleToHide.length));
  for (const node of eligibleToHide.slice(0, hiddenCount)) node.hidden = true;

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
