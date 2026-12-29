# BootFlow Design System — V2 Bancada Tátil (Triage Desk)

## Aesthetic Direction & Surface Mode
- **Surface Mode:** Operate — dense, high-trust, calm Windows desktop utility inspired by Dieter Rams / Braun industrial control hardware and precision dispatch benches.
- **Layout Archetype:** **Triage Desk (Master–Detail)** with slim 56px icon rail (`#111210`), live grouped queue/list pane (`#1B1D19`), and direct right-side live inspector (`#161714`) for editing rules without modal interruption.
- **Anti-Reference:** No generic purple/indigo dark SaaS gradients, no glowing borders, no nested cards, no floating marketing hero-stat trios, no eyebrows above headings.

## Color System
### Dark Mode (Primary — Anodized Graphite)
- `--bf-bg-rail`: `#111210` (deep matte anodized rail)
- `--bf-bg-canvas`: `#161714` (primary workbench surface)
- `--bf-bg-pane`: `#1B1D19` (master queue / secondary panel)
- `--bf-bg-surface`: `#20231E` (interactive card / field surface)
- `--bf-bg-elevated`: `#272A24` (selected item / active button)
- `--bf-border`: `#2A2D27` (crisp 1px structural hairline)
- `--bf-border-strong`: `#3B4036` (focused / active control border)
- `--bf-text-primary`: `#F2EFE9` (warm bone ink)
- `--bf-text-secondary`: `#B4B7AE` (muted warm graphite ink)
- `--bf-text-muted`: `#82877D` (timestamps, secondary metadata)

### Light Mode (Optional — Warm Mineral Atelier)
- `--bf-bg-rail`: `#E6E3DB`
- `--bf-bg-canvas`: `#F4F2EC`
- `--bf-bg-pane`: `#ECEAE2`
- `--bf-bg-surface`: `#FFFFFF`
- `--bf-bg-elevated`: `#E9E6DD`
- `--bf-border`: `#D8D4C9`
- `--bf-border-strong`: `#BFB9AA`
- `--bf-text-primary`: `#181A16`
- `--bf-text-secondary`: `#4E524A`
- `--bf-text-muted`: `#6F736A`

### Semantic Accents
- **Chrome Yellow (Primary Action & Active Selection):** `#E5A91A` (hover `#F0B933`, ink `#111210`)
- **Matte Mint LED (Running / Healthy):** `#4ADE80` (light mode `#15803D`)
- **Signal Coral (Stop / Isolation / Danger):** `#F05A4F` (light mode `#C83228`)
- **Amber Warning (Holiday / Pre-Close):** `#F59E0B`

## Typography
- **UI & Headings:** `Figtree` (self-hosted in `public/fonts`), clean geometric warmth, tight heading tracking (`-0.02em`), tabular numerals (`font-variant-numeric: tabular-nums`) on all clocks, countdowns, and sequence numbers.
- **Data, Paths, Process Names & Order Indices:** `JetBrains Mono` (self-hosted in `public/fonts`) used strictly for technical data (`#01`, `08:00–18:00`, `cs2.exe`, file paths, CLI args).

## Iconography & Brand Mark
- **App Mark:** Forward sequence chevron (V3 geometry) rendered in V2's palette — warm anodized graphite tile (`#1B1D19`) with subtle chrome-yellow bezel (`#E5A91A` at 40% opacity), bone-white (`#F2EFE9`) forward boot chevron, and chrome-yellow (`#E5A91A`) status dot.
- **UI Icons:** `lucide-react` single-color linear icons (`1.75px` stroke), never raw emojis.

## Key Interaction Patterns
1. **Master–Detail Rule Workbench (Zero Modals for Editing):** Clicking any rule in the left queue opens it immediately in the right-side live inspector with direct controls for target, schedule mode, days/times, visual interactive monitor placement grid, and individual launch/close notification switches.
2. **Tactile Global Mode Bar:** Dedicated 1-click segmented switches (`Normal` · `Feriado` · `Pausa Total`) plus quick Gamer Isolation launch directly accessible from the workbench header.
3. **Interactive Visual Monitor Placement Grid:** Visual screen preview where clicking `Metade Esq.`, `Metade Dir.`, quadrants, `Maximizado`, `Centralizado`, or `Minimizado` updates the placement visually before saving.
4. **Compact 24h Routine Strip:** Integrated horizontal daily bar strip showing today's scheduled windows with a crisp current-time indicator hairline.
5. **Tactile Floating Alert Window:** Pre-launch & pre-close floating notification rebuilt in anodized graphite + chrome yellow / signal coral with clear countdown and one-click actions.
