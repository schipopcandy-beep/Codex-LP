'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { usePolling } from '@/lib/usePolling'

/**
 * 管理画面の上のタブ「順番待ち」。案内を待っている組があれば、赤い丸で組数を出す
 * 30秒ごとに組数だけを読む。画面が裏にある間は読まない
 */
export default function WaitlistNavLink() {
  const [waiting, setWaiting] = useState(0)
  const pathname = usePathname()

  const load = useCallback(() => {
    fetch('/api/admin/waitlist/count')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { waiting: number } | null) => data && setWaiting(data.waiting))
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
  }, [load, pathname])
  usePolling(load, 30000)

  return (
    <Link href="/admin/waitlist" className="text-cream-200 hover:text-white text-sm font-medium transition-colors">
      順番待ち
      {waiting > 0 && (
        <span
          className="ml-1 inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-red-500 text-white text-xs font-bold align-middle"
          aria-label={`待っている組 ${waiting}組`}
        >
          {waiting > 99 ? '99+' : waiting}
        </span>
      )}
    </Link>
  )
}
