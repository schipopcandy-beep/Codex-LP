import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { createStaffToken, isMissingTable, STAFF_LINK_MINUTES } from '@/lib/events'

const LIFF_ID = process.env.NEXT_PUBLIC_LIFF_ID ?? ''

/** 表がない（SQL未実行）ときのエラーの返し方 */
function errorResponse(message: string) {
  return NextResponse.json(
    { error: isMissingTable(message) ? 'イベント予約の表がまだありません。案内したSQLを実行してください' : message },
    { status: 500 },
  )
}

/**
 * 管理用: イベントと予約、LINEのお知らせ先
 * 終わったイベントは、開催から60日分まで出す
 */
export async function GET() {
  const supabase = createServiceRoleClient()
  const since = new Date(Date.now() - 60 * 86400000).toISOString()
  const [eventsRes, staffRes] = await Promise.all([
    supabase.from('shop_events').select('*, event_reservations(*)').gte('starts_at', since).order('starts_at'),
    supabase.from('staff_line_targets').select('*').order('created_at'),
  ])
  if (eventsRes.error) return errorResponse(eventsRes.error.message)
  if (staffRes.error) return errorResponse(staffRes.error.message)
  return NextResponse.json({
    events: eventsRes.data ?? [],
    staff: staffRes.data ?? [],
    // LINE公式アカウントの「予約する」ボタンに設定するURL
    reserveUrl: LIFF_ID ? `https://liff.line.me/${LIFF_ID}?event=1` : null,
  })
}

/**
 * 管理用: イベント・予約・お知らせ先の操作（action で分ける）
 * - create_event / update_event / delete_event
 * - cancel / restore: 予約の取り消し・取り消しを戻す
 * - mark_read: 未読の予約をすべて既読にする（お店全体で共有）
 * - staff_link: お知らせ先の登録用リンクを作る
 * - remove_staff: お知らせ先から外す
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '送信内容が正しくありません' }, { status: 400 })
  }
  const supabase = createServiceRoleClient()
  const id = typeof body.id === 'string' ? body.id : ''

  switch (body.action) {
    case 'create_event':
    case 'update_event': {
      const fields: Record<string, unknown> = {}
      if ('title' in body) {
        const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : ''
        if (!title) return NextResponse.json({ error: 'タイトルを入力してください' }, { status: 400 })
        fields.title = title
      }
      if ('starts_at' in body) {
        const startsAt = typeof body.starts_at === 'string' ? new Date(body.starts_at) : null
        if (!startsAt || Number.isNaN(startsAt.getTime())) {
          return NextResponse.json({ error: '日時を入力してください' }, { status: 400 })
        }
        fields.starts_at = startsAt.toISOString()
      }
      if ('capacity' in body) {
        const capacity = body.capacity === null || body.capacity === '' ? null : Number(body.capacity)
        if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 9999)) {
          return NextResponse.json({ error: '定員は1以上の数で入力してください（なしなら空欄）' }, { status: 400 })
        }
        fields.capacity = capacity
      }
      if ('is_open' in body) fields.is_open = !!body.is_open

      if (body.action === 'create_event') {
        if (!fields.title || !fields.starts_at) {
          return NextResponse.json({ error: 'タイトルと日時を入力してください' }, { status: 400 })
        }
        const { error } = await supabase.from('shop_events').insert(fields)
        if (error) return errorResponse(error.message)
      } else {
        if (!id) return NextResponse.json({ error: 'イベントが見つかりません' }, { status: 400 })
        const { error } = await supabase.from('shop_events').update(fields).eq('id', id)
        if (error) return errorResponse(error.message)
      }
      return NextResponse.json({ ok: true })
    }

    case 'delete_event': {
      const { error } = await supabase.from('shop_events').delete().eq('id', id)
      if (error) return errorResponse(error.message)
      return NextResponse.json({ ok: true })
    }

    case 'cancel':
    case 'restore': {
      const { error } = await supabase
        .from('event_reservations')
        .update({ cancelled_at: body.action === 'cancel' ? new Date().toISOString() : null })
        .eq('id', id)
      if (error) return errorResponse(error.message)
      return NextResponse.json({ ok: true })
    }

    case 'mark_read': {
      const { error } = await supabase
        .from('event_reservations')
        .update({ read_at: new Date().toISOString() })
        .is('read_at', null)
      if (error) return errorResponse(error.message)
      return NextResponse.json({ ok: true })
    }

    case 'staff_link': {
      const token = createStaffToken()
      if (!token || !LIFF_ID) {
        return NextResponse.json({ error: '登録用リンクを作れませんでした（設定が足りません）' }, { status: 500 })
      }
      return NextResponse.json({
        url: `https://liff.line.me/${LIFF_ID}?staff=${encodeURIComponent(token)}`,
        minutes: STAFF_LINK_MINUTES,
      })
    }

    case 'remove_staff': {
      const lineUserId = typeof body.line_user_id === 'string' ? body.line_user_id : ''
      const { error } = await supabase.from('staff_line_targets').delete().eq('line_user_id', lineUserId)
      if (error) return errorResponse(error.message)
      return NextResponse.json({ ok: true })
    }

    default:
      return NextResponse.json({ error: '操作が正しくありません' }, { status: 400 })
  }
}
