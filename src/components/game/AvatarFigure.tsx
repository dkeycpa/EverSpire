import { useEffect, useId, useRef } from "react";
import avatarSvg from "./avatar-art.svg?raw";
import "./avatar-art.css";

export type AvatarPose = "melee" | "bow" | "crossbow" | "magic" | "scorch" | "goblinFire" | "backstab" | "bleed" | "pilfer" | "rush" | "stone" | "dirtBomb" | "knife" | "net" | "root" | "snared" | "enfeeble" | "infect" | "knit" | "giveBlood" | "takeBlood" | "resurrect" | "bless" | "mend" | "mendReceive" | "grapple" | "shout" | "backup" | "wind" | "oldToby" | "block" | "shotgun" | "focus" | "sacrifice" | "smokeScreen" | "shadow" | "wail" | "rotGrab" | "graveDust" | "unholyGround" | "boneVolley" | "markGrave" | "consumeSoul" | "lifeSiphon" | "soulHarvest" | "mendGuards" | "hit" | "fall";

const banditIds: Record<string, string> = {
  Ruffian: "ruffian", Knave: "knave", Scoundrel: "scoundrel", Thug: "thug", Pickpocket: "pickpocket", Brute: "brute", Brigand: "brigand", Outlaw: "outlaw", Raider: "raider", Jackal: "jackal", Stalker: "stalker", Viper: "viper", Kingpin: "kingpin", "Crime Lord": "crime-lord", Underboss: "underboss",
};

