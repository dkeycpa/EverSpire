type Helm = "nasal" | "great" | "hood" | "hat" | "cap" | "crown" | "none";
type Weapon = "sword" | "bow" | "staff" | "dagger" | "mace" | "axe" | "spear" | "club";
import { AvatarFigure, type AvatarPose } from "./AvatarFigure";
export type FigureAction = "strike" | "react" | "cast" | "block" | "heal" | AvatarPose;

type Look = {
  helm: Helm;
  cloth: string;
  trim: string;
  weapon: Weapon;
  shield?: boolean;
  cloak?: string;
  skin: string;
  mark?: "cross" | "sun";
  backpack?: boolean;
  hair?: string;
};

const LOOKS: Record<string, Look> = {
  warrior: { helm: "nasal", cloth: "#56616b", trim: "#c49c60", weapon: "sword", shield: true, cloak: "#303840", skin: "#dfbf96", backpack: true },
  paladin: { helm: "great", cloth: "#d8d1c1", trim: "#d3a950", weapon: "sword", shield: true, cloak: "#702b31", skin: "#dfbf96", mark: "cross" },
  rogue: { helm: "hood", cloth: "#302923", trim: "#80634c", weapon: "dagger", cloak: "#1c1815", skin: "#d5b18a" },
  ranger: { helm: "hood", cloth: "#465342", trim: "#a18250", weapon: "bow", cloak: "#29352a", skin: "#dfbf96", backpack: true },
  wizard: { helm: "hat", cloth: "#293956", trim: "#8daed0", weapon: "staff", cloak: "#1b2941", skin: "#dfbf96" },
  necromancer: { helm: "hood", cloth: "#28252b", trim: "#7caa91", weapon: "staff", cloak: "#17151a", skin: "#c8c9b9" },
  cleric: { helm: "none", cloth: "#e2d8c5", trim: "#d3a950", weapon: "mace", cloak: "#702b31", skin: "#dfbf96", mark: "sun", hair: "#4a3527" },
  shamon: { helm: "hood", cloth: "#795333", trim: "#c89a4e", weapon: "staff", cloak: "#503824", skin: "#d5b18a" },
  thrall: { helm: "none", cloth: "#5e554b", trim: "#9d8060", weapon: "club", skin: "#c4a882" },
  skirmisher: { helm: "cap", cloth: "#594a39", trim: "#8d9291", weapon: "spear", skin: "#d5b18a" },
  brute: { helm: "cap", cloth: "#493a30", trim: "#93816e", weapon: "axe", skin: "#c4a882" },
  cultist: { helm: "hood", cloth: "#4a2825", trim: "#b96a4f", weapon: "dagger", cloak: "#2c1715", skin: "#d5b18a" },
  warden: { helm: "great", cloth: "#3d4650", trim: "#c17b5d", weapon: "spear", shield: true, skin: "#d5b18a" },
  "bandit-tank": { helm: "cap", cloth: "#493b2e", trim: "#927454", weapon: "axe", skin: "#c4a882", backpack: true },
  "bandit-ranger": { helm: "hood", cloth: "#414b37", trim: "#866947", weapon: "bow", cloak: "#292d24", skin: "#d5b18a" },
  "bandit-rogue": { helm: "hood", cloth: "#302824", trim: "#785d47", weapon: "dagger", cloak: "#1e1815", skin: "#c4a882" },
  "bandit-boss": { helm: "crown", cloth: "#44302f", trim: "#d3a950", weapon: "mace", cloak: "#2b1d1c", skin: "#dfbf96" },
};

