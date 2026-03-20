# BotForge — Go-to-Market Strategy & Launch Playbook

## Positioning

**Tagline:** "Discord bot hosting that just works."

**One-liner:** BotForge is to Discord bots what Railway is to web apps —
managed hosting purpose-built for the Discord developer community, with
one-click deploy, auto-restart, real-time logs, and token vault security.

**Against existing options:**
- vs. Railway/Heroku: Cheaper for bots (no $5/app minimum), Discord-specific UX
- vs. VPS (DigitalOcean, Linode): No sysadmin required, auto-restart included
- vs. Replit: Real container isolation, no cold starts, production-grade
- vs. Glitch: Doesn't go to sleep, doesn't have the 5-min idle timeout

---

## Pricing Strategy

| Tier     | Price  | Target User                                  |
|----------|--------|----------------------------------------------|
| Free     | $0/mo  | Students, hobbyists, first deployment        |
| Hobby    | $5/mo  | Active hobbyist with 2-3 bots                |
| Pro      | $15/mo | Bot developer serving real communities       |
| Business | $49/mo | Bot-as-a-service developers, multiple guilds |

**Unit economics (per bot @ Pro tier, shared infra):**
- Cost to run 1 bot (1GB RAM, 0.25 CPU on spot): ~$0.40/mo
- Pro tier: $15/mo ÷ 10 bots = $1.50/bot revenue
- **Gross margin per Pro slot: ~$1.10/bot = ~73%**
- Break-even: ~15 Pro subscribers covers baseline infrastructure

**Upsell hooks:**
- Free→Hobby: "You've hit your 1-bot limit"
- Hobby→Pro: GitHub deploy + webhooks gating, 99.9% SLA
- Pro→Business: Custom runtimes, SLA contract, priority support

---

## Go-to-Market: Phase 1 — Discord Community (Month 1-2)

### Target Communities (Discord servers to join and engage authentically)
```
Servers with >10k members in the bot dev space:
- Discord.js Official (discord.gg/djs)          ~90k members
- Discord.py (discord.gg/dpy)                   ~40k members
- Nextcord (discord.gg/nextcord)                ~15k members
- Programming Hub                               ~200k members
- The Coding Den                                ~50k members
- Programmer's Hangout                          ~60k members
- Discord Bots (bot listing sites have servers) ~varies
```

### Tactical Steps

**Week 1: Soft launch**
1. Register in each target server as a regular member
2. Answer bot hosting/deployment questions helpfully (without pitching)
3. Build reputation as someone who knows hosting

