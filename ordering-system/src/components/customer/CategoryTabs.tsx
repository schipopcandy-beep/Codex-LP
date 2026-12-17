'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export interface CategoryTab {
  /** 移動先のまとまりの id（ページの中の要素の id） */
  id: string
  label: string
}

/**
 * 注文画面の上に出すカテゴリのタブ（ヘッダーの中に置く）
 * - タブを押すと、そのまとまりまでスクロールする
 * - スクロールすると、いま見ているまとまりのタブに自動で切りかわる
 * ヘッダーの下の端を基準にするので、ヘッダーの高さが変わってもずれない
 */
export default function CategoryTabs({ tabs }: { tabs: CategoryTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id ?? '')
  const barRef = useRef<HTMLDivElement>(null)
  const ids = tabs.map((t) => t.id).join(',')

  /** ヘッダーの下の端（画面の上からの位置） */
  const headerBottom = useCallback(() => {
    const header = barRef.current?.closest('header') ?? barRef.current
    return header?.getBoundingClientRect().bottom ?? 0
  }, [])

  // スクロールに合わせて、いま見ているまとまりのタブにする
  useEffect(() => {
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const line = headerBottom() + 12
        const present = tabs.filter((t) => document.getElementById(t.id))
        if (present.length === 0) return
        let current = present[0].id
        for (const t of present) {
          const el = document.getElementById(t.id)
          if (el && el.getBoundingClientRect().top <= line) current = t.id
        }
        // いちばん下まで来たら、最後のまとまり
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
          current = present[present.length - 1].id
        }
        setActive(current)
      })
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [ids, headerBottom]) // eslint-disable-line react-hooks/exhaustive-deps

  // 選ばれているタブが、タブの列の見える所に来るように横にずらす
  useEffect(() => {
    const bar = barRef.current
    const tab = bar?.querySelector<HTMLElement>(`[data-tab="${active}"]`)
    if (!bar || !tab) return
    const left = tab.offsetLeft - (bar.clientWidth - tab.clientWidth) / 2
    bar.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
  }, [active])

  const go = (id: string) => {
    const el = document.getElementById(id)
    if (!el) return
    const top = el.getBoundingClientRect().top + window.scrollY - headerBottom() - 8
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
    setActive(id)
  }

  if (tabs.length === 0) return null

  return (
    <nav aria-label="メニューのカテゴリ" className="max-w-2xl mx-auto">
      <div ref={barRef} className="flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            data-tab={t.id}
            onClick={() => go(t.id)}
            aria-current={active === t.id ? 'true' : undefined}
            className={`shrink-0 px-4 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors ${
              active === t.id ? 'bg-brown-600 text-white' : 'bg-cream-200 text-brown-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </nav>
  )
}