type PreviewPose = [number, number, number, number, number, number, number];
type PreviewFrame = [number, PreviewPose?];
type PreviewCue = { beat: number; frames: PreviewFrame[] };
const bowReady: PreviewPose = [56, 49, 43, 50, 0, 0, 8];
const meleeReady: PreviewPose = [53, 53, 33, 49, 0, 0, 35];
const staffReady: PreviewPose = [54, 53, 35, 48, 0, 0, 5];
const fallenPose: PreviewPose = [47, 58, 43, 54, 0, 0, 26];
const staffCastFrames: PreviewFrame[] = [[0], [.14, [49, 46, 37, 49, -3, 1, 51]], [.23, [57, 43, 38, 48, 0, 3, 84]], [.34, [57, 43, 38, 48, 0, 4, 84]], [.50]];
const goblinKnitFrames: PreviewFrame[] = [[0], [.14, [48,55,43,38,-2,1,4]], [.29, [49,55,62,37,4,3,5]], [.41, [51,55,57,40,2,2,6]], [.58]];
const undeadCues: Partial<Record<AvatarPose, PreviewCue>> = {
  shadow: { beat: .22, frames: [[0], [.13,[48,39,42,43,-4,2,0]], [.22,[65,39,37,47,5,6,0]], [.34,[61,43,37,50,3,5,0]], [.60]] },
  wail: { beat: .22, frames: [[0], [.12,[47,32,38,37,-8,3,0]], [.22,[58,35,28,37,-5,8,0]], [.34,[62,40,25,42,1,11,0]], [.49,[56,45,30,46,0,7,0]], [.70]] },
  rotGrab: { beat: .24, frames: [[0], [.12,[49,48,43,51,7,1,0]], [.20,[59,40,56,50,13,2,0]], [.24,[67,41,64,49,19,4,0]], [.43,[56,51,51,53,13,2,0]], [.62]] },
  graveDust: { beat: .24, frames: [[0], [.12,[51,55,35,60,-4,0,25]], [.24,[50,54,63,41,8,0,36]], [.46,[53,53,40,53,2,0,29]], [.66]] },
  unholyGround: { beat: .25, frames: [[0], [.14,[56,60,43,62,12,1,0]], [.25,[63,69,51,72,17,3,0]], [.56,[65,35,50,40,0,2,0]], [.84]] },
  boneVolley: { beat: .24, frames: [[0], [.16,[66,36,42,34,-3,1,0]], [.24,[67,36,40,35,-3,2,0]], [.50]] },
  markGrave: { beat: .23, frames: [[0], [.13,[54,51,42,41,-3,1,10]], [.23,[53,53,66,39,4,2,9]], [.58]] },
  consumeSoul: { beat: .20, frames: [[0], [.11,[59,48,28,47,-6,2,0]], [.20,[65,43,25,42,0,4,0]], [.52]] },
  lifeSiphon: { beat: .20, frames: [[0], [.11,[59,48,28,47,-6,2,0]], [.20,[65,43,25,42,0,4,0]], [.52]] },
  soulHarvest: { beat: .20, frames: [[0], [.11,[59,48,28,47,-6,2,0]], [.20,[65,43,25,42,0,4,0]], [.52]] },
  mendGuards: { beat: .32, frames: [[0], [.13,[52,57,41,38,-4,1,17]], [.32,[54,55,63,37,3,3,21]], [.78]] },
};
const spearFrames: PreviewFrame[] = [[0], [.13, [49,43,52,45,-4,2,71]], [.18, [68,44,48,46,7,2,89]], [.24, [63,46,44,48,5,1,82]], [.49]];
const shieldGuardFrames: PreviewFrame[] = [[0], [.12, [55,51,58,39,5,1,7]], [.15, [54,52,58,41,3,2,6]], [.25, [54,53,53,43,1,1,5]], [.48]];
const spiritRaiseFrames: PreviewFrame[] = [[0], [.17, [51, 49, 33, 46, -5, 2, -14]], [.38, [57, 37, 28, 30, -3, 5, 11]], [.53, [57, 38, 27, 33, 3, 4, 16]], [.72]];
const poseCues: Partial<Record<AvatarPose, PreviewCue>> = {
  melee: { beat: .18, frames: [[0], [.13, [41,36,34,46,-8,2,-48]], [.18, [65,47,37,49,9,4,77]], [.24, [63,57,41,52,12,5,120]], [.49]] },
  scorch: { beat: .23, frames: staffCastFrames },
  goblinFire: { beat: .23, frames: staffCastFrames },
  knit: { beat: .29, frames: [[0], [.14,[49,43,42,44,-3,1,0]], [.29,[57,37,50,46,4,2,0]], [.41,[56,39,48,44,2,1,0]], [.58]] },
  infect: { beat: .30, frames: [[0], [.13,[51,56,44,41,0,2,9]], [.22,[53,55,46,47,-4,3,8]], [.30,[54,56,64,40,4,4,4]], [.40,[53,56,62,40,5,4,8]], [.62]] },
  snared: { beat: .10, frames: [[0], [.10,[54,54,41,48,-4,0,12]], [.18,[53,57,40,54,-10,3,18]], [.31,[55,56,40,52,3,2,22]], [.46,[54,56,38,51,-4,1,18]], [.77]] },
  net: { beat: .25, frames: [[0], [.13,[44,52,43,51,-7,2,10]], [.19,[51,44,48,46,-2,2,28]], [.25,[65,39,53,43,9,4,59]], [.35,[59,54,46,51,8,3,83]], [.61]] },
  shotgun: { beat: .225, frames: [[0], [.15,[55,41,46,40,-3,1,-3]], [.225,[59,40,47,40,1,1,0]], [.26,[52,41,44,39,-9,3,-11]], [.35,[55,48,41,47,-3,2,3]], [.54]] },
  focus: { beat: .23, frames: [[0], [.12,[51,56,35,38,-6,2,20]], [.23,[53,56,66,40,9,4,22]], [.38,[53,55,62,40,7,3,24]], [.57]] },
  sacrifice: { beat: .34, frames: [[0], [.14,[49,55,48,39,-3,1,21]], [.25,[51,54,62,43,2,3,23]], [.34,[53,55,58,43,6,3,31]], [.49,[50,55,42,48,-6,5,26]], [.68]] },
  smokeScreen: { beat: .23, frames: [[0], [.14,[48,48,36,45,-4,2,-12]], [.23,[61,44,31,45,7,6,54]], [.34,[57,53,34,48,5,4,32]], [.68]] },
  magic: { beat: .23, frames: [[0], [.14,[46,42,39,50,-4,1,0]], [.23,[65,39,35,51,7,3,0]], [.31,[63,41,35,51,5,4,0]], [.50]] },
  pilfer: { beat: .21, frames: [[0], [.13,[41,48,30,53,-6,1,27]], [.21,[61,46,48,59,8,2,96]], [.27,[52,54,65,60,8,3,69]], [.40,[50,53,46,68,0,1,37]], [.53]] },
  bleed: { beat: .205, frames: [[0], [.12,[42,48,40,53,-7,1,23]], [.17,[54,45,35,52,2,3,57]], [.205,[64,44,31,51,10,5,100]], [.27,[57,49,32,49,7,3,135]], [.49]] },
  backup: { beat: .23, frames: [[0], [.12,[52,56,42,44,1,1,35]], [.23,[48,55,55,32,-3,2,35]], [.37,[49,55,55,32,-3,2,35]], [.45,[51,55,56,30,-6,3,36]], [.60,[51,55,54,34,-3,2,35]], [.76]] },
  rush: { beat: .27, frames: [[0], [.10,[48,54,36,53,-8,2,40]], [.18,[54,55,43,53,10,5,52]], [.27,[62,53,49,49,19,10,72]], [.34,[56,54,44,50,13,7,65]], [.56]] },
  stone: { beat: .23, frames: [[0], [.13,[36,31,37,48,-10,3,-34]], [.23,[64,35,35,51,11,5,78]], [.31,[61,54,36,52,12,4,100]], [.53]] },
  dirtBomb: { beat: .21, frames: [[0], [.13,[47,60,35,49,-8,2,14]], [.21,[62,38,38,49,7,4,35]], [.30,[58,46,37,51,9,5,25]], [.56]] },
  root: { beat: .25, frames: [[0], [.13,[52,42,36,48,-4,1,-16]], [.25,[57,59,34,51,7,3,2]], [.39,[57,57,34,50,5,3,3]], [.68]] },
  oldToby: { beat: .23, frames: [[0], [.11,[53,55,48,43,0,0,15]], [.19,[53,55,56,34,0,0,15]], [.37,[53,55,56,34,0,1,15]], [.49,[53,55,51,44,0,1,15]], [.64]] },
  enfeeble: { beat: .34, frames: [[0], [.10,[53,53,47,32,-3,1,-5]], [.19,[51,55,56,35,-1,2,-11]], [.26,[51,55,49,29,-3,2,-9]], [.34,[52,55,64,37,4,4,-10]], [.45,[53,55,63,39,4,3,-8]], [.65]] },
  giveBlood: { beat: .25, frames: [[0], [.15,[50,47,46,44,-3,1,-7]], [.25,[48,52,29,40,3,3,10]], [.38,[49,52,27,42,2,3,13]], [.56]] },
  takeBlood: { beat: .24, frames: [[0], [.16,[59,47,38,51,3,2,45]], [.24,[62,42,39,50,7,4,66]], [.39,[47,45,41,45,-8,6,-11]], [.57]] },
  resurrect: { beat: .38, frames: [[0], [.14,[47,46,35,46,0,1,0]], [.30,[62,28,19,29,-2,2,0]], [.44,[65,22,17,22,-2,3,0]], [.54,[61,28,20,28,0,1,0]], [.72]] },
  bless: { beat: .34, frames: [[0], [.13,[48,34,36,47,-3,1,0]], [.27,[45,12,38,48,-5,2,0]], [.38,[45,12,40,48,-4,2,0]], [.49,[48,34,40,47,0,1,0]], [.63]] },
  crossbow: { beat: .23, frames: [[0], [.16,[57,39,47,38,-3,2,-4]], [.23,[59,38,48,38,-2,2,0]], [.27,[56,39,46,39,-7,3,-8]], [.50]] },
  shout: { beat: .19, frames: [[0], [.12,[48,53,32,47,-8,2,12]], [.19,[56,53,30,49,4,3,34]], [.30,[56,52,31,49,4,4,33]], [.41,[53,53,33,49,0,1,35]], [.52]] },
  grapple: { beat: .22, frames: [[0], [.10,[40,35,34,48,-8,3,-28]], [.22,[63,40,45,47,7,4,27]], [.30,[62,43,52,46,4,2,24]], [.45,[44,49,37,48,-15,8,-21]], [.57,[46,50,38,48,-9,5,-16]], [.70]] },
  knife: { beat: .19, frames: [[0], [.12,[41,28,39,49,-9,3,-32]], [.19,[65,34,35,48,8,4,80]], [.25,[62,46,34,48,10,5,119]], [.38,[40,59,33,49,2,2,35]], [.48]] },
  backstab: { beat: .21, frames: [[0], [.13,[38,57,42,45,-11,3,72]], [.18,[45,54,42,47,-6,5,86]], [.21,[66,49,37,54,13,8,92]], [.27,[64,49,36,52,11,6,94]], [.38,[53,54,33,49,2,3,61]], [.50]] },
  bow: { beat: .24, frames: [[0], [.16,[66,36,42,34,-3,1,0]], [.24,[67,36,40,35,-3,2,0]], [.29,[66,37,34,35,0,3,2]], [.50]] },
  block: { beat: .15, frames: [[0], [.12,[59,36,48,47,6,1,12]], [.15,[59,37,49,46,4,2,9]], [.25,[58,37,48,46,2,1,11]], [.48]] },
  hit: { beat: .15, frames: [[0], [.15,[54,49,41,48,-7,4,24]], [.225,[47,55,34,53,-23,9,41]], [.32,[48,55,36,51,-12,6,26]], [.50]] },
  fall: { beat: .32, frames: [[0], [.09,[48,50,38,50,-9,2,18]], [.22,[48,56,43,55,-20,6,36]], [.32,[49,54,45,53,-19,4,30]], [.55, fallenPose]] },
  wind: { beat: .16, frames: [[0, bowReady], [.11,[54,52,39,41,5,2,16]], [.22,[49,54,24,35,-6,12,24]], [.32,[51,53,29,39,-3,9,19]], [.50, bowReady]] },
};
poseCues.mend = poseCues.bless;
const goblinMeleePoses: Record<string, PreviewPose> = {
  "goblin-guntak":[53,55,34,49,5,1,29], "goblin-grukk":[55,50,33,48,8,1,24], "goblin-varkish":[48,57,35,48,-4,2,43], "goblin-driggs":[53,52,36,48,4,2,7],
  "goblin-warboss":[54,55,36,49,8,1,34], "goblin-elder":[54,53,36,49,-3,0,3], "goblin-shaman":[54,55,36,49,2,1,6], "goblin-soothsayer":[53,55,38,50,5,2,1],
  "goblin-cutthroat":[52,56,35,48,11,1,59], "goblin-trapper":[51,54,32,52,5,1,32], "goblin-skirmisher":[53,52,38,49,9,2,23], "goblin-assassin":[51,58,36,51,10,2,52], "goblin-scrapper":[52,53,35,51,8,1,37],
};
poseCues.snared = { beat: .10, frames: [[0], [.10,[54,54,41,48,-4,0,12]], [.18,[53,57,40,54,-10,3,18]], [.31,[55,56,40,52,3,2,22]], [.46,[54,56,38,51,-4,1,18]], [.77]] };
const spireAvatars = new Set(["thrall", "spire-skirmisher", "spire-brute", "cultist", "warden"]);
const goblinBosses = new Set(["goblin-guntak", "goblin-grukk", "goblin-varkish", "goblin-driggs"]);
const goblinCaptains = new Set(["goblin-warboss", "goblin-elder"]);
const goblinProfessionals = new Set(["goblin-shaman", "goblin-soothsayer"]);
const goblinRanged = new Set(["goblin-scrapper", "goblin-skirmisher"]);
const goblinDaggers = new Set(["goblin-assassin", "goblin-cutthroat", "goblin-varkish"]);
const goblinStaffUsers = new Set(["goblin-shaman", "goblin-soothsayer", "goblin-elder", "goblin-driggs"]);
const undeadIds = new Set(["specter","banshee","rotting-zombie","skeleton-soldier","grave-abomination","skeletal-archer","wraith","undead-necromancer","plaguebearer","gravebound","soul-eater","ancient","soul-tyrant","deathless","unhallowed"]);
const undeadRank: Record<string,string> = { "skeletal-archer":"professional", wraith:"professional", "undead-necromancer":"professional", plaguebearer:"officer", gravebound:"officer", "soul-eater":"officer", ancient:"officer", "soul-tyrant":"boss", deathless:"boss", unhallowed:"boss" };
const goblinAxes = new Set(["goblin-guntak", "goblin-grukk", "goblin-warboss"]);
const spireStances: Record<string, PreviewPose> = { thrall:[51,55,34,52,6,1,32], "spire-skirmisher":[52,49,42,52,3,1,12], "spire-brute":[56,51,32,48,7,1,33], cultist:[48,52,37,48,-4,1,25], warden:[54,54,44,47,-2,0,5] };
const goblinStances: Record<string, PreviewPose> = {
  "goblin-guntak":[53,55,34,49,5,1,29], "goblin-grukk":[55,50,33,48,8,1,24], "goblin-varkish":[48,57,35,48,-4,2,43], "goblin-driggs":[53,52,36,48,4,2,7],
  "goblin-warboss":[54,55,36,49,8,1,34], "goblin-elder":[54,53,36,49,-3,0,3], "goblin-shaman":[54,55,36,49,2,1,6], "goblin-soothsayer":[53,55,38,50,5,2,1], "goblin-cutthroat":[52,56,35,48,11,1,59], "goblin-trapper":[51,54,32,52,5,1,32], "goblin-skirmisher":[53,52,38,49,9,2,23], "goblin-assassin":[51,58,36,51,10,2,52], "goblin-scrapper":[52,53,35,51,8,1,37]
};
const poseFrames: Partial<Record<AvatarPose, PreviewPose[]>> = Object.fromEntries(
  Object.entries(poseCues).map(([kind, cue]) => [kind, cue!.frames.filter((frame) => frame[1]).map((frame) => frame[1]!)])
) as Partial<Record<AvatarPose, PreviewPose[]>>;

