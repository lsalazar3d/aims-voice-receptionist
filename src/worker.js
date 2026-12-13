/**
 * AIMS Bilingual AI Receptionist — Plumbing & HVAC
 * Cloudflare Worker: Twilio Voice webhooks (TwiML <Gather>), Twilio ConversationRelay
 * WebSocket agent, SMS follow-up, and a browser simulator.
 * (c) AI Machine Solutions LLC · St. Cloud, FL 34772 · (407) 967-8133 · MIT License
 */
import SIM_HTML from "./index.html";

let AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const aiText = r => { if (!r) return ""; const v = r.response != null ? r.response : (r.choices && r.choices[0] && r.choices[0].message ? r.choices[0].message.content : ""); return typeof v === "string" ? v : JSON.stringify(v || ""); };
const DEFAULT_BIZ = "AIMS Demo Plumbing & Air";
const VOICES = { en: { say: "Polly.Joanna-Neural", lang: "en-US" }, es: { say: "Polly.Lupe-Neural", lang: "es-US" } };

// ---------- Conversation engine (shared by phone, ConversationRelay and browser simulator) ----------
const RX = {
  spanish: /(espa[nñ]ol|spanish|\bhola\b|buen[oa]s|necesito|tengo|\bmi\b|agua|aire|por favor|ayuda|fuga|tuber|calentador|inodoro|se me)/i,
  english: /(english|ingl[eé]s|\bhello\b|\bhi\b|\bmy\b|water|leak|\bthe\b)/i,
  emergency: /(flood|burst|gush|water everywhere|sewage|sewer back|overflow|smell(ing)? gas|gas leak|carbon monoxide|no heat|no a\/?c\b|no air\b|not cooling|ac (is )?(out|dead)|sparking|smoke|ceiling|emergenc|urgent|asap|right now|inund|revent|aguas negras|olor a gas|fuga de gas|sin aire|no enfr[ií]a|sin calefacci|humo|chispa|urgente|ahora mismo|por todas partes|techo)/i,
  hvac: /(\ba\/?c\b|\bair\b|hvac|heat|furnace|thermostat|duct|cool|compressor|condenser|aire|calefacci|termostato|ducto|enfr[ií]a|clima|compresor)/i,
  plumbing: /(leak|pipe|drain|clog|toilet|faucet|water heater|sewer|sink|shower|plumb|garbage disposal|fuga|tuber|desag|inodoro|ba[nñ]o|llave|calentador|lavamanos|ducha|plomer|tapad|drenaje|regadera)/i,
  human: /(human|real person|operator|representative|talk to someone|speak to someone|persona real|operador|representante|hablar con alguien|agente)/i,
  yes: /^(yes|yeah|yep|correct|right|si|sí|claro|correcto|exacto)\b/i,
  question: /(how much|price|cost|do you|are you open|hours|warranty|cu[aá]nto|precio|costo|horario|garant[ií]a|est[aá]n abiertos)/i,
};
const NUMWORDS = { zero:0, oh:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9,
  cero:0, uno:1, dos:2, tres:3, cuatro:4, cinco:5, seis:6, siete:7, ocho:8, nueve:9 };

