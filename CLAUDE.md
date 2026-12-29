# Build Break by Convex

This folder is for one app entered in this challenge. Everything below comes from the official pages, read on December 25, 2026, unless a line says otherwise. The official page wins if it now says something different.

**Official page:** https://buildbreak.sh/

## How to work in this folder

1. Open the official page first. New prizes unlock every Monday, so check the current week, its prizes and its closing time, and tell the user what changed.
2. Before writing any code, propose a few project ideas of your own. For each, say what it does, which partner tools it uses and why they fit, which prizes it could compete for, what it costs to run, and which week's deadline is realistic.
3. Wait for the user to choose. Do not scaffold, install or build anything until they have.
4. After the choice, write a short plan with the submission checklist below in it, then build.
5. Start from an empty project. An app begun before December 14, 2026 cannot be entered.
6. The user does these personally: signing in, creating accounts, accepting terms, publishing the social post and pressing submit. Prepare the text and stop there.
7. Ask before anything that costs money or makes something public, including a public repo or a live deployment.
8. Never print, log or commit keys, tokens or passwords, and never open `.env` files to look for them. Use no employer or client code or data.
9. Never claim a feature works unless you ran it. List a partner only if the code really uses it.

## At a glance

- **Build:** any new app that uses Convex and at least one partner tool. There are no themes or prompts.
- **Next deadline:** Monday, December 28, 2026, 1:29 PM IST (week 2).
- **Final deadline:** Saturday, January 16, 2027, 6:30 AM IST (week 5).
- **Entries:** one app per person or team per week.
- **Prizes:** hardware, cash and credits every week, then a Grand Prize.

## Dates

Each week unlocks on Monday at 9:00 AM Pacific, which is 10:30 PM IST.

| Week | Dates | Closes (Pacific) | Closes (IST) |
|---|---|---|---|
| 1 | Dec 14 to 20 | Over | Over |
| 2 | Dec 21 to 27 | Sun Dec 27, 11:59 PM | Mon Dec 28, 1:29 PM |
| 3 | Dec 28 to Jan 3 | Sun Jan 3, 11:59 PM | Mon Jan 4, 1:29 PM |
| 4 | Jan 4 to 10 | Sun Jan 10, 11:59 PM | Mon Jan 11, 1:29 PM |
| 5 | Jan 11 to 15 | Fri Jan 15, 5:00 PM | Sat Jan 16, 6:30 AM |

Winners are announced on Friday, January 22, 2027.

## Rules

- Use Convex and at least one partner from the list below.
- The app must be new. The FAQ says an app started before December 14 can't be entered.
- Solo, or a team of two at most.
- One submission per person or team per week. You can enter every week, and the same app can be entered again in a later week.
- A submission can be edited until its week closes.
- AI coding agents are expected. The site gives a setup prompt for them, and no rule limits AI use.

## Submission checklist

- [ ] Registered on the Luma page, https://luma.com/convex-h7da (one team member is enough)
- [ ] App uses Convex
- [ ] App uses at least one partner, proven in source or config and not only in the README
- [ ] Public GitHub repo
- [ ] Live URL that works
- [ ] Build log, `hackathon.md`, at the project root
- [ ] Post on X or LinkedIn tagging @convex and the partners used
- [ ] Signed in and submitted at https://buildbreak.sh/submit

Three points where the official sources differ:

- **Luma registration:** the Luma page lists it as the first step. The site's own steps don't mention it. Do both.
- **Build log:** the site and the Luma page say to include one. The Build Break skill calls a committed log "recommended, not required". Include it.
- **Social post:** the Luma page asks for it. The site's FAQ doesn't mention it. Prepare it.

## Prizes

The site says over $20,000 in total. The Luma page says over $18,000 in one place and $20k in its title.

- **Grand Prize:** a Mac mini and a $500 cash gift card, according to the Luma page.
- **Rules:** one prize per project, not per person. A weekly winner can still win the Grand Prize but not another weekly prize with the same app. If a prize can't be shipped, you get a gift card of the same value. Each partner contacts its winners directly.
- **For everyone who signs up:** Daytona $100, Anchor Browser $100 and Photon $100 in credits, sent by email.

Week 2 prizes:

| From | Prize |
|---|---|
| Hedra | Mac mini |
| Sentry | Glow skateboard |
| Convex | Teenage Engineering EP-1320 |
| WorkOS | M5Stack Stopwatch |
| AssemblyAI | ESP32-S3 voice board, and $100 in credits |
| Mastra | 6 months of the Teams plan |
| Treg | $200 in credits |
| Supermemory | 3 months of the Scale plan |
| Composio | 6 months of Pro, and credits |
| Entire | $100 in credits and a $75 gift card |
| Instabox | $100 Builder plan |
| Firecrawl | 3 months of the Standard plan |
| Git Cafe | 6 months of the Team plan |
| Photon | $300 for the winning team |

Prizes for weeks 3 to 5 stay locked until their Monday.

## Judging

