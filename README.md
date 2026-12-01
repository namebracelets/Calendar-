# ⚜️ French Market Foot Traffic Dashboard

A mobile-first calendar of events expected to drive foot traffic to the New Orleans French Market and the 1200 block of N. Peters St. It's a plain static site (HTML, a prebuilt Tailwind stylesheet, vanilla JavaScript) that loads nothing from other sites, and it's free to host on GitHub Pages. The only build step is rebuilding the stylesheet after changing classes (see "Security").

| File | What it is |
|---|---|
| `index.html` | The calendar vendors use |
| `admin/` | Private admin page for adding, editing, importing, and publishing events |
| `events-YYYY-MM.json` | One data file per month, e.g. `events-2026-10.json`. The admin page writes these for you |
| `events-template.csv` | Example spreadsheet layout (optional; the admin page reads most layouts) |
| `assets/` | Calendar code, shared settings (categories, colors, rounding), the importer, and the admin code |

Live site: <https://namebracelets.github.io/Calendar-/>
Admin: <https://namebracelets.github.io/Calendar-/admin/> (not linked from the calendar; bookmark it)

---

## Admin page

### First time on a device (about 5 minutes)

1. **Create a GitHub token** (a key that lets the admin page save to this repository):
   - Signed in to GitHub, open <https://github.com/settings/personal-access-tokens/new>.
   - Name it *Calendar admin*. For Expiration, choose the longest option offered.
   - Repository access: **Only select repositories**, then choose **Calendar-**.
   - Permissions → Repository permissions → **Contents: Read and write**.
   - Click **Generate token** and copy it. GitHub only shows it once.
2. Open the admin page. Your username and repository are filled in. Paste the token, choose an **admin password**, and tap **Connect**.

The token is encrypted with your admin password and saved only in that browser. It is never put on the public website. Next time, you just type your password. On a new phone or computer, repeat step 2 (you can reuse the same token if you saved it somewhere safe, or make a new one).

### Everyday use

