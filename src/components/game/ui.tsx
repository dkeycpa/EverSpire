import { publicAsset } from "@/lib/public-asset";
import { BookOpen, Music2, Volume2, VolumeX, X } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useState } from "react";
import { xpRequired } from "@/game/data";
import { useGame } from "@/game/store";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export function PrimaryButton({ className = "", ...props }: ButtonProps) {
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-ink disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
      {...props}
    />
  );
}

export function XpBar({ level, xp }: { level: number; xp: number }) {
  const need = xpRequired(level);
  const pct = need == null || need <= 0 ? 100 : Math.max(0, Math.min(100, (Math.max(0, xp) / need) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs text-muted">
        <span>Level {level}</span>
        <span className="tabular-nums">{need == null ? "Highest level" : `${Math.max(0, xp)} / ${need}`}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-bg" role="meter" aria-valuemin={0} aria-valuemax={need ?? 100} aria-valuenow={need == null ? 100 : xp} aria-label="Experience">
        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function GhostButton({ className = "", ...props }: ButtonProps) {
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-fg disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
      {...props}
    />
  );
}

export function Wordmark() {
  return <span className="font-display text-sm tracking-widest text-primary">EVERSPIRE</span>;
}

export function TopBar({
  onBack,
  backLabel,
  menu,
}: {
  onBack?: () => void;
  backLabel?: string;
  menu?: { id: string; label: string; onClick: () => void }[];
}) {
  const muted = useGame((state) => state.muted);
  const toggleMuted = useGame((state) => state.toggleMuted);
  const musicOn = useGame((state) => state.musicOn);
  const toggleMusic = useGame((state) => state.toggleMusic);
  const openCodex = useGame((state) => state.openCodex);
  const screen = useGame((state) => state.screen);
  const battlePhase = useGame((state) => state.battle?.phase);
  const [menuOpen, setMenuOpen] = useState(false);
  const pages = menu ?? [];
  return (
    <div className={`flex items-center justify-between gap-3 ${menuOpen ? "relative z-30" : ""}`}>
      {onBack ? (
        <button type="button" className="inline-flex min-h-11 items-center text-sm text-muted" onClick={onBack}>
          {backLabel ?? "Back"}
        </button>
      ) : (
        <Wordmark />
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={`inline-flex size-11 items-center justify-center rounded-lg border border-border bg-surface ${musicOn ? "text-primary" : "text-muted"}`}
          onClick={toggleMusic}
          aria-label={musicOn ? "Turn music off" : "Turn music on"}
          aria-pressed={musicOn}
          title={musicOn ? "Music on" : "Music off"}
        >
          <Music2 className="size-4" />
        </button>
        <button
          type="button"
          className={`inline-flex size-11 items-center justify-center rounded-lg border border-border bg-surface ${muted ? "text-muted" : "text-primary"}`}
          onClick={toggleMuted}
          aria-label={muted ? "Turn sound effects on" : "Turn sound effects off"}
          aria-pressed={!muted}
          title={muted ? "Sound effects off" : "Sound effects on"}
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
        {screen !== "codex" ? (
          <div className="relative">
            <button
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-lg border border-border bg-surface"
              onClick={() => (pages.length > 0 ? setMenuOpen((open) => !open) : openCodex())}
              aria-expanded={pages.length > 0 ? menuOpen : undefined}
              aria-haspopup={pages.length > 0 ? "menu" : undefined}
              aria-label={pages.length > 0 ? "Encyclopedia menu" : "Open the encyclopedia"}
            >
              <BookOpen className="size-4" />
            </button>
            {menuOpen && pages.length > 0 ? (
              <>
                <button type="button" className="fixed inset-0 z-20 cursor-default" aria-label="Close menu" onClick={() => setMenuOpen(false)} />
                <div role="menu" className="absolute right-0 z-30 mt-1 w-44 overflow-hidden rounded-lg border border-border bg-surface shadow-lg">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={screen === "battle" && battlePhase !== "assign"}
                    className="flex min-h-11 w-full items-center px-3 text-left text-sm font-semibold disabled:opacity-50"
                    onClick={() => {
                      setMenuOpen(false);
                      openCodex();
                    }}
                  >
                    Encyclopedia
                  </button>
                  {pages.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      className="flex min-h-11 w-full items-center border-t border-border px-3 text-left text-sm font-semibold"
                      onClick={() => {
                        setMenuOpen(false);
                        item.onClick();
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function Notice() {
  const notice = useGame((state) => state.notice);
  const setNotice = useGame((state) => state.setNotice);
  if (!notice) return null;
  return (
    <p className="mt-3 flex items-start justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-sm" role="status">
      <span>{notice}</span>
      <button type="button" className="inline-flex size-11 items-center justify-center text-muted" onClick={() => setNotice(null)} aria-label="Dismiss">
        <X className="size-4" />
      </button>
    </p>
  );
}

export function Portrait({ id, alt, className = "" }: { id: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex h-full w-full items-center justify-center font-display text-2xl text-primary">
        {alt.slice(0, 1)}
      </div>
    );
  }
  return (
    <img
      src={publicAsset(`/portraits/${id === "warrior" || id === "rogue" ? `${id}-updated.png` : `${id}.jpg`}`)}
      alt={alt}
      className={`h-full w-full object-cover ${className}`}
      onError={() => setFailed(true)}
    />
  );
}

export function SpireMark() {
  const bars = ["w-4", "w-6", "w-8", "w-10", "w-14", "w-16", "w-20"];
  return (
    <div className="flex flex-col items-center gap-1" aria-hidden="true">
      <div className="size-2 rotate-45 bg-primary" />
      {bars.map((width) => (
        <div key={width} className={`${width} h-2 rounded-sm bg-primary`} />
      ))}
    </div>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-border bg-surface p-4 ${className}`}>{children}</section>;
}
