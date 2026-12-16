'use client'

import type { CartDealLine } from '@/lib/set-deals'

/** カートに出すセット割の行（自動で割り引く分） */
export default function DealLines({ lines }: { lines: CartDealLine[] }) {
  if (lines.length === 0) return null
  return (
    <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 space-y-1">
      {lines.map((l) => (
        <div key={l.name} className="flex justify-between items-center gap-2 text-sm">
          <span className="font-bold text-red-700">
            {l.name}
            {l.quantity > 1 && <span className="font-normal"> ×{l.quantity}</span>}
          </span>
          <span className="font-bold text-red-700 tabular-nums whitespace-nowrap">−¥{(-l.amount).toLocaleString()}</span>
        </div>
      ))}
      <p className="text-xs text-red-600">セット割は自動で割り引かれます</p>
    </div>
  )
}
