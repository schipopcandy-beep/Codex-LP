import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'

/**
 * 管理用: 未読のイベント予約の数（管理画面のタブに出す）
 * 未読だけを数える小さな索引を使うので、何度呼んでも軽い。表がなければ 0
 */
export async function GET() {
  const supabase = createServiceRoleClient()
  const { count, error } = await supabase
    .from('event_reservations')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null)
    .is('cancelled_at', null)
  return NextResponse.json({ unread: error ? 0 : count ?? 0 }, { headers: { 'Cache-Control': 'no-store' } })
}
