'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import Link from 'next/link'
import { usePolling } from '@/lib/usePolling'
import type { Order } from '@/lib/types'
import { TAKEOUT_TABLE_ID } from '@/lib/types'
import OrderCard from '@/components/admin/OrderCard'
import LineContactButton from '@/components/admin/LineContactButton'
import RiceTimer from '@/components/admin/RiceTimer'
import TakeoutLeadControl from '@/components/admin/TakeoutLeadControl'
import OrderBoard from '@/components/admin/OrderBoard'

type Tab = 'all' | 'eatin' | 'takeout'

/**
 * Web Audio API でチャイム音を鳴らす（新しい注文・追加注文のお知らせ）
 * 厨房でも聞こえるよう、はっきりした音色で大きめに、2回くり返す
 */
function playChime(ctx: AudioContext) {
  const now = ctx.currentTime
  // 音割れしないよう、まとめて音量をそろえてから出す
  const compressor = ctx.createDynamicsCompressor()
  const master = ctx.createGain()
  master.gain.value = 1
  compressor.connect(master)
  master.connect(ctx.destination)

  // ピンポン（A5 880Hz → C#6 1109Hz）を2回
  const notes = [880, 1109]
  for (let round = 0; round < 2; round++) {
    notes.forEach((freq, i) => {
      const t = now + round * 0.7 + i * 0.2
      // 基本の音（三角波）と1オクターブ上を重ねて、通る音にする
      for (const [type, f, peak] of [
        ['triangle', freq, 0.9],
        ['sine', freq * 2, 0.3],
      ] as const) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.connect(gain)
        gain.connect(compressor)
        osc.type = type
        osc.frequency.value = f
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(peak, t + 0.01)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55)
        osc.start(t)
        osc.stop(t + 0.6)
      }
    })
  }
}

