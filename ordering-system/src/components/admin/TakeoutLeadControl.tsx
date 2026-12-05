'use client'

import { useEffect, useState } from 'react'

/**
 * テイクアウトの受け取りまでの待ち時間を選ぶボタン（注文一覧の上に出す）
 * 混んでいるときは30分・45分に延ばす。今日のテイクアウト予約で選べる受け取り時間がその分あとになる
 * 毎日0時に15分へ戻る
 */
export default function TakeoutLeadControl() {
  const [minutes, setMinutes] = useState<number | null>(null)
  const [choices, setChoices] = useState<number[]>([15, 30, 45])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/admin/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { takeout_lead_minutes: number; choices: number[] } | null) => {
        if (!data) return
        setMinutes(data.takeout_lead_minutes)
        setChoices(data.choices)
      })
      .catch(() => {})
  }, [])

  const change = async (value: number) => {
    if (value === minutes || saving) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ takeout_lead_minutes: value }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? '変えられませんでした')
      setMinutes(value)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mb-4 card px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="text-sm font-bold text-brown-700">テイクアウトの受け取り</span>
      <div className="flex gap-1 bg-cream-200 rounded-xl p-1" role="group" aria-label="受け取りまでの待ち時間">
        {choices.map((c) => (
          <button
            key={c}
            type="button"
            disabled={saving}
            onClick={() => change(c)}
            aria-pressed={minutes === c}
            className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-colors ${
              minutes === c
                ? c === choices[0]
                  ? 'bg-white text-brown-800 shadow-sm'
                  : 'bg-amber-500 text-white shadow-sm'
                : 'text-brown-500'
            }`}
          >
            {c}分後
          </button>
        ))}
      </div>
      <span className="text-xs text-brown-500">
        {minutes && minutes > choices[0] ? '混雑中：今日の予約は、この時間より後の受け取りだけになります（0時に15分に戻ります）' : '今日の予約は、注文から15分後以降の受け取り'}
      </span>
      {error && <span className="text-xs font-bold text-red-600 w-full">{error}</span>}
    </div>
  )
}
