import { PotionBackpack } from "./PotionBackpack";
import { currentMana } from "@/game/expeditionResources";
import * as Dialog from "@radix-ui/react-dialog";
import { Shield } from "lucide-react";
import { useState, type ReactNode } from "react";
import { allyFromFighter, ATTR_LABEL, cardDamagePower, CLASSES, fighterGearStats, underlyingRecovery } from "@/game/data";
import { COMBAT_OUTCOME_RULES, exceptionalChance } from "@/game/combatOutcomes";
import { fighterWithEquipment, installGear, removeEquippedGear } from "@/game/equipment";
import { canEquipGear, gearById, gearDescription, gearPurchasePrice, gearSlotLabel, gearSlots, type GearItem } from "@/game/items";
import { useGame } from "@/game/store";
import { ATTRIBUTES, GEAR_SLOTS, type Fighter, type GearItemId, type Profile } from "@/game/types";
import { GhostButton, Portrait, PrimaryButton } from "./ui";

const SELECT_STYLE = "min-h-11 w-full min-w-0 rounded-lg border border-border bg-bg px-2 text-base text-fg";
type Difference = { name: string; before: number; after: number; percent?: boolean };

function comparisonStats(fighter: Fighter): number[] {
  const unit = allyFromFighter(fighter);
  const chance = exceptionalChance(unit.dexterity) * 100;
  return [
    unit.maxHp, unit.maxMana, underlyingRecovery(unit, "hp"), underlyingRecovery(unit, "mana"),
    unit.healPower, unit.melee, cardDamagePower(unit, "ranged", 1), unit.dexterity, unit.blockPower, unit.armor ?? 0,
    ...Object.values(COMBAT_OUTCOME_RULES.exceptional).map(({ share }) => Number((chance * share).toFixed(3))),
  ];
}

const STAT_NAMES = [
  "Maximum HP", "Maximum MP", "Base HP recovery", "Base MP recovery", "Healing power", "Melee power",
  "Ranged Attack power", "Effective Dexterity", "Block power", "Total armor", "Bonus chance", "Critical chance", "Legendary chance",
];

type ClaimGear = (itemId: GearItemId, fighterId?: string) => void;

function GearDetails({ item }: { item: GearItem }) {
  return (
    <div className="min-w-0 break-words text-xs leading-relaxed text-muted">
      <p className="text-sm font-semibold text-fg">{item.name}</p>
      <p className="capitalize">{item.rarity} · {gearSlotLabel(item)}</p>
      <p>{gearDescription(item) || "No stat bonuses"}</p>
      <p>Classes: {item.allowedClasses.length === Object.keys(CLASSES).length ? "All classes" : item.allowedClasses.map((id) => CLASSES[id].name).join(", ")}</p>
      {gearSlots(item).length > 1 ? <p>Occupies {gearSlots(item).join(" and ")} together.</p> : null}
    </div>
  );
}

function FighterPicker({ fighters, fighter, onSelect }: { fighters: Fighter[]; fighter: Fighter; onSelect: (id: string) => void }) {
  const stats = fighterGearStats(fighter);
  return (
    <div className="flex items-center gap-3">
      <div className="size-12 shrink-0 overflow-hidden rounded-lg border border-border">
        <Portrait key={fighter.classId} id={fighter.classId} alt={CLASSES[fighter.classId].name} />
      </div>
      <label className="min-w-0 flex-1 text-sm">
        <span className="mb-1 block text-muted">Fighter</span>
        <select className={SELECT_STYLE} value={fighter.id} onChange={(event) => onSelect(event.target.value)}>
          {fighters.map((entry) => (
            <option key={entry.id} value={entry.id}>{entry.name} · {CLASSES[entry.classId].name}{entry.slot == null ? " (held back)" : ""}</option>
          ))}
        </select>
        <span className="mt-1 block text-xs tabular-nums text-muted">{fighter.hp}/{stats.hp} HP · {currentMana(fighter, stats.mana)}/{stats.mana} MP</span>
      </label>
    </div>
  );
}

