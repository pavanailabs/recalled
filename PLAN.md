# Recalled: build plan for Build Break week 3

**Deadline:** Monday, January 4, 2027, 1:29 PM IST. Target: everything done by the night of January 3.

## What it is

Recalled tells you whether something you own, sell or lend has been recalled, and keeps watching after you ask.

- **Households (free):** build a list of what you own by voice, photo or Gmail order confirmations. Get a text when one is recalled, with what to do and what you are owed.
- **Resale shops (paid):** check each item at intake and get a dated certificate. Scan the shop's online catalogue or inventory sheet.
- **Daycares (paid):** room-by-room list, staff roles, a compliance log and a monthly signed report.

## Three answers, decided by code

| Answer | When |
|---|---|
| Recalled | The model code on the item equals a code found word for word in the recall notice, after normalising case and punctuation |
| Possible | The brand or product name matches but no code does. The app shows the notice's own photos and the codes to look for, and a person decides |
| No match | Nothing in these lists on this date. The screen and the certificate never say "safe" |

A model may suggest candidates. Only code can say "Recalled".

## Findings that shape the design (checked December 29)

- The US product, vehicle and food recall services all answer without a key.
- The product feed has 10,144 recalls from 1973 to December 2026. Its structured model field is empty in every one, so model codes have to come from the description text.
- The plain-code rules find at least one model code in 48% of recalls (4,868 of 10,144, measured by `npm run measure` on December 29). The rest can only ever be "Possible", which is why that answer exists. An earlier quick count of 65% also counted serial and lot numbers.
- Read by hand on December 29: in a fresh sample of 50 notices with codes, 44 had every code right, 5 had at least one wrong code and 1 had a code cut short. In 40 notices with no code found, about 4 list a code the rules missed.
- A short code such as "1000" is used by more than one maker, so it means "Recalled" only when the item's name also names the maker.
- 8,519 recalls carry photos, which the "Possible" screen will show.

## Scope for week 3

- **In:** consumer products.
- **Out, decided December 29:** vehicles. The public VIN decoder names a 2019 truck "Silverado", and the public recall service lists nothing under that name but 10 recall campaigns under "Silverado 1500", so a plain lookup would answer "no match" for a truck with 10 recalls. The service that checks one VIN against open recalls is not in the public API.
- **Out:** food recalls, the "find a dealer" feature, the Calendar booking for a car repair, anything that submits a form without the user pressing the button.

## Status, December 31

Built and run on this machine: checking, the watch list with live alerts, the replay, shelf checks with a printable record, the health address, and hosting on Convex. Sentry is live, and a fire drill raised its alarm. AssemblyAI is live too. Built but never run with a real key: Hedra, Firecrawl. Not started: WorkOS, Composio, Photon, Mastra, Anchor Browser, Revyl. Live since December 31 at https://resolute-gazelle-790.convex.site, with Sentry and AssemblyAI switched on. `SUBMIT.md` lists what is left.

## Partners and what each one does

| Partner | Role | Condition |
|---|---|---|
| Convex | Matching in transactions, live alerts, feed crons, text search, health address, hosting | Built and live |
| Sentry | Cron monitor on feed checks, uptime monitor, one trace from the button to the partner, "wrong answer" reports, errors from the feed and the matcher. No session replay: a record's page address is all it takes to read it | Live, except the uptime monitor. Free plan has 1 cron and 1 uptime monitor |
| AssemblyAI | Say what you own; hands-full shelf checks | Live |
| Hedra | Vision model reads the model code off a label photo | Built, waits for a key. The person confirms the code that was read |
| Firecrawl | Turns a shop's web page into a shelf check. The recall feed already carries the remedy | Built, waits for a key |
| WorkOS | Optional account, so a list survives the browser. Never in front of a check | Not started. The Convex CLI sets it up once the project has a Convex account |
| Composio | Gmail order confirmations, Google Sheets inventory | None |
| Photon | Alerts and checks by text | Channels available on the free credit not yet checked |
| Mastra | Agent that turns speech, emails and listings into brand, model and date, and asks for the label when needed | Dropped if it reduces to a single model call |
| Anchor Browser | Fills the maker's remedy form and stops before submit | Dropped with its feature if unreliable |
| Revyl | Tests the phone flow on a cloud phone | Listed as a test tool only |

