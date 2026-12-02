# DEKOVINO design system

Status: approved implementation baseline · Updated: 18 November 2026

## Foundations

- Interface typography: Nunito Sans, weights 400–600.
- Editorial headings: Lora, weights 400–600.
- Interface icons: locally bundled Lucide SVGs only, rendered through `spaceIcons` or `LocalIcon`, with 2px strokes.
- Minimum interactive target: 44 × 44px.
- Icon-to-label gap: 8px.
- Spacing follows a 4px base rhythm.

## Canonical tokens

The implementation source is `shared/persona-foundations.css`. Persona applications may alias these tokens to framework-specific names but must not redefine their values locally.

| Purpose | Light | Dark |
| --- | --- | --- |
| Page | `#F3F1EC` | `#151D19` |
| Surface | `#FFFFFF` | `#202A24` |
| Secondary surface | `#E6EEE7` | `#2B3B31` |
| Text | `#1E3B30` | `#F1F4EE` |
| Muted text | `#52665A` | `#C2D0C4` |
| Brand action | `#1B6B4A` | `#5FC293` |
| Brand hover | `#12543B` | `#84E5B5` |
| Border | `#CDD8CE` | `#4C5C50` |
| Warning | `#9A481E` | `#F2A06D` |

Radii: controls 8px, cards 12px, panels 16px, pills 999px. Shared application chrome uses a 264px desktop sidebar and 68px top bar.

## Motion specification

| Element | Trigger | Feedback | Duration | Easing |
| --- | --- | --- | --- | --- |
| Button/link | Hover or focus | Color, border and shadow response | 140ms | standard ease-out |
| Button | Press | 1px downward translation | 140ms | ease-in |
| Persona menu | Open | 4px upward offset and 0.98 scale to rest | 180ms | ease-out |
| Status feedback | Appears | 6px upward offset and fade to rest | 180ms | ease-out |

All non-essential animation is reduced to near-instant feedback when `prefers-reduced-motion: reduce` is active. Motion must never delay navigation, form submission, or access to content.

## Shared management controls — 26 November 2026

- Fields and CSV toolbar actions use `--ds-field-height: 48px`; icon-only and table actions retain the 44px minimum target. Keep 8px icon-to-label gaps and align related controls on their bottom edge.
- Partner lists share RecordToolbar: flexible search, 200px status select, same-height import/export, and a compact CSV-format disclosure. Tablet/mobile layouts reflow the group; no full-size drop zone belongs in a list toolbar. Full attachment inputs remain appropriate inside forms.
- Shared tables use aligned column boundaries, a neutral header, tabular IDs/dates, status badges, stacked brand metadata and an explicit details action. Narrow screens scroll within the table region instead of squeezing or clipping columns.
- Attachment previews show a filename, sample/uploaded designation, thumbnail, enlarge and download actions. Sample records must say they are not valid identity documents. Never replace an uploaded proof with a sample.
- Management preview options may fill gaps in the supplied catalogue data, but must be labelled Demo and remain outside the Customer product catalogue. Reset dependent selections when a parent changes.
