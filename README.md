# Recalled

**Live:** https://resolute-gazelle-790.convex.site

Tells you whether something you own, sell or lend has been recalled in the United States, and keeps watching after you ask.

Type what it is and the model number on its label. You get one of three answers, from the official notices of the US Consumer Product Safety Commission:

- **Recalled:** the number you gave is written in a recall notice. The page marks the place, says what to do and who to contact.
- **Possible match:** the name or number is close, but that proves nothing. You get the notice and its photos to compare.
- **No match:** nothing in the list matched today. It never says "safe".

Plain code decides, never an AI model.

A shop or daycare can check a whole shelf and finish with a dated record that can be printed and can no longer be changed.

## Review it in two minutes

No sign-up is needed.

1. On the first page, press **Anker power bank**. It is recalled, and the notice adds that only some serial numbers are affected.
2. Press **The same, one digit off**. It is no longer "Recalled".
3. Press **Replay a real recall**. About five seconds later a real 2025 notice arrives on your list, with no reload.
4. If you have Telegram: under **Things you are watching**, press **Alert my phone**, send the code to the bot, then replay the recall again. The alert arrives in the chat. You can also send the bot a product, such as `DeWalt saw blade DWA11060`.
5. Open **Check a shelf**, start one, add two things, and press **Finish and get the record**.
6. On **Check a shelf**, press **Use our sample shop page**, then **Read the page**. Three of its eight things are recalled. Any public page that lists products works too.
7. Open **How it works** to see which partner services are switched on in this copy.
8. Under **Things you are watching**, open **Pass it on** on something you added. The link runs the same check for the next owner, and does not carry your list.

## What it uses

|            | Role                                                                                                                                                       | Code                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Convex     | Stores each notice and finds its model numbers in one transaction, matches every new notice against every list, live alerts, the daily feed check, hosting | `convex/`                              |
| Sentry     | Cron check-ins around the daily feed, errors, one trace from the button to the partner's answer, reports of wrong answers                                  | `convex/sentry.ts`, `src/telemetry.ts` |
| Photon     | Carries each alert to a Telegram chat linked to the list, and answers a product sent there, through its Convex component                                   | `convex/phone.ts`, `src/Phone.tsx`     |
| AssemblyAI | Say what the thing is instead of typing                                                                                                                    | `convex/listen.ts`, `shared/spoken.ts` |
| Firecrawl  | Reads the products off a shop's web page into a shelf check                                                                                                | `convex/site.ts`                       |

All of these are switched on in the live copy. In your own copy, each partner feature is off, and hidden on the page, until its key is set.

## What is staged, and what is not working yet

- **Staged:** "Replay a real recall" delivers a real notice at a staged time, to your list only. It is labelled as a replay.
- **The sample shop page** is made up, and says so. The recalls it matches are real.
- **A shop's page** takes half a minute or more to read, and one check takes the first 60 products. It says how many were left. The live copy reads at most 8 pages a day, to stay within free credits.
- **Voice** has been tried live with a computer voice only: six of six items came back right.
- **Phone alerts use Telegram only.** The chat has to write first, so nobody is messaged without asking. Tried live by one person, on December 31, 2026: linking, a replayed alert and a check by message. An alert sent days after linking has not been seen yet.
- **Chat messages are stored** in this app's database along with who sent them, and are not deleted automatically.
- **No accounts.** A list belongs to one browser, and clearing its data loses the list.
- **About half of all notices print no model number,** so for those the answer can only be "Possible match".
- **Not covered:** vehicles, food, medicines, and recalls in other countries.

## How well it matches

Measured on all 10,144 notices from 1973 to December 2026:

| Test                                          | Result                                                        |
| --------------------------------------------- | ------------------------------------------------------------- |
| 1,000 real items, number retyped, maker named | 1,000 "Recalled"                                              |
| 951 look-alikes, one character off            | 0 "Recalled"                                                  |
| 400 items by name only, no number             | The right notice is first for 347 and in the top five for 389 |
| Notices where a model number was found        | 4,868 of 10,144                                               |

The first two use numbers found by the same code, so they test the lookup, not whether every number was read correctly. In 50 notices read by hand, 44 had every number right.

`npm run measure` and `npm run measure:search` repeat these.

## Run it

```bash
npm install
npx convex dev                                          # one terminal
npm run dev:web                                         # another terminal
npx convex run feeds:backfill '{"fromYear": 1973}'      # loads every notice
npm test
```

Optional keys, set on the Convex deployment with `npx convex env set NAME`: `SENTRY_DSN`, `ASSEMBLYAI_API_KEY`, `FIRECRAWL_API_KEY`. Phone alerts need four: `PHOTON_PROJECT_ID`, `PHOTON_API_KEY`, `PHOTON_WEBHOOK_SECRET` and `TELEGRAM_BOT`, with a Photon webhook for `message.received` pointed at `/api/photon/webhook`.

`npm run deploy` builds the site and puts it and the backend on Convex. `/api/health` answers 503 when the recall list is more than two days old.

This site is not run or endorsed by the agency.
