'use client'

import { useEffect, useState } from 'react'

interface Line {
  name: string
  quantity: number
  price: number
  note: string
  children: string[]
}

interface Props {
  /** 席のQRコードの席コード */
  seat: string
}

/**
 * 注文画面のいちばん上に出す「ご注文済みの内容」
 * 同じ席でもう一度QRコードを読んだとき、まだ会計していない注文の品と合計金額を確かめられる
 * 注文がなければ何も出さない
 */
export default function OrderedSummary({ seat }: Props) {
  const [order, setOrder] = useState<{ lines: Line[]; total: number } | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    fetch(`/api/orders/current?seat=${encodeURIComponent(seat)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { order: { lines: Line[]; total: number } | null } | null) => setOrder(data?.order ?? null))
      .catch(() => {})
  }, [seat])

  if (!order || order.lines.length === 0) return null
  const count = order.lines.reduce((sum, l) => sum + l.quantity, 0)

  return (
    <section className="rounded-2xl border-2 border-matcha-500 bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left"
      >
        <span>
          <span className="block font-bold text-brown-800">ご注文済みの内容</span>
          <span className="block text-sm text-brown-500">
            {count}点・合計 <span className="font-bold text-brown-800">¥{order.total.toLocaleString()}</span>
          </span>
        </span>
        <span className="text-sm font-bold text-matcha-600 whitespace-nowrap">{open ? '閉じる ▲' : '見る ▼'}</span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-2 border-t border-cream-300">
          <ul className="divide-y divide-cream-200">
            {order.lines.map((l, i) => (
              <li key={i} className="py-2 flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-brown-800">
                    {l.name}
                    {l.quantity > 1 && <span className="font-normal"> ×{l.quantity}</span>}
                  </p>
                  {l.note && <p className="text-xs text-brown-500">（{l.note}）</p>}
                  {l.children.map((c, j) => (
                    <p key={j} className="text-xs text-brown-500">└ {c}</p>
                  ))}
                </div>
                <p className="text-sm font-bold text-brown-800 tabular-nums whitespace-nowrap">¥{l.price.toLocaleString()}</p>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t border-cream-300 pt-2">
            <span className="font-bold text-brown-800">合計</span>
            <span className="font-bold text-brown-800 tabular-nums">¥{order.total.toLocaleString()}</span>
          </div>
          <p className="text-xs text-brown-400">お会計はレジでお願いします。追加のご注文は、下のメニューからどうぞ。</p>
        </div>
      )}
    </section>
  )
}
