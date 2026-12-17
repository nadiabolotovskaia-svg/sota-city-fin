export async function onRequestPost(context) {
  const BOT_TOKEN = "ВСТАВЬТЕ_ТОКЕН_БОТА";
  const SUPABASE_SECRET = "ВСТАВЬТЕ_SECRET_KEY_SUPABASE";

  const SITE_URL = "https://pages.dev";
  const TG_API = "https://telegram.org" + BOT_TOKEN;
  const SB_URL = "https://supabase.co";

  const sbHeaders = {
    apikey: SUPABASE_SECRET,
    Authorization: `Bearer ${SUPABASE_SECRET}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };

  try {
    const body = await context.request.json();
    if (body.event === "payment.succeeded" && body.object?.status === "succeeded") {
      const orderId = body.object.metadata?.order_id;
      if (orderId) {
        const res = await fetch(`${SB_URL}/orders?order_id=eq.${orderId}&select=*`, { headers: sbHeaders });
        const orders = await res.json();
        const order = orders && orders[0];

        if (order && order.status !== "paid") {
          await fetch(`${SB_URL}/orders?order_id=eq.${orderId}`, {
            method: "PATCH",
            headers: sbHeaders,
            body: JSON.stringify({ status: "paid" }),
          });

          const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
          const cellsToInsert = order.cell_ids.map((id) => ({
            cell_id: id,
            owner_id: order.user_id || null,
            cluster_id: order.cell_ids.length > 1 ? `cluster_${orderId}` : null,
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

          if (order.user_id) {
            await fetch(`${TG_API}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: order.user_id,
                text: `🎉 Оплата **${order.amount_rub} ₽** прошла успешно! Ваши соты (${order.cell_ids.length} шт.) активированы на 30 дней.`,
                parse_mode: "Markdown",
                reply_markup: {
                  inline_keyboard: [[{ text: "🏙 Открыть карту Сота Сити", url: SITE_URL }]],
                },
              }),
            });
          }
        }
      }
    }
    return new Response("OK");
  } catch (err) {
    return new Response(String(err), { status: 500 });
  }
}