function getNode(root: SVGSVGElement, name: string) {
  return root.querySelector<SVGElement>(`[id^="avatar-${name}-"]`);
}

export function AvatarFigure({ id, name, action, moving }: { id: string; name: string; action?: { id: number; kind: AvatarPose }; moving?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const avatar = banditIds[name] ?? (id === "shamon" ? "shaman" : id === "skirmisher" ? "spire-skirmisher" : id === "brute" ? "spire-brute" : id);
  const bandit = Boolean(banditIds[name]);
  const faction = undeadIds.has(avatar) ? "undead" : avatar.startsWith("goblin-") ? "goblin" : spireAvatars.has(avatar) ? "spire" : bandit ? "bandit" : "hero";
  const armored = ["warrior", "paladin", "cleric", "warden", "spire-brute"].includes(avatar);
  const robed = ["wizard", "necromancer", "shaman"].includes(avatar);
  const rank = undeadRank[avatar] ?? (goblinBosses.has(avatar) || avatar === "warden" ? "boss" : goblinCaptains.has(avatar) || ["jackal", "stalker", "viper"].includes(avatar) ? "captain" : goblinProfessionals.has(avatar) || ["brigand", "outlaw", "raider"].includes(avatar) ? "professional" : ["kingpin", "crime-lord", "underboss"].includes(avatar) ? "boss" : "");

  useEffect(() => {
    if (!host.current) return;
    const safe = avatarSvg
      .replace(/id="avatar-([^"]+)"/g, `id="avatar-$1-${uid}"`)
      .replace(/url\(#avatar-([^)]+)\)/g, `url(#avatar-$1-${uid})`);
    host.current.innerHTML = safe;
    const root = host.current.querySelector("svg");
    if (!root) return;
    const node = (key: string) => getNode(root, key);
    const body = node("body");
    const ranged = ["ranger", "ruffian", "scoundrel", "outlaw", "viper", ...goblinRanged].includes(avatar);
    const initial: PreviewPose = spireStances[avatar] ?? goblinStances[avatar] ?? (undeadIds.has(avatar) ? avatar === "undead-necromancer" ? staffReady : [54,52,36,49,2,1,10] : (ranged ? bowReady : robed ? staffReady : meleeReady));
    const [ix, iy, irx, iry, , , iangle] = initial;
    const pos = (key: string, x: number, y: number) => { const hand = node(key); hand?.setAttribute("cx", String(x)); hand?.setAttribute("cy", String(y)); };
    node("frontLeg")?.setAttribute("d", "M34 67 34 79 30 90");
    node("rearLeg")?.setAttribute("d", "M45 67 45 79 50 90");
    node("frontBoot")?.setAttribute("d", "M-3-8 4-8 4-1 9 1 9 4-4 4-4 0Z");
    node("rearBoot")?.setAttribute("d", "M-3-8 4-8 4-1 9 1 9 4-4 4-4 0Z");
    node("frontBoot")?.setAttribute("transform", "translate(30 90)");
    node("rearBoot")?.setAttribute("transform", "translate(50 90)");
    node("frontArm")?.setAttribute("d", `M46 39Q${(46 + ix) / 2 + 4} ${iy + 7} ${ix} ${iy}`);
    node("rearArm")?.setAttribute("d", `M31 39Q${irx - 6} ${iry + 8} ${irx} ${iry}`);
    pos("frontHand", ix, iy); pos("rearHand", irx, iry);
    body?.setAttribute("transform", "");
    node("placement")?.setAttribute("transform", "");
    const undeadScale: Record<string,number> = { "soul-tyrant":1.26, deathless:1.23, unhallowed:1.20, plaguebearer:1.15, gravebound:1.15, "soul-eater":1.10, ancient:1.10, "skeletal-archer":1.05, wraith:1, "undead-necromancer":1, specter:1, banshee:1, "rotting-zombie":1, "skeleton-soldier":1, "grave-abomination":1.10 };
    const scale = undeadScale[avatar] ?? (avatar === "goblin-grukk" ? 1.16 : avatar === "goblin-guntak" ? 1.12 : avatar === "warden" ? 1.18 : avatar === "spire-brute" ? 1.10 : goblinBosses.has(avatar) ? (avatar === "goblin-varkish" ? 1.06 : 1.04) : goblinCaptains.has(avatar) ? (avatar === "goblin-elder" ? .96 : 1.02) : goblinProfessionals.has(avatar) ? (avatar === "goblin-shaman" ? .92 : .91) : avatar === "cultist" ? .95 : avatar === "spire-skirmisher" ? .96 : goblinStances[avatar] ? (avatar === "goblin-assassin" ? .85 : avatar === "goblin-scrapper" ? .87 : avatar === "goblin-cutthroat" ? .88 : avatar === "goblin-trapper" ? .94 : .88) : ["kingpin", "crime-lord", "underboss"].includes(avatar) ? 1.18 : 1);
    if (scale !== 1) node("figureScale")?.setAttribute("transform", `translate(38 94) scale(${scale}) translate(-38 -94)`);
    for (const key of ["sword", "relicStaff", "hammer", "hatchet", "cudgel", "bow", "dagger", "quiver", "crossbow", "goblinStaff", "scrapBlade", "spireSpear", "wardenShield"]) node(key)?.setAttribute("display", "none");
    if (robed || avatar === "undead-necromancer" || avatar === "deathless" || avatar === "soul-tyrant") node("relicStaff")?.setAttribute("display", "inline");
    else if (avatar === "paladin" || avatar === "cleric") node("hammer")?.setAttribute("display", "inline");
    else if (["thug", "brute", "brigand", "jackal"].includes(avatar)) node("hatchet")?.setAttribute("display", "inline");
    else if (avatar === "ruffian") node("cudgel")?.setAttribute("display", "inline");
    else if (["rogue", "knave", "pickpocket", "raider", "stalker", "kingpin", "crime-lord", "underboss"].includes(avatar)) { node("dagger")?.setAttribute("display", "inline"); node("sheath")?.setAttribute("display", "inline"); }
    else if (faction === "hero" || faction === "bandit") node("sword")?.setAttribute("display", "inline");
    if (goblinStaffUsers.has(avatar)) node("goblinStaff")?.setAttribute("display", "inline");
    if (avatar === "goblin-scrapper") node("scrapBlade")?.setAttribute("display", "inline");
    if (["warden", "spire-skirmisher", "goblin-skirmisher"].includes(avatar)) node("spireSpear")?.setAttribute("display", "inline");
    if (avatar === "warden") node("wardenShield")?.setAttribute("display", "inline");
    if (avatar === "thrall" || avatar === "goblin-trapper") node("cudgel")?.setAttribute("display", "inline");
    if (avatar === "spire-brute" || goblinAxes.has(avatar)) node("hatchet")?.setAttribute("display", "inline");
    if (goblinDaggers.has(avatar) || avatar === "cultist") node("dagger")?.setAttribute("display", "inline");
    if (["ranger", "ruffian", "scoundrel", "outlaw", "viper"].includes(avatar)) node("bow")?.setAttribute("display", "inline");
    if (!robed && !["rogue", "knave", "pickpocket", "raider", "stalker", "kingpin", "crime-lord", "underboss"].includes(avatar)) node("quiver")?.setAttribute("display", "inline");
    for (const key of ["frontLeg", "rearLeg", "frontBoot", "rearBoot", "frontArm", "rearArm", "frontHand", "rearHand", "sword", "hammer", "hatchet", "cudgel", "bow", "dagger", "relicStaff"]) node(key)?.setAttribute("opacity", "1");
    const render = (values: PreviewPose, cue?: AvatarPose, t = 0) => {
      if (cue === "mendReceive") {
        const blessing = node("mendBlessing");
        const descend = Math.min(1, t * 1.5);
        blessing?.setAttribute("transform", `translate(50 ${-20 + descend * 54})`);
        blessing?.setAttribute("opacity", String(Math.max(0, Math.min(.9, t * 4, (1 - t) * 4))));
        return;
      }
      const [x, y, rearX, rearY, lean, lift, angle] = values;
      body?.setAttribute("transform", cue === "fall" ? `translate(${t * 12} ${t * 15}) rotate(${-t * 68} 38 89)` : `translate(${cue === "backstab" ? Math.sin(t * Math.PI) * 8 : 0} 0) rotate(${lean} 40 73)`);
      node("cloak")?.setAttribute("d", `M32 32Q45 34 43 51L${30-lift} ${83-lift*.45}Q${20-lift} ${81-lift} ${15-lift} ${85-lift}Q25 59 27 40Z`);
      node("frontLeg")?.setAttribute("d", `M34 67 34 79 ${30+Math.sin(t*12)*1.5} 90`);
      node("rearLeg")?.setAttribute("d", `M45 67 45 79 ${50-Math.sin(t*12)*1.5} 90`);
      node("frontBoot")?.setAttribute("transform", `translate(${30+Math.sin(t*12)*1.5} 90)`);
      node("rearBoot")?.setAttribute("transform", `translate(${50-Math.sin(t*12)*1.5} 90)`);
      node("frontArm")?.setAttribute("d", `M46 39Q${(46+x)/2+4} ${y+7} ${x} ${y}`);
      node("rearArm")?.setAttribute("d", `M31 39Q${rearX-6} ${rearY+8} ${rearX} ${rearY}`);
      pos("frontHand",x,y); pos("rearHand",rearX,rearY);
      const weapons = ["bow", "sword", "dagger", "hammer", "hatchet", "cudgel", "relicStaff"];
      for (const key of [...weapons, "goblinStaff", "scrapBlade", "spireSpear"]) node(key)?.setAttribute("transform", `translate(${x} ${y}) rotate(${angle})`);
      node("wardenShield")?.setAttribute("transform", `translate(${rearX} ${rearY + 1}) rotate(${cue === "block" ? -7 : -14})`);
      const cueNode = cue ? node(cue === "shadow" || cue === "wail" || cue === "rotGrab" || cue === "graveDust" || cue === "unholyGround" || cue === "boneVolley" || cue === "markGrave" || cue === "consumeSoul" || cue === "lifeSiphon" || cue === "soulHarvest" || cue === "mendGuards" ? cue : cue === "fall" || cue === "hit" ? "hitMark" : cue === "block" ? "blockMark" : cue === "resurrect" ? "darkSpirits" : cue === "bless" ? "mendBlessing" : cue === "enfeeble" ? "enfeebleMist" : cue === "backstab" || cue === "bleed" ? "bleedSlash" : cue === "wind" ? "wind" : cue === "grapple" ? "chain" : cue === "root" ? "castWave" : cue === "backup" ? "hornSignal" : cue === "oldToby" ? "tobySmoke" : cue === "scorch" || cue === "goblinFire" ? "scorchingFront" : cue === "magic" ? "castSpark" : cue === "infect" ? "infectionWisp" : cue === "knit" ? "emberKnit" : cue === "net" ? "thrownNet" : cue === "shotgun" ? "scatterFlash" : cue === "smokeScreen" ? "driggsSmoke" : cue === "giveBlood" || cue === "takeBlood" || cue === "sacrifice" ? "bloodWisp" : "") : null;
      cueNode?.setAttribute("opacity", String(t < .32 ? t*2.5 : Math.max(0,(1-t)*1.4)));
    };
    render(initial);
    const play = (cue: AvatarPose) => {
      const baseDefinition = undeadCues[cue] ?? poseCues[cue];
      const definition = cue === "melee" && goblinMeleePoses[avatar]
        ? { beat: baseDefinition?.beat ?? .18, frames: [[0], [.13, goblinMeleePoses[avatar]!], [.18, [65,47,37,49,9,4,77]], [.24,[63,57,41,52,12,5,120]], [.49]] as PreviewFrame[] }
        : cue === "melee" && ["warden", "spire-skirmisher", "goblin-skirmisher"].includes(avatar)
          ? { beat: .18, frames: spearFrames }
          : cue === "block" && avatar === "warden"
            ? { beat: .15, frames: shieldGuardFrames }
            : baseDefinition;
      const frames = definition?.frames ?? [[0], [.5]];
      const keyed = frames.filter((frame): frame is [number, PreviewPose] => Boolean(frame[1]));
      const started = performance.now();
      const duration = (definition?.beat ?? .2) * 2000;
      const frame = (now: number) => {
        const t = Math.min(1, (now - started) / duration);
        const at = t * (keyed.length - 1);
        const index = Math.floor(at);
        const amount = at - index;
        const a = keyed[index]?.[1] ?? initial;
        const b = keyed[Math.min(index + 1, keyed.length - 1)]?.[1] ?? initial;
        const smooth = amount * amount * (3 - 2 * amount);
        const values = a.map((value, ix) => value + ((b[ix] ?? value) - value) * smooth) as PreviewPose;
        render(values, cue, t);
        if (t < 1) requestAnimationFrame(frame);
        else if (cue === "fall") host.current?.classList.add("avatar-downed");
      };
      requestAnimationFrame(frame);
    };
    if (!moving && action?.kind) play(action.kind);
    return () => { host.current?.replaceChildren(); };
  }, [action?.id, action?.kind, avatar, moving, uid]);

  const isBoss = rank === "boss";
  return <div ref={host} className={`ever-avatar-stage ${isBoss ? "is-boss" : ""} ${moving ? "avatar-walking" : ""}`} data-avatar={avatar} data-faction={faction} data-armored={String(armored)} data-robed={String(robed)} data-rank={rank} aria-hidden="true" />;
}
