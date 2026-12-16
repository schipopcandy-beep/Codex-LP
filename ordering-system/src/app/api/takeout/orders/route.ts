import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { BENTO_LEAD_DAYS, CUSTOMER_FEATURES, TAKEOUT_BOOKING_DAYS, TAKEOUT_TABLE_ID, isBento, isPausedOn, formatScheduleDate, generatePickupSlots, optionLabel, optionPrice } from '@/lib/types'
import { addDays, getEffectiveDays, todayJST } from '@/lib/business-hours'
import { getAddFriendUrl, isLineFriend, sendLineMessage } from '@/lib/line-message'
import { priceOrderItems, setDealItems } from '@/lib/order-pricing'
import { isAdminRequest } from '@/lib/admin-auth'
import { checkStock, countByStockKey, getStockContext, stockDateFor, syncAutoSoldOut } from '@/lib/stock'
import { getTakeoutLeadMinutes } from '@/lib/settings'

interface TakeoutOrderItem {
  product_id: string
  product_name: string
  quantity: number
  unit_price: number
  with_topping: boolean
  /** 漬け卵黄を追加 */
  with_egg_yolk?: boolean
  /** 大満足120%おにぎりにする */
  with_large?: boolean
  /** ドリンクのホット・アイス（甘酒） */
  drink_temp?: string | null
  /** お弁当の中のおにぎりなら、何番目のお弁当に入るか */
  lunch_plate_index?: number | null
  /** お弁当の行が何番目か（中のおにぎりの lunch_plate_index と対応させる） */
  container_index?: number | null
}

interface TakeoutOrderRequestBody {
  table_id: string
  line_user_id?: string
  pickup_at?: string  // "YYYY-MM-DD HH:MM"
  /** お客様名（LINEの表示名、または店頭で店員が入力した名前） */
  customer_name?: string
  /** お客様の特徴（店頭で店員が選んだもの） */
  customer_features?: string[]
  /** 店頭で店員が入力した注文（LINEの確認メッセージは送らない） */
  staff_entry?: boolean
  items: TakeoutOrderItem[]
}

/** 注文確認メッセージ本文を生成する */
function buildOrderMessage(
  orderId: string,
  items: TakeoutOrderItem[],
  pickupAt?: string,
): string {
  const lines: string[] = []
  lines.push('■ 織はや テイクアウトご注文確認 ■')
  lines.push('')

  let total = 0
  for (const item of items) {
    const toppingCost = optionPrice(item)
    const unitPrice = item.unit_price + toppingCost
    const subtotal = unitPrice * item.quantity
    total += subtotal

    const options = optionLabel(item)
    const toppingNote = options ? `（${options}）` : ''
    if (item.lunch_plate_index != null) {
      // お弁当の中のおにぎり（追加料金があるときだけ金額を出す）
      lines.push(`　└ ${item.product_name}${toppingNote}${item.quantity > 1 ? ` ×${item.quantity}` : ''}${subtotal > 0 ? `　+¥${subtotal.toLocaleString()}` : ''}`)
      continue
    }
    if (subtotal < 0) {
      // セット割
      lines.push(`・${item.product_name}${item.quantity > 1 ? ` ×${item.quantity}` : ''}　−¥${(-subtotal).toLocaleString()}`)
      continue
    }
    lines.push(`・${item.product_name}${toppingNote} ×${item.quantity}　¥${subtotal.toLocaleString()}`)
  }

  lines.push('')
  lines.push(`合計：¥${total.toLocaleString()}`)

  if (pickupAt) {
    const [datePart, timePart] = pickupAt.split(' ')
    const [, m, d] = datePart.split('-').map(Number)
    lines.push('')
    lines.push(`受取日時：${m}月${d}日 ${timePart}`)
  }

  const orderNum = (parseInt(orderId.replace(/-/g, '').slice(0, 8), 16) % 10000)
    .toString().padStart(4, '0')

  lines.push('')
  lines.push('ご注文ありがとうございます✨')
  lines.push('お気をつけてお越しください🙂‍↕️')
  lines.push('お受け取りの際はレジにてお声がけください🌟')
  lines.push(`（注文番号: ${orderNum}）`)
  lines.push('ーーーーーーーーーーーーー')
  lines.push('＼QRコード読み取りで来店スタンプGET！／')

  return lines.join('\n')
}

