'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { usePolling } from '@/lib/usePolling'

/** イベント予約の画面で既読にしたことを知らせる合図（画面側と同じ名前） */
const EVENT_READ_SIGNAL = 'orihaya-event-reservations-read'

/**
 * 管理画面の上のタブ「イベント予約」。未読の予約があれば、赤い丸で件数を出す
 * 1分ごとに未読の数だけを読む（未読だけの小さな索引を使うので軽い）。画面が裏にある間は読まない
 */
export default function EventReservationsNavLink() {
  const [unread, setUnread] = useState(0)
  const pathname = usePathname()

  const load = useCallback(() => {
    fetch('/api/admin/event-reservations/unread')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { unread: number } | null) => data && setUnread(data.unread))
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
  }, [load, pathname])
  usePolling(load, 60000)
  useEffect(() => {
    window.addEventListener(EVENT_READ_SIGNAL, load)
    return () => window.removeEventListener(EVENT_READ_SIGNAL, load)
  }, [load])

  return (
    <Link
      href="/admin/event-reservations"
      className="relative text-cream-200 hover:text-white text-sm font-medium transition-colors"
    >
      イベント予約
      {unread > 0 && (
        <span
          className="ml-1 inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-red-500 text-white text-xs font-bold align-middle"
          aria-label={`未読${unread}件`}
        >
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}
