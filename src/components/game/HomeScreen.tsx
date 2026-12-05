import { publicAsset } from "@/lib/public-asset";
import { Download, Trash2, Upload, BookOpen, Music2, Sparkles, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ROOM_NAMES } from "@/game/data";
import { serializeSave } from "@/game/save";
import { useGame } from "@/game/store";
import { GhostButton, Notice, Panel, PrimaryButton, SpireMark } from "./ui";

// Only player-selectable classes belong in this teaser. Enemy portraits (including
// the Warden) must never appear as potential party members.
const PREVIEW_HEROES = [
  { name: "Warrior", role: "THE VANGUARD", image: publicAsset("/portraits/warrior-updated.png") },
  { name: "Ranger", role: "THE PATHFINDER", image: publicAsset("/portraits/ranger.jpg") },
  { name: "Wizard", role: "THE ARCANIST", image: publicAsset("/portraits/wizard.jpg") },
  { name: "Cleric", role: "THE KEEPER", image: publicAsset("/portraits/cleric.jpg") },
  { name: "Rogue", role: "THE SHADOW", image: publicAsset("/portraits/rogue-updated.png") },
  { name: "Paladin", role: "THE OATHKEEPER", image: publicAsset("/portraits/paladin.jpg") },
  { name: "Necromancer", role: "THE BLOODWEAVER", image: publicAsset("/portraits/necromancer.jpg") },
  { name: "Shaman", role: "THE WILDSPEAKER", image: publicAsset("/portraits/shamon.jpg") },
];

