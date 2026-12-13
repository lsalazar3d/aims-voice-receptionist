# AIMS Bilingual AI Receptionist: Plumbing & HVAC (Twilio Voice AI Hackathon, Track 1)

**Ava** answers a plumbing/HVAC contractor's phone 24/7 in **English and Spanish**. She triages emergencies (burst pipe, sewage backup, gas smell, no AC/heat) versus routine quotes, captures the caller's **name, problem, ZIP and urgency**, texts the caller a confirmation, and texts the owner a structured lead.

- **📞 Call the live demo phone line:** **+1 (689) 210-5461** (Saint Cloud, FL). Bilingual English/Spanish, powered by Twilio ConversationRelay. Try saying "español" to switch languages.
- **Live demo (browser simulator, same conversation engine):** https://aims-voice-receptionist.lsalazar3d.workers.dev
- **Health:** https://aims-voice-receptionist.lsalazar3d.workers.dev/health
- Built by **AI Machine Solutions LLC**, St. Cloud, FL 34772. Want it for your business? Text (407) 967-8133 · https://aimachinesolutions.com

## Architecture

```
Caller ──PSTN──> Twilio number
                   │  Voice webhook (POST)
                   ▼
   ┌────────── Cloudflare Worker: aims-voice-receptionist ──────────┐
   │ /twiml/relay     → <Connect><ConversationRelay> (en-US + es-US)  │
   │ /relay/ws        ← WebSocket: setup / prompt / interrupt / dtmf  │
   │                    → text tokens, language switch, end+handoff   │
   │ /twiml/incoming  → <Gather speech dtmf> fallback flow (trial OK) │
   │ /twiml/gather    → next turn (state carried in the action URL)   │
   │ /twiml/sms-followup → texts caller + owner; inbound-SMS replies  │
   │ /twiml/relay-end → <Dial> human transfer if TRANSFER_NUMBER set  │
   │ /api/start, /api/turn → same engine for the browser simulator    │
   │ Conversation engine: slot filling + bilingual prompts            │
   │ Workers AI (Llama 3.3 70B): triage JSON + short FAQ answers      │
   └──────────────────────────────────────────────────────────────────┘
                   │ Twilio REST Messages API
                   ▼
   Caller confirmation SMS   +   Owner "NEW LEAD" SMS
```

One conversation engine (`turn()` in `src/worker.js`) powers all three front ends, so the web demo behaves exactly like the phone line. If Workers AI is unavailable or slow (>2.5 s), it falls back to keyword rules, so calls never stall.

## 1-minute Twilio setup

1. Twilio Console → Phone Numbers → your number → **Voice configuration**:
   - **A call comes in:** Webhook, `HTTP POST`
     - With ConversationRelay enabled (this is how the live demo number +1 (689) 210-5461 is configured): `https://aims-voice-receptionist.lsalazar3d.workers.dev/twiml/relay`
     - On a free trial account (ConversationRelay isn't available there): `https://aims-voice-receptionist.lsalazar3d.workers.dev/twiml/incoming`
2. **Messaging configuration → A message comes in:** `https://aims-voice-receptionist.lsalazar3d.workers.dev/twiml/sms-followup`
3. Optional secrets (`npx wrangler secret put NAME`):
   | Name | Purpose |
   |---|---|
   | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | send the SMS confirmations |
   | `OWNER_SMS_NUMBER` | contractor's cell that gets each lead |
   | `TRANSFER_NUMBER` | live-transfer target when the caller asks for a person |
   | `VALIDATE_TWILIO_SIGNATURE=true` | reject non-Twilio requests (X-Twilio-Signature) |
   | `BUSINESS_NAME` | name Ava greets with (var) |

Trial-account note: trial accounts can only call/text **verified** numbers and play a trial preamble.

## Deploy

```bash
npm i -g wrangler   # or npx wrangler
npx wrangler deploy
```

## Test

```bash
curl -s -X POST https://aims-voice-receptionist.lsalazar3d.workers.dev/twiml/incoming -d From=+15555550100
curl -s -X POST https://aims-voice-receptionist.lsalazar3d.workers.dev/api/turn -H 'content-type: application/json' \
  -d '{"state":{"lang":"es","step":"issue"},"text":"Se me reventó una tubería"}'
```

## Devpost submission checklist (deadline Jan 25, 2027, 5:00 PM PT)

- [x] Join the hackathon on twilio.devpost.com (free Devpost account)
- [x] Twilio account (upgraded pay-as-you-go) + a Twilio phone number: +1 (689) 210-5461
- [ ] Optional: request the $25 hackathon promo code (form closes Jan 22, 2027 12:00 PM PT; not fulfilled Dec 23 to Jan 4). It's applied when upgrading the trial and unlocks ConversationRelay
- [ ] Point the number to `/twiml/relay` (or `/twiml/incoming` on trial)
- [ ] Public GitHub repo with this code + **MIT LICENSE visible in the repo's About section**
- [ ] Demo video **under 3 minutes**, public on YouTube; show a live call in the first 10 to 15 seconds (English call → Spanish call → SMS lead arrives)
- [ ] Text description (what/who/how Twilio is used) + explain it was built during the submission period
- [x] Phone number judges can dial: +1 (689) 210-5461 (keep it working through Feb 16, 2027), plus this simulator URL
- [ ] Optional architecture write-up (diagram above)
- [ ] Track: **Track 1: The Voice AI Agent**

## License

MIT © 2026 AI Machine Solutions LLC
