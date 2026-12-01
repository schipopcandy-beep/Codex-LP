'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useConfirm } from '@/components/admin/useConfirm'
import { usePolling } from '@/lib/usePolling'

interface Reservation {
  id: string
  name: string
  party_size: number
  created_at: string
  read_at: string | null
  cancelled_at: string | null
}

interface ShopEvent {
  id: string
  title: string
  starts_at: string
  capacity: number | null
  is_open: boolean
  event_reservations: Reservation[]
}

interface Staff {
  line_user_id: string
  name: string | null
  created_at: string
}

/** 未読の数を読み直してほしいことを、上のタブに伝える */
const EVENT_READ_SIGNAL = 'orihaya-event-reservations-read'

/** 日本時間の「12/20（土）18:00」 */
function formatDateTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000)
  const week = ['日', '月', '火', '水', '木', '金', '土'][d.getUTCDay()]
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}（${week}）${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** 日本時間の日付（YYYY-MM-DD）と時刻（HH:MM） */
function splitJST(iso: string): { date: string; time: string } {
  const s = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000).toISOString()
  return { date: s.slice(0, 10), time: s.slice(11, 16) }
}

const EMPTY_FORM = { title: '', date: '', time: '18:00', capacity: '' }

export default function EventReservationsPage() {
  const [events, setEvents] = useState<ShopEvent[]>([])
  const [staff, setStaff] = useState<Staff[]>([])
  const [reserveUrl, setReserveUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  /** 編集中のイベント（null なら新しく追加） */
  const [editingId, setEditingId] = useState<string | null>(null)
  const [staffLink, setStaffLink] = useState<{ url: string; minutes: number } | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [confirm, confirmDialog] = useConfirm()
  /** この画面を開いてから見た新着（既読にしたあとも、この画面では「新着」と出す） */
  const newIds = useRef<Set<string>>(new Set())

  const post = useCallback(async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/admin/event-reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(json.error ?? '保存できませんでした')
    return json
  }, [])

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/event-reservations')
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? '読み込めませんでした')
      const list = json.events as ShopEvent[]
      setEvents(list)
      setStaff(json.staff as Staff[])
      setReserveUrl(json.reserveUrl ?? null)
      setError(null)
      // 未読の予約は、この画面で見たので既読にする（お店全体で共有。上のタブの件数が消える）
      const unread = list.flatMap((e) => e.event_reservations).filter((r) => !r.read_at && !r.cancelled_at)
      if (unread.length > 0) {
        unread.forEach((r) => newIds.current.add(r.id))
        await post({ action: 'mark_read' }).catch(() => {})
        window.dispatchEvent(new Event(EVENT_READ_SIGNAL))
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [post])

  useEffect(() => {
    load()
  }, [load])
  // 開いている間に入った予約も出す（1分ごと）
  usePolling(load, 60000)

  const run = async (payload: Record<string, unknown>) => {
    setBusy(true)
    try {
      await post(payload)
      await load()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const saveEvent = async () => {
    if (!form.title.trim() || !form.date || !form.time) {
      setError('タイトル・日付・時刻を入力してください')
      return
    }
    const ok = await run({
      action: editingId ? 'update_event' : 'create_event',
      id: editingId,
      title: form.title,
      starts_at: `${form.date}T${form.time}:00+09:00`,
      capacity: form.capacity === '' ? null : Number(form.capacity),
    })
    if (ok) {
      setForm(EMPTY_FORM)
      setEditingId(null)
    }
  }

  const startEdit = (event: ShopEvent) => {
    const { date, time } = splitJST(event.starts_at)
    setEditingId(event.id)
    setForm({ title: event.title, date, time, capacity: event.capacity ? String(event.capacity) : '' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      setError('コピーできませんでした。長押しで選んでコピーしてください')
    }
  }

  const now = Date.now()
  const upcoming = events.filter((e) => new Date(e.starts_at).getTime() > now)
  const past = events.filter((e) => new Date(e.starts_at).getTime() <= now).reverse()

  const renderEvent = (event: ShopEvent, isPast: boolean) => {
    const reservations = [...event.event_reservations].sort((a, b) => a.created_at.localeCompare(b.created_at))
    const total = reservations.filter((r) => !r.cancelled_at).reduce((sum, r) => sum + r.party_size, 0)
    const groups = reservations.filter((r) => !r.cancelled_at).length
    return (
      <div key={event.id} className={`card p-4 space-y-3 ${isPast ? 'opacity-70' : ''}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-bold text-brown-800 text-lg leading-tight">{event.title}</p>
            <p className="text-sm text-brown-600">{formatDateTime(event.starts_at)}</p>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold text-brown-800 tabular-nums">
              {total}名{event.capacity ? <span className="text-sm font-normal text-brown-500"> / 定員{event.capacity}名</span> : null}
            </p>
            <p className="text-xs text-brown-500">{groups}組</p>
          </div>
        </div>

        {!isPast && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => run({ action: 'update_event', id: event.id, is_open: !event.is_open })}
              className={`px-3 py-1.5 rounded-lg text-sm font-bold border ${
                event.is_open ? 'bg-green-50 border-green-300 text-green-800' : 'bg-cream-200 border-brown-300 text-brown-600'
              }`}
            >
              {event.is_open ? '受付中（押すと停止）' : '受付停止中（押すと再開）'}
            </button>
            <button
              type="button"
              onClick={() => startEdit(event)}
              className="px-3 py-1.5 rounded-lg text-sm font-bold border border-brown-300 text-brown-700"
            >
              編集
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const message =
                  groups > 0
                    ? `「${event.title}」を削除しますか？予約（${groups}組）も消えます`
                    : `「${event.title}」を削除しますか？`
                if (await confirm(message, { confirmLabel: '削除する', danger: true })) run({ action: 'delete_event', id: event.id })
              }}
              className="px-3 py-1.5 rounded-lg text-sm font-bold border border-red-200 text-red-600"
            >
              削除
            </button>
          </div>
        )}

        {reservations.length === 0 ? (
          <p className="text-sm text-brown-400">まだ予約はありません</p>
        ) : (
          <ul className="divide-y divide-cream-300 border-t border-cream-300">
            {reservations.map((r) => (
              <li key={r.id} className="py-2 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className={`font-bold ${r.cancelled_at ? 'line-through text-brown-300' : 'text-brown-800'}`}>
                    {r.name} 様・{r.party_size}名
                    {newIds.current.has(r.id) && !r.cancelled_at && (
                      <span className="ml-2 align-middle text-xs font-bold text-white bg-red-500 rounded-full px-2 py-0.5">新着</span>
                    )}
                  </p>
                  <p className="text-xs text-brown-400">
                    {formatDateTime(r.created_at)} 受付{r.cancelled_at ? '・取り消し済み' : ''}
                  </p>
                </div>
                {!isPast && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      if (r.cancelled_at) {
                        run({ action: 'restore', id: r.id })
                      } else if (await confirm(`${r.name} 様（${r.party_size}名）の予約を取り消しますか？`, { confirmLabel: '取り消す', danger: true })) {
                        run({ action: 'cancel', id: r.id })
                      }
                    }}
                    className="text-xs px-2 py-1 rounded border border-brown-300 text-brown-600 whitespace-nowrap"
                  >
                    {r.cancelled_at ? '取り消しを戻す' : '取り消す'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  }

  return (
    <div className="p-4 space-y-6">
      <h1 className="text-2xl font-bold text-brown-800">イベント予約</h1>

      {error && <p className="text-sm font-bold text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

      {/* イベントの追加・編集 */}
      <section className="card p-4 space-y-3">
        <h2 className="font-bold text-brown-800">{editingId ? 'イベントを編集' : 'イベントを追加'}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-sm text-brown-600">タイトル</span>
            <input
              id="event-title"
              type="text"
              value={form.title}
              maxLength={100}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-lg border border-brown-300 bg-white px-3 py-2"
              placeholder="例：12月の日本酒の会"
            />
          </label>
          <label className="space-y-1">
            <span className="text-sm text-brown-600">日付</span>
            <input
              id="event-date"
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="w-full rounded-lg border border-brown-300 bg-white px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-sm text-brown-600">開始時刻</span>
            <input
              id="event-time"
              type="time"
              value={form.time}
              onChange={(e) => setForm({ ...form, time: e.target.value })}
              className="w-full rounded-lg border border-brown-300 bg-white px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-sm text-brown-600">定員（人数の合計。なしなら空欄）</span>
            <input
              id="event-capacity"
              type="number"
              min={1}
              inputMode="numeric"
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: e.target.value })}
              className="w-full rounded-lg border border-brown-300 bg-white px-3 py-2"
            />
          </label>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={saveEvent} className="btn-primary px-5 py-2 disabled:opacity-50">
            {editingId ? '保存する' : '追加する'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null)
                setForm(EMPTY_FORM)
              }}
              className="px-4 py-2 rounded-lg border border-brown-300 text-brown-600"
            >
              やめる
            </button>
          )}
        </div>
        <p className="text-xs text-brown-500">
          定員に達すると、お客様の画面に「満席」と出て予約できなくなります。開始時刻を過ぎたイベントは、自動で受付を終えます。
        </p>
      </section>

      {/* イベントと予約 */}
      <section className="space-y-3">
        <h2 className="font-bold text-brown-800">受付中・これからのイベント</h2>
        {loading ? (
          <p className="text-brown-500 text-sm">読み込み中...</p>
        ) : upcoming.length === 0 ? (
          <p className="text-brown-400 text-sm">これからのイベントはありません。上の「イベントを追加」から登録してください。</p>
        ) : (
          upcoming.map((e) => renderEvent(e, false))
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-bold text-brown-800">終わったイベント（60日分）</h2>
          {past.map((e) => renderEvent(e, true))}
        </section>
      )}

      {/* LINE公式アカウントの設定 */}
      <section className="card p-4 space-y-2">
        <h2 className="font-bold text-brown-800">LINE公式アカウントの「予約する」ボタンのリンク</h2>
        <p className="text-sm text-brown-600">
          リッチメニュー「イベント」で出す画像と紹介文の下に「予約する」ボタンを作り、このリンクを設定してください。毎月変える必要はありません（受付中のイベントが自動で出ます）。
        </p>
        {reserveUrl && (
          <div className="flex flex-wrap items-center gap-2">
            <code className="text-sm bg-cream-100 border border-cream-300 rounded px-2 py-1 break-all">{reserveUrl}</code>
            <button
              type="button"
              onClick={() => copy(reserveUrl, 'reserve')}
              className="text-sm px-3 py-1 rounded border border-brown-300 text-brown-700"
            >
              {copied === 'reserve' ? 'コピーしました' : 'コピー'}
            </button>
          </div>
        )}
      </section>

      {/* お知らせ先 */}
      <section className="card p-4 space-y-3">
        <h2 className="font-bold text-brown-800">LINEで知らせる相手（お店が休みの日・営業時間外の予約）</h2>
        {staff.length === 0 ? (
          <p className="text-sm text-brown-400">まだ登録されていません</p>
        ) : (
          <ul className="divide-y divide-cream-300">
            {staff.map((s) => (
              <li key={s.line_user_id} className="py-2 flex items-center justify-between gap-2">
                <span className="text-brown-800">{s.name ?? '（名前なし）'}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (await confirm(`${s.name ?? 'この人'}をお知らせ先から外しますか？`, { confirmLabel: '外す', danger: true })) {
                      run({ action: 'remove_staff', line_user_id: s.line_user_id })
                    }
                  }}
                  className="text-xs px-2 py-1 rounded border border-red-200 text-red-600"
                >
                  外す
                </button>
              </li>
            ))}
          </ul>
        )}
        {staff.length < 2 ? (
          <div className="space-y-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  setStaffLink(await post({ action: 'staff_link' }))
                } catch (e) {
                  setError((e as Error).message)
                } finally {
                  setBusy(false)
                }
              }}
              className="px-4 py-2 rounded-lg border border-brown-400 text-brown-700 font-bold text-sm"
            >
              登録用のリンクを作る
            </button>
            {staffLink && (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="text-sm bg-cream-100 border border-cream-300 rounded px-2 py-1 break-all">{staffLink.url}</code>
                  <button
                    type="button"
                    onClick={() => copy(staffLink.url, 'staff')}
                    className="text-sm px-3 py-1 rounded border border-brown-300 text-brown-700"
                  >
                    {copied === 'staff' ? 'コピーしました' : 'コピー'}
                  </button>
                </div>
                <p className="text-xs text-brown-500">
                  このリンクを、お知らせを受け取る人のスマホのLINEで開いて「登録する」を押してもらってください（お店のLINEの友だち追加が必要です）。リンクは{staffLink.minutes}分で使えなくなります。
                </p>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-brown-500">お知らせ先は2人までです。入れ替えるときは、先に「外す」を押してください。</p>
        )}
      </section>

      {confirmDialog}
    </div>
  )
}
