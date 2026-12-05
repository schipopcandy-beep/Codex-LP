import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { syncAutoSoldOut } from '@/lib/stock'
import { setTakeoutLeadMinutes } from '@/lib/settings'
import { TAKEOUT_LEAD_MINUTES } from '@/lib/types'

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceRoleClient()

  const { data, error } = await supabase
    .from('products')
    .update({ is_sold_out: false, sold_out_at: null })
    .eq('is_sold_out', true)
    .select('id, name')

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // おにぎりのオプション（とろろ昆布・漬け卵黄）の売り切れも戻す
  // （表が未作成の場合はエラーになるが、商品のリセットには影響させない）
  await supabase.from('product_options').update({ is_sold_out: false }).eq('is_sold_out', true)

  // 今日の分の仕込み数が入っていて、テイクアウトの予約で残りが0の商品は売り切れに戻す
  await syncAutoSoldOut(supabase).catch((err) => console.error('自動売り切れの更新に失敗:', err))

  // テイクアウトの受け取りまでの待ち時間を、いつもの値（15分）に戻す（混雑で延ばしたままにしないため）
  await setTakeoutLeadMinutes(supabase, TAKEOUT_LEAD_MINUTES).then((err) => err && console.error('待ち時間を戻せませんでした:', err))

  const count = data?.length ?? 0
  console.log(`[cron] reset-sold-out: ${count}件をリセット`)
  return NextResponse.json({ reset: count, products: data })
}
