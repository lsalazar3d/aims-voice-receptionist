# Devpost Submission — AIMS Bilingual AI Receptionist

Twilio Voice AI Hackathon · Track 1: The Voice AI Agent · Deadline Jan 25, 2027, 5:00 PM PT (8:00 PM ET)
Built by AI Machine Solutions LLC, St. Cloud, FL.

---

## Project title
**Ava: Bilingual AI Receptionist for Plumbers & HVAC Contractors**

## Tagline (Elevator pitch)
Ava answers every plumbing and HVAC call 24/7 in English or Spanish, spots emergencies, captures the lead, and texts it to the owner in seconds.

## Try it out / Links
- **📞 Call the live demo phone line:** **+1 (689) 210-5461** (Saint Cloud, FL). Bilingual English/Spanish via Twilio ConversationRelay. Say "español" or press 2 to switch to Spanish.
- **Live demo (browser simulator, same conversation engine as the phone line):** https://aims-voice-receptionist.lsalazar3d.workers.dev
- **Health check:** https://aims-voice-receptionist.lsalazar3d.workers.dev/health
- **Source code (MIT):** https://github.com/lsalazar3d/aims-voice-receptionist
- **Demo video:** _[add public YouTube link, under 3 minutes]_
- **Phone number judges can call:** +1 (689) 210-5461 (kept live through Feb 16, 2027)

---

## Full write-up (English)

### Inspiration
Small plumbing and HVAC companies live and die by the phone. When a technician is under a sink or on a roof, calls go to voicemail, and a homeowner with a burst pipe or a dead AC in a Florida summer simply calls the next company on Google. In Central Florida, a large share of those callers are more comfortable in Spanish, and a missed Spanish-language call is a missed job. We built AI Machine Solutions to help local businesses like these, so we asked: what if every call were answered instantly, in the caller's own language, and turned into a clean lead on the owner's phone before the caller even hung up?

### What it does
**Ava** is a 24/7 voice receptionist for plumbing and HVAC contractors.

1. **Answers instantly** and greets the caller in English, offering Spanish ("Para español, diga español"). The caller can switch languages at any point by saying "español" or "English", or by pressing 2.
2. **Triages the problem.** Emergencies such as a burst pipe, sewage backup, a gas smell, or no AC/heat are flagged as **EMERGENCY**; everything else becomes a **routine quote** request. Ava can also answer short questions like "How much does drain cleaning cost?" by offering a free on-site estimate, without inventing prices.
3. **Captures the lead:** the caller's name, the problem, the ZIP code (spoken digits or number words, in English or Spanish), the trade, and the urgency.
4. **Follows up by SMS.** Twilio texts the caller a confirmation in their language, and texts the owner a structured "NEW LEAD" message with priority, name, service, ZIP, and a summary.
5. **Hands off to a human** when the caller asks for a person: Ava transfers the call if a transfer number is configured, or takes a message otherwise.
6. **Works in the browser too.** The live demo page runs the exact same conversation engine, shows the transcript, and renders the lead card and the SMS the owner would receive.

### How we built it
- **Twilio ConversationRelay** is the primary voice path. The number's voice webhook points to `/twiml/relay`, which returns `<Connect><ConversationRelay>` configured for `en-US` and `es-US`. Twilio handles real-time speech-to-text, natural text-to-speech, and barge-in/interruptions; our Cloudflare Worker holds the WebSocket at `/relay/ws` and handles `setup`, `prompt`, `interrupt`, and `dtmf` events, streaming back text tokens, language switches, and an `end` with handoff data when the caller wants a human (then `/twiml/relay-end` can `<Dial>` a team member).
- **TwiML `<Gather>` fallback** (`/twiml/incoming` → `/twiml/gather`) gives the same experience with speech and DTMF input on accounts where ConversationRelay isn't enabled, including free trials. Call state is carried in the action URL, so the Worker stays stateless. Voices are Polly neural voices (Joanna for English, Lupe for Spanish).
- **Twilio SMS** sends the caller confirmation and the owner lead notification through the Twilio REST Messages API. `/twiml/sms-followup` also handles inbound SMS replies.
- **Cloudflare Workers AI (Llama 3.3 70B Instruct, fp8-fast)** classifies each call into trade (Plumbing/HVAC/General) and urgency (EMERGENCY/Routine quote) and writes a short English summary, and answers simple caller questions in one spoken sentence in the caller's language. A 2.5-second timeout plus bilingual keyword rules mean that if the model is slow or unavailable, the call never stalls.
- **One conversation engine.** `turn()` in `src/worker.js` powers ConversationRelay, the TwiML Gather flow, and the browser simulator, so what judges see on the web is what callers hear on the phone.
- **Security:** optional Twilio request-signature validation (`X-Twilio-Signature`); all Twilio credentials are stored as Worker secrets, never in the repo.
- **Hosting:** Cloudflare Workers free tier, deployed with Wrangler. Total infrastructure cost: $0.

### Challenges we ran into
- **Two languages, one flow.** Detecting Spanish from short, noisy phone transcripts (and ZIP codes spoken as words like "tres cuatro siete siete dos") took careful regex and number-word handling, plus clean mid-call language switching.
- **Latency on a phone call.** A voice agent that pauses too long feels broken, so we kept the LLM calls small, capped them with a timeout, and always have a deterministic fallback.
- **Account limits.** ConversationRelay isn't available on Twilio trial accounts, so we built the TwiML Gather fallback so the product works end to end either way, and ConversationRelay can be switched on by pointing the webhook at `/twiml/relay`.
- **Emergencies vs. quotes.** Triage has to be reliable in both languages, so we combine the LLM's judgment with explicit emergency keywords.

