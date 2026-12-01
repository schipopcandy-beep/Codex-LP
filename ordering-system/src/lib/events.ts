import { createHmac } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getEffectiveDays, todayJST } from '@/lib/business-hours'
import { safeEqual } from '@/lib/admin-auth'
import { sendLineMessage } from '@/lib/line-message'

/**
 * イベントの予約（LINEから名前と人数で予約する）
 *
 * - お客様: リッチメニューの「イベント」の「予約する」ボタン → テイクアウトのLIFFを ?event=1 で開く
 * - お店: 管理画面「イベント予約」でイベントを登録し、予約を見る（未読はタブに件数を出す）
 * - 休業日・営業時間外に入った予約だけ、登録したお店の人（最大 STAFF_TARGET_LIMIT 人）にLINEで知らせる
 */

export interface ShopEvent {
  id: string
  title: string
  starts_at: string
  capacity: number | null
  is_open: boolean
  created_at: string
}

export interface EventReservation {
  id: string
  event_id: string
  line_user_id: string
  name: string
  party_size: number
  created_at: string
  read_at: string | null
  cancelled_at: string | null
}

/** LINEで知らせるお店の人の上限 */
export const STAFF_TARGET_LIMIT = 2
/** 1回の予約で選べる人数の上限（定員がなければこれまで） */
export const MAX_PARTY_SIZE = 20
/** お店の人の登録用リンクの有効期限（分） */
export const STAFF_LINK_MINUTES = 30

/** 予約が入る前の表がない（SQL未実行）ときのエラーか */
export function isMissingTable(message: string): boolean {
  return /shop_events|event_reservations|staff_line_targets/.test(message)
}

/** 「12月20日（土）18:00」の形（日本時間） */
export function formatEventDate(startsAt: string): string {
  const d = new Date(new Date(startsAt).getTime() + 9 * 60 * 60 * 1000)
  const week = ['日', '月', '火', '水', '木', '金', '土'][d.getUTCDay()]
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${week}）${hh}:${mm}`
}

/** 取り消していない予約の人数の合計 */
export function reservedCount(reservations: Pick<EventReservation, 'party_size' | 'cancelled_at'>[]): number {
  return reservations.filter((r) => !r.cancelled_at).reduce((sum, r) => sum + r.party_size, 0)
}

/** 今、お店が営業中か（管理画面「営業日」の設定で、今日が営業日かつ営業時間内） */
export async function isShopOpenNow(supabase: SupabaseClient): Promise<boolean> {
  const [day] = await getEffectiveDays(supabase, [todayJST()])
  if (!day || !day.is_open) return false
  const now = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(11, 16)
  return day.open_time.slice(0, 5) <= now && now < day.close_time.slice(0, 5)
}

// ─── お店の人の登録用リンク ───────────────────────────────────────

/** 登録用リンクの署名に使う鍵（管理画面のパスワード。なければ定期実行の合言葉） */
function signingKey(): string | null {
  return process.env.ADMIN_PASSWORD || process.env.CRON_SECRET || null
}

function sign(expires: string, key: string): string {
  return createHmac('sha256', key).update(`orihaya-staff:${expires}`).digest('hex')
}

/** お店の人の登録用の合言葉（"期限のUNIX秒.署名"）。鍵がなければ null */
export function createStaffToken(): string | null {
  const key = signingKey()
  if (!key) return null
  const expires = String(Math.floor(Date.now() / 1000) + STAFF_LINK_MINUTES * 60)
  return `${expires}.${sign(expires, key)}`
}

/** 登録用の合言葉が正しく、期限内か */
export function verifyStaffToken(token: string): boolean {
  const key = signingKey()
  const [expires, signature] = token.split('.')
  if (!key || !expires || !signature || !/^\d+$/.test(expires)) return false
  if (Number(expires) < Date.now() / 1000) return false
  return safeEqual(signature, sign(expires, key))
}

// ─── LINEのお知らせ ─────────────────────────────────────────────

/** 予約したお客様への確認 */
export async function sendReservationConfirmation(event: ShopEvent, reservation: Pick<EventReservation, 'line_user_id' | 'name' | 'party_size'>) {
  const text = [
    'イベントのご予約を受け付けました。',
    '',
    `■ ${event.title}`,
    `日時：${formatEventDate(event.starts_at)}`,
    `お名前：${reservation.name} 様`,
    `人数：${reservation.party_size}名`,
    '',
    '変更・取り消しは、このトークでお知らせください。',
    'ご来店をお待ちしております。',
  ].join('\n')
  return sendLineMessage(reservation.line_user_id, text)
}

/** 休業日・営業時間外に入った予約を、登録したお店の人に知らせる */
export async function notifyStaff(
  supabase: SupabaseClient,
  event: ShopEvent,
  reservation: Pick<EventReservation, 'name' | 'party_size'>,
  totalReserved: number,
) {
  const { data } = await supabase.from('staff_line_targets').select('line_user_id').limit(STAFF_TARGET_LIMIT)
  const targets = (data ?? []) as { line_user_id: string }[]
  if (targets.length === 0) return
  const text = [
    '【イベント予約】',
    `${event.title}（${formatEventDate(event.starts_at)}）`,
    `${reservation.name} 様・${reservation.party_size}名`,
    `予約の合計：${totalReserved}名${event.capacity ? ` / 定員${event.capacity}名` : ''}`,
    '',
    '管理画面の「イベント予約」で確認できます。',
  ].join('\n')
  await Promise.all(targets.map((t) => sendLineMessage(t.line_user_id, text)))
}
