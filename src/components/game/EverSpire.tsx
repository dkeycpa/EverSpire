import { EliteBossScreen } from "./EliteBossScreen";
import { publicAsset } from "@/lib/public-asset";
import { useEffect, useRef, useState } from "react";
import { useGame } from "@/game/store";
import { AscensionRewardScreen } from "./AscensionRewardScreen";
import { AscendScreen } from "./AscendScreen";
import { BattleScreen } from "./BattleScreen";
import { CampScreen } from "./CampScreen";
import { CodexScreen } from "./CodexScreen";
import { DraftScreen } from "./DraftScreen";
import { ExpeditionScreen } from "./ExpeditionSelect";
import { HomeScreen } from "./HomeScreen";
import { RunMapScreen } from "./RunMapScreen";
import { PointsScreen } from "./PointsScreen";
import { TrainingScreen } from "./TrainingScreen";
import { TreasureScreen } from "./TreasureScreen";

export function EverSpire() {
  const boot = useGame((state) => state.boot);
  const screen = useGame((state) => state.screen);
  const faction = useGame((state) => state.faction);
  const musicOn = useGame((state) => state.musicOn);
  const setMusicOn = useGame((state) => state.setMusicOn);
  const [musicVolume, setMusicVolume] = useState(24);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    boot();
  }, [boot]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = musicVolume / 100;
    if (musicOn) {
      void audio.play().catch(() => setMusicOn(false));
    } else {
      audio.pause();
    }
  }, [musicOn, musicVolume, faction]);

  let page;
  if (screen === "draft") page = <DraftScreen />;
  else if (screen === "points") page = <PointsScreen />;
  else if (screen === "camp") page = <CampScreen />;
  else if (screen === "training") page = <TrainingScreen />;
  else if (screen === "expeditions") page = <ExpeditionScreen />;
  else if (screen === "map") page = <RunMapScreen />;
  else if (screen === "treasure") page = <TreasureScreen />;
  else if (screen === "elite-prep") page = <EliteBossScreen />;
  else if (screen === "battle") page = <BattleScreen />;
  else if (screen === "ascension-reward") page = <AscensionRewardScreen />;
  else if (screen === "ascend") page = <AscendScreen />;
  else if (screen === "codex") page = <CodexScreen />;
  else page = <HomeScreen musicVolume={musicVolume} setMusicVolume={setMusicVolume} />;

  return (
    <>
      <audio
        ref={audioRef}
        src={publicAsset(faction === "computer" ? "/audio/spire-ambience.wav" : faction === "undead" ? "/audio/spire-ambience.wav" : "/audio/bandit-forest.wav")}
        loop
        preload="auto"
        aria-hidden="true"
      />
      {page}
    </>
  );
}
