'use client'

import { useId } from 'react'

import { cn } from '@/components/ui'

const VIEW_WIDTH = 220
const VIEW_HEIGHT = 112
const GROUND = 102

const PHASE_HUE = {
  focus: 232,
  short: 172,
  long: 286,
} as const

interface Shard {
  x: number
  width: number
  height: number
  start: number
  end: number
  lean: number
}

const SHARDS: Shard[] = [
  { x: 110, width: 44, height: 78, start: 0.0, end: 0.34, lean: 2 },
  { x: 74, width: 36, height: 58, start: 0.05, end: 0.44, lean: -9 },
  { x: 146, width: 38, height: 64, start: 0.12, end: 0.5, lean: 8 },
  { x: 46, width: 30, height: 44, start: 0.24, end: 0.62, lean: -7 },
  { x: 174, width: 30, height: 48, start: 0.3, end: 0.68, lean: 7 },
  { x: 96, width: 24, height: 36, start: 0.44, end: 0.75, lean: -4 },
  { x: 126, width: 24, height: 32, start: 0.52, end: 0.82, lean: 5 },
  { x: 62, width: 20, height: 27, start: 0.6, end: 0.88, lean: -3 },
  { x: 160, width: 20, height: 25, start: 0.66, end: 0.92, lean: 3 },
]

const SEED_SHARDS = [
  { x: 99, width: 12, height: 13, lean: -1.5 },
  { x: 110, width: 17, height: 19, lean: 0 },
  { x: 121, width: 13, height: 14, lean: 1.5 },
]

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function easeOutCubic(value: number): number {
  return 1 - Math.pow(1 - value, 3)
}

function shardGrowth(shard: Shard, progress: number): number {
  return easeOutCubic(clamp01((progress - shard.start) / (shard.end - shard.start)))
}

export function CrystalCluster({
  progress,
  running,
  phase,
  className,
}: {
  progress: number
  running: boolean
  phase: 'focus' | 'short' | 'long'
  className?: string
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const baseHue = PHASE_HUE[phase]
  const glowHue = (baseHue + progress * 110) % 360

  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      className={cn('select-none', className)}
      role="img"
      aria-label={`Crystal growth at ${Math.round(progress * 100)} percent`}
    >
      <defs>
        {SHARDS.map((shard, index) => {
          const hue = (baseHue + index * 9 + progress * 110) % 360
          return (
            <linearGradient
              key={`${uid}-grad-${index}`}
              id={`${uid}-grad-${index}`}
              x1="0"
              y1="0"
              x2="0.4"
              y2="1"
            >
              <stop offset="0%" stopColor={`hsl(${hue} 82% 76%)`} />
              <stop offset="55%" stopColor={`hsl(${hue} 72% 60%)`} />
              <stop offset="100%" stopColor={`hsl(${(hue + 20) % 360} 68% 42%)`} />
            </linearGradient>
          )
        })}
      </defs>

      <ellipse
        cx={VIEW_WIDTH / 2}
        cy={GROUND + 3}
        rx={92}
        ry={7}
        fill={`hsl(${glowHue} 85% 62% / 0.18)`}
        className={running ? 'crystal-breathe' : undefined}
      />

      {/* seed cluster so the scene is never empty */}
      {SEED_SHARDS.map((seed, index) => {
        const half = seed.width / 2
        const tipX = seed.x + seed.lean
        const tipY = GROUND - seed.height
        const shoulderY = GROUND - seed.height * 0.45
        const hue = (baseHue + index * 10 + progress * 110) % 360
        const points = (
          [
            [tipX, tipY],
            [seed.x + half, shoulderY],
            [seed.x + seed.width * 0.38, GROUND],
            [seed.x - seed.width * 0.38, GROUND],
            [seed.x - half, shoulderY],
          ] as Array<[number, number]>
        )
          .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
          .join(' ')
        return (
          <polygon
            key={`${uid}-seed-${index}`}
            points={points}
            fill={`hsl(${hue} 74% 58%)`}
            stroke={`hsl(${hue} 80% 78% / 0.7)`}
            strokeWidth="0.7"
            style={{ filter: `drop-shadow(0 0 5px hsl(${hue} 80% 65% / 0.45))` }}
          />
        )
      })}

      {SHARDS.map((shard, index) => {
        const grow = shardGrowth(shard, progress)
        if (grow <= 0.001) return null
        const hue = (baseHue + index * 9 + progress * 110) % 360
        const tipX = shard.x + shard.lean
        const tipY = GROUND - shard.height
        const shoulderY = GROUND - shard.height * 0.45
        const half = shard.width / 2
        const points = (
          [
            [tipX, tipY],
            [shard.x + half, shoulderY],
            [shard.x + shard.width * 0.38, GROUND],
            [shard.x - shard.width * 0.38, GROUND],
            [shard.x - half, shoulderY],
          ] as Array<[number, number]>
        )
          .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
          .join(' ')
        const facet = (
          [
            [tipX, tipY],
            [shard.x - half, shoulderY],
            [shard.x - shard.width * 0.24, GROUND],
            [shard.x, GROUND],
          ] as Array<[number, number]>
        )
          .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
          .join(' ')

        return (
          <g
            key={`${uid}-shard-${index}`}
            style={{
              transform: `scaleY(${grow})`,
              transformOrigin: `${shard.x}px ${GROUND}px`,
              transformBox: 'view-box',
              transition: 'transform 700ms linear',
            }}
          >
            <polygon
              points={points}
              fill={`url(#${uid}-grad-${index})`}
              stroke={`hsl(${hue} 80% 80% / 0.55)`}
              strokeWidth="0.6"
            />
            <polygon points={facet} fill="white" opacity="0.14" />
            <polyline
              points={`${shard.x - half},${shoulderY} ${tipX},${tipY}`}
              fill="none"
              stroke="white"
              strokeOpacity="0.5"
              strokeWidth="0.6"
              strokeLinecap="round"
            />
          </g>
        )
      })}

      {running
        ? [
            [58, 82, 0],
            [91, 64, 0.9],
            [132, 70, 1.8],
            [158, 86, 2.6],
            [110, 56, 3.4],
          ].map(([x, y, delay], index) => (
            <circle
              key={`${uid}-spark-${index}`}
              cx={x}
              cy={y}
              r={1.6}
              fill={`hsl(${(baseHue + progress * 110 + 30) % 360} 90% 78%)`}
              className="crystal-spark"
              style={{ animationDelay: `${delay}s` }}
            />
          ))
        : null}
    </svg>
  )
}
