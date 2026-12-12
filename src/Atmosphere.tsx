import { memo } from 'react'

// A pair of translucent ribbons, drawn once; only their enclosing layers move.
export const Atmosphere = memo(function Atmosphere() {
  return (
    <div className="sky" aria-hidden="true">
      <svg viewBox="0 0 1200 490" preserveAspectRatio="none">
        <defs>
          <linearGradient id="silk">
            <stop stopColor="#4d9bff" />
            <stop offset=".22" stopColor="#479dff" stopOpacity=".6" />
            <stop offset=".43" stopColor="#749dff" stopOpacity="0" />
            <stop offset=".56" stopColor="#8490ff" stopOpacity="0" />
            <stop offset=".77" stopColor="#8978ff" stopOpacity=".6" />
            <stop offset="1" stopColor="#716dff" />
          </linearGradient>
          <linearGradient id="sheen">
            <stop stopColor="#60dfff" />
            <stop offset=".42" stopColor="#4293ff" stopOpacity="0" />
            <stop offset=".59" stopColor="#c0abff" stopOpacity="0" />
            <stop offset="1" stopColor="#74a4ff" />
          </linearGradient>
        </defs>
        <g stroke="url(#silk)" fill="none">
          {Array.from({ length: 76 }, (_, i) => {
            const t = i / 75
            return (
              <path
                key={i}
                d={`M-20 ${112 + 161 * t} C160 ${122 + 266 * t} 286 ${398 - 225 * t} 598 ${234 + 62 * t} S982 ${290 + 175 * t} 1220 ${91 + 166 * t}`}
                opacity={0.08 + 0.26 * (1 - t) ** 4}
                strokeWidth={0.8}
              />
            )
          })}
        </g>
        <g stroke="url(#sheen)" fill="none">
          {Array.from({ length: 51 }, (_, i) => {
            const t = i / 50
            return (
              <path
                key={i}
                d={`M-30 ${302 - 112 * t} C160 ${88 - 14 * t} 308 ${360 + 60 * t} 615 ${287 - 58 * t} S965 ${92 + 138 * t} 1230 ${231 - 66 * t}`}
                strokeWidth={1.1}
                opacity={0.06 + 0.24 * t ** 5}
              />
            )
          })}
        </g>
        {Array.from({ length: 115 }, (_, i) => {
          const x = (i * 367) % 1200
          if (x > 370 && x < 830) return null
          return (
            <circle
              key={i}
              cx={x}
              cy={69 + ((i * 127) % 227)}
              r={0.6 + (i % 6) / 5}
              fill={i % 3 ? '#fff' : '#7c96f9'}
              opacity={i % 3 ? 0.85 : 0.46}
            />
          )
        })}
      </svg>
    </div>
  )
})
