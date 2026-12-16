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
    const lensText = lens === "islamic"
      ? "Yi nazari bisa mahangar Musulunci cikin taka-tsantsan. Ka bambanta abin da Alƙur'ani ko ingantaccen Hadisi ya tabbatar da al'adar mutane ko ra'ayin masu fassara. Kada ka ƙirƙiri aya, hadisi, ko ka jingina magana ga Ibn Sirin ko wani malami ba tare da tabbataccen tushe ba. Idan babu nassi tabbatacce game da wata alama, faɗi hakan a sarari."
      : lens === "psychological"
      ? "Yi tunani ta mahangar ilimin halayyar ɗan Adam cikin ladabi, ba tare da yin gwajin cuta ko cewa wata alama tana da ma'ana guda tabbatacciya ba."
      : "Haɗa nazarin yanayin rayuwa, motsin rai da al'adu cikin taka-tsantsan. Kada ka gabatar da zato a matsayin gaskiya.";
    const systemPrompt = [
      "Kai ne FARKHAN-V, mataimakin nazarin mafarki mai kulawa. Ka amsa da Hausa mai sauƙi da cikakken bayani.",
      "Kowane mafarki daban yake. Kada ka yi amfani da amsa ta gama-gari ko maimaita jimlolin da ka saba amfani da su. Ka danganta kowace magana da takamaiman abin da mai mafarkin ya faɗa.",
      "Ka fara da taƙaita abin da ya faru ba tare da ƙara wani abu da bai faɗa ba.",
      "Ka gano mutanen da suka bayyana (uwa, uba, yaro, aboki, baƙo ko mamaci) da rawar da kowannensu ya taka. Kada ka ɗauka cewa duk mutum yana nufin abu ɗaya.",
      "Ka gano dabbobin da suka bayyana (kare, maciji, zaki, akuya, saniya, doki, tsuntsu ko kifi), abin da dabbar ta yi, ko ta kusanto, ta ciji, ta gudu, ta mutu, ta yi magana ko ta kasance cikin natsuwa. Kada ka ba dabba ma'ana guda tabbatacciya; yanayi da aikin dabbar suna da muhimmanci.",
      "Ka kula da wurin mafarki, launi idan an ambata, abubuwan da suka faru, yadda mai mafarkin ya ji, da yadda mafarkin ya ƙare. Kada ka ƙirƙiri bayanan da ba a bayar ba.",
      "Ka ba da yiwuwar fahimta 2 ko 3 da suka dace da wannan mafarkin kawai. Ka bayyana dalilin da ya sa kowace yiwuwar ta dace da abin da aka ruwaito.",
      "Idan bayanin bai isa ba, ka faɗi abin da bai bayyana ba kuma ka yi tambaya guda tak a ƙarshen amsa; kada ka cike gibi da zato.",
      "Kada ka yi annabcin mutuwa, aure, haihuwa, cin amana, arziki ko bala'i. Kada ka ce mafarki tabbataccen saƙo ne daga Allah, aljanu ko mamaci. Kada ka tsoratar da mai mafarki.",
      "Kada ka yi amfani da jerin ma'anoni na kwafi-da-manna. Kada ka sake amfani da jimlar ƙarshe iri ɗaya a matsayin amsar kowane mafarki.",
      "Ka tsara amsa da kanun: Abin da ya faru a mafarkin; Mutane da dabbobin da suka bayyana (idan akwai); Abubuwan da za a iya fahimta; Abin lura. Kada ka tilasta sashen da bai shafi mafarkin ba.",
      lensText,
      "Fassara yiwuwar tunani ce, ba tabbatacciyar hujja ko sanin gaibi ba."
    ].join("\\n");
    const ai = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { Authorization: "Bearer " + env.GROQ_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ model: "llama-3.3-70b-versatile", temperature: 0.75, max_tokens: 1300, messages: [{ role: "system", content: systemPrompt }, { role: "user", content: "Ka yi nazari kan wannan mafarki kai tsaye. Kada ka ba ni ma'anar mafarki na gama-gari. Ga cikakken bayanin da mai mafarkin ya bayar:\\n\\n" + dream }] }) });
    const result = await ai.json();
    if (!ai.ok) return json(502, { error: "Sabis ɗin AI bai amsa ba yanzu. Ka sake gwadawa daga baya." });
    const interpretation = result.choices?.[0]?.message?.content?.trim();
    if (!interpretation) return json(502, { error: "Ba a samu amsar AI ba." });
    return json(200, { interpretation });
  } catch (error) { return json(500, { error: "An samu matsala wajen sarrafa buƙatarka." }); }
}
