// Deployment refresh: ensure Cloudflare Pages picks up the latest server-side secrets.
const SUPABASE_URL = "https://zlrtabjwnjjimzsqiazh.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_uImK9Oa7-U71E3rLpzppSA_8uejUOwK";
const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
const PLANS = {
  monthly: { amount: 1000, label: "Premium na wata ɗaya" },
  yearly: { amount: 5000, label: "Premium na shekara ɗaya" },
  lifetime: { amount: 10000, label: "Premium na dindindin" },
  lifetime_legacy: { amount: 3000, label: "Lifetime Launch — mutane 100 na farko" }
};

export async function onRequestPost({ request, env }) {
  try {
    if (!env.FLW_SECRET_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return reply(503, { error: "Ba a gama saita hanyar biyan kuɗi ba tukuna." });
    }
    const authorization = request.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) return reply(401, { error: "Ka fara shiga account da Google." });

    const authRes = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: authorization }
    });
    if (!authRes.ok) return reply(401, { error: "Shigarka ta ƙare. Ka sake shiga." });
    const user = await authRes.json();
    if (!user?.id || !user?.email) return reply(401, { error: "Ba a gane account ɗinka ba." });
    if (user.app_metadata?.role === "admin") {
      return reply(403, { error: "Admin na da Premium kyauta. Ba sai an biya kuɗi ba." });
    }

    const body = await request.json().catch(() => ({}));
    const plan = typeof body.plan === "string" ? body.plan : "";
    const selected = PLANS[plan];
    if (!selected) return reply(400, { error: "Zaɓi tsarin Premium da ya dace." });

    const txRef = "FARKHANV-" + user.id.slice(0, 8) + "-" + crypto.randomUUID();
    const serviceHeaders = {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      "Content-Type": "application/json"
    };
    if (plan === "lifetime_legacy") {
      const reserveRes = await fetch(SUPABASE_URL + "/rest/v1/rpc/reserve_farkhanv_lifetime_launch_slot", {
        method: "POST",
        headers: { ...serviceHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ p_user_id: user.id, p_tx_ref: txRef })
      });
      const reserved = reserveRes.ok ? await reserveRes.json() : null;
      if (!reserveRes.ok) return reply(502, { error: "Ba a iya tabbatar da gurbin tayin ba. Ka sake gwadawa." });
      if (reserved !== true) return reply(409, { error: "An kammala guraben Lifetime Launch 100. Zaɓi Lifetime na ₦10,000 ko wani tsarin." });
    } else {
      const insertRes = await fetch(SUPABASE_URL + "/rest/v1/premium_payments", {
        method: "POST",
        headers: { ...serviceHeaders, Prefer: "return=representation" },
        body: JSON.stringify({ user_id: user.id, tx_ref: txRef, plan, amount: selected.amount, currency: "NGN", status: "pending" })
      });
      if (!insertRes.ok) return reply(502, { error: "Ba a iya shirya odar biyan kuɗi ba." });
    }

    const checkoutRes = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.FLW_SECRET_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: txRef,
        amount: selected.amount,
        currency: "NGN",
        redirect_url: new URL("/payment-return.html", request.url).toString(),
        customer: { email: user.email, name: user.user_metadata?.full_name || user.user_metadata?.name || user.email },
        customizations: { title: "FARKHAN-V PREMIUM", description: selected.label },
        meta: { user_id: user.id, plan }
      })
    });
    const checkout = await checkoutRes.json();
    const link = checkout?.data?.link;
    if (!checkoutRes.ok || checkout?.status !== "success" || !link) {
      await fetch(SUPABASE_URL + "/rest/v1/premium_payments?tx_ref=eq." + encodeURIComponent(txRef), {
        method: "PATCH", headers: { ...serviceHeaders, Prefer: "return=minimal" },
        body: JSON.stringify({ status: "failed" })
      });
      return reply(502, { error: "Flutterwave bai iya buɗe shafin biyan kuɗi ba. Ka sake gwadawa." });
    }

    await fetch(SUPABASE_URL + "/rest/v1/premium_payments?tx_ref=eq." + encodeURIComponent(txRef), {
      method: "PATCH", headers: { ...serviceHeaders, Prefer: "return=minimal" },
      body: JSON.stringify({ checkout_url: link })
    });
    return reply(200, { checkout_url: link });
  } catch {
    return reply(500, { error: "An samu matsala. Ka sake gwadawa daga baya." });
  }
}
