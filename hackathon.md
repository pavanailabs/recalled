# Hackathon log

- **Project:** Recalled
- **Event:** Build Break
- **What it does:** Tells you whether a consumer product has been recalled in the United States: type what it is and the model code on its label, and it answers "recalled", "possible" or "no match" from the official recall notices, with the notice, its photos and what to do. It can keep watching the item and alert you when a later notice matches it. A shop or daycare can check a batch of things and get a dated record of the check.
- **Live app:** https://resolute-gazelle-790.convex.site
- **Repo:** https://github.com/pavanailabs/recalled
- **Frontend:** Convex static hosting
- **Convex deployment:** https://resolute-gazelle-790.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/static-hosting, @convex-dev/workpool, @photon-ai/convex
- **Partner stack:** convex, firecrawl, photon, assemblyai, sentry
- **Convex features:** schema, tables, indexes, full-text search, queries, mutations, actions, crons, scheduled functions, HTTP actions, realtime queries, typed environment variables
- **Auth:** none
- **AI models:** universal-3-6-pro (AssemblyAI)
- **Started:** 2026-12-29T07:13:21Z
- **Last updated:** 2027-01-01T06:27:29Z

## Partner evidence

- **Convex:** stores every recall notice and the model codes found in it, checks an item against them inside one mutation and writes each check down, loads the feed by action a year at a time through the scheduler, re-reads it daily by cron, and searches notice names with a full-text index. Watched items and their alerts are live queries; each saved notice queues a matching job in its own transaction, run through the workpool component, and the rate-limiter component caps the public check (`convex/schema.ts`, `convex/recalls.ts`, `convex/check.ts`, `convex/match.ts`, `convex/watch.ts`, `convex/shelf.ts`, `convex/feeds.ts`, `convex/crons.ts`, `convex/convex.config.ts`, `convex/limits.ts`, `convex/pools.ts`, `convex/http.ts`, `src/Check.tsx`, `src/Watching.tsx`, `src/Shelf.tsx`, `src/Record.tsx`)
- **Firecrawl:** reads the products off a shop's web page into a shelf check, each with its brand and number; a product or number the page does not print is thrown away (`convex/site.ts`, `src/Shelf.tsx`)
- **Photon:** its Convex component receives and sends the messages of a Telegram chat. A one-time code from the page links a chat to a watch list; after that a matching notice is sent there, and a product sent to the chat gets the same check as the page. Sending is scheduled after the alert is saved, so a failed message cannot lose it, and one that never goes out is reported to Sentry (`convex/phone.ts`, `convex/convex.config.ts`, `convex/http.ts`, `convex/watch.ts`, `src/Phone.tsx`)
- **AssemblyAI:** writes down a spoken item in one request, listening for the makers recalled most often and the ones in the newest notices; plain code then splits it into a name and a model number for the person to correct (`convex/listen.ts`, `shared/spoken.ts`, `src/Assist.tsx`)
- **Sentry:** a cron monitor watches the daily read of the recall feed and raises an issue when it fails or never runs; errors from Convex functions, traces of what people press, and "This answer looks wrong" reports go to the same project. Convex sends over plain HTTP, the browser through the React SDK, with list keys and record addresses removed first (`convex/sentry.ts`, `convex/feeds.ts`, `convex/watch.ts`, `src/telemetry.ts`, `src/Monitor.tsx`, `src/Wrong.tsx`, `shared/scrub.ts`)

## Log

### 2026-12-29 - 4f35e5c
First working version, started from Convex's React and Vite starter. Type an item
and the code on its label and get one of three answers. Only a code written word
for word in a notice can make it "recalled"; a close name is "possible", and the
page shows the notice's own photos (`convex/check.ts`, `shared/codes.ts`,
`src/App.tsx`). The model codes are found by plain code in the same transaction
that saves each notice (`convex/recalls.ts`). Loaded all 10,144 notices of the US
product recall feed, 1973 to December 2026, into a local Convex backend; nothing
is deployed. A script measures the rules on the whole feed: 994 of 1,000 real
items with a retyped code came back "recalled", and 0 of 957 look-alikes with a
code one character off did. Those codes come from the same extractor, so this
tests the lookup, not whether every extracted code is right; about half the
notices list no model code at all (`scripts/measure.ts`, `tests/`). Convex
features: schema, indexes, full-text search, queries, mutations, actions, cron,
scheduled functions, realtime query.

### 2026-12-29 - 1cf7e21
Read notices by hand against the codes the rules found, and fixed the rules. In a
fresh sample of 50 notices, 44 had every code right, 5 had a wrong code and 1 had
a code cut short; three of those mistakes were fixed afterwards. The rules no
longer take year ranges, battery ratings, phone numbers or sizes for codes, and
"model numbers starting with 3RC" is kept as part of a code, which can only ever
answer "possible" (`shared/codes.ts`, `tests/codes.test.ts`). A short code such
as "1000" belongs to more than one maker, so it now answers "recalled" only when
the item's name names the maker too (`convex/check.ts`). Each notice records
which version of the rules read it, and loading the feed again re-read all
10,144 on the local backend (`convex/recalls.ts`, `convex/schema.ts`). Measured
on 1,000 real items: 1,000 "recalled" with the maker named; with no maker named,
817 "recalled" and 183 "possible"; 0 of 951 look-alikes "recalled". The rules now
find a model code in 4,868 of the 10,144 notices (`scripts/measure.ts`).