export function HomeScreen({
  musicVolume,
  setMusicVolume,
}: {
  musicVolume: number;
  setMusicVolume: (volume: number) => void;
}) {
  const profiles = useGame((state) => state.profiles);
  const createProfile = useGame((state) => state.createProfile);
  const openProfile = useGame((state) => state.openProfile);
  const deleteProfile = useGame((state) => state.deleteProfile);
  const openCodex = useGame((state) => state.openCodex);
  const importSave = useGame((state) => state.importSave);
  const muted = useGame((state) => state.muted);
  const musicOn = useGame((state) => state.musicOn);
  const toggleMuted = useGame((state) => state.toggleMuted);
  const toggleMusic = useGame((state) => state.toggleMusic);
  const faction = useGame((state) => state.faction);
  const setFaction = useGame((state) => state.setFaction);
  const activeId = useGame((state) => state.activeId);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [previewOffset, setPreviewOffset] = useState(0);
  const [previewVisible, setPreviewVisible] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let swapTimer: number | undefined;
    const cycleTimer = window.setInterval(() => {
      setPreviewVisible(false);
      swapTimer = window.setTimeout(() => {
        setPreviewOffset((offset) => (offset + 2) % PREVIEW_HEROES.length);
        setPreviewVisible(true);
      }, 850);
    }, 8500);
    return () => {
      window.clearInterval(cycleTimer);
      if (swapTimer !== undefined) window.clearTimeout(swapTimer);
    };
  }, []);

  function download() {
    const blob = new Blob([serializeSave(profiles, activeId, muted, faction)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "everspire-ledger.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="ever-home">
      <header className="ever-home-bar">
        <div className="ever-home-brand" aria-label="EverSpire">
          <span className="ever-home-brand-mark"><SpireMark /></span>
          <span>EverSpire</span>
        </div>
        <div className="ever-home-tools">
          <span className="ever-home-kicker">AN RPG DECK BUILDER</span>
          <button
            type="button"
            className={`ever-home-icon-button ever-home-audio-button ${musicOn ? "is-on" : ""}`}
            onClick={toggleMusic}
            aria-label={musicOn ? "Turn faction music off" : "Turn faction music on"}
            aria-pressed={musicOn}
            title={musicOn ? "Music on — click to turn off" : "Music off — click to turn on"}
          >
            <Music2 size={18} />
          </button>
          <button
            type="button"
            className={`ever-home-icon-button ever-home-audio-button ${!muted ? "is-on" : ""}`}
            onClick={toggleMuted}
            aria-label={muted ? "Turn sound effects on" : "Turn sound effects off"}
            aria-pressed={!muted}
            title={muted ? "Sound effects off — click to turn on" : "Sound effects on — click to turn off"}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <label className="ever-home-volume-control" title={`Ambient volume: ${musicVolume}%`}>
            <span className="sr-only">Ambient volume</span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={musicVolume}
              onChange={(event) => setMusicVolume(Number(event.target.value))}
              aria-label="Ambient volume"
            />
          </label>
          <button type="button" className="ever-home-icon-button" onClick={openCodex} aria-label="Open encyclopedia" title="Encyclopedia">
            <BookOpen size={18} />
          </button>
        </div>
      </header>

      <section className={`ever-home-hero ${faction === "bandit" ? "is-bandit" : faction === "goblin" ? "is-goblin" : faction === "undead" ? "is-undead" : "is-spire"}`}>
        <div
          className="ever-home-art"
          role="img"
          aria-label={faction === "bandit" ? "A hidden bandit camp in a dark woodland at dusk" : faction === "goblin" ? "A goblin raiding camp in a tangled green wood" : faction === "undead" ? "An undead fortress beneath a cold moon" : "The EverSpire tower rising through dusk fog"}
        />
        <div className="ever-home-shade" />
        <div className="ever-home-hero-content">
          <div className="ever-home-eyebrow"><Sparkles size={14} /> YOUR LEGEND BEGINS HERE</div>
          <h1>EverSpire</h1>
          <p className="ever-home-intro">
            {faction === "bandit"
              ? "Slip into the woodland hideout, pass their watchful sentries, and hunt down the gang's leader."
              : faction === "goblin"
                ? "Outnumber the warband, break its waves of reinforcements, and survive the chiefs’ dirty tricks on the way to the final boss."
                : faction === "undead"
                  ? "Enter the fortress where fewer foes guard each hall, but every one hits harder. Fight through spectral ranks and officers to reach the pinnacle boss."
                : "The card effects are determined by how you build your fighters. Build your team to defeat factions of increasing difficulty. The team is a four-person group with specific rolls and abilities that you customize for the challenge. Good Luck!"}
          </p>

          <div className="ever-home-faction">
            <p className="ever-home-section-label">CHOOSE YOUR FOE</p>
            <div className="ever-home-faction-options" role="group" aria-label="Enemy faction">
              {([
                ["computer", "The Spire"],
                ["bandit", "Bandits"],
                ["goblin", "Goblin Warband"],
                ["undead", "Undead Fortress · Level 4"],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={faction === id}
                  onClick={() => setFaction(id)}
                  className={`ever-home-faction-button ${faction === id ? "is-selected" : ""}`}
                >
                  <span className={`ever-home-faction-glyph ${id === "bandit" ? "is-bandit" : id === "goblin" ? "is-goblin" : id === "undead" ? "is-undead" : ""}`} />
                  <span>{label}</span>
                  <span className="ever-home-faction-check">{faction === id ? "✓" : ""}</span>
                </button>
              ))}
            </div>
            <p className="ever-home-faction-copy">
              {faction === "bandit"
                ? "Move through guarded trails, concealed camps, and security posts as you close in on the bandit boss."
                : faction === "goblin"
                  ? "A level-three climb: numerous raiders, shamanic support, ambushes, and a four-chief rotation."
                  : faction === "undead"
                    ? "Level four: two to four foes per fight, escalating from rank-and-file to professionals and officers, then a random fortress boss. Undead equipment carries stronger level-four bonuses."
                  : "Face the Spire's own: thralls, skirmishers, cultists, brutes, and a warden. Each room grows more dangerous."}
            </p>
          </div>

          {naming ? (
            <form
              className="ever-home-create-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!name.trim()) return;
                createProfile(name);
              }}
            >
              <label className="sr-only" htmlFor="climber-name">Climber name</label>
              <input
                id="climber-name"
                value={name}
                maxLength={24}
                autoFocus
                placeholder="Name your climber…"
                onChange={(event) => setName(event.target.value)}
                className="ever-home-name-input"
              />
              <PrimaryButton type="submit" data-testid="new-climber" disabled={!name.trim()}>
                Begin the climb <span aria-hidden="true">→</span>
              </PrimaryButton>
            </form>
          ) : (
            <div className="ever-home-actions">
              <PrimaryButton type="button" onClick={() => setNaming(true)} className="ever-home-primary-action">
                Begin the climb <span aria-hidden="true">→</span>
              </PrimaryButton>
              <button type="button" className="ever-home-secondary-action" onClick={openCodex}>
                <BookOpen size={16} /> Explore the codex
              </button>
            </div>
          )}
          <div className="ever-home-hero-footnote"><span /> {faction === "bandit" ? "A hidden trail. A den of thieves." : faction === "goblin" ? "A dozen tricks. A hundred sharp teeth." : faction === "undead" ? "Cold stone. Fewer enemies. Stronger dead." : "A party of four. A tower without end."}</div>
        </div>
        <aside className="ever-home-party-preview" aria-label="A glimpse of the eight player-selectable classes">
          <div className="ever-home-party-heading">
            <span className="ever-home-party-rule" />
            <div><p>YOUR PARTY AWAITS</p><span>Four heroes. One climb.</span></div>
          </div>
          <div className={`ever-home-party-grid ${previewVisible ? "is-visible" : "is-fading"}`}>
            {[0, 1, 2, 3].map((slot) => {
              const hero = PREVIEW_HEROES[(previewOffset + slot) % PREVIEW_HEROES.length];
              return (
                <div className="ever-home-party-card" key={hero.name}>
                  <img src={hero.image} alt={`${hero.name} hero portrait`} />
                  <div className="ever-home-party-card-shade" />
                  <div className="ever-home-party-card-label"><span>{hero.role}</span><strong>{hero.name}</strong></div>
                </div>
              );
            })}
          </div>
        </aside>
      </section>

      <Notice />
      {importError ? <p className="mt-3 text-sm text-danger" role="alert">{importError}</p> : null}

      <section className="ever-home-ledger">
        <div className="ever-home-ledger-heading">
          <div>
            <p className="ever-home-section-label">YOUR ADVENTURES</p>
            <h2>Climbers <span>{profiles.length.toString().padStart(2, "0")}</span></h2>
            <p className="ever-home-ledger-subtitle">Return to a journey already begun, or start a new legend above.</p>
          </div>
          <div className="ever-home-ledger-tools">
            <GhostButton type="button" onClick={download} disabled={profiles.length === 0}>
              <Download className="size-4" /> Export saves
            </GhostButton>
            <GhostButton type="button" onClick={() => fileRef.current?.click()}>
              <Upload className="size-4" /> Import save
            </GhostButton>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                void file.text().then((text) => {
                  const error = importSave(text);
                  setImportError(error);
                });
              }}
            />
          </div>
        </div>

        {profiles.length === 0 ? (
          <div className="ever-home-empty-state">
            <div className="ever-home-empty-icon"><SpireMark /></div>
            <h3>No climbers yet</h3>
            <p>Your journey starts with a name. Create your first climber to gather a party, build a deck, and enter the Spire.</p>
            <button type="button" className="ever-home-empty-link" onClick={() => setNaming(true)}>Create your first climber <span>→</span></button>
          </div>
        ) : (
          <ul className="ever-home-profile-grid">
            {profiles
              .slice()
              .sort((a, b) => b.updatedAt - a.updatedAt)
              .map((profile) => (
                <li key={profile.id} className="ever-home-profile-card">
                  <div className="ever-home-profile-emblem"><SpireMark /></div>
                  <div className="ever-home-profile-details">
                    <p className="ever-home-profile-name">{profile.name}</p>
                    <p className="ever-home-profile-status">
                      {profile.expedition ? "Expedition · " : ""}
                      {profile.setup === "ready"
                        ? `Level ${profile.campaignLevel} · Room ${profile.room} ${ROOM_NAMES[profile.room] ?? ""} · ${profile.credits} credits`
                        : profile.setup === "points"
                          ? "Gifts not yet placed"
                          : "Party not chosen"}
                      {profile.wins > 0 ? ` · ${profile.wins} rooms won` : ""}
                    </p>
                    <span className="ever-home-profile-tag">{profile.setup === "ready" ? "JOURNEY IN PROGRESS" : "AWAITING DEPARTURE"}</span>
                  </div>
                  <div className="ever-home-profile-actions">
                    <PrimaryButton type="button" onClick={() => openProfile(profile.id)}>Continue <span aria-hidden="true">→</span></PrimaryButton>
                    {pendingDelete === profile.id ? (
                      <GhostButton type="button" onClick={() => deleteProfile(profile.id)}>Confirm delete</GhostButton>
                    ) : (
                      <button type="button" className="ever-home-delete" onClick={() => setPendingDelete(profile.id)} aria-label={`Delete ${profile.name}`} title="Delete climber">
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </li>
              ))}
          </ul>
        )}
      </section>
      <footer className="ever-home-footer"><span>EVERSPIRE</span><span>THE CLIMB IS YOURS</span></footer>
    </main>
  );
}