export async function POST(req: NextRequest) {
  const body: TakeoutOrderRequestBody = await req.json()
  const { table_id, line_user_id, pickup_at } = body
  // 店頭での入力（営業日の確認を省く）は、管理画面にログインした端末からだけ受け付ける
  const staff_entry = !!body.staff_entry && (await isAdminRequest(req))
  const customerName = body.customer_name?.trim().slice(0, 50) || null
  // 決められた特徴だけを受け付ける
  const customerFeatures = Array.isArray(body.customer_features)
    ? CUSTOMER_FEATURES.filter((f) => body.customer_features!.includes(f))
    : []

  if (!table_id || !Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json(
      { error: 'table_id と items は必須です' },
      { status: 400 },
    )
  }

  const supabase = createServiceRoleClient()

  // 値段・商品名はデータベースの商品で付け直す（LINEの確認メッセージの金額・商品名もこちらを使う）
  const priced = await priceOrderItems(supabase, body.items)
  if ('error' in priced) return NextResponse.json({ error: priced.error }, { status: 400 })
  const items = priced.items

  // 販売休止中の商品は、受け取り日が休止中なら受け付けない（再開日以降の受け取りなら注文できる）
  // 店頭での入力は、その場の判断を優先して確認しない
  if (!staff_entry) {
    const pickupDate = pickup_at?.split(' ')[0] ?? todayJST()
    const paused = [
      ...new Set(
        items
          .filter((item) => isPausedOn({ paused: item.product_paused, paused_until: item.product_paused_until }, pickupDate))
          .map((item) => item.product_name),
      ),
    ]
    if (paused.length > 0) {
      return NextResponse.json(
        { error: `${paused.map((n) => `「${n}」`).join('')}はその日は販売をお休みしています。別の商品か受け取り日をお選びください。` },
        { status: 400 },
      )
    }
  }

  // 今日の分が売り切れの商品は、今日の受け取りでは受け付けない（明日以降の受け取りなら注文できる）
  // 店頭での入力は、その場の判断を優先して確認しない
  if (!staff_entry && table_id === TAKEOUT_TABLE_ID && (!pickup_at || pickup_at.startsWith(todayJST()))) {
    const soldOut = [...new Set(items.filter((item) => item.product_sold_out).map((item) => item.product_name))]
    if (soldOut.length > 0) {
      return NextResponse.json(
        { error: `${soldOut.map((n) => `「${n}」`).join('')}は本日分が売り切れです。明日以降の受け取り日をお選びください。` },
        { status: 400 },
      )
    }
  }

  // お弁当は受け取り日の BENTO_LEAD_DAYS 日前までの予約（今日から BENTO_LEAD_DAYS 日後から受け取れる）
  if (items.some((item) => isBento({ category: item.product_category }))) {
    const pickupDate = pickup_at?.split(' ')[0]
    if (!pickupDate) {
      return NextResponse.json({ error: 'お弁当は受け取り日時を選んでご予約ください' }, { status: 400 })
    }
    if (!staff_entry && pickupDate < addDays(todayJST(), BENTO_LEAD_DAYS)) {
      return NextResponse.json(
        { error: `お弁当は${BENTO_LEAD_DAYS}日前までのご予約です。${formatScheduleDate(addDays(todayJST(), BENTO_LEAD_DAYS))}以降の受け取り日をお選びください。` },
        { status: 400 },
      )
    }
  }

  // お客様のテイクアウト予約は、お店のLINEの友だちだけ受け付ける
  // （確認メッセージを届け、注文について連絡できるようにするため）
  // 店頭での入力と、席からのお持ち帰り（席の伝票に加える）は対象外
  if (!staff_entry && table_id === TAKEOUT_TABLE_ID) {
    const friend = line_user_id ? await isLineFriend(line_user_id) : false
    if (friend === false) {
      return NextResponse.json(
        {
          error: 'テイクアウトのご予約は、織はやのLINEを友だち追加してからお願いします。',
          add_friend_url: await getAddFriendUrl(),
        },
        { status: 403 },
      )
    }
  }

  // お客様の予約は、休業日や営業時間外の受け取りを受け付けない
  // （画面を開いた後に休業日に変更された場合などに備え、注文を受ける側でも確認する）
  // 店頭で店員が入力した注文は、その場の判断を優先して確認しない
  if (pickup_at && !staff_entry) {
    const [pickupDate, pickupTime] = pickup_at.split(' ')
    // 予約できるのは今日から TAKEOUT_BOOKING_DAYS 日後まで
    const today = todayJST()
    if (pickupDate < today || pickupDate > addDays(today, TAKEOUT_BOOKING_DAYS)) {
      return NextResponse.json(
        { error: `ご予約は${TAKEOUT_BOOKING_DAYS}日後までの日付でお願いします。別の日をお選びください。` },
        { status: 400 },
      )
    }
    const [day] = await getEffectiveDays(supabase, [pickupDate])
    if (!day || !day.is_open) {
      return NextResponse.json(
        { error: `${formatScheduleDate(pickupDate)}は休業日のため、ご予約を承れません。別の日をお選びください。` },
        { status: 400 },
      )
    }
    if (!generatePickupSlots(day.open_time, day.close_time).includes(pickupTime)) {
      return NextResponse.json(
        { error: `${formatScheduleDate(pickupDate)}の${pickupTime}は受け取りの時間外です。別の時間をお選びください。` },
        { status: 400 },
      )
    }
    // 今日の受け取りは、待ち時間（管理画面で15・30・45分から選ぶ）より後だけ
    // 画面を開いたまま少し時間がたつこともあるので、5分までは受け付ける
    if (pickupDate === today) {
      const lead = await getTakeoutLeadMinutes(supabase)
      const nowJst = new Date(Date.now() + 9 * 60 * 60 * 1000)
      const nowMin = nowJst.getUTCHours() * 60 + nowJst.getUTCMinutes()
      const [ph, pm] = pickupTime.split(':').map(Number)
      if (ph * 60 + pm < nowMin + lead - 5) {
        return NextResponse.json(
          { error: `ただいま混み合っているため、本日のお受け取りは${lead}分後以降になります。お受け取りの時間を選び直してください。` },
          { status: 409 },
        )
      }
    }
  }

  // 仕込み数を入れている商品は、受け取り日の残り数を超える注文を断る
  const shortage = await checkStock(
    supabase,
    stockDateFor({ table_id, pickup_at }),
    countByStockKey(items, await getStockContext(supabase)),
  )
  if (shortage) return NextResponse.json({ error: shortage }, { status: 409 })

  // line_user_id が提供された場合、line_users に存在しなければ先に登録する
  // （orders.line_user_id の外部キー制約対策）
  if (line_user_id) {
    await supabase
      .from('line_users')
      .upsert(
        { user_id: line_user_id, is_friend: false, updated_at: new Date().toISOString() },
        { onConflict: 'user_id', ignoreDuplicates: true },
      )
  }

  const newOrderData: Record<string, unknown> = { table_id, status: 'new' }
  if (line_user_id) newOrderData.line_user_id = line_user_id
  if (pickup_at) newOrderData.pickup_at = pickup_at
  if (customerName) newOrderData.customer_name = customerName
  if (customerFeatures.length > 0) newOrderData.customer_features = customerFeatures

  const { data: newOrder, error: createError } = await supabase
    .from('orders')
    .insert(newOrderData)
    .select('id')
    .single()

  if (createError || !newOrder) {
    return NextResponse.json(
      { error: createError?.message ?? '注文の作成に失敗しました' },
      { status: 500 },
    )
  }

  const orderId = newOrder.id

  // セット割（平日のおにぎり3個・木曜の筋子の日）。受け取り日で決める。失敗しても注文は受ける
  const dealItems = await setDealItems(supabase, items, pickup_at?.split(' ')[0] ?? todayJST(), true).catch(() => [])

  const orderItems = [...items, ...dealItems.map((d) => ({ ...d, with_topping: false }))].map((item: TakeoutOrderItem) => ({
    order_id: orderId,
    product_id: item.product_id,
    quantity: item.quantity,
    unit_price: item.unit_price,
    with_topping: item.with_topping,
    with_egg_yolk: !!item.with_egg_yolk,
    with_large: !!item.with_large,
    // お弁当の中のおにぎりは、何番目のお弁当か（ほかの行は空。全行に明示する）
    lunch_plate_index: item.lunch_plate_index ?? null,
    // ドリンクのホット・アイス（甘酒）。それ以外は空
    drink_temp: item.drink_temp === 'hot' || item.drink_temp === 'ice' ? item.drink_temp : null,
  }))

  const { error: insertError } = await supabase
    .from('order_items')
    .insert(orderItems)

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 })
  }

  // 残りが0になった商品を自動で売り切れにする（失敗しても注文は成功のまま）
  await syncAutoSoldOut(supabase).catch((err) => console.error('自動売り切れの更新に失敗:', err))

  // LINE プッシュメッセージ送信（失敗しても注文自体は成功）
  if (line_user_id) {
    const message = buildOrderMessage(orderId, [...items, ...dealItems.map((d) => ({ ...d, with_topping: false }))], pickup_at)
    await sendLineMessage(line_user_id, message).catch((err) =>
      console.error('LINE push message failed:', err),
    )
  } else if (!staff_entry) {
    console.warn(`LINE送信なし: line_user_id が取得できていません order=${orderId}`)
  }

  return NextResponse.json({ order_id: orderId }, { status: 201 })
}
