export async function onRequestGet() {
  return new Response("OK", { status: 200 });
}

export async function onRequestPost(context) {
  const BOT_TOKEN = "ВСТАВЬТЕ_ТОКЕН_БОТА";
  const SUPABASE_SECRET = "ВСТАВЬТЕ_SECRET_KEY_SUPABASE";

  const SITE_URL = "https://" + "sota-city-fin.pages.dev";
  const TG_API = "https://" + "api.telegram.org/bot" + BOT_TOKEN;
  const SB_URL = "https://" + "kasqcrjvyfhowncvwdic.supabase.co/rest/v1";

  const sbHeaders = {
    apikey: SUPABASE_SECRET,
    Authorization: `Bearer ${SUPABASE_SECRET}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };

  try {
    const body = await context.request.json();
    const eventName = body.name;
    const payload = body.payload || {};
    const tgUserId = payload.telegram_user_id;

    if ((eventName === "new_donation" || eventName === "new_digital_product") && tgUserId) {
      const paidRub = payload.amount ? Math.floor(payload.amount / 100) : 0;

      const res = await fetch(
        `${SB_URL}/orders?user_id=eq.${tgUserId}&status=eq.pending&order=created_at.desc&limit=1`,
        { headers: sbHeaders }
      );
      const orders = await res.json();
      const order = orders && orders[0];

      if (order && (paidRub === 0 || paidRub >= order.amount_rub - 1)) {
        await fetch(`${SB_URL}/orders?order_id=eq.${order.order_id}`, {
          method: "PATCH",
          headers: sbHeaders,
          body: JSON.stringify({ status: "paid" }),
        });

        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        const cellsToInsert = order.cell_ids.map((id) => ({
          cell_id: id,
          owner_id: order.user_id,
          cluster_id: order.cell_ids.length > 1 ? `cluster_${order.order_id}` : null,
          title: order.payload.title,
          category: order.payload.category,
          description: order.payload.description || "",
          tg_link: order.payload.tg_link,
          image_url: order.payload.image_url || "",
          moderation_status: "pending",
          expires_at: expiresAt,
        }));

        await fetch(`${SB_URL}/cells`, {
          method: "POST",
          headers: { ...sbHeaders, Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify(cellsToInsert),
        });

        await fetch(`${TG_API}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: tgUserId,
            text: `🎉 Оплата **${order.amount_rub} ₽** через Tribute получена! Ваши соты (${order.cell_ids.length} шт.) активированы на 30 дней.`,
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [[{ text: "🏙 Открыть карту Сота Сити", url: SITE_URL }]],
            },
          }),
        });
      }
    }

    return new Response("OK", { status: 200 });
  } catch (err) {
    return new Response("OK", { status: 200 });
  }
}