function Helm({ look }: { look: Look }) {
  if (look.helm === "nasal") return <g><path d="M30 25Q32 13 42 13q11 1 13 13l-4 9H32Z" fill="#87929a" stroke="#3b4145" strokeWidth="1.4"/><path d="M42 17v24" stroke="#c0c4c4" strokeWidth="1.2"/><path d="M41 28 44 42" stroke="#565f64" strokeWidth="2"/></g>;
  if (look.helm === "great") return <g><path d="M29 34q0-21 13-22t14 22l-5 8H34Z" fill="#9ba4a8" stroke="#42484b" strokeWidth="1.5"/><path d="M34 29h18M35 34h16" stroke="#343638" strokeWidth="2"/><path d="M36 24h13" stroke="#d0d2ca" strokeWidth="1"/></g>;
  if (look.helm === "hood") return <g><path d="M27 36Q26 14 42 12q17 2 16 25l-8 13H34Z" fill={look.cloak ?? look.cloth} stroke="#27221c" strokeWidth="1.6"/><path d="M34 21q8-6 17 1l4 15-7-4-10 2-5 7-2-11Z" fill={look.cloth} stroke={look.trim} strokeWidth=".8"/></g>;
  if (look.helm === "hat") return <g><path d="m31 29 8-25 10-2 5 29Z" fill={look.cloth} stroke="#171e2a" strokeWidth="1.4"/><path d="M25 29q14-5 34 1l-2 5H27Z" fill={look.trim} stroke="#34302a" strokeWidth="1"/><path d="m40 8 8-2" stroke="#d2bd92" strokeWidth="1"/></g>;
  if (look.helm === "cap") return <g><path d="M30 27q4-13 15-11 9 2 10 12l-4 5H32Z" fill="#6d7374" stroke="#34383a" strokeWidth="1.2"/><path d="M39 18h15l6 5-19 1Z" fill={look.trim}/></g>;
  if (look.helm === "crown") return <g><path d="m29 26 4-13 9 8 7-12 9 17-4 8H33Z" fill="#c59d4a" stroke="#654a25" strokeWidth="1.5"/><circle cx="42" cy="25" r="2" fill="#8b3e38"/></g>;
  return look.hair ? <path d="M29 30q2-15 13-15 12 1 14 16l-6 8-4-6-8 3-7 6Z" fill={look.hair} stroke="#33271e" strokeWidth="1.2"/> : null;
}

function Weapon({ look }: { look: Look }) {
  const common = { stroke: "#382b20", strokeWidth: 1, strokeLinejoin: "round" as const };
  if (look.weapon === "bow") return <g fill="none"><path d="M56 31q14 20 0 43" stroke="#744d2e" strokeWidth="3"/><path d="m56 33 1 40" stroke="#dfcfaa" strokeWidth=".9"/><path d="m56 46 5-7m-4 7 7-1" stroke="#dbd4c5" strokeWidth=".8"/></g>;
  if (look.weapon === "staff") return <g><path d="M57 26 55 86" stroke="#503b29" strokeWidth="3.2"/><path d="M55 50 57 85" stroke="#9b7448" strokeWidth=".8"/><circle cx="58" cy="23" r="4.2" fill={look.trim} stroke="#483722" strokeWidth="1.4"/><circle cx="58" cy="23" r="1.7" fill="#c6d6bd"/></g>;
  if (look.weapon === "mace") return <g><path d="M55 42v40" stroke="#593e2b" strokeWidth="3"/><path d="M51 42h9" stroke="#c09558" strokeWidth="1.6"/><path d="M50 34h11v10H50Z" fill="#899093" stroke="#3c4143" strokeWidth="1.2"/><path d="M52 36h7" stroke="#d6d0bd" strokeWidth=".9"/></g>;
  if (look.weapon === "axe") return <g><path d="M54 37v45" stroke="#503927" strokeWidth="3"/><path d="M55 34q17 1 15 13-4 8-16 6Z" fill="#9ba3a4" stroke="#343a3a" strokeWidth="1.3"/><path d="m57 37 9 3" stroke="#d4d4ca" strokeWidth="1"/></g>;
  if (look.weapon === "spear") return <g><path d="M57 14v70" stroke="#5c422d" strokeWidth="2.6"/><path d="m57 10 7 14-7 5-7-5Z" fill="#aab0ae" stroke="#404443" strokeWidth="1.2"/><path d="M54 15h3" stroke="#deddd0" strokeWidth="1"/></g>;
  if (look.weapon === "club") return <g><path d="M55 41 60 82" stroke="#59402a" strokeWidth="4"/><path d="m50 25 12-3 7 20-14 4-8-12Z" fill="#75583c" stroke="#3d2c1c" strokeWidth="1.4"/><path d="m52 29 9-2m-7 8 9-2" stroke="#ab8657" strokeWidth="1"/></g>;
  const blade = look.weapon === "dagger" ? "M54 47 66 32l3 2-11 18Z" : "M53 46 70 24l4 3-17 23Z";
  return <g><path d={blade} fill="#bdc2c1" {...common}/><path d="M49 49h12v3H49Z" fill={look.trim} stroke="#41372a" strokeWidth=".8"/><path d="m54 53-1 9" stroke="#533b27" strokeWidth="2"/><path d="m62 33 8-8" stroke="#e4e0d5" strokeWidth="1"/></g>;
}

