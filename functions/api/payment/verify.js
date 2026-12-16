const SUPABASE_URL = "https://zlrtabjwnjjimzsqiazh.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_uImK9Oa7-U71E3rLpzppSA_8uejUOwK";
const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
const PLAN_AMOUNTS = { monthly: 1000, yearly: 5000, lifetime: 10000, lifetime_legacy: 3000 };

export async function onRequestPost({ request, env }) {
  try {
    if (!env.FLW_SECRET_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return reply(503, { error: "Ba a gama saita tabbatar da biyan kuɗi ba." });
    }
    const authorization = request.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) return reply(401, { error: "Ka shiga account ɗin Google ɗinka." });
    const authRes = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: authorization }
    });
    if (!authRes.ok) return reply(401, { error: "Shigarka ta ƙare. Ka sake shiga." });
    const user = await authRes.json();
    if (user?.app_metadata?.role === "admin") {
      return reply(200, { ok: true, premium_until: "9999-12-31T23:59:59.000Z", admin_free: true });
    }
    const body = await request.json();
    const txRef = typeof body.tx_ref === "string" ? body.tx_ref : "";
    const transactionId = String(body.transaction_id || "");
    if (!txRef.startsWith("FARKHANV-") || !/^\d+$/.test(transactionId)) {
      return reply(400, { error: "Bayanan transaction ba su cika ba." });
    }

    const serviceHeaders = { apikey: env.SUPABASE_SERVICE_ROLE_KEY };
    const paymentRes = await fetch(
      SUPABASE_URL + "/rest/v1/premium_payments?select=tx_ref,user_id,plan,amount,currency,status&tx_ref=eq." +
      encodeURIComponent(txRef) + "&user_id=eq." + encodeURIComponent(user.id),
      { headers: serviceHeaders }
    );
    const rows = await paymentRes.json();
    const payment = Array.isArray(rows) ? rows[0] : null;
    const expectedAmount = payment ? PLAN_AMOUNTS[payment.plan] : null;
    if (!payment || !expectedAmount || Number(payment.amount) !== expectedAmount || payment.currency !== "NGN") {
      return reply(404, { error: "Ba a sami wannan odar biyan kuɗin a account ɗinka ba." });
    }

    const verifyRes = await fetch("https://api.flutterwave.com/v3/transactions/" +
      encodeURIComponent(transactionId) + "/verify", {
      headers: { Authorization: "Bearer " + env.FLW_SECRET_KEY, "Content-Type": "application/json" }
    });
    const verified = await verifyRes.json();
    const tx = verified?.data;
    if (!verifyRes.ok || verified?.status !== "success" || tx?.status !== "successful" ||
        tx?.tx_ref !== txRef || tx?.currency !== "NGN" || Number(tx?.amount) < expectedAmount) {
      return reply(402, { error: "Ba a tabbatar da cikakken kuɗin tsarin da ka zaɓa ba tukuna. Kada ka sake biya; ka jira ka sake duba." });
    }

    const activationRes = await fetch(SUPABASE_URL + "/rest/v1/rpc/activate_premium_from_payment", {
      method: "POST",
      headers: { ...serviceHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ p_tx_ref: txRef, p_transaction_id: transactionId })
    });
    const activation = await activationRes.json();
    if (!activationRes.ok || !activation?.ok) return reply(500, { error: "An tabbatar da kuɗin, amma buɗe Premium ya samu jinkiri. Tuntuɓi taimako." });
    return reply(200, { ok: true, premium_until: activation.premium_until });
  } catch {
    return reply(500, { error: "An samu matsala wajen tabbatar da kuɗin." });
  }
}
