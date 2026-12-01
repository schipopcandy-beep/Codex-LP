'use client'

import { Suspense, useCallback, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import TakeoutAccessGuard from '@/components/customer/TakeoutAccessGuard'
import TakeoutUI from '@/components/customer/TakeoutUI'
import EventReservationUI from '@/components/customer/EventReservationUI'
import StaffRegisterUI from '@/components/customer/StaffRegisterUI'
import { seatToTableId } from '@/lib/types'

/**
 * URLの値を読む。LINEアプリ経由（LIFFのURL）で開くと、最初は ?liff.state=%3Fevent%3D1 の形で届き、
 * LINEの初期化のあとで ?event=1 に置き換わる。どちらからも読む
 */
function readParam(searchParams: URLSearchParams, key: string): string {
  const direct = searchParams.get(key)
  if (direct) return direct
  const liffState = searchParams.get('liff.state')
  if (!liffState) return ''
  const query = liffState.includes('?') ? liffState.slice(liffState.indexOf('?') + 1) : liffState
  return new URLSearchParams(query).get(key) ?? ''
}

function TakeoutPageContent() {
  const searchParams = useSearchParams()
  const params = new URLSearchParams(searchParams.toString())
  const seat = searchParams.get('seat') ?? ''
  // イベントの予約（リッチメニュー「イベント」の「予約する」から ?event=1 で開く）
  const isEvent = readParam(params, 'event') === '1'
  // お店の人のお知らせ先の登録（管理画面で作ったリンクから ?staff=... で開く）
  const staffToken = readParam(params, 'staff')
  // 席から来た場合は、その卓の伝票にお持ち帰り分として加える
  const seatTableId = seat ? seatToTableId(seat) : null

  const [lineUserId, setLineUserId] = useState<string | null>(null)
  const [lineDisplayName, setLineDisplayName] = useState<string | null>(null)

  const handleUserIdReady = useCallback((userId: string, displayName?: string) => {
    setLineUserId(userId)
    setLineDisplayName(displayName ?? null)
  }, [])

  if (isEvent || staffToken) {
    return (
      // イベントの予約・お知らせ先の登録も、お店のLINEの友だちだけ（LINEでお知らせを届けるため）
      <TakeoutAccessGuard onUserIdReady={handleUserIdReady} requireFriend forEvent>
        {staffToken ? (
          <StaffRegisterUI token={staffToken} lineUserId={lineUserId} lineDisplayName={lineDisplayName} />
        ) : (
          <EventReservationUI lineUserId={lineUserId} lineDisplayName={lineDisplayName} />
        )}
      </TakeoutAccessGuard>
    )
  }

  return (
    // テイクアウト予約はお店のLINEの友だちだけ（席からのお持ち帰りは対象外）
    <TakeoutAccessGuard onUserIdReady={handleUserIdReady} requireFriend={!seatTableId}>
      <TakeoutUI
        lineUserId={lineUserId}
        lineDisplayName={lineDisplayName}
        seat={seat || undefined}
        seatTableId={seatTableId}
      />
    </TakeoutAccessGuard>
  )
}

export default function TakeoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex flex-col items-center justify-center gap-3 bg-cream-50">
          <div className="w-10 h-10 border-4 border-brown-300 border-t-brown-600 rounded-full animate-spin" />
          <p className="text-brown-500 text-base">読み込み中...</p>
        </div>
      }
    >
      <TakeoutPageContent />
    </Suspense>
  )
}