function HeroFigure({ look, moving, action, zealot }: { look: Look; moving: boolean; action?: FigureAction; zealot?: boolean }) {
  const actionClass = action ? `ever-action-${action}` : "";
  return (
    <svg viewBox="0 0 80 100" className={`h-full w-full overflow-visible ${moving ? "ever-march" : "ever-stand"} ${actionClass} ${zealot ? "ever-zealot" : ""}`} aria-hidden>
      <ellipse cx="39" cy="94" rx="16" ry="3.4" fill="#000" opacity=".48"/>
      {look.backpack ? <g><path d="M22 45q-7 10-4 27l10 2 5-23Z" fill="#59432d" stroke="#2b2118" strokeWidth="1.2"/><path d="m20 53 9 2m-9 8 11 1" stroke="#977246" strokeWidth="1.3"/><path d="M23 44 31 40" stroke="#bea06b" strokeWidth="1.4"/></g> : null}
      {look.cloak ? <path className="ever-cloak" d="M31 41q-13 6-16 27l7 17 13-5-5-22 8-15Z" fill={look.cloak} stroke="#171512" strokeWidth="1.4"/> : null}
      <g className="ever-leg ever-leg-a"><path d="m29 66-7 19 7 3 9-19Z" fill="#463a2e" stroke="#1e1915" strokeWidth="1"/><path d="M23 83h12l4 5-1 4H19l1-4Z" fill="#30271f" stroke="#171411" strokeWidth="1"/><path d="m23 86 11 1" stroke={look.trim} strokeWidth="1.3"/></g>
      <g className="ever-leg ever-leg-b"><path d="m43 66 5 20 8 2 1-5-5-19Z" fill="#55473a" stroke="#201a14" strokeWidth="1"/><path d="M47 84h13l4 5-1 4H45l-1-4Z" fill="#34291f" stroke="#171411" strokeWidth="1"/><path d="m48 87 12 1" stroke={look.trim} strokeWidth="1.1"/></g>
      {look.cloak ? <path d="M31 44q-8 16-5 35l9-2-2-24 6-9Z" fill={look.cloth} stroke="#231d17" strokeWidth="1.2"/> : null}
      <g className="ever-torso">
        <path d="M29 39 39 35l13 5 6 28H25Z" fill={look.cloth} stroke="#211a14" strokeWidth="1.5"/>
        <path d="m30 41 9-3 2 22H27Z" fill={look.trim} opacity=".55"/>
        <path d="m40 38 10 4 4 19-11-2Z" fill="#fff" opacity=".09"/>
        <path d="M28 63h28v5H27Z" fill="#30261d" stroke="#17130f" strokeWidth="1"/><path d="M39 62h7v7h-7Z" fill="#bd9659" stroke="#4b3721" strokeWidth="1"/><circle cx="42.5" cy="65.5" r="1" fill="#e6d2a4"/>
        <path d="M31 44h7m-7 3h6m12-2h4" stroke="#ead7b6" strokeWidth=".75" opacity=".55"/>
        {look.mark === "cross" ? <path d="M39 45h5v4h4v5h-4v7h-5v-7h-4v-5h4Z" fill={look.trim} stroke="#60491f" strokeWidth=".8"/> : null}
        {look.mark === "sun" ? <g fill="none" stroke={look.trim}><circle cx="42" cy="51" r="4" strokeWidth="1.4"/><path d="M42 44v2m0 10v2m-7-7h2m10 0h2m-12-5 1.5 1.5m7 7 1.5 1.5m0-10-1.5 1.5m-7 7L37 56" strokeWidth="1"/></g> : null}
        {look.shield ? <g className="ever-shield"><path d="M12 42h17l-1 19-8 8-8-8Z" fill={look.cloth} stroke={look.trim} strokeWidth="1.6"/><path d="M15 46h11l-1 13-5 5-5-5Z" fill="none" stroke="#e0ca99" strokeWidth=".9" opacity=".8"/><path d="m20 45 1 17" stroke={look.trim} strokeWidth="1"/></g> : null}
      </g>
      <g className="ever-head">
        <path d="M34 25q0-13 10-13 12 0 14 14l-2 14q-4 7-13 7-9-1-11-9Z" fill={look.skin} stroke="#493525" strokeWidth="1.4"/>
        <path d="M48 28q6 0 10 3l-5 5-6-2Z" fill={look.skin} stroke="#62432d" strokeWidth=".9"/>
        <path d="M49 29h2" stroke="#30261d" strokeWidth="1.2"/><path d="M55 33 58 34" stroke="#573d2a" strokeWidth="1"/>
        <path d="M40 36q5 2 9-1" fill="none" stroke="#78513a" strokeWidth="1.1"/>
        <path d="M39 40q4 4 9 1" fill="none" stroke="#f0dec0" strokeWidth="2.2"/>
        <path d="M37 28q3-2 6 0" stroke="#4c3828" strokeWidth="1.2"/><circle cx="42" cy="29" r=".8" fill="#17130f"/>
        <path d="M32 35q-4 4-2 9l6-4" fill={look.skin} stroke="#60432e" strokeWidth=".8"/>
        <Helm look={look}/>
      </g>
      <g className="ever-arm ever-arm-back"><path d="M30 43 24 50l-1 12 5 2 6-12Z" fill={look.skin} stroke="#5d412d" strokeWidth="1.2"/><path d="m23 60 5 2 2 5-6 1-3-4Z" fill={look.skin}/></g>
      <g className="ever-arm ever-arm-front"><path d="m51 43 7 7-1 11-6 2-4-11Z" fill={look.cloth} stroke="#292119" strokeWidth="1.2"/><path d="m52 58 5 1 2 6-5 3-4-4Z" fill={look.skin} stroke="#513a29" strokeWidth=".8"/><Weapon look={look}/></g>
      <path d="m35 43 5 4 3 0 4-4" fill="none" stroke={look.trim} strokeWidth="1.4"/>
    </svg>
  );
}

