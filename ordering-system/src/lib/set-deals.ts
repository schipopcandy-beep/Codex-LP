import { DISCOUNT_CATEGORY, NIGIRI_CATEGORY } from '@/lib/types'
import { weekdayOf } from '@/lib/business-hours'

/**
 * セット割（注文の中身から自動で割り引く）
 *
 * - 木曜限定「筋子の日」：極み筋子かしゃけ筋子＋おにぎり1個＋豚汁で100円引き（店内・テイクアウトとも）
 * - 平日のお持ち帰り「おにぎり5個セット」：おにぎり5個ごとに100円引き（テイクアウトのみ。月〜金）
 *
 * 割引は、値段がマイナスの商品（カテゴリ「割引」）の明細として、注文を受けるサーバーが付ける。
 * 割引の金額は、その商品の値段（データベース）で決まる。商品がない（SQL未実行）ときは割り引かない。
 * 画面のカートも同じ決まりで計算して、割引を見せる。
 * ランチプレート・お弁当の中のおにぎりは数えない。日付は、店内は注文日、テイクアウトは受け取り日。
 */

/** 筋子の日のセット割の商品名（データベースの name と一致させる） */
export const DEAL_KINKO_NAME = 'セット割（木曜 筋子の日）'
/** 平日のおにぎり5個セットのセット割の商品名 */
export const DEAL_WEEKDAY_BULK_NAME = 'セット割（平日おにぎり5個）'
/** 以前の名前（3個ごとだったころ）。SQLで名前を変える前でも使えるように、こちらでも探す */
const DEAL_WEEKDAY_BULK_OLD_NAME = 'セット割（平日おにぎり3個）'
/** 平日のお持ち帰りで、何個ごとに割り引くか */
export const WEEKDAY_BULK_COUNT = 5
/** 筋子の日の対象のおにぎり */
export const KINKO_NAMES = ['極み筋子', 'しゃけ筋子']

/** 数えるための明細 */
export interface DealCountItem {
  name: string
  category: string
  quantity: number
  /** ランチプレート・お弁当の中のおにぎりか（数えない） */
  inContainer?: boolean
}

/** その日・その受け取り方で、セット割がいくつ付くか */
export function countSetDeals(
  items: DealCountItem[],
  date: string,
  takeout: boolean,
): { kinko: number; weekdayBulk: number } {
  const weekday = weekdayOf(date)
  const loose = items.filter((i) => !i.inContainer)
  const onigiri = loose.filter((i) => i.category === NIGIRI_CATEGORY).reduce((s, i) => s + i.quantity, 0)
  const kinko = loose
    .filter((i) => i.category === NIGIRI_CATEGORY && KINKO_NAMES.includes(i.name))
    .reduce((s, i) => s + i.quantity, 0)
  const tonjiru = loose.filter((i) => i.name.includes('豚汁')).reduce((s, i) => s + i.quantity, 0)

  // 筋子の日（木曜）：筋子1個＋おにぎり1個＋豚汁1杯で1セット
  const kinkoSets = weekday === 4 ? Math.min(kinko, tonjiru, Math.floor(onigiri / 2)) : 0
  // 平日のお持ち帰り：筋子の日に使ったおにぎりを除いて、5個ごとに1セット
  const bulkSets = takeout && weekday >= 1 && weekday <= 5 ? Math.floor((onigiri - kinkoSets * 2) / WEEKDAY_BULK_COUNT) : 0
  return { kinko: kinkoSets, weekdayBulk: bulkSets }
}

/** セット割の商品（データベースの商品一覧から探す） */
export interface DealProduct {
  id: string
  name: string
  price: number
  category: string
}

/** 付けるセット割の明細（商品が見つからないセット割は付けない） */
export function setDealLines<P extends DealProduct>(
  products: P[],
  counts: { kinko: number; weekdayBulk: number },
): { product: P; quantity: number }[] {
  const find = (name: string) => products.find((p) => p.category === DISCOUNT_CATEGORY && p.name === name)
  const lines: { product: P; quantity: number }[] = []
  const kinko = find(DEAL_KINKO_NAME)
  if (kinko && counts.kinko > 0) lines.push({ product: kinko, quantity: counts.kinko })
  const weekdayBulk = find(DEAL_WEEKDAY_BULK_NAME) ?? find(DEAL_WEEKDAY_BULK_OLD_NAME)
  if (weekdayBulk && counts.weekdayBulk > 0) lines.push({ product: weekdayBulk, quantity: counts.weekdayBulk })
  return lines
}

/** セット割の商品が登録されているか（画面の案内を出すかどうか） */
export function hasDeal(products: DealProduct[], name: string): boolean {
  return products.some((p) => p.category === DISCOUNT_CATEGORY && p.name === name)
}

/** 平日のおにぎり5個セットの商品（以前の名前でも探す） */
export function findWeekdayBulkDeal<P extends DealProduct>(products: P[]): P | undefined {
  return products.find(
    (p) => p.category === DISCOUNT_CATEGORY && (p.name === DEAL_WEEKDAY_BULK_NAME || p.name === DEAL_WEEKDAY_BULK_OLD_NAME),
  )
}

/** カートに出すセット割の行（金額はマイナス） */
export interface CartDealLine {
  name: string
  quantity: number
  amount: number
}

/** カートの中身から、セット割の行を求める（画面用。注文を受けるサーバーと同じ決まり） */
export function cartDealLines(
  products: DealProduct[],
  items: { product: { name: string; category: string }; quantity: number }[],
  date: string,
  takeout: boolean,
): CartDealLine[] {
  const counts = countSetDeals(
    items.map((i) => ({ name: i.product.name, category: i.product.category, quantity: i.quantity })),
    date,
    takeout,
  )
  return setDealLines(products, counts).map((l) => ({
    name: l.product.name,
    quantity: l.quantity,
    amount: l.product.price * l.quantity,
  }))
}
