import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { STAFF_TARGET_LIMIT, isMissingTable, verifyStaffToken } from '@/lib/events'
import { sendLineMessage } from '@/lib/line-message'

/**
 * お店の人を、イベント予約のLINEのお知らせ先に登録する
 * 管理画面で作った登録用リンク（期限つきの合言葉入り）をLINEで開いたときに呼ばれる
 */
export async function POST(req: NextRequest) {
  let body: { token?: string; line_user_id?: string; name?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '送信内容が正しくありません' }, { status: 400 })
  }
  const token = typeof body.token === 'string' ? body.token : ''
  const lineUserId = typeof body.line_user_id === 'string' ? body.line_user_id : ''
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 50) : null
  if (!verifyStaffToken(token)) {
    return NextResponse.json({ error: 'リンクの期限が切れています。管理画面で新しいリンクを作ってください' }, { status: 403 })
  }
  if (!lineUserId) return NextResponse.json({ error: 'LINEの情報が取れませんでした。LINEから開き直してください' }, { status: 400 })

  const supabase = createServiceRoleClient()
  const { data, error } = await supabase.from('staff_line_targets').select('line_user_id')
  if (error) {
    return NextResponse.json(
      { error: isMissingTable(error.message) ? 'お知らせ先の表がまだありません。案内したSQLを実行してください' : error.message },
      { status: 500 },
    )
  }
  const targets = (data ?? []) as { line_user_id: string }[]
  if (!targets.some((t) => t.line_user_id === lineUserId) && targets.length >= STAFF_TARGET_LIMIT) {
    return NextResponse.json(
      { error: `お知らせ先は${STAFF_TARGET_LIMIT}人までです。管理画面で登録を外してから、もう一度開いてください` },
      { status: 409 },
    )
  }

  const { error: upsertError } = await supabase
    .from('staff_line_targets')
    .upsert({ line_user_id: lineUserId, name }, { onConflict: 'line_user_id' })
  if (upsertError) return NextResponse.json({ error: upsertError.message }, { status: 500 })

  await sendLineMessage(
    lineUserId,
    'イベント予約のお知らせ先に登録しました。\nお店が休みの日・営業時間外に予約が入ったら、このトークでお知らせします。',
  ).catch(() => false)
  return NextResponse.json({ ok: true })
}