function GoblinFigure({ id, moving, action, zealot }: { id: string; moving: boolean; action?: FigureAction; zealot?: boolean }) {
  const boss = ["goblin-guntak", "goblin-grukk", "goblin-varkish", "goblin-driggs", "goblin-warboss", "goblin-elder"].includes(id);
  const caster = ["goblin-shaman", "goblin-soothsayer", "goblin-elder", "goblin-driggs"].includes(id);
  const archer = ["goblin-scrapper", "goblin-skirmisher", "goblin-soothsayer", "goblin-elder"].includes(id);
  const green = boss ? "#75934d" : "#789b58";
  const hide = boss ? "#514b3e" : "#514335";
  const motion = action ? `ever-action-${action}` : "";
  return (
    <svg viewBox="0 0 80 100" className={`h-full w-full overflow-visible ${moving ? "ever-march" : "ever-stand"} ${motion} ${zealot ? "ever-zealot" : ""}`} aria-hidden>
      <g className="ever-goblin-scale" transform={boss ? "translate(2 4) scale(.96 .96)" : "translate(5 14) scale(.87 .87)"}>
        <ellipse cx="40" cy="94" rx="19" ry="3.5" fill="#000" opacity=".5"/>
        <g className="ever-leg ever-leg-a"><path d="m30 69-7 17 8 3 8-18Z" fill={green} stroke="#3c5032" strokeWidth="1.4"/><path d="M21 86h14l3 5-1 4H17l1-5Z" fill="#382c21" stroke="#201914" strokeWidth="1"/><path d="m23 88 12 1" stroke="#806143" strokeWidth="1.4"/></g>
        <g className="ever-leg ever-leg-b"><path d="m45 68 5 18 9 2v-5l-5-18Z" fill={green} stroke="#3c5032" strokeWidth="1.4"/><path d="M49 86h14l4 5-1 4H47l-1-5Z" fill="#382c21" stroke="#201914" strokeWidth="1"/><path d="m51 88 12 1" stroke="#806143" strokeWidth="1.4"/></g>
        <path d="M31 48q9-5 20 0l7 20-5 9H27l-4-9Z" fill={hide} stroke="#2e261e" strokeWidth="1.6"/>
        <path d="M30 51 40 47l3 25H27l-2-6Z" fill="#826745" opacity=".55"/>
        <path d="m31 52 9 3 10-5 4 8-10 6-10-4-8 7-3-5Z" fill="#7c817b" stroke="#393b36" strokeWidth="1.5"/>
        <path d="M28 66h28v5H28Z" fill="#29221c"/><path d="M40 65h7v7h-7Z" fill="#ad824c" stroke="#3d3021" strokeWidth=".9"/><circle cx="43.5" cy="68.5" r="1" fill="#ead4a2"/>
        <g className="ever-head">
          <path d="m30 27-23-12 8 29 17-2Zm23 0 24-13-8 31-17-5Z" fill={green} stroke="#3d5231" strokeWidth="2"/>
          <path d="m12 20 17 12-14 5Zm59-1L54 32l14 4Z" fill="#b06f59"/>
          <path d="M30 25q1-14 12-15t16 15l-2 17q-4 9-14 9T29 41Z" fill={green} stroke="#3d5231" strokeWidth="1.6"/>
          <path d="m32 30 9 2 2-2 8 1 7-3-3 7-7 1-5-2-8 2Z" fill="#403b30"/>
          <path d="M33 31q4-4 9 0m3 0q5-4 9 0" fill="none" stroke="#d2c58e" strokeWidth="1.5"/><circle cx="39" cy="31" r="1.1" fill="#181610"/><circle cx="50" cy="31" r="1.1" fill="#181610"/>
          <path d="m42 35 7 2-4 8-5-2Z" fill="#91aa65" stroke="#526b3b" strokeWidth=".8"/><path d="M41 45q6 2 12-1" stroke="#443225" strokeWidth="1.2"/>
          <path d="m40 45 3 6 3-1m7-5-2 6-3-1" fill="#eadfc4" stroke="#493927" strokeWidth=".7"/>
          {boss ? <path d="m30 23 2-8 8 5 5-11 7 11 7-7 1 12Z" fill="#927344" stroke="#413522" strokeWidth="1.4"/> : id.includes("assassin") || id.includes("cutthroat") ? <path d="m29 26 3-10q12-8 24 1l5 10-12-4-12 4Z" fill="#332821" stroke="#1e1915" strokeWidth="1.2"/> : null}
        </g>
        <g className="ever-arm ever-arm-back"><path d="m30 50-8 8-2 12 6 2 8-12Z" fill={green} stroke="#3d5231" strokeWidth="1.4"/><path d="m21 68 6 2 2 6-7 1-4-4Z" fill={green} stroke="#3d5231" strokeWidth="1"/></g>
        <g className="ever-arm ever-arm-front">
          <path d="m52 49 9 8 1 13-6 3-8-13Z" fill={green} stroke="#3d5231" strokeWidth="1.4"/><path d="m56 69 6-2 5 4-3 6-7-1Z" fill={green} stroke="#3d5231" strokeWidth="1"/>
          {caster ? <g><path d="M65 20v67" stroke="#493822" strokeWidth="3.5"/><path d="M64 47v38" stroke="#a78655" strokeWidth="1"/><path d="m65 11 6 9-6 5-6-5Z" fill="#8aa398" stroke="#34443c" strokeWidth="1.2"/><circle cx="65" cy="19" r="2" fill="#c4d4b6"/></g> : archer ? <g fill="none"><path d="M64 34q14 19 0 39" stroke="#76512f" strokeWidth="2.7"/><path d="m64 35 1 37" stroke="#e0d0aa" strokeWidth=".8"/></g> : <g><path d="M63 39 73 26l3 2-10 15Z" fill="#aeb4b2" stroke="#373a37" strokeWidth="1"/><path d="M59 44h10v3H59Z" fill="#a08052"/><path d="m64 47 0 8" stroke="#483523" strokeWidth="2.2"/></g>}
        </g>
        <path d="m33 47 7 5 5-1 5-4" fill="none" stroke="#c0a06d" strokeWidth="1.4"/>
      </g>
    </svg>
  );
}

export function MedievalFigure({ id, name = "", moving, zealot, action, actionId = 0 }: { id: string; name?: string; moving: boolean; zealot?: boolean; action?: FigureAction; actionId?: number }) {
  if (id.startsWith("goblin-") || id.startsWith("bandit-") || id.startsWith("undead-") || ["specter","banshee","rotting-zombie","skeleton-soldier","grave-abomination","skeletal-archer","wraith","plaguebearer","gravebound","soul-eater","ancient","soul-tyrant","deathless","unhallowed","warrior", "paladin", "rogue", "ranger", "wizard", "necromancer", "cleric", "shamon", "thrall", "skirmisher", "brute", "cultist", "warden"].includes(id)) {
    const pose = action && !["strike", "react", "cast", "heal"].includes(action) ? action as AvatarPose
      : action === "strike" ? "melee" : action === "cast" ? "magic" : action === "react" ? "hit" : undefined;
    return <AvatarFigure id={id} name={name} moving={moving} action={pose ? { id: actionId, kind: pose } : undefined}/>;
  }
  return <HeroFigure look={LOOKS[id] ?? LOOKS.thrall!} moving={moving} action={action} zealot={zealot}/>;
}
