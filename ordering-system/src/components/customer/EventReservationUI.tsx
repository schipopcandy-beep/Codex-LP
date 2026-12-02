'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { storageUrl } from '@/lib/types'

interface OpenEvent {
  id: string
  title: string
  starts_at: string
  capacity: number | null
  /** 残りの人数（定員がなければ null） */
  remaining: number | null
}

interface Props {
  lineUserId: string | null
  lineDisplayName: string | null
}

/** 1回の予約で選べる人数の上限（サーバーの MAX_PARTY_SIZE と同じ） */
const MAX_PARTY_SIZE = 20

/** 「12月20日（土）18:00」の形（日本時間） */
function formatEventDate(startsAt: string): string {
  const d = new Date(new Date(startsAt).getTime() + 9 * 60 * 60 * 1000)
  const week = ['日', '月', '火', '水', '木', '金', '土'][d.getUTCDay()]
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${week}）${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/**
 * イベントの予約（LINEのリッチメニュー「イベント」の「予約する」から、テイクアウトのLIFFを ?event=1 で開く）
 * 受付中のイベントを選び、お名前と人数を入れて予約する
 */
export default function EventReservationUI({ lineUserId, lineDisplayName }: Props) {
  const [events, setEvents] = useState<OpenEvent[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [eventId, setEventId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [partySize, setPartySize] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<OpenEvent | null>(null)
  /** 「内容にお間違いありませんか？」にチェックしたか（内容を変えたら外す） */
  const [confirmed, setConfirmed] = useState(false)

  const load = () => {
    setLoadError(false)
    fetch('/api/events')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: OpenEvent[]) => {
        setEvents(data)
        // 予約できるイベントが1つだけなら、最初から選んでおく
        const available = data.filter((e) => e.remaining !== 0)
        setEventId((prev) => prev ?? (available.length === 1 ? available[0].id : null))
      })
      .catch(() => setLoadError(true))
  }
  useEffect(load, [])

  // お名前は、LINEの名前を最初に入れておく
  useEffect(() => {
    if (lineDisplayName) setName((prev) => prev || lineDisplayName)
  }, [lineDisplayName])

  const selected = events?.find((e) => e.id === eventId) ?? null
  const maxParty = Math.min(MAX_PARTY_SIZE, selected?.remaining ?? MAX_PARTY_SIZE)
  useEffect(() => {
    if (partySize > maxParty && maxParty > 0) setPartySize(maxParty)
  }, [maxParty, partySize])

  // イベント・お名前・人数を変えたら、確認のチェックを外す
  useEffect(() => {
    setConfirmed(false)
  }, [eventId, name, partySize])

  const submit = async () => {
    if (!selected || !name.trim() || !confirmed || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/events/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_id: selected.id, line_user_id: lineUserId, name: name.trim(), party_size: partySize }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? '予約できませんでした')
      setDone(selected)
    } catch (e) {
      setError((e as Error).message || '予約できませんでした。通信状況を確認して、もう一度お試しください')
      load()
    } finally {
      setSubmitting(false)
    }
  }

  const header = (
    <header className="border-b border-cream-300 px-4 py-3 flex items-center justify-center bg-cream-50">
      <Image src={storageUrl('logo.png')} alt="織はや" width={120} height={48} className="object-contain h-10 w-auto" />
    </header>
  )

  if (done) {
    return (
      <div className="min-h-dvh bg-cream-50">
        {header}
        <main className="max-w-md mx-auto px-5 py-10 text-center space-y-4">
          <h1 className="text-xl font-bold text-brown-800">ご予約を受け付けました</h1>
          <div className="card p-4 text-left space-y-1">
            <p className="font-bold text-brown-800">{done.title}</p>
            <p className="text-sm text-brown-600">{formatEventDate(done.starts_at)}</p>
            <p className="text-sm text-brown-600">{name.trim()} 様・{partySize}名</p>
          </div>
          <p className="text-sm text-brown-500 leading-relaxed">
            LINEに確認のメッセージをお送りしました。
            <br />
            変更・取り消しは、LINEのトークでお知らせください。
          </p>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-cream-50">
      {header}
      <main className="max-w-md mx-auto px-4 py-5 space-y-5">
        <h1 className="text-xl font-bold text-brown-800">イベントのご予約</h1>

        {loadError && (
          <div className="card p-4 space-y-3 text-center">
            <p className="text-sm text-brown-600">読み込めませんでした。通信状況を確認してください。</p>
            <button type="button" onClick={load} className="btn-primary px-5 py-2 text-sm">
              もう一度読み込む
            </button>
          </div>
        )}

        {!events && !loadError && <p className="text-brown-500 text-sm">読み込み中...</p>}

        {events && events.length === 0 && (
          <div className="card p-5 text-center">
            <p className="text-brown-700 font-bold">ただいま受付中のイベントはありません</p>
            <p className="text-sm text-brown-500 mt-1">次回のご案内をお待ちください。</p>
          </div>
        )}

        {events && events.length > 0 && (
          <>
            <section className="space-y-2">
              <h2 className="text-sm font-bold text-brown-600">イベントを選んでください</h2>
              {events.map((e) => {
                const full = e.remaining === 0
                const active = e.id === eventId
                return (
                  <label
                    key={e.id}
                    className={`card p-4 flex items-center gap-3 ${full ? 'opacity-50' : 'cursor-pointer'} ${
                      active ? 'ring-2 ring-brown-600' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="event"
                      checked={active}
                      disabled={full}
                      onChange={() => setEventId(e.id)}
                      className="w-5 h-5 accent-brown-600"
                    />
                    <span className="flex-1 min-w-0">
                      <span className="block font-bold text-brown-800">{e.title}</span>
                      <span className="block text-sm text-brown-600">{formatEventDate(e.starts_at)}</span>
                    </span>
                    {full ? (
                      <span className="text-sm font-bold text-red-500 whitespace-nowrap">満席</span>
                    ) : (
                      e.remaining !== null && <span className="text-sm text-brown-500 whitespace-nowrap">残り{e.remaining}名</span>
                    )}
                  </label>
                )
              })}
            </section>

            <section className="space-y-2">
              <label htmlFor="event-name" className="text-sm font-bold text-brown-600">
                お名前
              </label>
              <input
                id="event-name"
                type="text"
                value={name}
                maxLength={50}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-brown-300 bg-white px-4 py-3 text-base text-brown-800"
                placeholder="お名前"
              />
            </section>

            <section className="space-y-2">
              <p className="text-sm font-bold text-brown-600">人数</p>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setPartySize((n) => Math.max(1, n - 1))}
                  disabled={partySize <= 1}
                  className="w-11 h-11 rounded-full bg-cream-200 border border-brown-300 text-brown-700 text-2xl font-bold flex items-center justify-center disabled:opacity-40"
                  aria-label="減らす"
                >
                  −
                </button>
                <span className="w-16 text-center text-2xl font-bold text-brown-800 tabular-nums">{partySize}名</span>
                <button
                  type="button"
                  onClick={() => setPartySize((n) => Math.min(maxParty, n + 1))}
                  disabled={partySize >= maxParty}
                  className="w-11 h-11 rounded-full bg-brown-600 text-white text-2xl font-bold flex items-center justify-center disabled:opacity-40"
                  aria-label="増やす"
                >
                  ＋
                </button>
              </div>
            </section>

            {error && <p className="text-sm font-bold text-red-600">{error}</p>}

            <label className="card p-4 flex items-start gap-3 cursor-pointer select-none">
              <input
                id="event-confirm"
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 w-5 h-5 accent-brown-600 shrink-0"
              />
              <span className="text-brown-800">
                <span className="block font-bold">内容にお間違いありませんか？</span>
                <span className="block text-xs text-brown-500 mt-0.5">
                  {selected ? `${selected.title}・${name.trim() || 'お名前未入力'} 様・${partySize}名` : 'イベントを選んでください'}
                  （確認したらチェックしてください）
                </span>
              </span>
            </label>

            <button
              type="button"
              onClick={submit}
              disabled={!selected || !name.trim() || !confirmed || submitting || maxParty < 1}
              className="btn-primary w-full text-lg py-3 disabled:opacity-50"
            >
              {submitting ? '送信中...' : selected ? '予約する' : 'イベントを選んでください'}
            </button>
          </>
        )}
      </main>
    </div>
  )
}
