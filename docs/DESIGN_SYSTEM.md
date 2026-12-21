# Design system

Calm, clinical-but-warm. Generous whitespace, restrained palette, large readable type.
Tokens live in [`src/app/globals.css`](../src/app/globals.css) as CSS variables and are exposed to
Tailwind through `@theme inline`. Components never use raw hex values.

## Colour tokens

| Token                                 | Light                      | Dark                  | Use                                                         |
| ------------------------------------- | -------------------------- | --------------------- | ----------------------------------------------------------- |
| `background` / `foreground`           | `#fafaf7` / `#16211f`      | `#0e1514` / `#e7eeec` | Page, body text (contrast 15.9:1 / 15.1:1)                  |
| `surface`                             | `#ffffff`                  | `#151e1d`             | Cards, inputs, menus                                        |
| `surface-sunken`                      | `#f3f1ec`                  | `#0a100f`             | Footer, wells                                               |
| `muted` / `muted-foreground`          | `#eef0ec` / `#4a5754`      | `#1c2726` / `#a9b8b4` | Secondary text (≥ 7:1 on background)                        |
| `primary` / `primary-foreground`      | `#0f5e63` / `#ffffff`      | `#5ec4c0` / `#04201f` | Deep teal actions, links (7.5:1)                            |
| `primary-soft`                        | `#e3f0ef`                  | `#143534`             | Hover, selected, tints                                      |
| `secondary`                           | `#e4ebe4` (sage)           | `#1f2d27`             | Secondary buttons                                           |
| `sand`                                | `#f4eee3`                  | `#2a241b`             | Warm highlight sections                                     |
| `info` / `warning` / `tip` / `danger` | soft bg + dark fg + border | inverted              | Callouts, badges, alerts                                    |
| `border` / `input`                    | `#d9ddd8` / `#b9c1bd`      | `#2c3a38` / `#4a5b58` | Dividers / form borders (input ≥ 3:1 for non-text contrast) |
| `ring`                                | primary                    | lighter primary       | Focus outline (3 px, offset 2 px)                           |

Rules: colour is never the only signal (callouts carry an icon **and** a screen-reader label; links are
underlined in body text; errors have text). Dark mode follows `prefers-color-scheme`; users can override with
the header toggle (stored in `localStorage`, applied before paint by a nonce'd inline script).

## Typography

- UI and headings: **Inter** (`--font-sans`); long-form option: **Source Serif 4** (`--font-serif`). Both
  self-hosted through `next/font` – no requests to Google at runtime.
- Body **18 px / 1.65**, measure **68ch** (`max-w-(--container-prose)`), minor-third scale:
  `xs 14 · sm 16 · base 18 · lg 20 · xl 24 · 2xl 30 · 3xl 36 · 4xl 44`.
- Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`. Long Norwegian compounds: `hyphens-auto`
  where space is tight (`lang="nb"` enables correct hyphenation).

## Spacing, shape, elevation

Tailwind's 4 px scale. Sections `py-12`, page gutters `px-4 sm:px-6 lg:px-8`, max width `max-w-6xl`.
Radius `--radius` 12 px (`rounded-lg`), cards `rounded-xl`. One shadow: `shadow-soft`.

## Interaction

- Touch targets ≥ 44 × 44 px (`min-h-11`, `size-11`); primary buttons 48 px tall in heroes.
- Visible focus everywhere (`:focus-visible` outline, never removed).
- Motion is subtle (colour/shadow transitions); `prefers-reduced-motion` disables animation globally.

## Components

| Component                                         | File                        | Notes                                                                                                     |
| ------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------- |
| Button                                            | `components/ui/button.tsx`  | `primary · secondary · outline · ghost · link · danger`, sizes `sm · md · lg · icon`, `asChild` for links |
| Input / Textarea / Select                         | `components/ui/input.tsx`   | `aria-invalid` styles the error state                                                                     |
| Label                                             | `components/ui/label.tsx`   | Radix label                                                                                               |
| Card, Badge, Skeleton, Container                  | `components/ui/*`           | Skeleton is `aria-hidden`; pair with `aria-busy`                                                          |
| Callout                                           | `components/ui/callout.tsx` | `info · warning · tip`, icon + sr-only label                                                              |
| Header / mega-menu / drawer                       | `components/layout/*`       | Radix NavigationMenu (desktop ≥ 1024 px), Radix Dialog drawer (mobile)                                    |
| Footer, skip link, theme toggle, announcement bar | `components/layout/*`       |                                                                                                           |

## Imagery

No stock photos of identifiable patients. Use neutral illustrations or open-licensed assets and record
attribution in `public/ATTRIBUTION.md`.