A partner goes in `hackathon.md` only after its code has run against the live service.

## Build order

| When | Step | Needs keys |
|---|---|---|
| Dec 29 to 30 | 0. Project setup, Build Break skill. 1. Core: schema, feed load, code extraction, matcher, measured test, first screen, on a local backend. Done December 29, with the watch list, live alerts and rate limit from step 3 | No |
| Dec 31 | 2. Voice in, label photo, remedy text, Sentry monitors and tracing | AssemblyAI, Hedra, Firecrawl, Sentry |
| Jan 1 | 3. Accounts and roles, shelf check with certificate, compliance log, alert workflow | WorkOS |
| Jan 2 | 4. Gmail and Sheets, text channel, the agent, catalogue scan | Composio, Photon, an LLM key or Hedra |
| Jan 3 | 5. Remedy form, phone test, deploy, film, README, build log, post text | Anchor Browser, Revyl |
| Jan 4 | Submit by 1:29 PM IST | |

**Cut order if time runs short:** remedy form, catalogue scan, Gmail, monthly report. Steps 1 and 2 are never cut.

## Proof to produce

- A fixed test set built from real recalls: items that should match, and look-alikes (same brand, different code) that must not come back as "Recalled".
- Share of recalls that yield a code, and a hand-checked sample of those codes.
- Time from photo to answer, from Sentry traces.
- A "Review it in two minutes" path with no sign-up, and a list of what is faked or not yet working.

## What only you do

- Create the partner accounts and put each key into Convex yourself. Keys are never pasted into chat or files.
- Approve anything public or paid: the GitHub repo, the live deployment, extra Sentry monitors (about $0.78 to $1.00 each a month), any Hedra wallet top-up.
- Commits and pushes to the private repo happen after each finished step, as agreed on December 29. Making the repo public is still yours to do.
- Publish the post and press submit.

## Costs

Expected $0 to $25. Not yet checked: Composio, Photon, Anchor Browser, Revyl. Checked December 31: Sentry free plan, AssemblyAI free allowance with no card, Firecrawl 1,000 free credits a month with no card, WorkOS sign-in free up to 1 million users.

Convex Free plan: the full recall list is about 36 MB of documents before indexes, against 500 MB. One check reads about 27 KB, against 1 GB a month, so roughly 40,000 checks a month.

Every paid call has a cap for the whole app per day: 400 voice, 200 photos, 8 web pages (`convex/limits.ts`).

Hedra, from its public model list on December 29: a prepaid wallet in US dollars, separate from Studio subscription credits, which do not pay for API calls. Vision model `glm-5.3` costs $1.40 per million input tokens and $4.40 per million output; `glm-5.3-flash` costs $0.15 and $0.50. Speech model `elevenlabs-flash-v2` costs 10 cents per 2,000 characters. Estimate for the week: about $4, so $10 in the wallet is enough. Not checked: the smallest amount the wallet accepts, and how many tokens one photo counts as.

## Submission checklist

- [ ] Registered on the Luma page, https://luma.com/convex-h7da
- [ ] App uses Convex
- [ ] App uses at least one partner, proven in source or config and not only in the README
- [ ] Public GitHub repo
- [ ] Live URL that works
- [ ] Build log, `hackathon.md`, at the project root
- [ ] Post on X or LinkedIn tagging @convex and the partners used
- [ ] Signed in and submitted at https://buildbreak.sh/submit

## Not confirmed

- Whether Sentry's library runs inside a Convex action. Check-ins work over plain HTTP either way.
- Daycare inspection duties outside Illinois.
- How well a vision model reads small label print.