### Accomplishments that we're proud of
- A full bilingual call flow, from greeting to SMS lead, running on a $0 stack.
- One engine serving three front ends (ConversationRelay, TwiML Gather, browser demo) with identical behavior.
- Graceful degradation: AI timeout fallback, trial-account fallback, and human handoff.
- A live, public demo anyone can try from a browser.

### What we learned
Real-world voice AI for small businesses is less about flashy conversation and more about reliability: answering fast, getting the name and ZIP right, flagging the emergency, and making sure the owner actually receives the lead. Twilio's voice and messaging pieces plus an edge-hosted model made that possible without servers to manage.

### What's next
- Keep the live ConversationRelay number, +1 (689) 210-5461, available for judges through Feb 16, 2027.
- Calendar booking and dispatch integration so Ava can schedule the visit during the call.
- Owner dashboard with call transcripts, lead history, and conversion stats.
- More languages (Portuguese, Haitian Creole) and more trades (electricians, roofers, locksmiths).
- Offer Ava as a done-for-you service for local contractors through AI Machine Solutions LLC.

### Built with
Twilio Voice · Twilio ConversationRelay · TwiML (`<Gather>`, `<Connect>`, `<Dial>`) · Twilio Programmable Messaging (SMS) · Cloudflare Workers · Cloudflare Workers AI (Llama 3.3 70B Instruct) · JavaScript · HTML/CSS · Wrangler

### Built during the submission period
Yes. This project was designed and built in December 2026, during the hackathon submission period.

---

## Demo video script (target 2:35, must stay under 3:00)

Rule reminder: show the project functioning in the **first 10–15 seconds** with a live call.

| Time | Visual | Voiceover / audio |
|---|---|---|
| **0:00–0:03** | Phone dialing the live demo line **+1 (689) 210-5461** (number shown on screen); screen shows "Incoming call". | "This is Ava, a bilingual AI receptionist for plumbers and HVAC companies." |
| **0:03–0:15** | **Live English call.** Ava: "Thanks for calling AIMS Demo Plumbing & Air. I'm Ava... Para español, diga español." Caller: "My water heater burst and there's water everywhere." Ava: "That sounds urgent. I'm flagging this as an emergency... What's your name?" | Let the live call audio play. VO over it: "A live call, answered in seconds, and it's already flagged as an emergency." |
| **0:15–0:35** | Caller gives name "Maria Lopez" and ZIP "34772". Ava confirms and says a technician will call within 15 minutes. Cut to the owner's phone receiving the "NEW LEAD" SMS: EMERGENCY · Plumbing · Maria Lopez · ZIP 34772, and the caller's confirmation SMS. | "Ava takes the name and ZIP, confirms a callback, and texts the lead to the owner, and a confirmation to the caller." |
| **0:35–1:05** | **Live Spanish call.** Caller: "Hola, se me reventó una tubería y hay agua por todas partes." Ava continues in Spanish, takes "José Ramírez" and "tres cuatro siete siete dos", closes in Spanish. Show the Spanish SMS. | "Callers can speak Spanish from the first word, or switch languages mid-call. ZIP codes work even when spoken as words." |
| **1:05–1:25** | Caller asks "How much for a drain cleaning?" then "I want to talk to a real person." Show Ava's estimate answer and the transfer/message handoff. | "Ava answers common questions without inventing prices, and hands off to a human when asked." |
| **1:25–1:55** | Browser demo at aims-voice-receptionist.lsalazar3d.workers.dev: start demo call, use a quick-reply chip, show the lead card with the AI-triaged tag. | "The web demo runs the exact same conversation engine as the phone line, so anyone can try it." |
| **1:55–2:20** | Architecture diagram from the README. Highlight: Twilio ConversationRelay WebSocket, TwiML Gather fallback, Twilio SMS, Cloudflare Workers AI Llama 3.3 70B, keyword fallback. | "Under the hood: Twilio ConversationRelay for real-time speech, with a TwiML Gather fallback. Llama 3.3 70B on Cloudflare Workers AI triages each call, with keyword rules if the model is slow. Twilio SMS delivers the lead." |
| **2:20–2:35** | GitHub repo page showing the MIT license badge; end card with "Call +1 (689) 210-5461", the demo URL, and AI Machine Solutions LLC. | "It's open source under the MIT license. Call +1 (689) 210-5461 and try Ava yourself, in English or Spanish. Never miss a plumbing or AC call again." |

**Recording tips:** record the phone calls with the call audio captured (speakerphone or call recording), use captions for the Spanish segment, keep total length under 2:45, and upload as a public YouTube video.

---

## Submission checklist
- [ ] Join the hackathon on https://twilio.devpost.com
- [x] Provision a Twilio number: +1 (689) 210-5461 on the upgraded pay-as-you-go account, ConversationRelay enabled
- [x] Point Voice webhook to `/twiml/relay` (or `/twiml/incoming` on trial); Messaging webhook to `/twiml/sms-followup`
- [ ] Set SMS secrets (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `OWNER_SMS_NUMBER`)
- [ ] Public GitHub repo with MIT LICENSE at root (prepared locally; not yet pushed)
- [ ] Record and upload the demo video (public YouTube, under 3 minutes)
- [ ] Paste title, tagline, and write-up above into Devpost; select Track 1
