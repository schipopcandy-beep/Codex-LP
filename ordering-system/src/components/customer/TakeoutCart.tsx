'use client'

import { useState } from 'react'
import type { CartItem, CartPlate, Product } from '@/lib/types'
import { TAKEOUT_LEAD_MINUTES, calcCartTotal, calcPlatePrice, optionLabel, optionPrice } from '@/lib/types'
import TonjiruSuggestion from '@/components/customer/TonjiruSuggestion'
import PickupDateTimePicker from '@/components/customer/PickupDateTimePicker'
import DealLines from '@/components/customer/DealLines'
import { cartDealLines } from '@/lib/set-deals'
import { todayJST } from '@/lib/business-hours'

interface Props {
  items: CartItem[]
  onSubmit: () => Promise<void>
  isSubmitting: boolean
  pickupDate: string | null
  pickupTime: string | null
  onPickupSelect: (date: string, time: string) => void
  /** 商品をカートに追加（豚汁おすすめ用） */
  onAddItem?: (product: Product) => void
  /** おすすめする豚汁商品（カートになければ「豚汁を追加」を出す） */
  tonjiruProduct?: Product
  /** カートの個数変更（delta: +1 / -1） */
  onQuantityChange?: (item: CartItem, delta: number) => void
  /** カートから商品を削除 */
  onItemDelete?: (item: CartItem) => void
  /** 席からのお持ち帰り注文（受取日時の指定は不要） */
  isSeatOrder?: boolean
  /** カートのお弁当（中のおにぎりを選んだもの） */
  bentos?: CartPlate[]
  /** お弁当の中のおにぎりの名前・追加料金を出すための全商品 */
  allProducts?: Product[]
  /** カートからお弁当を削除 */
  onBentoDelete?: (bento: CartPlate) => void
  /** これより前の受け取り日は選べない（お弁当・本日売り切れの商品があるとき） */
  minPickupDate?: string | null
  /** 受取日時の注意書き（選べる日が限られる理由。なければ当日の受け取りの案内） */
  pickupNote?: string
}