### 2026-12-29 - ee60938
A check can now be kept. "Keep watching this" saves the item to a list with no
account, and the list shows what matches each thing, live (`convex/watch.ts`,
`src/Watching.tsx`). Every notice the feed saves queues a job, in the same
transaction, that matches it against the watched items; the jobs run four at a
time through the workpool component (`convex/recalls.ts`, `convex/pools.ts`).
Run locally: with one real notice removed, the item was saved as a possible
match, and loading that day's notices from the feed put a "recalled" alert on
the open page with no reload. The public check is now limited per device and
overall by the rate-limiter component; of sixteen checks sent at once from one
device, ten passed and six were refused (`convex/limits.ts`, `convex/check.ts`).
A shop or daycare can now check a batch of things and finish to get a record:
each line is checked and written in one transaction, finishing closes the check
for good, and anyone with the record's address can read it without learning
whose it is (`convex/shelf.ts`, `src/Shelf.tsx`, `src/Record.tsx`). Run in the
browser: three things gave recalled, possible and no match, and the record showed
the same three lines. Not checked: a phone-width screen and the printed page.
Convex features: registered components, scheduled jobs through a workpool,
realtime queries.

### 2026-12-31 - 75c0c83
Better matching for people who type only a name. Plurals and two-letter makers
such as HP now count, and the maker a person names ranks first. A small table
holds the words matching needs, so a check opens at most five full notices
(`convex/match.ts`, `convex/schema.ts`). On 400 name-only searches the right
notice came first in 347 and was among the five shown in 389, and a check read 27
KB at the median (`scripts/measure-search.ts`). A notice often covers only some
serial numbers or dates, so its own sentence saying so now appears under
"Recalled" (`shared/codes.ts`). "Replay a real recall" delivers one real notice to
one browser's list, live, and changes nothing for anyone else (`convex/watch.ts`,
`src/Watching.tsx`). Checked the pages at phone width and the record on paper.

### 2026-12-31 - 25e96c8
Wrote four partner features. None has run with a real key, so none is in the
partner stack yet, and the page hides each one until its key is set
(`convex/features.ts`). Sentry: check-ins around the daily feed read, errors, one
trace from a button press to a partner's answer, and reports of wrong answers
(`convex/sentry.ts`, `src/telemetry.ts`). AssemblyAI: say the item, and plain code
turns "A one two six three" into A1263 (`convex/listen.ts`, `shared/spoken.ts`).
Hedra: a vision model reads the number off a label photo for the person to
compare (`convex/label.ts`). Firecrawl: a shop's web page becomes a shelf check,
keeping only what the page prints (`convex/site.ts`). Each paid call is capped per
device and per day (`convex/limits.ts`). Tested with made-up replies, then run
locally with a made-up key: the last three services refused it, the page said
so, and a stand-in Sentry server received the errors, traces and check-ins with
no list key or record address in them. A health address answers 503 when the
recall list is two days old (`convex/http.ts`). The built site was served by the
local Convex backend; nothing is deployed. Convex features: HTTP actions, typed
environment variables, static hosting component.

### 2026-12-31 - live
Went live on Convex, site and backend together, through the static hosting
component (`convex/convex.config.ts`, `package.json`). Loaded all 10,144 notices
from the agency's feed into the live database in 54 yearly reads, none failed
(`convex/feeds.ts`). Run on the live site: the five examples answered in under
half a second each, the replayed notice reached the open page in about five
seconds, and a shelf check of three things became a record. A shelf check whose
web page read dies can now still be finished (`convex/site.ts`). Before going live,
one real notice was removed locally and read again from the feed, and its alert
arrived through the job queue. No partner key is set on the live site yet, and the
daily feed check has not yet been seen running on its own schedule.

### 2026-12-31 - Sentry live
Switched Sentry on for the live site and ran a fire drill: one deliberately
failed feed check (`convex/feeds.ts`). Sentry created the cron monitor from the
check-in and raised an issue for it. The real daily check, run by hand after
that, read 54 notices and turned the monitor healthy again. A check on the live
page showed up as a trace, and a test "This answer looks wrong" report arrived,
though Sentry's filter put that test message in Spam (`src/telemetry.ts`,
`src/Wrong.tsx`). Not yet seen: a check-in from the schedule itself.

