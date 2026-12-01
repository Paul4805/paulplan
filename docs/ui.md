# UI and design system

PaulPlan uses one calm, neutral palette with a single indigo accent, dense information, and small line icons. Web and Android share the same tokens and the same component vocabulary, even though they are implemented separately.

## Principles

1. **Calm utility.** Neutral surfaces, low-contrast borders, one accent (`#6366F1`). Colour is used for meaning (subject, status, training) rather than decoration.
2. **Information first.** Stats and training favour dense grids over large empty panels. Numbers use tabular figures.
3. **Timeline-driven.** Today and the timetable read like a schedule: a time rail, coloured dots, tinted cards, and a "now" marker.
4. **Two platforms, one look.** Tokens are generated for both clients; spacing, radii, and type scales match.

## Tokens

Single source of truth: [`packages/design-tokens/tokens.json`](../packages/design-tokens/tokens.json).

```powershell
pnpm tokens   # regenerate after editing tokens.json
```

Generated (gitignored) artefacts:

| Platform | File |
| --- | --- |
| Web CSS variables | `apps/web/app/tokens.generated.css` |
| Web TypeScript scale | `apps/web/lib/tokens.generated.ts` |
| Android Compose tokens | `apps/android/app/src/main/java/com/slot/app/core/design/Tokens.kt` |

Token groups: `color` (light + dark), `tag` (course colours), `space`, `radius`, `type`, `weight`, `motion`, `elevation`, `font`.

Light and dark are both neutral greys: canvas `#FAFAFA` / `#0B0B0F`, white or near-black surfaces, and the same indigo accent. Dark mode brightens the accent (`#818CF8`) for contrast. Theme choice is per account (`meta/profile.theme`) with `system` as the default.

## Layout

- **Desktop:** fixed left sidebar (Today, Timetable, Tasks, Subjects, Focus, Training, Stats, Settings), content max-width 5xl.
- **Mobile web:** compact top bar with the current section and settings, plus a five-tab bottom bar (Today, Timetable, Tasks, Training, Stats). Focus, Subjects, and Settings are reached from Today's **More** menu.
- **Android:** bottom navigation with the same five tabs; Focus, Subjects, and Settings are routes reached from Today.

## Components

Web primitives live in `apps/web/components/ui.tsx`:

| Component | Purpose |
| --- | --- |
| `PageHeader` | Page title, optional icon tile, description, actions |
| `Card` | Bordered surface |
| `Stat` | Label + large tabular value + hint + corner icon |
| `Segmented` | Range and section switches |
| `Button`, `Input`, `Select`, `Field` | Form controls |
| `Dialog` | Focus-trapping modal |
| `Badge`, `Progress`, `EmptyState`, `Skeleton`, `ErrorNote` | Supporting UI |

Android equivalents live in `apps/android/app/src/main/java/com/slot/app/ui/Common.kt` (`StatCard`, `SectionTitle`, `ProgressBar`, `TaskRow`, `EmptyHint`, `ActionMenuButton`).

## Icons

- Web: inline SVG components in `apps/web/components/icons.tsx` — no icon dependency. Navigation uses `NAV_ICONS`, page headers use a single icon tile, and stat cards carry a small corner icon.
- Android: `androidx.compose.material:material-icons-core`, mapped in `MainActivity.kt` and the stat cards.

All decorative icons are `aria-hidden` / `contentDescription = null`.

## Focus visual

The focus screen pairs the timer ring with a **crystal cluster** that grows with elapsed time:

- `apps/web/components/crystal-cluster.tsx` — inline SVG, gradient facets, staggered shard growth via `scaleY` transitions, CSS sparkle keyframes.
- `apps/android/.../ui/CrystalCluster.kt` — Compose `Canvas`, `animateFloatAsState` for smooth growth, `rememberInfiniteTransition` for the shimmer and sparkles.

Behaviour:

- Nine shards appear at staggered thresholds and ease out as the session progresses.
- Hue drifts with progress and is phase-tinted (focus indigo, break cooler, long break violet).
- A three-crystal seed is always visible at 0%.
- Sparkles and glow pulse only while the timer is running.
- `prefers-reduced-motion` disables sparkle/breathe animations on web; the growth still reflects progress.

## Accessibility

- Visible focus ring on every interactive element (`--color-focus-ring`).
- Dialogs trap focus, close on Escape, and restore body scroll.
- Reduced-motion support in `apps/web/app/globals.css`.
- Text uses semantic ink tokens that meet contrast in both themes.
