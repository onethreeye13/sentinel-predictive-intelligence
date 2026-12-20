import { memo } from "react";
// A schematic axial cutaway. All geometry is illustrative, independent of sensor values.
const rings = Array.from({ length: 24 }, (_, i) => i);
export const Engine = memo(function Engine() {
  return (
    <svg
      className="engine"
      viewBox="0 0 470 238"
      aria-label="Turbofan engine illustration"
      role="img"
    >
      <defs>
        <linearGradient id="titan" x2="0" y2="1">
          <stop stopColor="#8882cf" />
          <stop offset=".1" stopColor="#34395e" />
          <stop offset=".23" stopColor="#656596" />
          <stop offset=".35" stopColor="#a49dde" />
          <stop offset=".48" stopColor="#40466f" />
          <stop offset=".8" stopColor="#16192e" />
          <stop offset="1" stopColor="#565484" />
        </linearGradient>
        <linearGradient id="metal" x2=".2" y2="1">
          <stop stopColor="#ede9ff" />
          <stop offset=".25" stopColor="#8d89d0" />
          <stop offset=".6" stopColor="#38385f" />
          <stop offset=".9" stopColor="#181c34" />
          <stop offset="1" stopColor="#8e83c3" />
        </linearGradient>
        <linearGradient id="blade">
          <stop stopColor="#39345e" />
          <stop offset=".48" stopColor="#a798fe" />
          <stop offset=".8" stopColor="#5a5d99" />
          <stop offset="1" stopColor="#1b203b" />
        </linearGradient>
        <radialGradient id="spinner" cx=".27" cy=".28" r=".73">
          <stop stopColor="#e1dcff" />
          <stop offset=".3" stopColor="#847abd" />
          <stop offset="1" stopColor="#1a1e39" />
        </radialGradient>
      </defs>
      <g
        transform="translate(12 29) rotate(-9 220 90)"
        stroke="#aba4fa"
        strokeWidth=".85"
      >
        <path
          fill="url(#titan)"
          d="M323 44L386 49L421 66Q438 87 421 112L385 130L323 138Z"
        />
        {rings.slice(0, 12).map((i) => (
          <ellipse
            key={i}
            cx={355 + i * 5}
            cy="90"
            rx={20 - i * 0.5}
            ry={45 - i * 1.42}
            fill="url(#titan)"
            opacity=".95"
          />
        ))}
        <path
          fill="url(#titan)"
          d="M164 18L238 27L256 40L316 32L360 44Q388 90 358 137L318 147L253 139L172 163Z"
        />
        {rings.map((i) => {
          const x = 200 + i * 6.5,
            r = i < 10 ? 68 - i * 1.7 : 52 + 6 * Math.sin((i - 10) * 0.33);
          return (
            <g key={i}>
              <path
                d={`M${x} ${90 - r}c42 6 42 ${2 * r - 6} 0 ${2 * r}h5c42 -5 42 -${2 * r - 6} 0 -${2 * r}Z`}
                fill={i % 5 ? "#252a48" : "#9893dc"}
                stroke={i % 4 ? "#817dc3" : "#e8e1ff"}
              />
            </g>
          );
        })}
        {rings.slice(0, 11).map((i) => (
          <path
            key={i}
            d={`M190 ${48 + i * 8}l62 ${6 - i}h37l22 ${i - 5}h47`}
            fill="none"
            stroke={i % 3 ? "#c2b8fa" : "#595b85"}
            strokeWidth={i % 3 ? 0.8 : 3}
            opacity=".78"
          />
        ))}
        <path
          d="M170 42l75 2 20 -13h47l25 11M184 131h41l20 -7h48l26 15h31M204 119l44 -5 30 4h30l24 -13h34"
          stroke="#c4bdff"
          fill="none"
          strokeWidth="2"
        />
        <path
          d="M110 2H183Q222 3 238 42Q260 110 223 153Q205 177 173 178H108Z"
          fill="url(#titan)"
        />
        {rings.slice(0, 18).map((i) => (
          <path
            key={i}
            d={`M${127 + i * 3} 3c94 6 94 168 0 174`}
            fill="none"
            stroke={i % 4 ? "#313456" : "#d2caff"}
            strokeWidth={i % 4 ? 1 : 1.7}
          />
        ))}
        <path d="M109 0h37c93 2 93 179 0 180h-37" fill="url(#titan)" />
        <g transform="translate(111 90) scale(.795 1)">
          <circle
            r="92"
            fill="url(#metal)"
            stroke="#d8d3ff"
            strokeWidth="1.5"
          />
          <circle r="86" fill="#1b1e39" />
          <circle r="81" fill="#0d1020" stroke="#7572ae" />
          {rings.map((i) => (
            <g key={i} transform={`rotate(${i * 15})`}>
              <path
                d="M-4 -17Q-19 -53 -5 -78L10 -80Q-4 -56 1 -17Z"
                fill="url(#blade)"
                stroke="#292646"
              />
              <path
                d="M-4 -17Q-19 -53 -5 -78"
                fill="none"
                stroke="#c4b7ff"
                strokeWidth="1.1"
              />
              <circle cy="-89" r="1.1" fill="#232841" stroke="none" />
            </g>
          ))}
          <circle r="24" fill="#191c30" />
          <circle r="20" fill="url(#spinner)" cx="-4" />
          <circle r="13" fill="url(#spinner)" cx="-11" />
          <path
            d="M-19 -3q8 -7 11 1t-6 5"
            fill="none"
            stroke="#dddafa"
            strokeWidth="2"
          />
        </g>
      </g>
    </svg>
  );
});
