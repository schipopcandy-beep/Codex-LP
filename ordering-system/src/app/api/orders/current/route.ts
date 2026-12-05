import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import {
  calcOrderTotal,
  groupLunchPlateNigiri,
  optionLabel,
  optionPrice,
  seatToTableId,
  type OrderItem,
} from '@/lib/types'

/** お客様の画面に出す1行 */
interface Line {
  name: string
  quantity: number
  /** この行の金額（ランチプレートは中のおにぎりの追加料金も含む） */
  price: number
  /** オプション・お持ち帰りなどの補足 */
  note: string
  /** ランチプレートの中のおにぎり */
  children: string[]
}

/**
 * お客様用: その席のまだ会計していない伝票（注文した品と金額）
 * 席のQRコードの席コード（?seat=）で探す。会計が済んだ伝票は出さないので、次のお客様には見えない
 */
export async function GET(req: NextRequest) {
  const tableId = seatToTableId(req.nextUrl.searchParams.get('seat'))
  if (!tableId) return NextResponse.json({ error: '席が分かりません' }, { status: 400 })

  const supabase = createServiceRoleClient()
  const { data, error } = await supabase
    .from('orders')
    .select('id, created_at, order_items(*, product:products(*))')
    .eq('table_id', tableId)
    .neq('status', 'paid')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ order: null }, { headers: { 'Cache-Control': 'no-store' } })

  const items = ((data as { order_items: OrderItem[] }).order_items ?? []) as OrderItem[]
  const plateGroups = groupLunchPlateNigiri(items)
  const lines: Line[] = []
  for (const item of items) {
    // ランチプレート・お弁当の中のおにぎりは、プレートの行の下に出す
    if (item.lunch_plate_index != null) continue
    const groups = plateGroups.get(item.id) ?? []
    const nigiri = groups.flat()
    const options = optionLabel(item)
    lines.push({
      name: item.product?.name ?? '商品',
      quantity: item.quantity,
      price:
        (item.unit_price + optionPrice(item)) * item.quantity +
        nigiri.reduce((sum, n) => sum + (n.unit_price + optionPrice(n)) * n.quantity, 0),
      note: [options, item.is_takeout ? 'お持ち帰り' : ''].filter(Boolean).join('・'),
      children: nigiri.map((n) => {
        const o = optionLabel(n)
        return `${n.product?.name ?? 'おにぎり'}${o ? `（${o}）` : ''}${n.quantity > 1 ? ` ×${n.quantity}` : ''}`
      }),
    })
  }

  return NextResponse.json(
    { order: { lines, total: calcOrderTotal(items) } },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
