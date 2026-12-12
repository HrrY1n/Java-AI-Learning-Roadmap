import { useId } from "react";
import type { StudioId } from "../lib/studio-guide";

// 斜投影小电脑。屏幕随当前题切换，图形不承载任何必读信息。
export function StudioArt({ id }: { id: StudioId }) {
  const dots = useId();
  return (
    <svg className="studio-art" viewBox="0 0 504 290" aria-hidden="true" fill="none">
      <defs>
        <pattern id={dots} width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".75" fill="#462717" opacity=".39" />
        </pattern>
      </defs>
      <g stroke="#312e25" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        <path fill="#9e7445" opacity=".17" stroke="none" d="M46 190 241 95 464 188 274 281 56 244 106 207Z" />
        <path d="M323 124c71-8 104 0 99 16-4 13-52 6-61 19-11 16 10 27 51 30M180 176c-37 18-119 12-141 33-21 21 40 32 85 22" strokeWidth="3" />
        <g transform="translate(48 116)">
          <path d="m0 46 57-33 62 10v55L59 68 0 58Z" fill="#ae5535" />
          <path d="m0 46 57-33 64 11-57 33Z" fill="#da6941" />
          <path d="M6 49v6l58 10v-6Z" fill="#fff3d7" />
          <path d="m8 34 52-30 63 10-2 14-51 30L8 47Z" fill="#37776d" />
          <path d="m8 34 52-30 63 10-52 31Z" fill="#66aa99" />
          <path d="m13 37 57 10v8l-57-10Z" fill="#fff4dd" />
          <path d="m21 43 40 7m-38-14L75 6" opacity=".5" />
          <path d="m73 18 23 4-15 9-23-4Z" fill="#fcf0cc" />
          <path d="m32 44-11 7 7 1 2 5 17-11Z" fill="#fcaa45" />
        </g>
        <path d="M180 168v27l134 23 50-25v-31Z" fill="#b9a582" />
        <path d="m180 175 134 22v21l-134-23Z" fill="#e3d1ac" />
        <path d="m153 47 70-32a10 10 0 0 1 6-1l153 26q9 1 9 10v117q0 7-7 10l-64 31" fill="#ffedc9" />
        <path d="m322 73 67-31 2 9v116q0 7-7 10l-64 31Z" fill="#c3ae87" />
        <path d="m322 73 67-31 2 9v116q0 7-7 10l-64 31Z" fill={`url(#${dots})`} />
        <path d="m179 36 159 26v136" opacity=".44" />
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d={`M${347+i*4.8} ${86-i*2.3}v29`} strokeWidth="2.5" />
        ))}
        <g transform="matrix(1 .164 0 1 148 46)">
          <rect width="178" height="136" rx="10" fill="#f6e5bf" />
          <rect x="10" y="10" width="158" height="99" rx="9" fill="#c8b38c" />
          <rect x="16" y="15" width="149" height="91" rx="14" fill="#1d413c" />
          <path d="M27 52V32q0-6 7-6h18" stroke="#9abaa2" opacity=".54" />
          <path d="M56 100h96q7 0 7-7V71" stroke="#122e2b" />
          <g stroke="#a3e5b8" strokeWidth="5" key={id} className="studio-screen">
            {id === "scores" ? (
              <>
                <path d="M54 64 39 53l15-11m62 0 15 11-15 11M94 33 77 75" />
                <path d="M107 78h25" stroke="#ffbc73" />
              </>
            ) : id === "menu" ? (
              <path d="M51 40h2m16 0h51M51 59h2m16 0h35M51 78h2m16 0h49" />
            ) : id === "calculator" ? (
              <path d="M53 42h20m-10-10v20m33-10h20M56 67l14 14m0-14L56 81m40-7h20m-10-10v.1m0 20v.1" />
            ) : (
              <path d="M70 34q-12 0-12 11T46 58q12 0 12 13t12 12m38-49q12 0 12 11t12 13q-12 0-12 13t-12 12M84 60h10" />
            )}
          </g>
          <circle cx="22" cy="122" r="4.5" fill="#df5935" />
          <circle cx="35" cy="122" r="2" fill="#4e9279" />
          <path d="M106 121h48" strokeWidth="4" />
        </g>
        <g transform="matrix(1 .164 -1.16 .61 153 198)">
          <path d="M0 0h188l10 13v43H10L0 43Z" fill="#ad9870" />
          <rect width="188" height="44" rx="3" fill="#fff1d3" />
          {[0, 1, 2, 3].map((row) => (
            <g key={row} transform={`translate(6 ${4+row*9.35})`} strokeWidth="1.25">
              {Array.from({ length: 14 }, (_, col) =>
                row === 3 && col > 2 && col < 10 ? null : (
                  <rect key={col} x={col*12.7} width={row === 3 && col === 2 ? 99 : 10} height="7" rx="1.3"
                    fill={col === 13 || (!col && !row) ? "#e96439" : row === 3 ? "#bda888" : "#f4dfb5"} />
                ),
              )}
            </g>
          ))}
        </g>
        <g transform="translate(365 167)">
          <path d="M47 13c42-10 36 36 2 33l1-9c19 0 24-20-2-15Z" fill="#f89354" />
          <path d="M1 9q0 48 10 51c14 6 32 5 39-2q7-6 7-49Z" fill="#dd5e35" />
          <ellipse cx="29" cy="10" rx="28" ry="10" fill="#ffdbad" />
          <path d="M6 13q20-13 46 0-22 11-46 0Z" fill="#563423" />
          <path d="M10 26q.5 22 5 25" stroke="#ffb57b" strokeWidth="3" />
          <path className="studio-steam" d="M23-5c-12-11 10-13-1-27m14 23c-7-10 9-13 1-23" stroke="var(--steam)" />
        </g>
        <path d="M93 50v30M78 65h30m320 13v24m-12-12h24M51 96v14m-7-7h14" stroke="#d45a33" strokeWidth="3" />
        <path d="m115 90 4 9 9 4-9 4-4 9-4-9-9-4 9-4Zm331 34 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#ffbb59" />
      </g>
    </svg>
  );
}
