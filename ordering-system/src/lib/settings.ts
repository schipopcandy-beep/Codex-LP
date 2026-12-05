import type { SupabaseClient } from '@supabase/supabase-js'
import { TAKEOUT_LEAD_MINUTES } from '@/lib/types'

/**
 * お店の設定（shop_settings）
 * 表がまだない（SQL未実行）・値がないときは、決めておいた初めの値を使う
 */

/** テイクアウトの受け取りまでの待ち時間として選べる分数 */
export const TAKEOUT_LEAD_CHOICES = [15, 30, 45] as const

const LEAD_KEY = 'takeout_lead_minutes'

/** 今日のテイクアウトは、注文から何分後から受け取れるか */
export async function getTakeoutLeadMinutes(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase.from('shop_settings').select('value').eq('key', LEAD_KEY).maybeSingle()
  if (error || !data) return TAKEOUT_LEAD_MINUTES
  const minutes = Number((data as { value: string }).value)
  return (TAKEOUT_LEAD_CHOICES as readonly number[]).includes(minutes) ? minutes : TAKEOUT_LEAD_MINUTES
}

/** 待ち時間を変える。選べない分数ならエラーの文を返す */
export async function setTakeoutLeadMinutes(supabase: SupabaseClient, minutes: number): Promise<string | null> {
  if (!(TAKEOUT_LEAD_CHOICES as readonly number[]).includes(minutes)) return '待ち時間が正しくありません'
  const { error } = await supabase
    .from('shop_settings')
    .upsert({ key: LEAD_KEY, value: String(minutes), updated_at: new Date().toISOString() }, { onConflict: 'key' })
  if (error) return /shop_settings/.test(error.message) ? '設定の表がまだありません。案内したSQLを実行してください' : error.message
  return null
}
