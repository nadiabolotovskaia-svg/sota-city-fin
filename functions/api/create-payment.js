export async function onRequestPost(context) {
  const SUPABASE_SECRET = "ВСТАВЬТЕ_SECRET_KEY_SUPABASE";
  const YOOKASSA_SHOP_ID = "ВСТАВЬТЕ_НОВЫЙ_SHOP_ID";
  const YOOKASSA_SECRET_KEY = "ВСТАВЬТЕ_НОВЫЙ_СЕКРЕТНЫЙ_КЛЮЧ_ЮKASSA";

  const SITE_URL = "https://pages.dev";
  const SB_URL = "https://supabase.co";
  const YK_URL = "https://yookassa.ru";

  try {
    const body = await context.request.json();
    const { order_id, user_id, cell_ids, amount_rub, payload } = body;

    if (user_id) {
      await fetch(`${SB_URL}/users`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_SECRET,
          Authorization: `Bearer ${SUPABASE_SECRET}`,
          "Content-Type": "application/json",
          Prefer: "resolution=ignore-duplicates",
        },
        body: JSON.stringify({ telegram_id: user_id }),
      });
    }

    await fetch(`${SB_URL}/orders`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_SECRET,
        Authorization: `Bearer ${SUPABASE_SECRET}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify({
        order_id,
        user_id: user_id || null,
        cell_ids,
        amount_rub,
        payload,
        status: "pending",
      }),
    });

    const authHeader = "Basic " + btoa(`${YOOKASSA_SHOP_ID}:${YOOKASSA_SECRET_KEY}`);
    const ykRes = await fetch(YK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authHeader,
        "Idempotence-Key": `${order_id}_${Date.now()}`,
      },
      body: JSON.stringify({
        amount: { value: Number(amount_rub).toFixed(2), currency: "RUB" },
        capture: true,
        confirmation: {
          type: "redirect",
          return_url: `${SITE_URL}/?paid_order=${order_id}`,
        },
        description: `Размещение в Сота Сити (${cell_ids.length} шт., 30 дней)`,
        metadata: { order_id },
      }),
    });

    const ykData = await ykRes.json();
    const paymentUrl = ykData?.confirmation?.confirmation_url || null;

    return new Response(
      JSON.stringify({
        payment_url: paymentUrl,
        error: paymentUrl ? null : ykData?.description || JSON.stringify(ykData),
      }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ payment_url: null, error: String(err) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
