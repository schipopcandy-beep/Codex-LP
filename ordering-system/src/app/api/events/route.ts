import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { isMissingTable, reservedCount, type EventReservation, type ShopEvent } from '@/lib/events'

/**
 * お客様用: 予約を受け付けているイベント（受付中で、まだ始まっていないもの）と残りの人数
 */
export async function GET() {
  const supabase = createServiceRoleClient()
  const { data, error } = await supabase
    .from('shop_events')
    .select('*, event_reservations(party_size, cancelled_at)')
    .eq('is_open', true)
    .gt('starts_at', new Date().toISOString())
    .order('starts_at')
  if (error) {
    // 表がまだない（SQL未実行）ときは、受付中のイベントなしとして返す
    if (isMissingTable(error.message)) return NextResponse.json([])
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  const events = (data ?? []) as (ShopEvent & { event_reservations: Pick<EventReservation, 'party_size' | 'cancelled_at'>[] })[]
  return NextResponse.json(
    events.map(({ event_reservations, ...e }) => {
      const reserved = reservedCount(event_reservations ?? [])
      return { ...e, remaining: e.capacity ? Math.max(0, e.capacity - reserved) : null }
    }),
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
