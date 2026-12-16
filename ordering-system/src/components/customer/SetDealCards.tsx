'use client'

import type { Product } from '@/lib/types'
import { DISCOUNT_CATEGORY } from '@/lib/types'
import { DEAL_KINKO_NAME, KINKO_NAMES, WEEKDAY_BULK_COUNT, findWeekdayBulkDeal } from '@/lib/set-deals'

interface Props {
  products: Product[]
  /** 平日のおにぎり5個セットの案内を出すか（テイクアウトだけ） */
  showWeekdayBulk: boolean
  /** 筋子の日の案内を出すか */
  showKinko: boolean
  /** 筋子の日の案内の言い方（テイクアウトは受け取り日で決まる） */
  kinkoWhen: string
  /** 筋子の日の案内を目立つ色（赤）にするか。木曜は赤、それ以外の日はほかの案内と同じ色 */
  kinkoHighlight?: boolean
  /** 「筋子と豚汁を入れる」を押したとき */
  onAddKinko?: (kinko: Product, tonjiru: Product) => void
}

/** 値引きの金額（セット割の商品の値段から。商品がなければ null） */
function discountOf(products: Product[], name: string): number | null {
  const p = products.find((x) => x.category === DISCOUNT_CATEGORY && x.name === name)
  return p ? -p.price : null
}

/**
 * セット割の案内（平日のおにぎり5個セット・木曜の筋子の日）
 * 割引は、条件に合えばカートと注文で自動で付く。ここは案内と、筋子の日の品をまとめて入れるボタンだけ
 */
export default function SetDealCards({ products, showWeekdayBulk, showKinko, kinkoWhen, kinkoHighlight = true, onAddKinko }: Props) {
  const bulkDeal = showWeekdayBulk ? findWeekdayBulkDeal(products) : undefined
  const weekdayBulk = bulkDeal ? -bulkDeal.price : null
  const kinkoOff = showKinko ? discountOf(products, DEAL_KINKO_NAME) : null
  const kinko = KINKO_NAMES.map((n) => products.find((p) => p.name === n && !p.is_sold_out)).find(Boolean)
  const tonjiru = products.find((p) => p.name.includes('豚汁') && !p.is_sold_out)
  if (weekdayBulk == null && kinkoOff == null) return null

  return (
    <div className="space-y-2">
      {kinkoOff != null && (
        <section
          className={`rounded-2xl border-2 px-4 py-3 space-y-2 ${
            kinkoHighlight ? 'border-red-300 bg-red-50' : 'border-amber-300 bg-amber-50'
          }`}
        >
          <p className={`text-xs font-bold ${kinkoHighlight ? 'text-red-700' : 'text-amber-800'}`}>{kinkoWhen}</p>
          <p className="font-bold text-brown-800 text-lg leading-tight">筋子の日</p>
          <p className="text-sm text-brown-700">
            極み筋子かしゃけ筋子＋おにぎり1個＋豚汁で、<span className="font-bold text-red-700">{kinkoOff}円引き</span>
          </p>
          {onAddKinko && kinko && tonjiru ? (
            <button
              type="button"
              onClick={() => onAddKinko(kinko, tonjiru)}
              className={`w-full py-2 rounded-xl text-white text-sm font-bold ${
                kinkoHighlight ? 'bg-red-600 active:bg-red-700' : 'bg-brown-600 active:bg-brown-700'
              }`}
            >
              {kinko.name}と豚汁をカートに入れる
            </button>
          ) : null}
          <p className="text-xs text-brown-500">あとは好きなおにぎりを1個選ぶと、カートで自動で割り引かれます。</p>
        </section>
      )}
      {weekdayBulk != null && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 space-y-1">
          <p className="text-xs font-bold text-amber-800">平日のお受け取り限定</p>
          <p className="font-bold text-brown-800 text-lg leading-tight">おにぎり{WEEKDAY_BULK_COUNT}個セット</p>
          <p className="text-sm text-brown-700">
            好きなおにぎり{WEEKDAY_BULK_COUNT}個ごとに、<span className="font-bold text-red-700">{weekdayBulk}円引き</span>（カートで自動で割り引かれます）
          </p>
        </section>
      )}
    </div>
  )
}
