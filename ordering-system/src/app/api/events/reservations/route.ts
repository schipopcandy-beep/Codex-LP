import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { isLineFriend } from '@/lib/line-message'
import {
  MAX_PARTY_SIZE,
  isMissingTable,
  isShopOpenNow,
  notifyStaff,
  reservedCount,
  sendReservationConfirmation,
  type EventReservation,
  type ShopEvent,
} from '@/lib/events'

/**
 * お客様用: イベントを予約する（名前・人数）
 * - LINEの友だちだけ（確認メッセージを送り、お店から連絡できるように）
 * - 定員があれば、残りの人数までしか受け付けない
 * - 予約したお客様にLINEで確認を送り、休業日・営業時間外ならお店の人にもLINEで知らせる
 */
export async function POST(req: NextRequest) {
  let body: { event_id?: string; line_user_id?: string; name?: string; party_size?: number }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '送信内容が正しくありません' }, { status: 400 })
  }

  const eventId = typeof body.event_id === 'string' ? body.event_id : ''
  const lineUserId = typeof body.line_user_id === 'string' ? body.line_user_id : ''
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 50) : ''
  const partySize = Number(body.party_size)
  if (!eventId) return NextResponse.json({ error: 'イベントを選んでください' }, { status: 400 })
  if (!lineUserId) return NextResponse.json({ error: 'LINEの情報が取れませんでした。LINEから開き直してください' }, { status: 400 })
  if (!name) return NextResponse.json({ error: 'お名前を入力してください' }, { status: 400 })
  if (!Number.isInteger(partySize) || partySize < 1 || partySize > MAX_PARTY_SIZE) {
    return NextResponse.json({ error: '人数が正しくありません' }, { status: 400 })
  }

  if ((await isLineFriend(lineUserId)) === false) {
    return NextResponse.json({ error: 'お店のLINEを友だち追加してから、ご予約ください' }, { status: 403 })
  }

  const supabase = createServiceRoleClient()
  const { data: eventData, error: eventError } = await supabase
    .from('shop_events')
    .select('*, event_reservations(line_user_id, party_size, cancelled_at)')
    .eq('id', eventId)
    .maybeSingle()
  if (eventError) {
    return NextResponse.json(
      { error: isMissingTable(eventError.message) ? 'ただいま予約を受け付けていません' : eventError.message },
      { status: 500 },
    )
  }
  const event = eventData as (ShopEvent & { event_reservations: Pick<EventReservation, 'line_user_id' | 'party_size' | 'cancelled_at'>[] }) | null
  if (!event || !event.is_open || new Date(event.starts_at).getTime() <= Date.now()) {
    return NextResponse.json({ error: 'このイベントの予約は終了しました' }, { status: 409 })
  }

  const reservations = event.event_reservations ?? []
  if (reservations.some((r) => r.line_user_id === lineUserId && !r.cancelled_at)) {
    return NextResponse.json(
      { error: 'このイベントはすでにご予約いただいています。人数の変更は、LINEのトークでお知らせください' },
      { status: 409 },
    )
  }
  const reserved = reservedCount(reservations)
  if (event.capacity && reserved + partySize > event.capacity) {
    const remaining = Math.max(0, event.capacity - reserved)
    return NextResponse.json(
      { error: remaining > 0 ? `残りは${remaining}名です。人数を減らしてください` : '申し訳ありません。満席になりました' },
      { status: 409 },
    )
  }

  const { error: insertError } = await supabase
    .from('event_reservations')
    .insert({ event_id: event.id, line_user_id: lineUserId, name, party_size: partySize })
  if (insertError) return NextResponse.json({ error: insertError.message }, { status: 500 })

  // LINEのお知らせ（失敗しても予約は成功のまま）
  const { event_reservations: _, ...shopEvent } = event
  await sendReservationConfirmation(shopEvent, { line_user_id: lineUserId, name, party_size: partySize }).catch((err) =>
    console.error('予約の確認メッセージの送信に失敗:', err),
  )
  if (!(await isShopOpenNow(supabase).catch(() => true))) {
    await notifyStaff(supabase, shopEvent, { name, party_size: partySize }, reserved + partySize).catch((err) =>
      console.error('お店の人へのお知らせに失敗:', err),
    )
  }

  return NextResponse.json({ ok: true })
}
