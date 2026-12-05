import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { TAKEOUT_LEAD_CHOICES, getTakeoutLeadMinutes, setTakeoutLeadMinutes } from '@/lib/settings'

/** 管理用: お店の設定（テイクアウトの受け取りまでの待ち時間） */
export async function GET() {
  const supabase = createServiceRoleClient()
  return NextResponse.json(
    { takeout_lead_minutes: await getTakeoutLeadMinutes(supabase), choices: TAKEOUT_LEAD_CHOICES },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

/** 管理用: 待ち時間を変える（{ takeout_lead_minutes: 15 | 30 | 45 }） */
export async function PATCH(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { takeout_lead_minutes?: number }
  const error = await setTakeoutLeadMinutes(createServiceRoleClient(), Number(body.takeout_lead_minutes))
  if (error) return NextResponse.json({ error }, { status: 400 })
  return NextResponse.json({ ok: true })
}