function extractZip(t) {
  const m = String(t).match(/\b(\d{5})\b/); if (m) return m[1];
  const digits = String(t).replace(/(\d)[\s-]+(?=\d)/g, "$1").match(/\d{5}/); if (digits) return digits[0];
  const w = String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/)
    .map(x => (x in NUMWORDS ? String(NUMWORDS[x]) : /^\d+$/.test(x) ? x : "")).join("");
  const m2 = w.match(/\d{5}/); return m2 ? m2[0] : null;
}
function extractName(t) {
  let s = String(t).trim().replace(/[.!?,]+$/g, "");
  s = s.replace(/^(hi|hello|hola|yes|s[ií])[, ]+/i, "")
       .replace(/^(my name is|my name's|this is|it's|it is|i am|i'm|name is|me llamo|mi nombre es|soy|habla)\s+/i, "");
  const words = s.split(/\s+/).filter(Boolean).slice(0, 3);
  if (!words.length) return null;
  return words.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
}
function detectLang(text, current, step) {
  if (current === "en" && step === "issue" && RX.spanish.test(text) && !RX.english.test(text)) return "es";
  if (/^\s*2\s*$/.test(text) || /espa[nñ]ol|spanish/i.test(text)) return "es";
  if (/^\s*1\s*$/.test(text) || /english|ingl[eé]s/i.test(text)) return "en";
  if (!current) return RX.spanish.test(text) && !RX.english.test(text) ? "es" : "en";
  return current;
}
function classify(text) {
  const trade = RX.hvac.test(text) && !RX.plumbing.test(text) ? "HVAC" : RX.plumbing.test(text) ? "Plumbing" : RX.hvac.test(text) ? "HVAC" : "General";
  const urgency = RX.emergency.test(text) ? "EMERGENCY" : "Routine quote";
  return { trade, urgency, summary: String(text).trim().slice(0, 160) };
}

const T = {
  en: {
    greet: b => "Thanks for calling " + b + ". I'm Ava, the 24/7 assistant. Para español, diga español. What's going on with your plumbing or A C today?",
    switched: "Okay, English it is. What's going on with your plumbing or A C today?",
    askIssueAgain: "Sorry, I didn't catch that. Briefly, what's the problem? For example: a leak, a clogged drain, or the A C isn't cooling.",
    emergency: "That sounds urgent. I'm flagging this as an emergency so a technician calls you right back. What's your name?",
    routine: "Got it, I can set you up with a free quote. What's your name?",
    askName: "Sorry, what name should the technician ask for?",
    askZip: n => "Thanks, " + n + ". What's the ZIP code where you need service?",
    askZipAgain: "I didn't get the ZIP code. Please say or type the five digits.",
    done: l => "Perfect. I have " + l.name + " in " + l.zip + ", " + l.trade.toLowerCase() + ", " + (l.urgency === "EMERGENCY" ? "marked emergency. A technician will call you back within 15 minutes." : "for a free quote. The office will call you back today.") + " I'm texting you a confirmation now. Thanks for calling, goodbye!",
    transfer: "No problem, connecting you to a team member now.",
    message: "Everyone is on a job right now, so I'll take a message and have someone call you right back.",
    bye: "Sorry, I'm having trouble hearing you. We'll call you back at this number. Goodbye!",
    sms: (b, l) => b + ": Hi " + l.name + ", we got your " + l.trade.toLowerCase() + " request (" + l.urgency + ", ZIP " + l.zip + "). " + (l.urgency === "EMERGENCY" ? "A tech will call within 15 min." : "We'll call today with your quote.") + " Reply STOP to opt out.",
  },
  es: {
    greet: b => "Gracias por llamar a " + b + ". Soy Ava, la asistente disponible 24 horas. ¿Qué problema tiene con su plomería o aire acondicionado?",
    switched: "Claro, seguimos en español. ¿Qué problema tiene con su plomería o aire acondicionado?",
    askIssueAgain: "Perdón, no le entendí. Brevemente, ¿cuál es el problema? Por ejemplo: una fuga, un desagüe tapado o el aire no enfría.",
    emergency: "Eso suena urgente. Lo marco como emergencia para que un técnico le llame de inmediato. ¿Cuál es su nombre?",
    routine: "Entendido, le preparo una cotización gratis. ¿Cuál es su nombre?",
    askName: "Perdón, ¿por qué nombre debe preguntar el técnico?",
    askZip: n => "Gracias, " + n + ". ¿Cuál es el código postal donde necesita el servicio?",
    askZipAgain: "No escuché el código postal. Por favor diga o marque los cinco dígitos.",
    done: l => "Perfecto. Tengo a " + l.name + " en el código " + l.zip + ", " + (l.trade === "HVAC" ? "aire acondicionado" : l.trade === "Plumbing" ? "plomería" : "servicio general") + ", " + (l.urgency === "EMERGENCY" ? "marcado como emergencia. Un técnico le llamará en menos de 15 minutos." : "para una cotización gratis. La oficina le llamará hoy.") + " Le envío una confirmación por texto. ¡Gracias por llamar, adiós!",
    transfer: "Con gusto, le comunico con un miembro del equipo.",
    message: "Todos están en un trabajo ahora, así que tomo su mensaje y alguien le llamará enseguida.",
    bye: "Perdón, tengo problemas para escucharle. Le devolveremos la llamada a este número. ¡Adiós!",
    sms: (b, l) => b + ": Hola " + l.name + ", recibimos su solicitud de " + (l.trade === "HVAC" ? "aire acondicionado" : l.trade === "Plumbing" ? "plomería" : "servicio") + " (" + (l.urgency === "EMERGENCY" ? "EMERGENCIA" : "cotización") + ", ZIP " + l.zip + "). " + (l.urgency === "EMERGENCY" ? "Un técnico le llamará en 15 min." : "Le llamaremos hoy con su cotización.") + " Responda STOP para salir.",
  },
};

async function aiClassify(env, text, lang) {
  if (!env.AI) return null;
  try {
    const p = env.AI.run(AI_MODEL, {
      messages: [
        { role: "system", content: "You triage calls for a plumbing & HVAC contractor. Reply ONLY with compact JSON: {\"trade\":\"Plumbing|HVAC|General\",\"urgency\":\"EMERGENCY|Routine quote\",\"summary\":\"<=12 words in English\"}. EMERGENCY = active flooding/burst pipe, sewage backup, gas smell, no AC or heat with vulnerable people/extreme temps, electrical hazard." },
        { role: "user", content: text },
      ], max_tokens: 80,
    });
    const r = await Promise.race([p, new Promise(res => setTimeout(() => res(null), 2500))]);
    const s = aiText(r);
    const j = s && JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1));
    if (j && j.trade && j.urgency) return { trade: j.trade, urgency: /emerg/i.test(j.urgency) ? "EMERGENCY" : "Routine quote", summary: String(j.summary || text).slice(0, 160), ai: true };
  } catch (e) {}
  return null;
}
async function aiAnswer(env, text, lang, biz) {
  if (!env.AI) return null;
  try {
    const p = env.AI.run(AI_MODEL, {
      messages: [
        { role: "system", content: "You are Ava, phone receptionist for " + biz + ", a plumbing & HVAC company. Answer the caller's question in ONE short spoken sentence in " + (lang === "es" ? "Spanish" : "English") + ". Never quote exact prices; say the technician gives a free on-site estimate. No markdown." },
        { role: "user", content: text },
      ], max_tokens: 60,
    });
    const r = await Promise.race([p, new Promise(res => setTimeout(() => res(null), 2500))]);
    const a = aiText(r); return a ? a.replace(/[*#_]/g, "").trim() : null;
  } catch (e) { return null; }
}

/** One conversational turn. state: {lang, step, name, zip, trade, urgency, summary, misses, phone} */
async function turn(env, state, input) {
  const biz = env.BUSINESS_NAME || DEFAULT_BIZ;
  const s = Object.assign({ lang: null, step: "issue", misses: 0 }, state || {});
  const text = String(input || "").trim();
  const prevLang = s.lang;
  s.lang = detectLang(text, s.lang, s.step);
  const L = T[s.lang];
  const out = (say, extra) => Object.assign({ state: s, say, lang: s.lang, langChanged: s.lang !== prevLang && !!prevLang }, extra || {});

  if (!text) { s.misses++; if (s.misses >= 3) return out(L.bye, { done: true }); return out(s.step === "zip" ? L.askZipAgain : s.step === "name" ? L.askName : L.askIssueAgain); }
  if (RX.human.test(text)) {
    if (env.TRANSFER_NUMBER) return out(L.transfer, { transfer: true });
    if (s.step === "issue") { Object.assign(s, { step: "name", trade: "General", urgency: "Routine quote", summary: "Caller asked for a person / message" }); return out(L.message + " " + (s.lang === "es" ? "¿Cuál es su nombre?" : "What's your name?")); }
    return out(L.message + " " + (s.step === "zip" ? L.askZipAgain : L.askName));
  }

  // Pure language switch ("español", "2", "English")
  if (/^\s*(2|1|espa[nñ]ol|spanish|english|ingl[eé]s)[.!]?\s*$/i.test(text)) return out(s.lang === "es" ? T.es.switched : T.en.switched);

  let prefix = "";
  if (RX.question.test(text) && s.step !== "zip") { const a = await aiAnswer(env, text, s.lang, biz); if (a) prefix = a + " "; }

  if (s.step === "issue") {
    const rule = classify(text);
    if (rule.trade === "General" && rule.urgency !== "EMERGENCY" && text.split(/\s+/).length < 3 && !prefix) { s.misses++; return out(L.askIssueAgain); }
    const ai = await aiClassify(env, text, s.lang);
    const c = ai ? { trade: ai.trade, urgency: (ai.urgency === "EMERGENCY" || rule.urgency === "EMERGENCY") ? "EMERGENCY" : "Routine quote", summary: ai.summary, ai: true } : rule;
    Object.assign(s, { trade: c.trade, urgency: c.urgency, summary: c.summary, issueRaw: text.slice(0, 200), aiTriage: !!c.ai, step: "name", misses: 0 });
    return out(prefix + (c.urgency === "EMERGENCY" ? L.emergency : L.routine));
  }
  if (s.step === "name") {
    const n = extractName(text);
    if (!n) { s.misses++; return out(L.askName); }
    s.name = n; s.step = "zip"; s.misses = 0;
    return out(prefix + L.askZip(n));
  }
  if (s.step === "zip") {
    const z = extractZip(text);
    if (!z) { s.misses++; if (s.misses >= 3) { s.zip = "unknown"; } else return out(L.askZipAgain); } else s.zip = z;
    s.step = "done";
    const lead = buildLead(env, s);
    return out(L.done(lead), { done: true, lead, sms: T[s.lang].sms(biz, lead) });
  }
  return out(L.bye, { done: true });
}
function buildLead(env, s) {
  return { business: env.BUSINESS_NAME || DEFAULT_BIZ, name: s.name || "Unknown", phone: s.phone || "(web demo)", zip: s.zip || "unknown",
    trade: s.trade || "General", urgency: s.urgency || "Routine quote", issue: s.summary || s.issueRaw || "", language: s.lang === "es" ? "Spanish" : "English",
    aiTriage: !!s.aiTriage, createdAt: new Date().toISOString() };
}

// ---------- Helpers ----------
const xml = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const b64e = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64d = s => { try { s = s.replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(decodeURIComponent(escape(atob(s)))); } catch (e) { return null; } };
const twiml = body => new Response('<?xml version="1.0" encoding="UTF-8"?>\n<Response>' + body + "</Response>", { headers: { "content-type": "text/xml; charset=utf-8" } });
const json = (o, st) => new Response(JSON.stringify(o, null, 2), { status: st || 200, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" } });
const sayV = (lang, text) => '<Say voice="' + VOICES[lang].say + '" language="' + VOICES[lang].lang + '">' + xml(text) + "</Say>";
function gather(origin, s, sayXml) {
  const lang = s.lang || "en";
  const hints = lang === "es" ? "fuga, tubería, calentador, aire acondicionado, desagüe, inodoro, emergencia, inglés" : "leak, burst pipe, water heater, AC, air conditioner, drain, toilet, emergency, Spanish, español";
  return '<Gather input="speech dtmf" speechTimeout="auto" timeout="6" language="' + VOICES[lang].lang + '" hints="' + xml(hints) + '" actionOnEmptyResult="true" method="POST" action="' + xml(origin + "/twiml/gather?s=" + b64e(s)) + '">' + sayXml + "</Gather>";
}
async function formParams(req) {
  const p = {};
  const u = new URL(req.url); u.searchParams.forEach((v, k) => (p[k] = v));
  if (req.method === "POST") { const ct = req.headers.get("content-type") || ""; if (ct.includes("form")) { const f = await req.formData(); for (const [k, v] of f) p[k] = String(v); } }
  return p;
}
async function validTwilio(req, env, url) {
  if (env.VALIDATE_TWILIO_SIGNATURE !== "true" || !env.TWILIO_AUTH_TOKEN) return true;
  const sig = req.headers.get("x-twilio-signature"); if (!sig) return false;
  let data = url;
  if (req.method === "POST") { const f = await req.clone().formData(); const keys = [...f.keys()].sort(); for (const k of keys) data += k + f.get(k); }
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.TWILIO_AUTH_TOKEN), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(mac))) === sig;
}
async function sendSms(env, to, body) {
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER || !to || !/^\+?\d{10,15}$/.test(to)) return { sent: false, reason: "SMS not configured or no caller number" };
  const r = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + env.TWILIO_ACCOUNT_SID + "/Messages.json", {
    method: "POST", headers: { authorization: "Basic " + btoa(env.TWILIO_ACCOUNT_SID + ":" + env.TWILIO_AUTH_TOKEN), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: env.TWILIO_FROM_NUMBER, Body: body }),
  });
  return { sent: r.ok, status: r.status };
}
async function notifyOwner(env, lead) {
  if (!env.OWNER_SMS_NUMBER) return;
  const body = "NEW LEAD " + (lead.urgency === "EMERGENCY" ? "🚨EMERGENCY" : "quote") + " | " + lead.name + " " + lead.phone + " | ZIP " + lead.zip + " | " + lead.trade + " | " + lead.language + " | " + lead.issue;
  return sendSms(env, env.OWNER_SMS_NUMBER, body.slice(0, 320));
}