- **Events tab:** browse by month, search, **+ Add event**, **Edit**, **Delete**, or tick several and **Delete selected**. Changes collect in a bar at the bottom. Tap **Update Dashboard** to publish them all at once, or **Discard**.
- **Import / Paste tab:** drop in a file or paste text, then tap **Check data**. It reads:
  - Excel files (.xlsx, .xls), CSV, and JSON (including the old file layouts)
  - Rows copied straight out of Google Sheets or Excel
  - Typed lines, one event per line, e.g. `Oct 18 | Saints vs Falcons | Sports | 70,000 | Caesars Superdome | 9am-11:30am`

  Column names don't need to match exactly ("Event", "Venue", "Expected Attendance", "Dates" all work). Rows it can't use are shown in red with **Fix** buttons. Choose **Replace** (swap out everything in those months, which is best for a full month's list) or **Add**, then tap **Update Dashboard**.
- Publishing saves straight to GitHub. The live calendar updates **about a minute later** while GitHub rebuilds the site.
- Every publish is saved in the repository's history, so an older version can always be recovered.
- If the token expires, log in and choose **Use a different GitHub token** to paste a new one.

Events that run across two months (e.g. Oct 30 – Nov 1) are saved into both months' files automatically.

### Data format

Spreadsheets and CSVs use one row per event, with this header (other column names are recognized too):

```
title,category,start_date,end_date,total_attendance,daily_attendance,market_visitors,daily_market_visitors,impact_window,location,proximity,listing_type,whos_coming,notes,sources
```

- `category` is one of the 9 categories. `daily_attendance` is optional (`2026-10-16:12000; 2026-10-17:13000`). If it's left blank, the total is split evenly across the days. `sources` are separated by `;`.
- **Estimated market visitors** (optional): the people likely to walk through the Farmers and Flea Market sheds during market hours because of the event.
  - `market_visitors`: the event's total. `daily_market_visitors`: per day, in the same format as `daily_attendance` (`2026-10-16:1200; 2026-10-17:1300`). If only the total is given, it's split evenly across the days.
  - `0` is a real value: that event isn't shown on that day. A blank cell means "not given."
  - In the month files the fields are `marketVisitors` and `dailyMarketVisitors`.
  - `total_attendance` and `daily_attendance` stay the event's whole crowd.
- **When a month has market figures** (any event in its file has them), that month shows the market-visitor view:
  - Badges, day totals, "Busiest" and shading use market visitors. Shading steps are 3,000+, 6,000+, 9,000+ and 12,000+.
  - The day window starts with *Estimated Market Visitors*, then *Estimated Downtown Visitors* (the day's total attendees across everything listed), hotel occupancy and weather.
  - Each event shows its market visitors and total daily attendees.
  - Months without market figures look as they always have.
- **Free-range tourists:** visitors staying downtown with no scheduled event during market hours. They come as one ordinary **Miscellaneous** row per day, titled "Free-range tourists". `total_attendance` is the number of such visitors in town; `market_visitors` is those likely to pass through the sheds.
- **Estimated hotel occupancy** goes in one extra row with the same header and **Hotel Occupancy** as its category (any capitalization). It isn't an event: it never becomes a badge and never counts toward crowd totals.
  - `daily_attendance`: one whole-number percentage (0–100) per date, e.g. `2026-10-01:51; 2026-10-02:74; …; 2026-10-31:92`.
  - `total_attendance`: the month's average. `start_date`/`end_date` give the period it covers.
  - `notes` and `sources`: how the estimate was made. They're saved with the figures.
  - The import preview shows it as one line (e.g. *Estimated hotel occupancy: Oct 1–31 (31 days), 51%–95%*).
  - **Bad entries** (not a real date, no percentage, or not a whole number from 0 to 100) don't stop the import. The good figures are published, and each bad entry is flagged:
    - The calendar shows a red **!** next to that day's date.
    - The day window explains which entry was wrong and how to fix it.
    - An entry whose date isn't a real day (e.g. `2026-10-32:40`) is shown in a red notice above that month's calendar instead.
    - To clear a flag, correct the entry in the spreadsheet and import the Hotel Occupancy row again (Add or Replace).
  - **Replace** swaps out the figures and flags for each month the row covers. **Add** sets the listed dates, clears their old flags, and leaves the other days alone.
  - See the last row of `events-template.csv` for an example.

In each month file, the admin page stores the figures as `"hotelOccupancy": { "2026-10-01": 51, … }`, with `hotelOccupancyNotes`, `hotelOccupancySources`, and any flagged entries in `hotelOccupancyIssues`. A month with figures but no events still gets a file.

## Vendor check-ins (Google Form setup)

Returning visitors get a short "how was business?" question at most once a day. The page asks once every script has loaded and the month is showing, and a page left open reloads when it's shown again on a new day. Answers are anonymous. Each one holds a random ID made once per phone, the date rated, the answer, the weekday and month, whether it was answered the same day or looking back, and the app version. There's no name, email, IP address or sales amount.

Answer codes: `1` very busy, `2` somewhat busy, `3` average, `4` somewhat slow, `5` very slow, `didn't work`.

Until the steps below are done, answers stay on each vendor's phone and the daily vendor summary stays hidden.

1. **Create the form.** Go to <https://forms.google.com> and start a blank form.
   - In **Settings → Responses**, turn off **Collect email addresses** and **Limit to 1 response**, so no sign-in is needed.
   - Add 7 **Short answer** questions, in this order: `Vendor ID`, `Date rated`, `Answer`, `Weekday`, `Month`, `Same day or looking back`, `App version`.
   - Click **Publish**, with responders set to **Anyone with the link**. Otherwise Google turns the app's answers away, and the app can't tell.
2. **Link a Sheet.** On the **Responses** tab, click **Link to Sheets** → **Create a new spreadsheet**.
3. **Get the pre-filled link.** In the form's **⋮** menu, choose **Get pre-filled link**. Type `x` in every box, click **Get link**, and copy it. Send that link to Claude Code, which will fill in the settings block at the top of `assets/checkin.js`.
4. **Add the Summary tab.** In the Sheet, add a tab named **Summary**. In cell **A1**, paste this formula. It keeps each vendor's latest answer per date, then counts answers per date. Dates and answers are read as text, so Sheets' automatic formatting can't hide any. It reads whole columns and skips the header row: the form adds each answer as a newly inserted row, which pushes a range that starts at row 2 down to row 3, so the first answer would be left out (that happened on 2026-11-30, with the first answer).

   ```
   =QUERY(SORTN(SORT(FILTER({'Form Responses 1'!A:B, ARRAYFORMULA(TO_TEXT('Form Responses 1'!C:D))}, 'Form Responses 1'!B:B<>"", ROW('Form Responses 1'!B:B)>1), 1, FALSE), 9^9, 2, 2, TRUE, 3, TRUE), "select Col3, Col4, count(Col2) group by Col3, Col4 label Col3 'Date', Col4 'Answer', count(Col2) 'Count'", 0)
   ```

   If your responses tab has a different name, change `Form Responses 1` to match.
5. **Publish only the Summary tab.** Choose **File → Share → Publish to web**. Pick **Summary** (not the whole document) and **Comma-separated values (.csv)**, then click **Publish**. Copy the link and send it to Claude Code. The tab with individual answers is never published.

How a check-in goes:
- After every report, the vendor sees "Thanks!" and is asked whether they'd like to report another day.
- **No** or the **✕** returns them to the calendar, and so does running out of unreported recent days (today plus the past 14). Earlier days can still be reported: in pick-a-day mode any day from the calendar's first month (`FIRST_MONTH` in `assets/app.js`, September 2026) through today can be tapped, with **‹** to go back a month.
- Days already reported show a ✓. Tapping one lets the vendor change their answer. The new answer replaces the old one on the phone, and the Summary formula keeps only each vendor's latest answer per day, so a change is never counted as an extra response.
- Every day from the calendar's first month through today also has a **Report how business was** (or **Change**) button in its details.

A day's details show something like "8 vendors answered: 3 very busy, 2 somewhat busy, 3 average" once at least 3 vendors who worked that day have answered. Answers that couldn't be sent (for example, while offline) are kept on the phone and retried on the next visit. Answers go one at a time, a second apart, newest first; whatever is still waiting when the calendar is closed goes on the next visit.

No answers reached the Sheet before the morning of 2026-11-30: the form wasn't taking them, and since the app can't see Google's reply, it counted each one as sent. The first time each phone opens the calendar after that fix shipped, it sends its saved answers from before then once more (`queueMissedAnswers` in `assets/checkin.js`, remembered in `fm:caughtUp`).

## The new version (live for everyone since 2026-11-30)

`assets/redesign.js` holds the new version (Adam's spec of 2026-11-28/29 and his changes through 2026-11-30). It has been live for every phone since 2026-11-30, 11:45 PM (`REDESIGN.forEveryone = true`; Adam: publish everything after the last audit, and Ask AI's first answer). Setting `forEveryone` back to `false` would return every phone to the version above except those that opened the calendar with `?try=new`; `checkin.js` then behaves exactly as before (its `hooks` stay empty).

- **Test links:** `?try=new` turns it on for that phone; `?try=new&step=2` or `&step=3` walks through it as on a second or third visit (answers and details are kept); `?try=off` turns it off. A private window with `?try=new` shows a brand-new visitor's view.
- **Visits:** a visit is the first time the calendar is opened on a new day (`fm:visits`). Vendors from before count their next visit as their second.
- **The one-time setup** (`fm:setup`): on the second visit, right after a sales report ("I didn't work" doesn't count); otherwise once, in place of the daily question, on the third. It's offered once in all; afterward YOUR DAYS → Edit my sales details opens it. Order: the offer, the recovery code (no step number), Step 1 of 3 busy and slow days (three numbers; the other two lines follow), Step 2 of 3 the week (Sunday to Saturday, Saturday fixed at 100), Step 3 of 3 who buys (three questions, arrows and "about equal"), thanks. "Later" and "Don't ask again" skip one step and say typical numbers will be used; "later" also leaves a reminder in YOUR DAYS. The ✕ ends the setup with a note about YOUR DAYS.
- **Defaults** (used until a vendor gives their own): bands 30 / 10 / 25%; the week Sun 80, Mon 60, Tue 50, Wed 50, Thu 55, Fri 70, Sat 100; who buys: women, then men; out-of-town, regional, locals; adults 26–65, retirees, young adults, families with children, teens.
- **Daily answers** show the vendor's own percentages, and answers given in this version carry the version `v2026.12`.
- **Step 2** lists Saturday (fixed at 100) at the top down to Sunday, each with an "I rarely/never work on …" box (`details.off`). Those weekdays are estimated like any other day; on them the daily question is skipped unless it hasn't been asked in over a week, when it comes once (Adam, 2026-11-30).
- **YOUR DAYS** (a button at the bottom of the calendar, always shown). Since 2026-11-30, 6:06 PM (Adam), the window shows "What your reports show" (each kind of day, and crowd size; the rainy-and-dry-days line is gone) and its links in two rows of two: Report a day and, top right, View estimated & actual sales (one line on screens 360 px wide and up; from Estimated Sales it reads View the event calendar instead), then Edit my sales details and My recovery code (Adam, 8:06 PM). The little two-week calendar ("Your next two weeks") is gone from the whole app, the thanks after a report included (Adam, 8:06 PM): the thanks now says where the report shows, with a link to the other calendar (View estimated & actual sales from the Event Calendar, View the event calendar from Estimated Sales). The thanks always asks "Would you like to share your experience from any other day?" (Adam, 2026-11-30, 9:59 PM). Yes lets any day from September 2026 through today be chosen: with a day of the past two weeks still to report, the calendar goes to this month and points at the most recent one ("Tap the most recent day you worked."); once those are all reported, it stays on the month being viewed and says "Tap any day you'd like to report." (before, the thanks then closed by itself, and YOUR DAYS → Report a day did nothing). The estimates on the Estimated Sales calendar (and the 14 days sent with Ask AI's questions) are worked out like this. Each day shows its estimated sales as + or − % of the vendor's average for that day of the week: (the day's market visitors ÷ a usual day of that weekday in the same month)^0.5 × how well the day's crowd suits the vendor's customers (typical crowd mixes by kind of listing, `PROFILES`, until the month files carry each listing's own numbers; rankings become weights from 1.15 down to 0.85) × the weather forecast (the factors from the 2026-11-30 research, by group: visitors staying in town, regional, locals, ticketed crowds; today and the next 13 days only). Rain is scored by how long and how hard it falls in market hours and how likely it is (`RAIN`, `HOUR_SHARE`, `rainLoss`): each hour's share of shoppers × its chance of rain × how hard it falls, so steady rain through most of the day gets the "steady" factors, heavy rain all day the "heavy" ones, and a short or light shower much less; heat and cold use `WEATHER` × the vendor's reports for that kind of day (each kind's own reports shrunk toward no change until it has plenty, measured against each day's crowd and observed weather, weighted 10% after 5 reports, 25% after 20 and 50% after 60, in straight lines between, then held; Adam, 2026-11-30). Tapping a day on the Estimated Sales calendar shows its methodology: the biggest crowds, the crowd's size against a usual day, who's coming, the weather and the reports, each with its effect, then a note that the forecast can change or be wrong, that a big crowd may not bring the expected sales, and that the app can't guarantee accurate predictions of revenue (Adam, 2026-11-30). Then "What your reports show" (after 10 rated days): each kind of day against the vendor's normal, crowd size and rain, each only when there are enough days. Earlier reports count too (Adam, 2026-11-30).
- **Two calendars** (Adam, 2026-11-30, 3:37 PM). The month's name and ‹ › move to the header's top-right corner, in place of "Updated …" (on narrow phones the year goes first, then the title's text gets a little smaller; "& 1200 Block N. Peters St." goes when it would push the line under the title onto two). Two tabs sit on top of the calendar in place of the line with the month's name and "Busiest": **Event Calendar** (the calendar as before, with the Categories key, framed in orange) and **Estimated Sales**: the same grid in green. Each tab is 43% of the calendar's width and keeps its calendar's colors; the calendar that isn't open sits behind, a little raised, so its top edge shows between the two tabs (green behind the Event Calendar, orange behind Estimated Sales; Adam, 2026-11-30, 6:06 PM). Both have the month buttons, ‹ › and swipes working the same, so switching looks like the same calendar changing colors and content (on phones the day squares keep their size). In each square: "Estimated" (phones: "Est.") over the estimate, then "Not Worked" for a day reported as not worked (its estimate shows too, in the square and its window; Adam, 2026-11-30, 8:06 PM), for a reported day "Actual" over the range reported in the vendor's own percentages (">30% above", "+10% to +30%", "±10%", "−10% to −25%", ">25% below"; phones: ">+30%", "+10–30%", "±10%", "−10–25%", "<−25%"), or for a day that can be reported (past days from September 2026, and today after 4 PM) "Report Sales" (or "Report" where it doesn't fit) as a blue, underlined link that opens the answers. The weather icon sits beside the date: what was recorded for past days, the forecast for today and the next 13 days, and a crossed-out icon (⛅🚫) further ahead. Tapping a square opens one window: the estimate, what was reported in a green Actual box with Change my report as a blue link inside it (or a Report sales for this day button; for today before 4 PM, a note that it can be reported after 4 PM), how the estimate was worked out ("a crowd that suits your business"; the weather's effect is "For your business", 8:06 PM) and the note. The note under the calendar reads "Estimated: anticipated sales compared to your average for the same day of the week that month. Actual: what you reported. Tap any day for details." (Adam, 8:06 PM). Since 2026-11-30, 6:06 PM (Adam) it no longer restates the estimate against a Saturday ("That's about 65…") or says "Each part multiplies the others…". Under Estimated Sales the Categories key gives way to **Ask AI** (a serif heading so "AI" isn't read as "AL", a box and a short explanation; marked "coming soon" until it's connected), with YOUR DAYS on its heading line. Choosing a day to report works the same on both calendars. app.js's `renderCalendar` and `fitToScreen` are page-wide functions; `redesign.js` replaces them on phones trying the new version, so every caller (month buttons, ‹ ›, swipes, weather, the check-in) draws the open calendar.
- **How the estimates compare days** (2026-11-30): each day against a usual day of the same weekday in the same month (the daily answers are framed that way: "a normal Monday in November"; it also keeps September and October, which list fewer everyday visitors than the later months, from reading as slow months). Past days blend the weather recorded that day with the forecast as it stood the day before (Adam, 2026-11-30, 8:06 PM: people who stayed home over a threat of rain that never came, and people caught out by rain nobody forecast). The day-before forecast comes from Open-Meteo's Previous Runs API (`Weather.loadPast`, `Weather.pastForecast`: each hour's forecast from 24 hours earlier, with the chance of rain; the last 92 days in one request, older months one at a time; kept on the phone for 6 hours; fetched only on the new version). Each group's weather factor is a mix: regional visitors 60% the forecast and 40% what happened, locals 50/50, visitors already in town 30/70, ticketed crowds 10/90 (`DAY_BEFORE`; judgment calls anchored on The Harris Poll's survey of 1,000 UK adults: 96% check the forecast before visiting an outdoor attraction, 61% decide the day before or on the day, 60% have cancelled over a poor forecast that turned out better). The reports are measured against the same blend. The day's window then gives both ("Weather that day: … The forecast the day before: … For your business, counting both: −8%."), and its note starts "This estimate takes into account both the actual observed weather and the predicted forecast for that day." Where the old forecast isn't available, a past day uses the recorded weather alone, and the note starts "This estimate takes into account the actual observed weather rather than the predicted forecast for that day." A day the vendor has reported is estimated without its own report, so "Estimated" and "Actual" can be compared fairly. A month whose calendar counts only event attendance (no market-visitor figures) gets no estimates.
- **August 2026 removed** (Adam, 2026-11-30): its calendar counted people attending events downtown rather than market visitors, so it couldn't be estimated or compared with the other months. `FIRST_MONTH` is now September 2026 for everyone, and `events-2026-08.json` is gone from the site (it's still in the repository's history).
- **Ask AI** (Adam, 2026-11-30): under Estimated Sales, one question a day per vendor (a Central-time day), answered by Claude through Anthropic's API, Claude Haiku 5.5 unless the script's `ASK_MODEL` property names another model. Tapping the box opens a window at the top of the screen (so a phone's keyboard can't cover it). The phone sends the Google script's `ask` action its anonymous ID, the question (300 characters at most) and its calendar as plain lines: the date and time, the vendor's sales details, their reports and what those show, their next 14 days (estimate, sales index, market visitors against a usual day, the biggest crowds, the weather), the estimates from there to the end of next month, and the events from today to the end of next month, day by day, with each listing's largest parts (what, where and about how many, read from the listing's notes: "Saints vs. Green Bay Packers @ Caesars Superdome ~73,200"; parts under 1,000 people and everyday visitors left out). The sales index puts every weekday on one scale (the vendor's average Saturday = 100: that weekday's figure from their week × the day's estimate), so Claude can compare days for gross sales (2026-11-30, 8:06 PM). It all comes to about 20,000 characters; the phone cuts it at a line past 27,900 and the script past 28,000. Claude has no internet access: what it knows about coming events is what the calendar lists. The script checks the vendor hasn't asked today and that the day's total for everyone (`ASK_DAILY_CAP`, 100) isn't used up, asks Claude with `ask/briefing.md` (read from the site, cached for six hours) as its instructions, keeps each question and answer in the Sheet's private Questions tab (with the model, tokens and any failure's reason), and sends the answer back. A failed answer isn't counted, so the vendor can try again. The API key is only in the script's properties (`ANTHROPIC_API_KEY`), never in the app's files. Answers are kept on the phone (`fm:asks`, the last 30) and shown as plain text; the window says they're written by Claude, an AI made by Anthropic, and can be wrong. `REDESIGN.ask = false` shows "Coming soon" instead. **Setup:** in the Claude Console (platform.claude.com), prepaid credit (auto-reload off, so spending stops when it's used up) and a Developer API key (scope: the default workspace); in the Sheet's Apps Script, the new `calendar-codes.gs`, the script property `ANTHROPIC_API_KEY`, `checkAskSetup` run once (Google asks permission to reach the API; the log should say "Ask AI works"), then Deploy → Manage deployments → Edit → New version (the link stays the same).
- **Recovery codes** need the Google script in `apps-script/calendar-codes.gs`, added to the answers Sheet (Extensions → Apps Script) and deployed as a web app (Execute as: Me; Who has access: Anyone). Its `/exec` link goes in `REDESIGN.codesUrl`; while that's blank there's no code step, no "Have you used this calendar before?" and no My recovery code. The script keeps a fingerprint of each code (never the code), one code per vendor, any code nobody else has; it brings a vendor's answers and details back after showing what the code holds; sales details are saved in the Sheet's Details tab, one row per save. Neither new tab is published.

## Weather

Each day shows a weather icon:
- **Past days:** observed conditions.
- **Today through 13 days ahead:** the forecast. Days 8–14 are marked "extended forecast, less certain."
- **Later days:** typical conditions, in a lighter shade.

Icons and the chance of rain describe market hours, 10 AM–5 PM. The day window has a link to a small weather window with morning (8 AM–noon) and afternoon (noon–5 PM) conditions, rain, high and low, wind, humidity and any National Weather Service alerts.

Sources are free and need no keys: Open-Meteo (forecast, archive, and, for the new version's estimates of past days, the Previous Runs API's day-before forecasts) and the National Weather Service. Typical conditions come from `weather-normals.json`, built once from 30 years of Open-Meteo archive data by `scripts/build-weather-normals.mjs`. To refresh it, go to the repository's **Actions** tab on GitHub, choose **Build weather normals** and click **Run workflow**. Weather is cached on the phone for about an hour. If a service is down, the calendar works without it.

## How the app behaves

- It opens on the device's current month. **◄ Last Month / This Month / Next Month ►** switch between the three months around today without reloading the page. The **‹** and **›** beside the month's name, and swiping left or right on the calendar, step one month at a time: back to the calendar's first month (`FIRST_MONTH` in `assets/app.js`, September 2026; August 2026 was removed on 2026-11-30 because its calendar counted event attendance rather than market visitors) and forward to next month, or to the month after it once its file is published (the last-Monday update publishes it a few days early; the app looks for it when someone views next month). Swipes that start at the screen's edge are left to the browser. If an older month file is ever added, change `FIRST_MONTH` to match.
- Each day shows one colored badge per category that has events, labeled `[rounded attendance] [category]`. On phones, each day shows as many badges as fit in its square (see below), plus "+X more" for any that don't. Day shading gets darker as the total crowd grows.
- **Phones (portrait):** the whole page fits on one screen, with no scrolling: header, month buttons, every week of the month and the Categories key. The day squares share whatever height is left. Each phone shares out its own screen in this order: (1) as many badges as fit, in one badge style for the month (two-line badges, one-line badges like "3K Misc", or smaller one-line text with "+X" beside the date), picking the style with the largest text among those that show the most; "+X more" counts only the badges that don't fit, and a badge takes the place of "+1 more" whenever it fits; (2) the badges and dates then grow (up to 1.5×, never wider than their square) until the busiest day is full; (3) any room still left makes the header, month title and Categories key bigger (up to 1.4×). Anything added to the page later simply leaves less room, and the same steps shrink things back to fit. If a screen can't show at least two badges a day (or a banner takes the room), the page scrolls as before, with 3 badges a day. The page is sized to the part of the screen that's actually visible and re-measured when the browser's address bar shows or hides or the phone is turned, so nothing slips under the header or below the screen. Tablets and computers are unchanged.
- Rounding: under 1,000 goes to the nearest 100 (250 → 300). At 1,000 and up it goes to the nearest thousand (12,800 → 13K).
- Tap a day or badge to see the full date, the daily totals, hotel occupancy and weather, and a folded card for each event showing its title, category and estimated market visitors that day. Tap a card ("Details ▾") to unfold the rest: first a "Who's coming" box when the event has a crowd profile (age, gender, income, stage of life, where the crowd comes from and whether it has been here before; groups separated by " • " each get their own line), then the attendance (a one-day event shows "One-day event" or, for shows, "One-day show" with its total, counted as passengers for cruise ships, visitors for tours and attendees otherwise; a multi-day event shows "This day" with the day's attendance and "Event totals" with its dates and total; an everyday-visitor listing, marked `listing_type` = `visitors` in the CSV, shows "This day" with the day's visitors and no totals line), French Market impact window, location and proximity tag. The notes, which explain how the estimate was made, and the sources stay folded under a "Methodology" link ("Notes and sources" in months without market figures). With the cards folded, the window fits on one screen, shrinking evenly (to no less than 72%) only when it has to. If it still doesn't fit, events in the same category share one card (for example "Miscellaneous: Free-range tourists, Locals and regional visitors", with the visitors added up); its details list each event under its own heading with its own estimate. When everything fits anyway, each event keeps its own card. On the smallest phones with the busiest days the window may still scroll a little. Close with ×, a tap outside the card, or Esc.
- **First visit:** a short tutorial (about 12 seconds). Its message shows in the middle of the screen for about 3 seconds, then slides to the bottom while a pointer (a drawn pointing hand on touch screens, an arrow with a mouse) moves to today's square, taps it and opens its details. Any tap or key ends it, and **How it works** by the legend replays it. Returning visitors get the vendor check-in instead, at most once a day.
- Vendors who have rated about 10 days get a **Your days** note, worked out on their phone only. It shows how their busy and slow days lined up with market visitors, weekdays, kinds of events and rain, plus upcoming days that look like their best ones. It uses every day they've rated, however long ago, opening the calendar and weather of the older months it needs. Each line needs at least 4 rated days of each kind it compares (`MIN_DAYS` in `assets/checkin.js`). The note waits until the months of all those days have loaded (it says "Looking back over your days…" meanwhile) and ends by saying how many days it's based on. The answers stay on the phone until the browser's data is cleared (Safari on iPhones and iPads also clears a site's data after 7 days of Safari use without a visit).
- If a day has an estimated hotel occupancy figure, its window shows *Estimated Hotel Occupancy: 51%* under the foot-traffic line. A day with a figure but no events still opens, showing the figure and "No tracked events".
- If a month's file hasn't been uploaded yet, the page says: *"Data for [Month Year] is currently being audited and will be available shortly."*

**When changing the code:** the script tags in `index.html` and `admin/index.html` end in `?v=…`. Change that version (for example to today's date) whenever files in `assets/` change, so phones load the new files together instead of mixing old and new copies from their cache.

To change category colors or names, edit the `CATEGORIES` list in `assets/shared.js`. To keep data files in a subfolder, set `DATA_PATH` in the same file (e.g. `"data/"`).

---

## Security

- **No outside code.** The pages load only this site's own files. Styling is a prebuilt Tailwind stylesheet, `assets/site.css`, built from `assets/site.src.css`. After adding or changing classes in the pages or scripts, rebuild it from the repository root and commit both files: `npx @tailwindcss/cli@4 -i assets/site.src.css -o assets/site.css --minify`. The Excel reader (SheetJS 0.20.3) is kept in `assets/vendor/`. Before 2026-11-06 the pages loaded Tailwind from a CDN, which took whatever version was newest, and SheetJS 0.18.5, which has two known flaws when reading crafted files.
- **Content Security Policy.** A `<meta>` tag at the top of `index.html` and `admin/index.html` lets scripts come only from this site. Connections are limited to Open-Meteo, the National Weather Service and Google Forms/Sheets on the calendar, and to the GitHub API on the admin page. Add a new service to that tag before the app uses it, or the browser will block it.
- **Admin page.**
  - It refuses to show inside another site's frame (`assets/frame-guard.js`, since GitHub Pages can't send the header that blocks framing).
  - The GitHub token is stored encrypted with the admin password: PBKDF2-SHA-256 with 600,000 rounds, and AES-GCM. Older vaults (250,000 rounds) are upgraded on the next unlock.
  - It locks itself after 30 minutes without use, but not while there are unpublished changes.
  - Use a fine-grained token limited to this repository (Contents: read and write) with an expiration date.
- **Visitors' devices** keep only a random anonymous ID, their own check-in answers, the demo-seen note, and cached weather and summaries. There are no cookies, analytics or ads.
- **Check-ins.** Publish only the Summary tab of the Google Sheet to the web, never the entire document. The tab with individual answers stays private.

## Data audit checklist (for whoever compiles each month)

**Check these sources**
- **Conventions:** MCCNO calendar (mccno.com), New Orleans & Company Meeting Planner Guide, hotel event registries (Hilton Riverside, Marriott Canal, Sheraton, Hyatt Regency).
- **Cruise Ships:** Port NOLA cruise terminal schedule (portnola.com), CruiseMapper/CruiseDig, Viking Mississippi, and American Cruise Lines docking schedules.
- **Stadiums & stages:** Caesars Superdome, Smoothie King Center, Saenger Theatre, Mahalia Jackson Theater, Fillmore NOLA, House of Blues.
- **Tour groups & charters:** GroupTrips.com, Peoria Charter, Miller Travel, Military Reunion Network, Diamond Tours.
- **Permits & safety:** City of New Orleans One Stop Shop (special events, closures, second lines), NORTA service alerts & detours, NOPD special event and traffic advisories.
- **News & culture:** WWL-TV, WDSU, Fox 8, NOLA.com/Times-Picayune, Biz New Orleans, New Orleans CityBusiness, City Press Office, Ready.NOLA.gov, OffBeat, WWOZ community calendar, French Quarter Journal.

**Leave these out**
- ✖ Elementary/primary (K–5) field trips. Include middle school, high school, and college charters **only** if their itinerary has a window at the market.
- ✖ Daily hop-on/hop-off buses and routine city walking tours.
- ✖ Steamboat NATCHEZ and Creole Queen daily departures.
- ✖ Private second lines that start or march more than 2 blocks from the Flea/Farmers Market sheds. Major public French Quarter parades (Krewe of BOO!, Krewe du Vieux, Barkus, etc.) are always included.
