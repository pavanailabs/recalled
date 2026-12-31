# Steps to submit

Closes Monday, January 4, 2027, 1:29 PM IST. Only ticked steps are done.

## 1. Go live

- [x] Logged in to Convex
- [x] Live since December 31: https://resolute-gazelle-790.convex.site
- [x] All recall notices loaded

## 2. Switch the partners on

Make each account, then run its command in your own terminal, in this folder. It asks for the key, so the key never appears in the command or in chat.

| Order | Account | Command | Cost checked December 31 |
|---|---|---|---|
| 1 | Sentry: new project, type React. Copy its DSN | `npx convex env set --deployment resolute-gazelle-790 SENTRY_DSN` | Free plan |
| 2 | AssemblyAI | `npx convex env set --deployment resolute-gazelle-790 ASSEMBLYAI_API_KEY` | Free allowance, no card |
| 3 | Firecrawl | `npx convex env set --deployment resolute-gazelle-790 FIRECRAWL_API_KEY` | 1,000 free credits a month, no card |

- [x] Photon project, Telegram bot, key and webhook set, and tested live, December 31. The Photon key expires in 90 days
- [ ] Phone alerts: try `STOP`, the page's **Open Telegram and press Start** button, and one alert on a later day
- [x] In Sentry, an uptime monitor for `https://resolute-gazelle-790.convex.site/api/health`
- [x] Sentry key set, December 31
- [x] AssemblyAI key set and tested live, December 31
- [x] Firecrawl key set and tested live, December 31
- [x] Fire drill, December 31: `npx convex run --deployment resolute-gazelle-790 feeds:drill` sends one failed check, and an issue should appear in Sentry. Take a screenshot. The next daily check, 9:00 PM IST, clears it
- [x] Each one is run once on the live site, then added to `hackathon.md` and the README

## 3. Enter

- [ ] Register at https://luma.com/convex-h7da
- [x] GitHub repo public: https://github.com/pavanailabs/recalled
- [x] Demo video, captions, thumbnail and app image made, in `media/`
- [ ] Upload `media/recalled-demo.mp4` to YouTube with the text below
- [ ] Publish the post
- [ ] Sign in and submit at https://buildbreak.sh/submit, with `media/app-image.png` as the app image and the YouTube link as the demo video

## YouTube

Files: `media/recalled-demo.mp4`, captions `media/recalled-demo.srt`, thumbnail `media/youtube-thumbnail.png`. Set it to Public or Unlisted, so the judges can open it.

Title:

> Recalled: is something you own recalled? (Convex Build Break)

Description:

> Recalled checks the model number on a product's label against more than 10,000 US recall notices, then keeps watching and sends an alert to Telegram. Shops can check a whole page of stock and print a dated record.
>
> Try it: https://resolute-gazelle-790.convex.site
> Code: https://github.com/pavanailabs/recalled
>
> Built for Build Break with Convex, Sentry, Photon, AssemblyAI and Firecrawl.
>
> Consumer products only; not vehicles, food or medicines. Notes: the recall alert is a replay of a real June 2025 notice, the shop is a made-up sample, the Sentry alarm is from a fire drill, and a few seconds of waiting are cut. The paid plan is planned, not on sale. The voice is AI-generated.

## Post

Keep only the partners that are switched on.

Short, for X (under 280 characters with a link):

> Is something in your home recalled? Recalled checks the model number on the label against every US consumer product recall since 1973, then keeps watching.
>
> Built for Build Break with @convex, Sentry, Photon, AssemblyAI and Firecrawl.
>
> https://resolute-gazelle-790.convex.site

Long, for LinkedIn:

> Is something in your home recalled? Recalled checks the exact model number on the label against every US consumer product recall notice since 1973, and tells you when it is not sure. Then it keeps watching, because most recalls come after you buy.
>
> Built for Build Break with @convex. Photon sends the alert to your Telegram chat. Sentry raises an alarm if the recall feed ever goes quiet. AssemblyAI lets you say the model number, and Firecrawl checks everything on a shop's web page.
>
> https://resolute-gazelle-790.convex.site

Look up each partner's handle on X or LinkedIn before posting; only @convex was given by the event.
