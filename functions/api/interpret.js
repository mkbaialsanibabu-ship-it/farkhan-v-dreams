const corsHeaders = { "Content-Type": "application/json", "Cache-Control": "no-store" };
export async function onRequestPost({ request, env }) {
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: corsHeaders });
  try {
    const auth = request.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return json(401, { error: "Ka fara shiga account da Google." });
    if (!env.GROQ_API_KEY) return json(503, { error: "Ba a gama saita sabis ɗin AI ba tukuna." });
    const userCheck = await fetch("https://zlrtabjwnjjimzsqiazh.supabase.co/auth/v1/user", { headers: { apikey: "sb_publishable_uImK9Oa7-U71E3rLpzppSA_8uejUOwK", Authorization: auth } });
    if (!userCheck.ok) return json(401, { error: "Shigarka ta ƙare. Ka sake shiga." });
    const body = await request.json();
    const dream = typeof body.dream === "string" ? body.dream.trim() : "";
    const lens = ["balanced", "islamic", "psychological"].includes(body.lens) ? body.lens : "balanced";
    if (dream.length < 12 || dream.length > 5000) return json(400, { error: "Rubuta mafarki tsakanin haruffa 12 zuwa 5000." });
    const lensText = lens === "islamic" ? "Use a careful Islamic perspective: distinguish established religious teachings from cultural beliefs; do not issue fatwas or claim knowledge of the unseen." : lens === "psychological" ? "Use a gentle psychological reflection, not diagnosis. Avoid asserting that symbols have fixed meanings." : "Offer balanced cultural, emotional and practical possibilities without claiming certainty.";
    const ai = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { Authorization: "Bearer " + env.GROQ_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ model: "llama-3.3-70b-versatile", temperature: 0.5, max_tokens: 900, messages: [{ role: "system", content: "You are FARKHAN-V, a careful Hausa dream-reflection assistant. Respond in clear Hausa. Never claim to know the unseen, predict the future, diagnose illness, or guarantee meanings. Clearly say interpretations are possibilities, ask the dreamer to consider their own life context, and give a short calm summary. " + lensText }, { role: "user", content: "Ka taimaka min in fahimci wannan mafarki: " + dream }] }) });
    const result = await ai.json();
    if (!ai.ok) return json(502, { error: "Sabis ɗin AI bai amsa ba yanzu. Ka sake gwadawa daga baya." });
    const interpretation = result.choices?.[0]?.message?.content?.trim();
    if (!interpretation) return json(502, { error: "Ba a samu amsar AI ba." });
    return json(200, { interpretation });
  } catch (error) { return json(500, { error: "An samu matsala wajen sarrafa buƙatarka." }); }
}