// ---------- Twilio Voice (TwiML <Gather>) ----------
async function incoming(req, env, origin) {
  const p = await formParams(req);
  const biz = env.BUSINESS_NAME || DEFAULT_BIZ;
  const s = { lang: "en", step: "issue", misses: 0, phone: p.From || "" };
  // Callers can press 2 or say "español" at any time; first prompt is bilingual.
  return twiml(gather(origin, s, sayV("en", T.en.greet(biz).replace(" Para español, diga español.", "")) + sayV("es", "Para español, oprima 2 o diga español.") + sayV("en", "Or just tell me what's going on.")) +
    sayV("en", "We didn't hear anything. Please call back, goodbye."));
}
async function gatherStep(req, env, origin) {
  const p = await formParams(req);
  const s = b64d(p.s || "") || { lang: "en", step: "issue", misses: 0 };
  if (p.From && !s.phone) s.phone = p.From;
  const text = (p.SpeechResult || p.Digits || "").trim();
  const r = await turn(env, s, text);
  const L = r.lang;
  if (r.transfer && env.TRANSFER_NUMBER) return twiml(sayV(L, r.say) + "<Dial>" + xml(env.TRANSFER_NUMBER) + "</Dial>");
  if (r.done) {
    return twiml(sayV(L, r.say) + '<Redirect method="POST">' + xml(origin + "/twiml/sms-followup?s=" + b64e(r.state)) + "</Redirect>");
  }
  return twiml(gather(origin, r.state, sayV(L, r.say)) + '<Redirect method="POST">' + xml(origin + "/twiml/gather?s=" + b64e(r.state)) + "</Redirect>");
}
async function smsFollowup(req, env, ctx) {
  const p = await formParams(req);
  const biz = env.BUSINESS_NAME || DEFAULT_BIZ;
  if (p.s) { // end of a voice call: text the caller + notify the owner
    const s = b64d(p.s) || {};
    const lead = buildLead(env, s);
    if (lead.zip !== "unknown" || lead.name !== "Unknown") ctx.waitUntil(Promise.all([sendSms(env, s.phone, T[s.lang || "en"].sms(biz, lead)), notifyOwner(env, lead)]));
    return twiml("<Hangup/>");
  }
  // Inbound SMS webhook (configure as the number's "A message comes in" URL)
  const body = (p.Body || "").trim();
  const es = RX.spanish.test(body);
  const reply = es ? "Gracias por escribir a " + biz + ". Para servicio inmediato llámenos a este número; nuestra asistente Ava contesta 24/7 en español e inglés."
                   : "Thanks for texting " + biz + ". For fastest service, call this number. Our assistant Ava answers 24/7 in English and Spanish.";
  return twiml("<Message>" + xml(reply) + "</Message>");
}