No criteria or weights are published. The FAQ says: "Judges and agents look at each repo and project to confirm the app uses the Build Break partner stack." Nearly all the judges listed on the site come from Convex and the partner companies.

Approved projects appear in the gallery: https://buildbreak.sh/gallery

## Eligibility

- 18 or older.
- Employees of Convex or a partner, and their immediate family, can't enter.
- Not open in Quebec, Russia, Crimea, Cuba, Iran, North Korea, Syria or other countries on the US OFAC list. India is not named.

## Official setup prompt

The site asks builders to give this to their coding agent. Run it after the user has chosen an idea:

```text
Set up this project for Build Break (https://buildbreak.sh).

1. Read the Build Break skill at https://github.com/waynesutton/buildbreak/blob/main/skills/buildbreak/SKILL.md and save it with its two reference files into .agents/skills/buildbreak/ (or .claude/skills/buildbreak/ for Claude Code):
   - https://raw.githubusercontent.com/waynesutton/buildbreak/main/skills/buildbreak/SKILL.md
   - https://raw.githubusercontent.com/waynesutton/buildbreak/main/skills/buildbreak/references/log-format.md
   - https://raw.githubusercontent.com/waynesutton/buildbreak/main/skills/buildbreak/references/partners.md
2. Follow SKILL.md. If this folder has no app yet, help me start a Convex app. If it has one, create or update hackathon.md at the project root from the evidence in this repository.
3. Do not commit or push anything. Show me hackathon.md when done.
```

A new Convex app starts with `npm create convex@latest`.

What the skill expects of `hackathon.md`:

- A header with project, event (`Build Break`), what it does, live app, repo, frontend, Convex deployment, components, partner stack, Convex features, auth, AI models, started and last updated.
- A partner evidence section: one line per partner, ending with the files that prove it.
- A log of dated entries, oldest first, based on real commits.
- No keys, email addresses or personal data.

## Partners and docs

Use the id in the `Partner stack` field of the log. Convex is the host and is always required.

| id | Docs | Docs for agents |
|---|---|---|
| convex | https://docs.convex.dev | https://docs.convex.dev/ai/overview |
| workos | https://workos.com/docs | https://workos.com/docs/agent.txt |
| firecrawl | https://docs.firecrawl.dev | https://docs.firecrawl.dev/ai-onboarding |
| daytona | https://www.daytona.io/docs | https://www.daytona.io/docs/en/agent-skills |
| treg | https://treg.to/docs | https://treg.to/skill.md |
| photon | https://photon.codes/docs | https://photon.codes/docs/skill.md |
| composio | https://docs.composio.dev | https://docs.composio.dev/docs/agent-setup |
| mastra | https://mastra.ai/docs | https://mastra.ai/docs/develop |
| assemblyai | https://www.assemblyai.com/docs | https://www.assemblyai.com/docs/coding-agent-prompts |
| revyl | https://docs.revyl.com | https://docs.revyl.com/agents/skills |
| supermemory | https://supermemory.ai/docs | https://supermemory.ai/docs/agents-and-mcp |
| entire | https://docs.entire.com | https://docs.entire.com/learn/skills-overview |
| sentry | https://docs.sentry.io | https://docs.sentry.io/ai/agent-setup/get-started |
| instabox | https://instabox.sh/docs | https://instabox.sh/llms.txt |
| hedra | https://www.hedra.com/docs | https://www.hedra.com/docs/llms.txt |
| anchorbrowser | https://docs.anchorbrowser.io | https://docs.anchorbrowser.io/skill.md |
| gitcafe | https://git.cafe/docs | https://git.cafe/docs/agent-workflows.md |

The packages and settings that count as proof for each partner are in `partners.md`, linked in the setup prompt. More partners may be added, so read the current copy.

## Accounts and costs

- Signing in to Build Break needs GitHub or Google. Continuing accepts Convex's terms and privacy policy.
- **Convex Free plan:** 1 million function calls, 0.5 GB of database storage and 1 GB of file storage, with hard caps instead of extra charges. Convex's AI Gateway is not on the Free plan. Pricing: https://www.convex.dev/pricing (stored copy from December 24).
- Partner tools have their own accounts, limits and prices. Check each one before relying on it.

## Rights and licence

- Terms: https://www.convex.dev/legal/tos
- The terms leave your data yours, and let Convex use feedback you give. Delaware law applies.
- The event pages don't ask for a particular code licence and don't say who owns entries. The repo must be public.

## Other official links

- FAQ and rules: https://buildbreak.sh/faq
- Page as Markdown: https://buildbreak.sh/index.md
- Summary for agents: https://buildbreak.sh/llms.txt
- Full guide for agents: https://buildbreak.sh/llms-full.txt
- Luma page: https://luma.com/convex-h7da
- Event repo: https://github.com/waynesutton/buildbreak
- Community and Discord: https://www.convex.dev/community

## Not confirmed

- Judging criteria and weights
- Prizes for weeks 3 to 5
- Whether a missing social post counts against an entry

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