function orderedFighters(fighters: Fighter[]) {
  return [...fighters].sort((a, b) => (a.slot ?? 9) - (b.slot ?? 9));
}

function DifferenceTable({ label, rows, bonuses = false }: { label: string; rows: Difference[]; bonuses?: boolean }) {
  if (!rows.length) return null;
  const value = (number: number) => bonuses ? (number > 0 ? `+${number}` : number === 0 ? "—" : number) : number;
  return (
    <table className="w-full table-fixed text-left text-xs tabular-nums">
      <caption className="mb-1 text-left text-sm font-semibold">{label}</caption>
      <thead className="text-muted">
        <tr>
          <th scope="col" className="w-[39%] py-1.5 font-medium">Attribute</th>
          <th scope="col" className="text-right font-medium">Equipped</th>
          <th scope="col" className="text-right font-medium">New</th>
          <th scope="col" className="text-right font-medium">Change</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ name, before, after, percent }) => {
          const delta = Number((after - before).toFixed(3));
          const unit = percent ? "%" : "";
          return (
            <tr key={name} className="border-t border-border">
              <th scope="row" className="break-words py-1.5 pr-1 font-normal">{name}</th>
              <td className="text-right">{value(before)}{unit}</td>
              <td className="text-right">{value(after)}{unit}</td>
              <td className={`text-right font-semibold ${delta > 0 ? "text-emerald-300" : delta < 0 ? "text-red-300" : "text-muted"}`}>
                {delta > 0 ? `+${delta}` : delta || "—"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function GearComparison({ fighter, item, onEquip, purchase, preserveCurrentHp }: {
  fighter: Fighter;
  item: GearItem;
  onEquip: () => void;
  preserveCurrentHp?: boolean;
  purchase?: { price: number; credits: number };
}) {
  const { equipment, displaced } = installGear(fighter.equipment ?? {}, item, item.slot);
  const replaced = displaced.flatMap((id) => gearById(id) ?? []);
  const eligible = canEquipGear(item, fighter.classId, item.slot);
  const safe = fighterWithEquipment(fighter, equipment, preserveCurrentHp) !== null;
  const affordable = !purchase || purchase.credits >= purchase.price;
  const before = comparisonStats(fighter);
  const after = comparisonStats({ ...fighter, equipment });
  const bonuses = ATTRIBUTES.map((attribute) => ({
    name: ATTR_LABEL[attribute],
    before: replaced.reduce((total, gear) => total + (gear.attributes?.[attribute] ?? 0), 0),
    after: item.attributes?.[attribute] ?? 0,
  }));
  bonuses.push(
    { name: "Armor", before: replaced.reduce((total, gear) => total + gear.armor, 0), after: item.armor },
    ...(["melee", "ranged"] as const).map((kind) => ({
      name: kind === "melee" ? "Melee damage bonus" : "Ranged damage bonus",
      before: replaced.reduce((total, gear) => total + (gear.damageType === kind ? gear.damage ?? 0 : 0), 0),
      after: item.damageType === kind ? item.damage ?? 0 : 0,
    })),
  );
  const derived = STAT_NAMES.map((name, index) => ({
    name, before: before[index]!, after: after[index]!, percent: name.endsWith("chance"),
  })).filter((row) => row.before !== row.after);
  return (
    <section className="grid min-w-0 gap-3" aria-label="Equipment comparison">
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0 rounded-lg border border-border p-2">
          <h4 className="mb-1 text-xs font-semibold text-primary">Currently equipped</h4>
          {replaced.length ? (
            <ul className="space-y-2">{replaced.map((gear) => <li key={gear.id}><GearDetails item={gear} /></li>)}</ul>
          ) : <p className="text-sm text-muted">Empty · {gearSlotLabel(item)}</p>}
        </div>
        <div className="min-w-0 rounded-lg border border-primary/40 p-2">
          <h4 className="mb-1 text-xs font-semibold text-primary">New item</h4>
          <GearDetails item={item} />
        </div>
      </div>
      <DifferenceTable label="Equipment bonuses" rows={bonuses.filter((row) => row.before || row.after)} bonuses />
      <DifferenceTable label="Fighter stats after equip" rows={derived} />
      {!eligible ? <p className="text-sm text-red-300">{CLASSES[fighter.classId].name} cannot equip this item.</p> : null}
      {eligible && !safe ? <p className="text-sm text-red-300">{fighter.name} is too wounded to lose that much maximum HP.</p> : null}
      {eligible && safe && replaced.length ? <p className="text-xs text-muted">Displaced equipment returns to the stash.</p> : null}
      {!affordable ? <p className="text-sm text-red-300">You don’t have enough credits for this item.</p> : null}
      <PrimaryButton type="button" className="w-full justify-center" disabled={!eligible || !safe || !affordable} onClick={onEquip}>
        {purchase ? `Buy and equip on ${fighter.name} · ${purchase.price} credits` : `Equip on ${fighter.name}`}
      </PrimaryButton>
    </section>
  );
}

function EquipmentWindow({ trigger, title, children }: { trigger: ReactNode; title: string; children: ReactNode }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="card-vendor-backdrop" />
        <Dialog.Content aria-describedby={undefined} className="card-vendor-window expedition-equipment-window">
          <header className="card-vendor-header flex-wrap">
            <Dialog.Title className="font-display text-2xl">{title}</Dialog.Title>
            <Dialog.Close asChild><GhostButton type="button">Return to expedition</GhostButton></Dialog.Close>
          </header>
          <div className="card-vendor-stock overscroll-contain">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CompanyEquipment({ profile }: { profile: Profile }) {
  const equipGear = useGame((state) => state.equipGear);
  const preserveCurrentHp = useGame((state) => state.screen !== "map");
  const [fighterId, setFighterId] = useState("");
  const [itemId, setItemId] = useState("");
  const fighters = orderedFighters(profile.fighters);
  const fighter = fighters.find((entry) => entry.id === fighterId) ?? fighters[0];
  if (!fighter) return <p className="text-muted">Your company has no fighters yet.</p>;
  const stash = [...new Set(profile.itemStash ?? [])].flatMap((id) => gearById(id) ?? []);
  const item = stash.find((entry) => entry.id === itemId);
  return (
    <div className="grid gap-4">
      <FighterPicker fighters={fighters} fighter={fighter} onSelect={setFighterId} />
      {fighter.slot != null && <details className="rounded-lg border border-border p-2">
        <summary className="cursor-pointer py-2 text-sm">Combat potions</summary>
        <PotionBackpack fighter={fighter} stock={profile.potions} />
      </details>}
      <ul aria-label="Equipment slots" className="grid min-w-0 gap-2 sm:grid-cols-2">
        {GEAR_SLOTS.map((slot) => {
          const equipped = gearById(fighter.equipment?.[slot]);
          const covering = !equipped && Object.values(fighter.equipment ?? {}).map(gearById).find((gear) => gear && gearSlots(gear).includes(slot));
          const canRemove = equipped && fighterWithEquipment(fighter, removeEquippedGear(fighter.equipment ?? {}, slot).equipment, preserveCurrentHp);
          return (
            <li key={slot} className="min-w-0 rounded-lg border border-border p-2">
              <p className="mb-1 text-xs font-semibold capitalize text-primary">{slot}</p>
              {equipped ? <GearDetails item={equipped} /> : <p className="text-sm text-muted">{covering ? `Occupied by ${covering.name}` : "Empty"}</p>}
              {equipped ? (
                canRemove
                  ? <GhostButton type="button" className="mt-2" aria-label={`Unequip ${equipped.name}`} onClick={() => equipGear(fighter.id, slot, "")}>Unequip</GhostButton>
                  : <p className="mt-1 text-xs text-red-300">Too wounded to unequip.</p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <label className="text-sm">
        <span className="mb-1 block text-muted">Gear stash</span>
        <select className={SELECT_STYLE} value={item?.id ?? ""} onChange={(event) => setItemId(event.target.value)} disabled={!stash.length}>
          <option value="">{stash.length ? "Choose an item to compare" : "Stash is empty"}</option>
          {stash.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select>
      </label>
      {item ? <GearComparison fighter={fighter} item={item} preserveCurrentHp={preserveCurrentHp} onEquip={() => {
        equipGear(fighter.id, item.slot, item.id);
        setItemId("");
      }} /> : null}
    </div>
  );
}

export function ExpeditionEquipment({ profile }: { profile: Profile }) {
  return (
    <EquipmentWindow title="Company equipment" trigger={
      <GhostButton type="button" className="shrink-0" aria-label="Company equipment">
        <Shield size={16} aria-hidden="true" /> <span className="hidden sm:inline">Equipment</span>
      </GhostButton>
    }>
      <CompanyEquipment profile={profile} />
    </EquipmentWindow>
  );
}

export function GearRewardOptions({ fighters, choices, onClaim }: { fighters: Fighter[]; choices: GearItemId[]; onClaim: ClaimGear }) {
  const items = choices.flatMap((id) => gearById(id) ?? []);
  const [itemId, setItemId] = useState("");
  const [fighterId, setFighterId] = useState("");
  const item = items.find((entry) => entry.id === itemId) ?? items[0];
  if (!item) return null;
  const company = orderedFighters(fighters);
  const fighter = company.find((entry) => entry.id === fighterId)
    ?? company.find((entry) => canEquipGear(item, entry.classId, item.slot))
    ?? company[0];
  return (
    <div className="grid gap-3">
      {items.length > 1 ? (
        <label className="text-sm">
          <span className="mb-1 block text-muted">Reward to compare</span>
          <select className={SELECT_STYLE} value={item.id} onChange={(event) => setItemId(event.target.value)}>
            {items.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>
      ) : null}
      {fighter ? (
        <>
          <FighterPicker fighters={company} fighter={fighter} onSelect={setFighterId} />
          <GearComparison fighter={fighter} item={item} onEquip={() => onClaim(item.id, fighter.id)} />
        </>
      ) : <GearDetails item={item} />}
      <GhostButton type="button" className="w-full justify-center" onClick={() => onClaim(item.id)}>Keep in stash</GhostButton>
    </div>
  );
}

export function GearRewardDialog({ trigger, fighters, item, onClaim }: { trigger: ReactNode; fighters: Fighter[]; item: GearItemId; onClaim: ClaimGear }) {
  return (
    <EquipmentWindow title="Compare equipment reward" trigger={trigger}>
      <GearRewardOptions fighters={fighters} choices={[item]} onClaim={onClaim} />
    </EquipmentWindow>
  );
}


export function StoreGearComparison({ item, profile, sold }: { item: GearItem; profile: Profile; sold: boolean }) {
  const buyRunGear = useGame((state) => state.buyRunGear);
  const [fighterId, setFighterId] = useState("");
  const fighters = orderedFighters(profile.fighters);
  const fighter = fighters.find((entry) => entry.id === fighterId)
    ?? fighters.find((entry) => canEquipGear(item, entry.classId, item.slot))
    ?? fighters[0];
  const price = gearPurchasePrice(item);
  return (
    <EquipmentWindow title="Compare field gear" trigger={
      <GhostButton type="button" className="mt-2 w-full justify-center" disabled={sold || !fighter}>
        {sold ? "Sold" : `Compare gear · ${price} credits`}
      </GhostButton>
    }>
      {sold ? <p role="status">{item.name} purchased and equipped.</p> : fighter ? (
        <div className="grid gap-3">
          <FighterPicker fighters={fighters} fighter={fighter} onSelect={setFighterId} />
          <GearComparison fighter={fighter} item={item} purchase={{ price, credits: profile.credits }} onEquip={() => buyRunGear(fighter.id)} />
        </div>
      ) : null}
    </EquipmentWindow>
  );
}