export default function AdminDashboard() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('all')
  // 通知音は最初からON（ブラウザの決まりで、画面を一度タッチするまでは鳴らせない）
  const [soundEnabled, setSoundEnabled] = useState(true)
  /** 残りわずか・売り切れのお知らせ */
  const [stockAlerts, setStockAlerts] = useState<{
    low: { name: string; remaining: number }[]
    soldOut: string[]
  }>({ low: [], soldOut: [] })

  /** AudioContext は最初のユーザー操作後に生成（autoplay policy対策） */
  const audioCtxRef = useRef<AudioContext | null>(null)
  /** soundEnabled の最新値をコールバック内で参照するための ref */
  const soundEnabledRef = useRef(true)
  /** 音を鳴らす準備ができたか（画面を一度触ったか） */
  const [audioReady, setAudioReady] = useState(false)
  /** 初回ロード済みフラグ（初回取得時は音を鳴らさない） */
  const isInitialLoad = useRef(true)
  /** 注文IDごとの明細の数（増えたら追加注文が入ったと分かる） */
  const knownItemCounts = useRef<Map<string, number>>(new Map())

  const fetchOrders = useCallback(async () => {
    // 注文が入るたびに残り数も変わるので、一緒に取り直す（失敗しても注文一覧は出す）
    fetch('/api/admin/stock/alerts')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data && setStockAlerts(data))
      .catch(() => {})

    const res = await fetch('/api/admin/orders')
    if (!res.ok) { setLoading(false); return }

    const data: Order[] = await res.json()
    setOrders(data)
    setLoading(false)

    const itemCount = (o: Order) => o.order_items?.length ?? 0

    if (isInitialLoad.current) {
      // 初回: 今ある注文を記録するだけ（音は鳴らさない）
      data.forEach((o) => knownItemCounts.current.set(o.id, itemCount(o)))
      isInitialLoad.current = false
      return
    }

    // 新しい注文が入ったか、既存の伝票に追加注文が入った（明細が増えた）か
    const hasNewOrder = data.some((o) => {
      const known = knownItemCounts.current.get(o.id)
      return known === undefined ? o.status === 'new' || o.status === 'added' : itemCount(o) > known
    })
    data.forEach((o) => knownItemCounts.current.set(o.id, itemCount(o)))

    if (hasNewOrder && soundEnabledRef.current && audioCtxRef.current) {
      const ctx = audioCtxRef.current
      // 画面が裏に回るなどして音が止められていたら、鳴らす前に戻す
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {})
      playChime(ctx)
    }
  }, [])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  // 20秒ごとに取り直して、新しい注文を知らせる
  // 別のタブ・アプリを開いている間も音で知らせるため、画面が裏にあっても取り直す
  // （以前は Supabase Realtime で即時反映していたが、変更を見張る処理がデータベースの
  //   読み書きの予算（Disk IO）をいちばん多く使っていたため、取り直しだけにした）
  usePolling(fetchOrders, 20000, true, false)

  /**
   * 音を鳴らす準備（AudioContext の作成・再開）
   * ブラウザは、画面を触る前に音を鳴らすことを許さないため、最初のタッチ・クリックで準備する
   */
  const unlockAudio = useCallback(() => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext()
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume()
    }
    setAudioReady(true)
  }, [])

  useEffect(() => {
    const events = ['pointerdown', 'keydown', 'touchstart'] as const
    const handler = () => {
      unlockAudio()
      events.forEach((e) => window.removeEventListener(e, handler))
    }
    events.forEach((e) => window.addEventListener(e, handler))
    return () => events.forEach((e) => window.removeEventListener(e, handler))
  }, [unlockAudio])

  const toggleSound = () => {
    const next = !soundEnabled
    setSoundEnabled(next)
    soundEnabledRef.current = next
    if (!soundEnabled) {
      unlockAudio()
      if (audioCtxRef.current) playChime(audioCtxRef.current)
    }
  }

  const filteredOrders = (() => {
    const base = orders.filter((o) => {
      if (tab === 'takeout') return o.table_id === TAKEOUT_TABLE_ID
      if (tab === 'eatin') return o.table_id !== TAKEOUT_TABLE_ID
      return true
    })
    if (tab === 'takeout' || tab === 'all') {
      // イートインを先に、その下にテイクアウトを並べる。
      // それぞれの中は時間の近い順（テイクアウトは受取時間、イートインは注文時間）
      const sortKey = (o: Order) => o.pickup_at ?? o.created_at ?? ''
      return [...base].sort((a, b) => {
        const aTakeout = a.table_id === TAKEOUT_TABLE_ID ? 1 : 0
        const bTakeout = b.table_id === TAKEOUT_TABLE_ID ? 1 : 0
        if (aTakeout !== bTakeout) return aTakeout - bTakeout
        return sortKey(a).localeCompare(sortKey(b))
      })
    }
    return base
  })()

  // すべて/テイクアウトタブ: 本日分と明日以降に分ける（時間順は filteredOrders で維持）
  const jstDate = (iso: string) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date(iso))
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date())
  const todayOrders = filteredOrders.filter(
    (o) => !o.pickup_at || jstDate(o.pickup_at) <= todayStr,
  )
  const laterOrders = filteredOrders.filter(
    (o) => o.pickup_at && jstDate(o.pickup_at) > todayStr,
  )

  // ご飯炊きタイマーの下の件数: 未調理のイートイン・調理済みのイートイン・未調理のテイクアウト（本日受け取り分）
  const eatinOrders = orders.filter((o) => o.table_id !== TAKEOUT_TABLE_ID)
  const uncookedEatinCount = eatinOrders.filter((o) => o.status !== 'served').length
  const cookedEatinCount = eatinOrders.filter((o) => o.status === 'served').length
  const uncookedTakeoutCount = orders.filter(
    (o) =>
      o.table_id === TAKEOUT_TABLE_ID &&
      o.status !== 'served' &&
      (!o.pickup_at || o.pickup_at.slice(0, 10) <= todayStr),
  ).length

  return (
    <div className="p-4 md:p-6">
      {soundEnabled && !audioReady && (
        <p className="mb-3 text-sm text-brown-500 bg-cream-100 border border-cream-300 rounded-xl px-3 py-2">
          画面をどこか一度タッチすると、新しい注文の通知音が鳴るようになります
        </p>
      )}

      {/* 残りわずか・売り切れのお知らせ */}
      {(stockAlerts.low.length > 0 || stockAlerts.soldOut.length > 0) && (
        <div className="mb-4 space-y-2">
          {stockAlerts.low.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span className="font-bold mr-2">残りわずか</span>
              {stockAlerts.low.map((l) => `${l.name}（残り${l.remaining}）`).join('、')}
            </div>
          )}
          {stockAlerts.soldOut.length > 0 && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
              <span className="font-bold mr-2">売り切れ</span>
              {stockAlerts.soldOut.join('、')}
            </div>
          )}
        </div>
      )}

      <RiceTimer />

      {/* テイクアウトの受け取りまでの待ち時間（混雑時に延ばす） */}
      <TakeoutLeadControl />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <SummaryCard label="未調理のイートイン" count={uncookedEatinCount} color="text-amber-700 bg-amber-50 border-amber-200" />
        <SummaryCard label="調理済みのイートイン" count={cookedEatinCount} color="text-green-700 bg-green-50 border-green-200" />
        <SummaryCard label="未調理のテイクアウト" count={uncookedTakeoutCount} color="text-blue-700 bg-blue-50 border-blue-200" />
        <div className="card p-3 flex items-center justify-center gap-2">
          <button
            onClick={fetchOrders}
            className="text-brown-500 text-sm font-medium flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            更新
          </button>
          <span className="text-brown-300">|</span>
          <button
            onClick={toggleSound}
            className={`text-sm font-medium flex items-center gap-1 ${soundEnabled ? 'text-matcha-600' : 'text-brown-400'}`}
            title={soundEnabled ? '通知音ON（クリックでOFF）' : '通知音OFF（クリックでON）'}
          >
            {soundEnabled ? '通知音ON' : '通知音OFF'}
          </button>
        </div>
      </div>

      {/* タブ */}
      <div className="flex gap-1 mb-4 bg-cream-200 rounded-xl p-1 w-fit">
        {([['all', 'すべて'], ['eatin', 'イートイン'], ['takeout', 'テイクアウト']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
              tab === key
                ? 'bg-white text-brown-800 shadow-sm'
                : 'text-brown-500 hover:text-brown-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between mb-4">
        <h1 className="section-title">未会計の注文</h1>
        <Link href="/admin/analytics" className="text-sm text-brown-500 hover:text-brown-700 underline">
          売上分析 →
        </Link>
      </div>

      {loading ? (
        <div className="text-center py-16 text-brown-400">
          <p className="text-lg">読み込み中...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="text-center py-16 text-brown-400">
          <p className="text-xl">現在、未会計の注文はありません</p>
        </div>
      ) : tab === 'takeout' || tab === 'all' ? (
        <div className="space-y-6">
          {todayOrders.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-green-800 bg-green-50 border border-green-200 rounded-lg px-3 py-1.5 mb-3 w-fit">
                本日分（{todayOrders.length}件）
              </h2>
              <OrderBoard orders={todayOrders} onChanged={fetchOrders} />
            </section>
          )}
          {laterOrders.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-brown-600 bg-cream-200 border border-cream-300 rounded-lg px-3 py-1.5 mb-3 w-fit">
                明日以降（{laterOrders.length}件）
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {laterOrders.map((order) => (
                  <div key={order.id}>
                    <OrderCard order={order} />
                    {order.table_id === TAKEOUT_TABLE_ID && (
                      <div className="mt-1">
                        <LineContactButton order={order} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <OrderBoard orders={filteredOrders} onChanged={fetchOrders} />
      )}
    </div>
  )
}

function SummaryCard({ label, count, color }: { label: string; count: number; color: string }) {
  return (
    <div className={`card p-3 border ${color}`}>
      <p className="text-sm font-medium opacity-80">{label}</p>
      <p className="text-3xl font-bold tabular-nums">{count}</p>
    </div>
  )
}
