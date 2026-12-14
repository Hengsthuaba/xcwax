import type { Product, WaxLine } from '../data/schema.ts'
import { PALETTE, tintFor } from './palette.ts'

type Shape = 'tin' | 'tube' | 'spray' | 'block' | 'bottle'

/** Our own simple wax drawings (spec §5): no Swix logos or packaging. */
export function shapeFor(product: Product, form: WaxLine['form']): Shape {
  if (form === 'tube') return 'tube'
  if (form === 'spray') return 'spray'
  if (form === 'liquid') return 'bottle'
  return product.kind === 'glide' ? 'block' : 'tin'
}

const SHAPES: Record<Shape, (fill: string) => preact.JSX.Element> = {
  // A hard-wax tin seen from the side, with its lid.
  tin: (fill) => (
    <>
      <rect x="10" y="14" width="28" height="28" rx="3" fill={fill} />
      <rect x="8" y="8" width="32" height="8" rx="2" fill="currentColor" opacity="0.75" />
    </>
  ),
  // A klister tube, cap at the bottom, crimped end at the top.
  tube: (fill) => (
    <>
      <path d="M14 8h20l-2 28H16z" fill={fill} />
      <rect x="13" y="5" width="22" height="4" rx="1" fill="currentColor" opacity="0.75" />
      <rect x="19" y="36" width="10" height="8" rx="1.5" fill="currentColor" opacity="0.75" />
    </>
  ),
  // A spray can with its nozzle.
  spray: (fill) => (
    <>
      <rect x="14" y="14" width="20" height="30" rx="4" fill={fill} />
      <rect x="19" y="7" width="10" height="7" rx="1.5" fill="currentColor" opacity="0.75" />
    </>
  ),
  // A glide-wax block.
  block: (fill) => (
    <>
      <path d="M6 22l10-8h26l-10 8z" fill={fill} opacity="0.7" />
      <path d="M32 22l10-8v14l-10 8z" fill={fill} opacity="0.85" />
      <rect x="6" y="22" width="26" height="14" fill={fill} />
    </>
  ),
  // A liquid-wax bottle with sponge applicator.
  bottle: (fill) => (
    <>
      <rect x="13" y="16" width="22" height="28" rx="4" fill={fill} />
      <rect x="18" y="6" width="12" height="10" rx="2" fill="currentColor" opacity="0.75" />
    </>
  ),
}

export function WaxIcon({ product, form, size = 40 }: { product: Product; form: WaxLine['form']; size?: number }) {
  const fill = PALETTE[tintFor(product.waxColour)].swatch
  return (
    <svg class="wax-icon" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {SHAPES[shapeFor(product, form)](fill)}
    </svg>
  )
}
