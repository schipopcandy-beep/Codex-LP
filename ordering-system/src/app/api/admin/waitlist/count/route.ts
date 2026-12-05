import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { todayJST } from '@/lib/business-hours'

/**
 * 管理用: 今日、案内を待っている順番待ちの組数（管理画面のタブに出す）
 * 日付の索引を使うので軽い。表がなければ 0
 */
export async function GET() {
  const supabase = createServiceRoleClient()
  const { count, error } = await supabase
    .from('waitlist_entries')
    .select('id', { count: 'exact', head: true })
    .eq('date', todayJST())
    .eq('status', 'waiting')
  return NextResponse.json({ waiting: error ? 0 : count ?? 0 }, { headers: { 'Cache-Control': 'no-store' } })
}