// ---------- Twilio ConversationRelay (real-time, interruptible voice AI) ----------
function relayTwiml(env, origin) {
  const biz = env.BUSINESS_NAME || DEFAULT_BIZ;
  const ws = origin.replace(/^http/, "ws") + "/relay/ws";
  return twiml('<Connect action="' + xml(origin + "/twiml/relay-end") + '"><ConversationRelay url="' + xml(ws) + '" language="en-US" interruptible="any" dtmfDetection="true" welcomeGreeting="' + xml(T.en.greet(biz)) + '">' +
    '<Language code="en-US"/><Language code="es-US"/></ConversationRelay></Connect>');
}
async function relayEnd(req, env) {
  const p = await formParams(req);
  let h = {}; try { h = JSON.parse(p.HandoffData || "{}"); } catch (e) {}
  if (h.transfer && env.TRANSFER_NUMBER) return twiml(sayV(h.lang || "en", T[h.lang || "en"].transfer) + "<Dial>" + xml(env.TRANSFER_NUMBER) + "</Dial>");
  return twiml("<Hangup/>");
}
function relaySocket(req, env, ctx) {
  if (req.headers.get("upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
  const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
  server.accept();
  const biz = env.BUSINESS_NAME || DEFAULT_BIZ;
  let state = { lang: "en", step: "issue", misses: 0 };
  const send = o => { try { server.send(JSON.stringify(o)); } catch (e) {} };
  let chain = Promise.resolve();
  server.addEventListener("message", ev => { chain = chain.then(() => handle(ev)).catch(e => send({ type: "debug", error: String(e && e.stack || e) })); });
  const handle = async ev => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.type === "setup") { state.phone = m.from || ""; return; }
    if (m.type === "interrupt") return; // Twilio already stopped TTS; we simply wait for the next prompt
    let text = m.type === "prompt" ? m.voicePrompt : m.type === "dtmf" ? m.digit : null;
    if (text == null || (m.type === "prompt" && m.last === false)) return;
    const r = await turn(env, state, text);
    state = r.state;
    if (r.langChanged || (r.lang === "es" && !state._esSet)) { if (r.lang === "es") state._esSet = true; send({ type: "language", ttsLanguage: VOICES[r.lang].lang, transcriptionLanguage: VOICES[r.lang].lang }); }
    send({ type: "text", token: r.say, last: true, lang: VOICES[r.lang].lang });
    if (r.transfer) { send({ type: "end", handoffData: JSON.stringify({ transfer: true, lang: r.lang }) }); return; }
    if (r.done) {
      if (r.lead) { r.lead.phone = state.phone || r.lead.phone; ctx.waitUntil(Promise.all([sendSms(env, state.phone, r.sms), notifyOwner(env, r.lead)])); }
      setTimeout(() => send({ type: "end", handoffData: JSON.stringify({ lead: r.lead || null }) }), 9000);
    }
  };
  return new Response(null, { status: 101, webSocket: client });
}

