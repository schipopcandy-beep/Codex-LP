'use client'

import { useState } from 'react'

interface Props {
  token: string
  lineUserId: string | null
  lineDisplayName: string | null
}

/**
 * お店の人を、イベント予約のLINEのお知らせ先に登録する画面
 * 管理画面「イベント予約」で作った登録用リンク（テイクアウトのLIFFを ?staff=... で開く）から来る
 */
export default function StaffRegisterUI({ token, lineUserId, lineDisplayName }: Props) {
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  const register = async () => {
    setState('sending')
    setError(null)
    try {
      const res = await fetch('/api/staff/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, line_user_id: lineUserId, name: lineDisplayName }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? '登録できませんでした')
      setState('done')
    } catch (e) {
      setError((e as Error).message)
      setState('idle')
    }
  }

  return (
    <div className="min-h-dvh bg-cream-50 flex items-center justify-center p-6">
      <div className="card w-full max-w-sm p-6 space-y-4 text-center">
        <h1 className="text-lg font-bold text-brown-800">イベント予約のお知らせ先に登録</h1>
        {state === 'done' ? (
          <p className="text-sm text-brown-600 leading-relaxed">
            登録しました。お店が休みの日・営業時間外に予約が入ったら、LINEのトークでお知らせします。
          </p>
        ) : (
          <>
            <p className="text-sm text-brown-600 leading-relaxed">
              {lineDisplayName ? `${lineDisplayName} さんの` : 'このLINEの'}
              トークに、お店が休みの日・営業時間外に入ったイベント予約をお知らせします。
            </p>
            {error && <p className="text-sm font-bold text-red-600">{error}</p>}
            <button
              type="button"
              onClick={register}
              disabled={!lineUserId || state === 'sending'}
              className="btn-primary w-full py-3 disabled:opacity-50"
            >
              {state === 'sending' ? '登録中...' : '登録する'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
