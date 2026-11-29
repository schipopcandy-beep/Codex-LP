'use client'

import { useState } from 'react'
import Image from 'next/image'
import type { DrinkTemp, Product } from '@/lib/types'
import { DRINK_TEMP_LABELS, hasDrinkTemp } from '@/lib/types'

interface Props {
  product: Product
  /** 注文数（ホット・アイスを選べるドリンクは温度ごと。それ以外は temp なしで呼ばれる） */
  getQuantity: (temp?: DrinkTemp) => number
  onAdd: (temp?: DrinkTemp) => void
  onRemove: (temp?: DrinkTemp) => void
  /** 豆乳ありの商品（甘酒など）。あれば「そのまま」「＋豆乳」の2行にする */
  soyMilk?: { product: Product; quantity: number; onAdd: () => void; onRemove: () => void }
}

/** 追加ボタン、または ＋− */
function Stepper({ quantity, onAdd, onRemove }: { quantity: number; onAdd: () => void; onRemove: () => void }) {
  if (quantity === 0) {
    return (
      <button type="button" onClick={onAdd} className="btn-primary px-5 py-2 text-sm shrink-0">
        追加する
      </button>
    )
  }
  return (
    <div className="flex items-center gap-3 shrink-0">
      <button
        type="button"
        onClick={onRemove}
        className="w-9 h-9 rounded-full bg-cream-200 border border-brown-300 text-brown-700 text-2xl font-bold flex items-center justify-center active:bg-cream-300"
        aria-label="減らす"
      >
        −
      </button>
      <span className="w-6 text-center text-xl font-bold text-brown-800 tabular-nums">{quantity}</span>
      <button
        type="button"
        onClick={onAdd}
        className="w-9 h-9 rounded-full bg-brown-600 text-white text-2xl font-bold flex items-center justify-center active:bg-brown-700"
        aria-label="増やす"
      >
        ＋
      </button>
    </div>
  )
}

export default function DrinkCard({ product, getQuantity, onAdd, onRemove, soyMilk }: Props) {
  /** 甘酒など: 「豆乳追加する」にチェックしているか（＋−の対象が豆乳ありになる） */
  const [soyChecked, setSoyChecked] = useState(false)

  if (product.is_sold_out) {
    return (
      <div className="card px-4 py-3 opacity-60 flex justify-between items-center">
        <p className="font-bold text-brown-800">{product.name}</p>
        <span className="text-sm text-brown-400 bg-cream-200 px-2 py-0.5 rounded-full">売り切れ</span>
      </div>
    )
  }

  // 緑茶・ほうじ茶は、ホットとアイスをそれぞれ選べる
  if (hasDrinkTemp(product)) {
    return (
      <div className="card px-4 py-3 space-y-2">
        <div>
          <p className="font-bold text-base text-brown-800">{product.name}</p>
          <p className="text-sm font-bold text-brown-600">¥{product.price.toLocaleString()}</p>
        </div>
        {(['hot', 'ice'] as const).map((temp) => (
          <div key={temp} className="flex items-center justify-between gap-3 pl-1">
            <span
              className={`text-sm font-bold px-3 py-1 rounded-full ${
                temp === 'hot' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'
              }`}
            >
              {DRINK_TEMP_LABELS[temp]}
            </span>
            <Stepper quantity={getQuantity(temp)} onAdd={() => onAdd(temp)} onRemove={() => onRemove(temp)} />
          </div>
        ))}
      </div>
    )
  }

  // 甘酒など: 写真つき。トッピングと同じく「豆乳追加する」にチェックして追加する
  if (soyMilk) {
    const extra = soyMilk.product.price - product.price
    const soyAvailable = !soyMilk.product.is_sold_out
    const useSoy = soyAvailable && soyChecked
    const plainQuantity = getQuantity()
    const breakdown = [
      plainQuantity > 0 ? `そのまま ${plainQuantity}杯` : null,
      soyMilk.quantity > 0 ? `豆乳追加 ${soyMilk.quantity}杯` : null,
    ].filter(Boolean)
    return (
      <div className="card px-4 py-3 space-y-2">
        <div className="flex items-center gap-3">
          {product.image_url && (
            <div className="relative w-20 h-20 flex-shrink-0 rounded-lg overflow-hidden bg-cream-200">
              <Image
                src={product.image_url}
                alt={product.name}
                fill
                className="object-cover"
                sizes="80px"
                unoptimized={product.image_url.startsWith('/')}
              />
            </div>
          )}
          <div className="min-w-0">
            <p className="font-bold text-base text-brown-800">{product.name}</p>
            <p className="text-sm font-bold text-brown-600">¥{product.price.toLocaleString()}</p>
            {product.description && <p className="text-xs text-brown-500 leading-snug mt-0.5">{product.description}</p>}
          </div>
        </div>
        <div className="rounded-lg bg-amber-50 border border-amber-200 px-2 py-1.5">
          <p className="text-xs font-bold text-amber-800">トッピング</p>
          <label
            className={`mt-1 flex items-center gap-2 text-sm select-none ${
              soyAvailable ? 'text-brown-600 cursor-pointer' : 'text-brown-300'
            }`}
          >
            <input
              type="checkbox"
              checked={useSoy}
              disabled={!soyAvailable}
              onChange={(e) => setSoyChecked(e.target.checked)}
              className="w-4 h-4 accent-brown-600"
            />
            <span>
              豆乳追加する
              {extra > 0 && <span className={`ml-1 font-bold ${soyAvailable ? 'text-amber-700' : ''}`}>+¥{extra}</span>}
              {!soyAvailable && <span className="ml-1 text-xs">売り切れ</span>}
            </span>
          </label>
        </div>
        <div className="flex justify-end">
          {useSoy ? (
            <Stepper quantity={soyMilk.quantity} onAdd={soyMilk.onAdd} onRemove={soyMilk.onRemove} />
          ) : (
            <Stepper quantity={plainQuantity} onAdd={() => onAdd()} onRemove={() => onRemove()} />
          )}
        </div>
        {/* そのまま・豆乳追加の両方を頼んでいるときの内訳 */}
        {breakdown.length > 1 && <p className="text-xs text-brown-400 text-right">{breakdown.join('・')}</p>}
      </div>
    )
  }

  return (
    <div className="card px-4 py-3 flex items-center justify-between gap-3">
      <div>
        <p className="font-bold text-base text-brown-800">{product.name}</p>
        <p className="text-sm font-bold text-brown-600">¥{product.price.toLocaleString()}</p>
      </div>
      <Stepper quantity={getQuantity()} onAdd={() => onAdd()} onRemove={() => onRemove()} />
    </div>
  )
}
