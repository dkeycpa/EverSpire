import { useId } from "react";
import type { EliteBossAction } from "@/game/eliteBoss";
import "./colossus.css";

export function ColossusModel({ action, phase = 0, warning = false, defeated = false, dormant = false, hit = false, alternate = false, awakening = false }: {
  action?: EliteBossAction; phase?: number; warning?: boolean; defeated?: boolean; dormant?: boolean; hit?: boolean; alternate?: boolean; awakening?: boolean;
}) {
  const id = useId();
  const rock = `url(#${id}-rock)`;
  const dark = `url(#${id}-dark)`;
  const gold = `url(#${id}-gold)`;
  return (
    <svg viewBox="0 0 360 355" className="colossus-model" role="img" aria-label="Articulated Ancient Colossus"
      data-awakening={awakening} data-action={action} data-phase={phase} data-warning={warning} data-defeated={defeated} data-dormant={dormant} data-hit={hit} data-alternate={alternate}>
      <defs>
        <linearGradient id={`${id}-rock`} x2=".91" y2=".83">
          <stop stopColor="#ada28a"/><stop offset=".34" stopColor="#777366"/><stop offset=".71" stopColor="#474740"/><stop offset="1" stopColor="#222725"/>
        </linearGradient>
        <linearGradient id={`${id}-dark`} x2=".68" y2="1">
          <stop stopColor="#77766b"/><stop offset=".48" stopColor="#494b43"/><stop offset="1" stopColor="#252b26"/>
        </linearGradient>
        <radialGradient id={`${id}-gold`}>
          <stop stopColor="#fffcaa"/><stop offset=".46" stopColor="#ffc14c"/><stop offset="1" stopColor="#753413"/>
        </radialGradient>
      </defs>
      <ellipse cx="180" cy="331" rx="145" ry="17" fill="#0a0c0a" opacity=".65"/>
      <g className="colossus-legs" fill={dark} stroke="#272923" strokeWidth="3">
        <path d="m127 221 43 3 4 42-13 23 6 16-10 24-56 2-9-12 14-23-3-28z"/>
        <path d="m193 225 43-4 19 43-3 30 16 19-6 16-55 2-13-18 6-24-16-22z"/>
        <path d="m106 300 47-7 5 18-12 8-45 2zm101-7 44 8 12 17-49-1-12-10z" fill={rock}/>
        <path d="m111 269 45-14-17 15 2 14-22 8m95-29 27 5-4 10 13 18" fill="none" stroke="#363931"/>
      </g>
      <g className="colossus-torso" stroke="#242721" strokeWidth="3" strokeLinejoin="round">
        <path d="m137 177 89-2 18 47-17 32-43 15-46-10-19-34z" fill={dark}/>
        <path d="m119 100 44-14 50 3 33 13 23 34-23 49-24 26-22 22-51-8-36-37-21-51z" fill={rock}/>
        <path d="m105 123 47-22 19 20-14 19-29 8-14 23-14-33zm145-5-45-18-18 21 17 19 24 9 17 23 15-35z" fill={dark}/>
        <path d="m117 174 27-15 25 18-8 30-34-13zm127 0-23-15-24 18 9 30 28-12z" fill={rock}/>
        <path d="m162 137 19-13 24 11 12 25-12 27-23 10-23-13-12-24z" fill="#27231d" stroke="#80705a" strokeWidth="5"/>
        <path className="colossus-core" d="m164 146 17-14 20 9 9 18-9 22-19 9-19-12-7-17z" fill={gold} stroke="#9d5b29"/>
        <path d="m181 141 11 12-7 16 10 10m-25-33 4 13-8 11" fill="none" stroke="#ffdf7f" strokeWidth="2"/>
        <path d="m131 117 8 8-7 11m94-18-8 10 8 10m-76 85 15 12-9 9m55-20-12 11 8 8" stroke="#b8a16b" strokeWidth="2" fill="none"/>
        <path d="m103 124 15-17 26-9 12 5-20 6-10 11-8-1-8 10zm86 112 24-11 15 3-10 6-24 11z" fill="#596343" stroke="none"/>
        <g className="colossus-head">
          <path d="m157 54 18-14 26 4 15 18-2 30-15 17-29-2-17-20z" fill={rock}/>
          <path d="m157 67 13-8 12 8 15-7 15 8-4 13-15 5-9-8-12 9-14-7z" fill="#282b25"/>
          <path className="colossus-eyes" d="m161 72 13 2-5 6-9-3zm29 2 15-4 1 6-11 3z" fill="#ffd269" stroke="none"/>
          <path d="m173 92 23 1-4 8-15-1zm8-38 5-9 9 5-6 10" fill="none" stroke="#6e6854"/>
        </g>
        {[false, true].map((mirror) => (
          <g key={String(mirror)} transform={mirror ? "translate(360 0) scale(-1 1)" : undefined}>
            <g className={mirror ? "colossus-arm right" : "colossus-arm left"}>
              <g className="colossus-shoulder">
                <path d="m46 111 14-22 24-10 27 3 24 22-9 32-27 14-39-6z" fill={rock}/>
                <path d="m52 111 15-17 22-9 24 5-15 3-18 15-11-2-11 15z" fill="#616e48" stroke="none"/>
                <path d="m69 111 13-9 12 8-9 11-9-4m24-7 10-9 8 10" fill="none" stroke="#beaa76" strokeWidth="2.5"/>
              </g>
              <g className="colossus-upper">
                <path d="m58 137 38-5 16 19-12 45-20 15-23-10-8-28z" fill={dark}/>
                <path d="m54 149 16-10 25 4-9 13-23 12-9 17z" fill={rock}/>
                <g className="colossus-forearm">
                  <path d="m44 188 25-13 31 15 1 30-19 25-33 1-14-25z" fill={rock}/>
                  <path d="m44 197 25-13 24 12-17 1-13 13-21 5z" fill={dark}/>
                  <g className="colossus-fist">
                    <path d="m37 229 25-10 30 6 7 21-11 22-39 8-25-15-2-20z" fill={rock}/>
                    <path d="m24 242 18-10 11 5 11-9 14 4 15 11-10 12-37 8-17-7z" fill={dark}/>
                    <path d="m44 236 4 20m16-25 5 20m10-18 6 14" fill="none" stroke="#30332b" strokeWidth="2"/>
                  </g>
                </g>
              </g>
            </g>
          </g>
        ))}
        <g className="colossus-cracks" fill="none" stroke="#ffab48" strokeWidth="2">
          <path d="m116 138 18-4 9 9 14-4m39 47 13 4 5 15 14 1m-76-27-8 8 5 13"/>
          <path className="crack-deep" d="m223 108 12 10-7 12 8 10-6 16m-55-53 5-15-5-11 6-11m-92 30 4 17-16 9 7 16m112 71-5 16 13 11"/>
          <path className="crack-final" d="m130 163-10 5 4 16-12 6m111-44 13-3 2-10 12 2m12-39 14 14-1 19 18 12m-241 87 14 9-8 15m148 20 9 15-10 12 5 14"/>
        </g>
      </g>
      <g className="colossus-impact" fill="none">
        <ellipse cx="180" cy="322" rx="165" ry="22" stroke="#ffd48a" strokeWidth="4"/>
        <path d="m177 307-15 12-24 2-41 17m86-31 17 12 27 3 38 17" stroke="#ffb14f" strokeWidth="3"/>
        <path d="m145 311-22-16-18 4-26-13m133 26 29-18 12 5 32-13" stroke="#d2ba8d" strokeWidth="2.5"/>
      </g>
      <g className="colossus-dust" fill="#b9a17a">
        <circle cx="84" cy="294" r="3"/><circle cx="121" cy="308" r="2"/><circle cx="238" cy="289" r="3"/><circle cx="286" cy="302" r="4"/>
        <path d="m95 273 8 5-8 4zm176 6 5-7 6 9zm-95 31 6-8 7 6z"/>
      </g>
    </svg>
  );
}