**Week 2: Value-first content**
Post these in relevant channels (#showcase, #help, #resources):
- "How to host your Discord bot for free in 2025 (comparison guide)"
- "Why your Discord bot keeps going offline and how to fix it"
- Screenshots of the deploy flow — make it look stupidly simple

**Week 3: Direct launch**
- Post in #showcase channels with a short demo video (screen recording, 90 seconds)
- "Built a hosting platform specifically for Discord bots — free tier, one-click deploy. Looking for beta feedback."
- Offer the first 50 signups a free Hobby upgrade for feedback

**Week 4: Referral loop**
- Add "Hosted on BotForge" branding to the free tier (unobtrusive, can be removed on paid)
- Offer: "Refer 3 paying users → get 1 month Pro free"

---

## Go-to-Market: Phase 2 — SEO & Content (Month 2-4)

### Target Keywords
```
High intent, low competition:
- "discord bot hosting free"          (3.6k/mo, low comp)
- "host discord bot 24/7 free"        (2.9k/mo, low comp)
- "discord bot hosting cheap"         (1.8k/mo, low comp)
- "discord.py hosting"                (800/mo, very low comp)
- "discord.js bot hosting"            (600/mo, very low comp)
- "how to keep discord bot online"    (2.1k/mo, low comp)
```

**Content pieces to create immediately:**
1. `/blog/discord-bot-hosting-comparison` — compare all options (BotForge ranks itself fairly but wins on ease)
2. `/blog/how-to-host-discord-js-bot` — step-by-step tutorial ending in BotForge deploy
3. `/blog/discord-py-bot-hosting-guide` — same for Python
4. `/blog/why-your-discord-bot-keeps-going-offline` — targets the pain point directly
5. `/docs/getting-started/nodejs` — tutorial in official docs

### YouTube (high ROI for this niche)
- "Host your Discord bot for FREE — No VPS needed" (target: 50k views)
- Target channels: Bot development tutorials, Discord communities

---

## Go-to-Market: Phase 3 — Bot Listing Sites (Month 2+)

**List BotForge itself** as a tool/resource on:
- top.gg (Discord Bot List) — submit as a resource
- discordbotlist.com
- discord.bots.gg

**Partner with popular Discord bots:**
- Approach bot developers in the top 500 on top.gg
- Offer: "We'll host your bot for free if you add a `!botforge` or `/hosting` command"
- 10 bot partnerships = exposure to millions of Discord users

---

## Go-to-Market: Phase 4 — Paid Acquisition (Month 3+)

Only start paid when:
- Free → paid conversion rate is >5%
- Monthly churn is <8%
- You have testimonials

**Channels:**
- Reddit ads targeting r/discordapp, r/Discord_Bots (CPMs are very cheap)
- Google Ads on exact-match bot hosting terms
- Discord ads (if/when available)

---

## First 100 Customers Playbook

```
0-10 users:   Personal network. Tell every Discord developer you know.
              Post in your own server. DM bot developers directly.

10-25 users:  Discord server posts. Do NOT automate this.
              Personally respond to every signup. Get on calls.
              Ask: "What almost stopped you from signing up?"

25-50 users:  Product Hunt launch. Time for Tuesday 12:01am ET.
              Ask your 25 users to upvote. Aim for top 5.

50-100 users: Reddit posts in r/discordapp, r/learnprogramming
              Title: "I built a hosting platform for Discord bots [OC]"
              Show the product, not just the URL.
```

---

## Discord Server (Required from Day 1)

Create discord.gg/botforge:
- #announcements — deployment status, feature releases
- #support — direct support channel
- #showcase — users show what they built
- #feedback — feature requests, bugs
- #status — automated uptime alerts

**Why this matters:**
- Discord developers are on Discord all day
- Support via Discord is 10x faster feedback loop than email
- Server members = social proof for new signups

---

## KPIs to Track Weekly

| Metric                  | Target (Month 3) |
|-------------------------|-----------------|
| Signups                 | 500+            |
| Free→Paid conversion    | 8%+             |
| MRR                     | $500+           |
| Monthly churn           | <10%            |
| Bots deployed           | 200+            |
| Discord server members  | 300+            |
| P99 deploy time         | <120s           |
| Bot uptime (platform)   | >99.5%          |
| Support response time   | <4h             |

---

## Launch Day Checklist

- [ ] DNS configured (botforge.io, api.botforge.io)
- [ ] SSL certificates provisioned
- [ ] Stripe products created (Hobby, Pro, Business price IDs)
- [ ] First owner account created with `role = 'owner'`
- [ ] Platform settings seeded in DB
- [ ] Discord support server created with webhook
- [ ] Status page live (statuspage.io or betterstack.com)
- [ ] Error alerting to owner Discord (PagerDuty or Grafana alerts)
- [ ] Backup verified: pg_dump runs and restores cleanly
- [ ] Rate limiting tested
- [ ] Deploy flow tested end-to-end with a real Discord bot
- [ ] Landing page copy reviewed
- [ ] Product Hunt scheduled

---

## Financial Projections (Conservative)

```
Month 1:   20 users,   2 paid  → $10 MRR
Month 2:   80 users,   12 paid → $100 MRR
Month 3:   200 users,  35 paid → $350 MRR
Month 4:   400 users,  70 paid → $800 MRR
Month 6:   800 users,  160 paid → $1,800 MRR
Month 12:  3000 users, 600 paid → $7,500 MRR

Infrastructure costs at Month 12 (Hetzner):
  3-node k3s cluster:   ~$60/mo
  Postgres (managed):   ~$30/mo
  Redis:                ~$15/mo
  R2 storage:           ~$5/mo
  Total infra:          ~$110/mo

Gross margin at Month 12: ($7,500 - $110) / $7,500 = 98.5%
```

---

## Competitive Moat (Long Term)

1. **Network effects**: Discord developers talk to each other. Word-of-mouth is strong.
2. **Switching cost**: Once bots are deployed + configured, moving is painful.
3. **Community**: Discord server becomes a community, not just a support channel.
4. **Discord-specific features**: Token vault, webhook management, guild-specific deploys —
   hard to get from generic platforms.
5. **Data**: After 12 months of crash data, resource usage patterns, you can offer
   better auto-scaling and recommendations than anyone else.