### 2026-12-31 - AssemblyAI live
Switched voice on for the live site. Six spoken items, read by a computer voice,
all came back with the right name and model number in 1.4 to 1.8 seconds, such as
"D W A one one zero six zero" as DWA11060 and "C M twelve hundred" as CM1200
(`convex/listen.ts`, `shared/spoken.ts`). Then the page's own button was pressed in
a browser fed one of those recordings: both boxes filled and the check answered
"Recalled" (`src/Assist.tsx`). Not tried yet: a real person, an accent, or a noisy
room.

### 2026-12-31 - Firecrawl live, Hedra out
Switched on reading a shop's web page (`convex/site.ts`). On the live site, a real
resale shop's stroller page became 41 checked products in 24 seconds, and its
Stokke, Mockingbird and Thule items lined up with those makers' own recalls. The
first try had also tied one maker's stroller to another maker's recall, so when a
page prints a product's brand, a match by name alone now needs a notice that
mentions that brand; possible matches on that page fell from 24 to 15
(`convex/match.ts`). A slower page timed out at one minute and now gets two. One
check takes 60 products, and the page and the record say how many more were not
checked. Added a Sentry uptime monitor on the health address; its first checks
passed. Took out the Hedra label photo before it ever ran with a key: it filled
the same two boxes as voice and typing. Not yet judged: how many of the 15
possible matches a shopkeeper would find useful.

### 2026-12-31 - ea4dc26, Photon live
Alerts showed only on the page, so a person had to come back to learn of a
recall. Now a Telegram chat can be linked to a watch list with a code that works
once, for ten minutes (`convex/phone.ts`, `src/Phone.tsx`). On the live site a
real chat was linked, a replayed recall reached it, and "DeWalt saw blade
DWA11060" sent to the bot came back "RECALLED" with what to do. Photon accepted
each of the three messages on the first try, 0.5 to 1.8 seconds after it was
queued. The first attempt had got no answer: the message was sent before Photon
had finished connecting the bot. Tested with signed messages in code but not yet
live: STOP, wrong and used codes, floods, and a message Photon refuses
(`tests/phone.test.ts`). Not yet seen: an alert sent days after linking.

### 2026-12-31 - Sample shop and demo video
Added a made-up shop page with eight things on it, so anyone can try the shelf
check without finding a shop first (`public/sample-shop.html`, `src/Shelf.tsx`).
On the live site it came back 3 recalled, 1 possible and 4 with no match. Recorded
a demo of just under two minutes on the live site; `media/script.md` has the words
and says what was arranged for the camera, such as the replayed recall and the cut
waiting time. The voice is made with ElevenLabs and is not part of the app.

### 2026-12-31 - New interface
Redesigned every page. The first screen is now a dark studio in which twelve real
recalled products hang, cut out of the photos in their own recall notices; picking one
checks it (`src/Things.tsx`, `src/Check.tsx`). An answer changes the light on the page,
and a matched number is shown letter by letter against the notice. Dark is the default,
with a light look that is remembered; a finished record stays black on white
(`src/index.css`, `docs/design-system.md`). A new live query shows the newest notices
(`convex/recalls.ts`, `src/Latest.tsx`), and the partner logos are the official files.
Checked in a browser at 1440, 390 and 360 pixels, by keyboard and with reduced motion;
measured text contrast is at least 5 to 1 in both looks. The rules that decide an answer
did not change.

### 2026-12-31 - Commercial
Replaced the demo video with an 84-second commercial for the new look. The sets are 3D
scenes rendered by code, with real captures of the app fixed to the phone and laptop in
every picture. The product, makers and recall notices in it are invented and were loaded
only into the backend on this computer; the app matched them with its normal code. The
phone notification is a drawing with the app's real alert text, and the shop's products
were entered by a script instead of being read by Firecrawl. `media/script.md` has the
words and the full list. Also remade the thumbnail and app image, and stopped a long shop
address from breaking in the middle of a shelf's heading (`src/Shelf.tsx`).

### 2027-01-01 - Pass it on
Someone asked under the post whether the alerts can go with a stroller when it
changes hands. Each watched thing now has a "Pass it on" link that carries its name
and any model number, and never the list's key. Opening it runs the check, so recalls
already out show at once, and the new owner can keep watching it on their own list.
The product is taken out of the address before anything goes to Sentry
(`shared/pass.ts`, `src/Watching.tsx`, `src/Check.tsx`, `shared/scrub.ts`,
`tests/pass.test.ts`). Tested, and tried in a browser against the backend on this
computer, then put on the live site, where a passed-on link opened, ran its check and
could be watched and copied.

### 2027-01-01 - No list left out of a new notice
A new notice was matched against at most 50 watched items for each model number and
100 for each name search, across everybody's lists, so with enough people watching,
some would never have been told. It now reads every watched item, a page of lists at
a time through the workpool, and puts each to the same rule that answers a check. A
list is never split between pages, so its phone still gets one message. Tests with 120
and 1,203 lists got 100 alerts before and all of them after (`convex/watch.ts`,
`tests/watch.test.ts`, `tests/phone.test.ts`). The work now grows with the number of
watched items, which would need another way before reloading the whole archive for
very many lists. Put on the live site the same day.
