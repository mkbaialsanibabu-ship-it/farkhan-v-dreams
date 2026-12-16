const SUPABASE_URL = "https://zlrtabjwnjjimzsqiazh.supabase.co";
const serviceHeaders = env => ({
  apikey: env.SUPABASE_SERVICE_ROLE_KEY,
  "Content-Type": "application/json"
});
const response = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
});
const PLAN_AMOUNTS = { monthly: 1000, yearly: 5000, lifetime: 10000, lifetime_legacy: 3000 };

export async function onRequestPost({ request, env }) {
  try {
    const hookHash = request.headers.get("verif-hash") || "";
    if (!env.FLW_WEBHOOK_HASH || !hookHash || hookHash !== env.FLW_WEBHOOK_HASH) {
      return response(401, { error: "Invalid webhook signature" });
    }
    if (!env.FLW_SECRET_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return response(503, { error: "Webhook is not configured" });
    }
    const event = await request.json();
    const data = event?.data;
    const txRef = typeof data?.tx_ref === "string" ? data.tx_ref : "";
    const transactionId = String(data?.id || "");
    if (event?.event !== "charge.completed" || data?.status !== "successful" ||
        !txRef.startsWith("FARKHANV-") || !/^\d+$/.test(transactionId)) {
      return response(200, { received: true, ignored: true });
    }

    const headers = serviceHeaders(env);
    const paymentRes = await fetch(
      SUPABASE_URL + "/rest/v1/premium_payments?select=tx_ref,plan,amount,currency,status&tx_ref=eq." + encodeURIComponent(txRef),
      { headers }
    );
    const rows = await paymentRes.json();
    const payment = Array.isArray(rows) ? rows[0] : null;
    const expectedAmount = payment ? PLAN_AMOUNTS[payment.plan] : null;
    if (!payment || !expectedAmount || Number(payment.amount) !== expectedAmount || payment.currency !== "NGN") {
      return response(200, { received: true, ignored: true });
    }

    const verifyRes = await fetch("https://api.flutterwave.com/v3/transactions/" +
      encodeURIComponent(transactionId) + "/verify", {
      headers: { Authorization: "Bearer " + env.FLW_SECRET_KEY, "Content-Type": "application/json" }
    });
    const verified = await verifyRes.json();
    const tx = verified?.data;
    if (!verifyRes.ok || verified?.status !== "success" || tx?.status !== "successful" ||
        tx?.tx_ref !== txRef || tx?.currency !== "NGN" || Number(tx?.amount) < expectedAmount) {
      return response(200, { received: true, verified: false });
    }

    const activationRes = await fetch(SUPABASE_URL + "/rest/v1/rpc/activate_premium_from_payment", {
      method: "POST",
      headers,
      body: JSON.stringify({ p_tx_ref: txRef, p_transaction_id: transactionId })
    });
    if (!activationRes.ok) return response(500, { received: true, activated: false });
    return response(200, { received: true, activated: true });
  } catch {
    return response(500, { error: "Webhook processing failed" });
  }
}