// ---------- Router ----------
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url); const origin = url.origin; const path = url.pathname.replace(/\/+$/, "") || "/";
    if (path.startsWith("/twiml/") && !(await validTwilio(req, env, url.href))) return new Response("Invalid Twilio signature", { status: 403 });
    switch (path) {
      case "/": return new Response(SIM_HTML.replaceAll("{{BIZ}}", env.BUSINESS_NAME || DEFAULT_BIZ), { headers: { "content-type": "text/html; charset=utf-8" } });
      case "/twiml/incoming": return incoming(req, env, origin);
      case "/twiml/gather": return gatherStep(req, env, origin);
      case "/twiml/sms-followup": return smsFollowup(req, env, ctx);
      case "/twiml/relay": return relayTwiml(env, origin);
      case "/twiml/relay-end": return relayEnd(req, env);
      case "/relay/ws": return relaySocket(req, env, ctx);
      case "/api/start": { const lang = url.searchParams.get("lang") === "es" ? "es" : "en"; const biz = env.BUSINESS_NAME || DEFAULT_BIZ;
        return json({ state: { lang, step: "issue", misses: 0 }, say: T[lang].greet(biz), lang }); }
      case "/api/turn": { if (req.method !== "POST") return json({ error: "POST {state, text}" }, 405);
        const b = await req.json().catch(() => ({})); const r = await turn(env, b.state, b.text || "");
        return json(r); }
      case "/api/ai-test": { if (!env.AI) return json({ ai: false });
        const t0 = Date.now(); try { const r = await env.AI.run(url.searchParams.get("model") || AI_MODEL, { messages: [{ role: "user", content: "Say OK" }], max_tokens: 5 }); return json({ ms: Date.now() - t0, r }); } catch (e) { return json({ ms: Date.now() - t0, error: String(e) }); } }
      case "/health": return json({ ok: true, service: "aims-voice-receptionist", ai: !!env.AI, sms: !!(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN), endpoints: ["/twiml/incoming", "/twiml/gather", "/twiml/sms-followup", "/twiml/relay", "/relay/ws", "/api/turn"] });
      default: return new Response("Not found", { status: 404 });
    }
  },
};
