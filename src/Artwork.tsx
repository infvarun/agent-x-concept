import { memo } from 'react'
import { Boxes } from 'lucide-react'

export function AppLogo({ name }: { name: string }) {
  if (name.startsWith('Salesforce') || name.startsWith('SAP'))
    return <img alt="" className="brand" src={name.startsWith('SAP') ? '/sap.svg' : '/salesforce.svg'} />
  if (name.startsWith('Workday'))
    return (
      <svg className="brand" viewBox="0 0 32 26">
        <path d="M3 14a13 13 0 0 1 26 0" stroke="#fa9726" strokeWidth="3" fill="none" />
        <path
          d="m9 13 3.5 10 3.5-9 3.5 9L23 13"
          stroke="#1462ae"
          strokeWidth="3"
          fill="none"
          strokeLinejoin="round"
        />
      </svg>
    )
  return <Boxes size={20} color="#356acf" />
}

export const Waves = memo(function Waves() {
  return (
    <svg aria-hidden className="waves" viewBox="0 0 1440 540" preserveAspectRatio="none">
      <defs>
        <linearGradient id="waveInk">
          <stop stopColor="#2488ff" />
          <stop offset=".35" stopColor="#55bbff" stopOpacity="0" />
          <stop offset=".65" stopColor="#2f8dff" stopOpacity="0" />
          <stop offset="1" stopColor="#267fff" />
        </linearGradient>
      </defs>
      {Array.from({ length: 48 }, (_, i) => (
        <path
          key={i}
          d={`M-20 ${125 + i * 5} C230 ${136 + i * 7}, 250 ${500 - i * 5}, 640 ${324 + i * 2} S1100 ${80 + i * 10} 1460 ${315 - i * 4.6}`}
          stroke="url(#waveInk)"
          fill="none"
          strokeWidth={i % 6 === 0 ? 1.1 : 1.65}
          strokeDasharray={i % 6 === 0 ? undefined : '0.2 6'}
          strokeLinecap="round"
          opacity={0.3 - i * 0.004}
        />
      ))}
    </svg>
  )
})

export function Illustration({ index: i }: { index: number }) {
  const [light, mid, dark] = [
    ['#abdcff', '#4995ff', '#1953dc'],
    ['#9ff6ee', '#20ccc2', '#008f9f'],
    ['#ded0ff', '#ac89ff', '#7242e9'],
  ][i]
  const ink = `url(#ink${i})`,
    shine = `url(#shine${i})`
  const person = (x: number, y: number, k: number) => (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <path d="M-19 13C-19-10 19-10 19 13V18Q0 31-19 18Z" fill={ink} stroke={light} />
      <circle r="12" cy="-14" fill={shine} stroke={light} />
    </g>
  )
  return (
    <svg className="art" viewBox="0 0 125 105" aria-hidden>
      <defs>
        <linearGradient id={`ink${i}`} x2=".85" y2=".55">
          <stop stopColor={light} />
          <stop offset=".53" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <radialGradient id={`shine${i}`} cx=".25" cy=".18" r=".85">
          <stop stopColor="white" />
          <stop offset=".2" stopColor={light} />
          <stop offset=".72" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      </defs>
      <g fill={mid}>
        <path d="M17 28q6-1 6-7 1 6 6 7-5 1-6 7 0-6-6-7M96 74q7-1 7-8 1 7 7 8-6 1-7 8 0-7-7-8" />
        <circle cx="89" cy="14" r="2.6" />
        <circle cx="13" cy="75" r="2" />
      </g>
      {i === 0 ? (
        <>
          <ellipse cx="60" cy="80" rx="41" ry="10" fill={mid} opacity=".15" />
          {person(34, 55, 0.83)}
          {person(86, 47, 0.83)}
          {person(61, 57, 1.24)}
        </>
      ) : i === 1 ? (
        <g transform="translate(60 48) rotate(25) skewX(-15) scale(1 .89)">
          {[
            [0, 0],
            [40, -6],
            [0, 40],
            [40, 40],
          ].map(([x, y], n) => (
            <g transform={`translate(${x - 36} ${y - 36})`} key={n}>
              <rect width="33" height="40" rx="8" fill={ink} />
              <rect
                width="33"
                height="31"
                rx="7"
                fill={n === 1 ? '#87eee3' : ink}
                stroke={light}
                strokeWidth="1.5"
              />
              <path
                d="M4 12V9Q4 4 10 4H22"
                stroke="white"
                opacity=".54"
                strokeWidth="2.5"
                fill="none"
                strokeLinecap="round"
              />
            </g>
          ))}
        </g>
      ) : (
        <>
          <path
            d="M0 88C49 81 38 57 23 66S32 102 62 72"
            fill="none"
            stroke={mid}
            strokeDasharray="4 4"
            strokeWidth="2"
          />
          <path
            d="m17 43 91-24-30 64-24-21-12 11-1-21Z"
            fill={dark}
            stroke={dark}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="m15 41 93-24-69 36Z" fill={light} />
          <path d="m49 57 59-40-31 64Z" fill={ink} />
          <path d="m49 57-7 15 15-9Z" fill={mid} />
          <path d="M49 57 108 17" stroke="#f8eeff" strokeWidth="2" />
        </>
      )}
    </svg>
  )
}