export default function TakeoutCart({
  items,
  onSubmit,
  isSubmitting,
  pickupDate,
  pickupTime,
  onPickupSelect,
  onAddItem,
  tonjiruProduct,
  onQuantityChange,
  onItemDelete,
  isSeatOrder = false,
  bentos = [],
  allProducts = [],
  onBentoDelete,
  minPickupDate,
  pickupNote,
}: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  /** 今日の受け取りまでの待ち時間（混雑時は管理画面で30分・45分に延ばす） */
  const [leadMinutes, setLeadMinutes] = useState(TAKEOUT_LEAD_MINUTES)
  // セット割（平日のおにぎり5個・木曜の筋子の日）。受け取り日で決まる（席からのお持ち帰りは今日）
  const dealLines = cartDealLines(allProducts, items, (!isSeatOrder && pickupDate) || todayJST(), true)
  const total =
    calcCartTotal(items) +
    bentos.reduce((sum, b) => sum + calcPlatePrice(b, allProducts), 0) +
    dealLines.reduce((sum, d) => sum + d.amount, 0)
  const totalCount = items.reduce((s, i) => s + i.quantity, 0) + bentos.length
  // 席からのお持ち帰りは、その場でお渡しするため受取日時を選ばない
  const pickupReady = isSeatOrder || !!(pickupDate && pickupTime)
  const canSubmit = pickupReady && confirmed

  const hasTonjiru = tonjiruProduct
    ? items.some((i) => i.product.id === tonjiruProduct.id)
    : true

  if (totalCount === 0) return null

  return (
    <>
      {/* カートバー（下部固定） */}
      <div className="fixed bottom-0 left-0 right-0 z-40">
        <div className="bg-brown-600 text-white px-4 py-3 flex items-center justify-between shadow-lg">
          <button
            onClick={() => setIsOpen(true)}
            className="flex items-center gap-3 flex-1"
          >
            <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
              <span className="text-white font-bold text-sm">{totalCount}</span>
            </div>
            <span className="font-bold text-lg">カートを見る</span>
            {!pickupReady && (
              <span className="text-xs bg-amber-400 text-brown-900 px-2 py-0.5 rounded-full font-semibold">
                受取日時未選択
              </span>
            )}
          </button>
          <span className="font-bold text-xl tabular-nums">
            ¥{total.toLocaleString()}
          </span>
        </div>
      </div>

      {/* カートドロワー */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/50" onClick={() => { setIsOpen(false); setConfirmed(false) }} />

          <div className="relative bg-cream-50 rounded-t-3xl max-h-[90dvh] overflow-y-auto shadow-2xl">
            {/* ドラッグハンドル＋ヘッダー（sticky で常に見える） */}
            <div className="sticky top-0 bg-cream-50 z-10">
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-10 h-1 bg-brown-300 rounded-full" />
              </div>
              <div className="px-4 py-2 flex items-center justify-between border-b border-cream-300">
                <h2 className="section-title text-xl">ご注文内容</h2>
                <button
                  onClick={() => { setIsOpen(false); setConfirmed(false) }}
                  className="text-brown-400 text-3xl leading-none p-1"
                  aria-label="閉じる"
                >
                  ×
                </button>
              </div>
            </div>

            {/* 全コンテンツを1本スクロール */}
            <div className="px-4 py-3 space-y-4">
              {/* 豚汁のおすすめ（カートになければ1行で出す） */}
              {tonjiruProduct && !hasTonjiru && onAddItem && (
                <TonjiruSuggestion product={tonjiruProduct} onAdd={() => onAddItem(tonjiruProduct)} />
              )}

              {/* 注文明細 */}
              <div className="space-y-3">
                {/* お弁当（中のおにぎりを添える） */}
                {bentos.map((bento) => (
                  <div key={bento.id} className="space-y-1">
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-base text-brown-800">{bento.product.name}</p>
                        <p className="text-sm text-brown-500">
                          {bento.units.map((u) => allProducts.find((p) => p.id === u.productId)?.name ?? '').join('・')}
                        </p>
                      </div>
                      <p className="font-bold text-brown-700 tabular-nums whitespace-nowrap">
                        ¥{calcPlatePrice(bento, allProducts).toLocaleString()}
                      </p>
                    </div>
                    {onBentoDelete && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => onBentoDelete(bento)}
                          className="text-xs text-brown-400 underline underline-offset-2 px-1 py-1"
                        >
                          削除
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {items.map((item) => {
                  const toppingCost = optionPrice(item)
                  const options = optionLabel(item)
                  const subtotal = (item.product.price + toppingCost) * item.quantity
                  return (
                    <div
                      key={`${item.product.id}-${item.with_topping}-${!!item.with_egg_yolk}-${!!item.with_large}`}
                      className="space-y-1.5"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-base text-brown-800">
                            {item.product.name}
                            {options && (
                              <span className="ml-1 text-sm text-brown-500 font-normal">
                                （{options}）
                              </span>
                            )}
                          </p>
                          <p className="text-sm text-brown-500">
                            ¥{(item.product.price + toppingCost).toLocaleString()} × {item.quantity}
                          </p>
                        </div>
                        <p className="font-bold text-brown-700 tabular-nums whitespace-nowrap">
                          ¥{subtotal.toLocaleString()}
                        </p>
                      </div>

                      {/* 個数変更・削除 */}
                      {(onQuantityChange || onItemDelete) && (
                        <div className="flex items-center justify-between gap-2">
                          {onQuantityChange && (
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => onQuantityChange(item, -1)}
                                aria-label="1つ減らす"
                                className="w-8 h-8 rounded-full border border-brown-400 text-brown-600 font-bold text-xl leading-none flex items-center justify-center active:bg-brown-100"
                              >
                                −
                              </button>
                              <span className="w-5 text-center font-bold text-brown-800 tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onQuantityChange(item, 1)}
                                aria-label="1つ増やす"
                                className="w-8 h-8 rounded-full border border-brown-400 text-brown-600 font-bold text-xl leading-none flex items-center justify-center active:bg-brown-100"
                              >
                                ＋
                              </button>
                            </div>
                          )}
                          {onItemDelete && (
                            <button
                              type="button"
                              onClick={() => onItemDelete(item)}
                              className="text-xs text-brown-400 underline underline-offset-2 px-1 py-1"
                            >
                              削除
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* 受取日時選択（席からのお持ち帰りでは不要） */}
              <div className={`border-t border-cream-300 pt-4 ${isSeatOrder ? 'hidden' : ''}`}>
                <p className="font-bold text-brown-700 mb-1">受取日時を選択</p>
                <p className="text-xs text-brown-400 mb-3">
                  {pickupNote ?? `※ 本日のお受け取りは、注文から${leadMinutes}分後以降の時間を選べます`}
                </p>
                <PickupDateTimePicker
                  selectedDate={pickupDate}
                  selectedTime={pickupTime}
                  onSelect={onPickupSelect}
                  minDate={minPickupDate}
                  onLeadMinutes={setLeadMinutes}
                />
              </div>

              {/* 合計・確認・注文ボタン */}
              <div className="border-t border-cream-300 pt-4 space-y-3">
                <DealLines lines={dealLines} />
                <div className="flex justify-between items-center">
                  <span className="text-xl font-bold text-brown-800">合計</span>
                  <span className="text-2xl font-bold text-brown-700 tabular-nums">
                    ¥{total.toLocaleString()}
                  </span>
                </div>
                <p className="text-sm text-brown-400 text-center">
                  ※ お会計はレジにてお願いします
                </p>
                {!pickupReady && (
                  <p className="text-center text-sm text-amber-700 font-medium">
                    受取日時を選んでから注文できます
                  </p>
                )}

                {/* 注文確認チェックボックス */}
                <div className="border border-cream-300 rounded-xl p-3 bg-white space-y-2">
                  <p className="text-sm font-semibold text-brown-700">ご注文にお間違えはありませんか？</p>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => setConfirmed(e.target.checked)}
                      className="w-5 h-5 accent-brown-600 cursor-pointer"
                    />
                    <span className="text-sm text-brown-800 font-medium">はい、間違いありません。</span>
                  </label>
                </div>

                <button
                  onClick={async () => { await onSubmit(); setIsOpen(false); setConfirmed(false) }}
                  disabled={isSubmitting || !canSubmit}
                  className="btn-primary w-full text-xl py-4 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? '送信中...' : '注文を確定する'}
                </button>
              </div>
            </div>

            <div className="pb-safe" />
          </div>
        </div>
      )}
    </>
  )
}
