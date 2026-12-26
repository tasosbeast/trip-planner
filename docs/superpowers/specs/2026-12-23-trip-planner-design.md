# Trip planner: design and build plan

## Context

You want an app for planning trips and holidays visually. Today, planning information is scattered, routes are hard to judge, trip cost is unclear, and there is no view of holidays across the year. The project folder is empty, so this is a new build.

**Success:** you and your travel companions open one trip on a computer or phone, see each day on a map, find every booking there, know the cost and who owes whom, and see how trips fit your year.

### What you decided
- Main screen: map + day-by-day plan
- Several people edit the same trip
- Computer and phone matter equally
- Web app + Supabase, chosen over an offline-first app (complex sync) and a phone app + website (two interfaces)
- Free OpenStreetMap-based maps, chosen over Google Maps (richer, but needs a payment card)
- Budget with totals and who owes whom
- Year view with trips, leave days and public holidays
- Dark, futuristic look: night-blue map with 3D buildings, luminous day lines, translucent plan panel, Geologica typeface
- Every leg between stops shows its transport mode, as an icon in the list and on the map; walks are dotted lines
- Every leg shows an estimated travel time, in the list and on the map, with a total per day

- "Plan my days": add everything you want to do, and the app sorts it into days that make sense in time and distance
- A reminder on any day with no place chosen for lunch or dinner

### My calls: please check these
- **Sign-in is email + password, and invites are links you send yourself.** Supabase's built-in email only reaches project team members. A forgotten password is replaced through an emailed link, so going online needs an email service, and the app's address in the allowed redirects. Changing the password signs out other devices.
- **One currency per trip.** Foreign costs are entered already converted.
- **Everyone in a trip can edit it.** Only the owner can delete it, manage invites or remove people.
- **The map shows straight lines, and follows the roads only on the way to the stop you choose** (walking, cycling, driving). Their times and distances are always along the roads. Other journeys are straight lines with approximate distances. A link to Google Maps gives public transport and traffic.
- **Offline is read-only:** previously opened trips stay readable, but map tiles and attachments may not load.
- **Simultaneous edits to the same item:** the last save wins.
- **Leave days are private** to each person.

### Not in this version
Booking flights or hotels, reviews, AI suggestions, app stores, bank payments, chat, splitting costs with people who have no account.

## What you'll see

1. **Trips:** cards with cover, dates, countdown and people. Create a trip or join by link.
2. **Trip > Plan:** days on the left, map on the right. On a phone, a Plan/Map switch.
   - Search for a place or click the map, then add it to a day or to Ideas.
   - Drag to reorder or move between days; a "Move to" menu does the same for touch and keyboard.
   - Numbered pins and lines use the day's colour. Selecting a stop highlights its pin, and vice versa. Pins that cover each other on screen, stays included, become one with their number. Pressing it zooms in until they come apart, or opens a list when they are in the same place. A stop chosen on the map does not move the map.
   - Each day shows its approximate distance and planned cost.
   - Item types: sight, food, stay, transport, other. Fields: time, notes, link, booking reference, planned cost, files. Stays can span nights; transport has a start and an end.
3. **Trip > Budget:** budget against planned and actual spending, by category and day. Record who paid and how it is split (equal or custom), with suggested settle-up payments.
4. **Trip > People:** members, create/copy/revoke invite link.
5. **Year:** 12 months with trip bars, leave days, public holidays and remaining allowance. Country and allowance are set on the same page.

### Plan my days
- Works from the places in Ideas and the trip's length. It groups nearby places into the same day, orders each day to avoid doubling back, and fills it up to a realistic length.
- The days themselves form one route: each starts near where the last one ended, going by hotels, tickets and stops with a fixed day. A day that still starts 50 km or more away says so.
- A day out counts the way back to where you sleep. A place too far from every stay is kept in Ideas with the reason, or, if it already had a day, goes on the least bad one with a warning.
- Each place has a visit duration, with a default by type that you can change. Travel time is estimated from distance and transport mode, and the mode is suggested (walk when close).
- Places with a set day or time stay where they are. Meals keep a gap at lunch and dinner time.
- Long trips get a few good days out rather than one stop on each, first on the days with a hotel nearby. Days gone by are skipped only while the trip is under way; dates in the past are pointed out.
- Whatever does not fit stays in Ideas, with the reason. You see a preview and choose whether to apply it; applying can be undone.
- It is a calculation in the app, not AI: free, instant and repeatable. Free map data has patchy opening hours, so it does not promise a place is open.

### Sharing
- One open invite link per trip. It lasts 14 days, and a new one replaces it. The secret sits after the `#` of the address, only its hash is stored, and it is shown once.
- Removing someone also turns off both links. People who leave can return with a link that still works.
- The person invited sees the trip's name, dates and who invited them before joining. After that they see and change everything, tickets and files included.
- A separate view link shows the trip without an account and changes nothing. It works until the owner turns it off, makes a new one or removes someone.
- The view link shows days, stops, stays and tickets with times and addresses. The database names each field it sends, and leaves out booking references, costs, notes, links, files, ideas and people. The trip itself is not kept on the viewer's device, only roads and weather already looked up.

### Weather
- Open-Meteo, free without a key for non-commercial use, up to 10,000 requests a day per address. Everything about it is in `src/services/weather.ts`, so another provider can take its place, which charging for the app would require.
- The next 16 days have a forecast, shown on each day and on Today. Days further ahead show once per area what the last five years were like around that time, and say "Usual for this time of year".
- Each is a small card: a sign for the sky, a bar from lowest to highest on one scale for every trip, and drops for rain. A screen reader hears one sentence instead.
- A day belongs to the area of its stops, or else of the bed, or else of the day before. Only that area, rounded to about 10 km, and the time of year are sent.
- The packing list offers a rain jacket, sunscreen or warm clothes to suit. The weather is kept for reading offline, and nothing waits for it.
- The browser tests never ask the real service.

### Trying it with others
- Send feedback is on the front page and in the menu of a trip. It keeps the words, the kind of page and the device, never the trip. Twenty a day per person.
- Whoever runs the app reads it at `/feedback`, from a button on the front page that also counts what is new. The database keeps who that is in `private.app_owners`, which nothing in the app can change, and answers nobody else. It is not kept on the device. `npm run feedback` shows the same in a terminal.
- Until the app can send emails, whoever runs it makes a link for someone who forgot their password. The person chooses the new password alone. The link is used only on a press, because chat apps open links to show a preview, and its secret part is never sent to the server that hosts the app.

### Against misuse
- Anyone can make an account, so the database limits what one person can store: 50 trips, 2000 stops, 500 stays and tickets, 2000 expenses, 2000 things to pack, 50 people on a trip, and 100 files of 100 MB together. What is on a trip counts for its owner, files count for whoever added them. Requests at the same moment wait for each other, so they cannot slip past a limit. The app shows the reason as the database gives it.
- Signing up, signing in and asking for a password email carry a proof from Cloudflare Turnstile that this is not a robot, once `VITE_TURNSTILE_SITE_KEY` is set. Supabase checks the proof. Most people never see it.
- "Continue with Google" shows once `VITE_GOOGLE_SIGN_IN=yes`. Google proves whose email it is, so someone who forgot their password gets back in without any email from the app. An invitation waits in the tab meanwhile, and its secret part does not go to Google.
- Accounts with a password never prove their email, so a stranger could make one with yours. The first time Google opens an existing account, its password, other ways in and open sign-ins end, and its trips stay. A device that was open at that moment can still read for up to an hour, until its pass runs out.
- Order when turning Google on: first the database change, then Google in Supabase, then the app with the setting.
- Order when turning the robot check on: first the app with the site key, then the secret key in Supabase. The other way around nobody could sign in.

### Deleting an account, and privacy
- Anyone can delete their own account at `/account`, after seeing which trips go and typing their email. The app deletes files through the storage service first, then `delete_account` deletes the trips they made and the account. It refuses while files are left, since nobody could reach those afterwards.
- On trips of others, shared costs stay so that the sums are right. The person becomes "Deleted account", a new nameless profile for each trip, which goes when the trip does. Stops, bookings and notes they added there stay, files they added go.
- Everyone can always open and delete files they added themselves, also after leaving a trip.
- `/privacy` can be read without an account. It lists what is kept and which service gets what. When the app keeps something new or asks another service, that page changes too. `VITE_CONTACT_EMAIL` adds an address to it.

### Numbers for who runs the app
- `/numbers` shows how many people joined, made a trip, planned 5 stops, came back, and use each part. `app_numbers` gives counts only, refuses everyone but the owner, and leaves the owner out. "Came back" means a sign-in was used 12 hours or more after joining, so it misses someone who signed out and stayed away, and can miss a short visit.

### Packing list
- One list for the trip, opened from the bar at the top, or from More on a phone. Each thing has one person who brings it, or nobody yet, and is ticked off when packed. What everyone needs, such as a passport, is added once for each person.
- What you add is yours at first. Usual things are offered in groups (what suits the weather, documents, clothes, health and care, devices), one by one or a whole group with one press, until you have them. The groups are open on an empty list and folded on one with things.
- Changes show at once and are taken back if they fail. Everyone on the trip can change the list, and a view link does not show it.
- Things of someone who left go back to "Nobody yet".

### Budget
- The budget is set, changed and removed on this page as well as with Edit trip. Until there is one, the page asks for it.
- Planned costs come from stops with a day and from bookings. An expense for one of them is a full payment, which ends its planned cost whatever it came to, or a partial one, which leaves the rest planned. There can be several. An amount below what is left starts as partial, and the person can change that.
- An expense and its shares are saved together, and the database refuses shares that do not add up. Odd cents go to the first people in a fixed order.
- "Who owes whom" suggests at most one payment fewer than the people involved. Recorded payments are notes: the app moves no money.
- Money is shown only once saved, unlike stops. Everyone on the trip can add, change and delete expenses.

### Front page
- A dotted map of the world shows every trip's places and tickets with both ends placed. Pointing at a trip in the list picks it out on the map.
- The trip you are on, or else the next one, comes first: a countdown, or today's plan, with how many days have no plan and how many nights no bed. A night on the way needs no bed.
- Finished trips show their days, stops and flights.
- The next trip's plan is loaded here, so it can be read offline without opening it first.

### Today

- On the days of a trip, "Open the trip" opens Today: what is next and when to leave, what comes later, tonight's bed, and what was earlier. The plan is one tap away.
- It goes by the clock and the plan. Where you are is not used here, so the way is counted from the stop before, or from where you slept.
- "Leave by" is for a time you set. Without one, the time is an estimate and says "about". Flights are met 2 hours before, ferries 30 minutes, trains and buses 15.
- Until 5 in the morning, an evening with a stop after midnight is still the same day.

### Walking there

"Start walking" on Today, for a stop you walk to, opens `/trips/:tripId/walk/:placeId`: the next turn in words with its distance, a map that follows you with the way ahead pointing up, and what is left. Tonight's stay has "Walk there" too.

- Walking only. Driving, cycling and public transport go to Google Maps, which knows traffic and departures.
- It works while the app is open. The screen is kept on where the browser can; there is no voice and nothing in the background.
- The way comes from the same route service, one question when you start and one when you have been off the way for 8 seconds (30 m plus what the position may be wrong by), at most every 20 seconds. If a new way does not load, the old one stays.
- Turns within 18 m of each other are told as one, by the direction you end up going, since a phone cannot tell them apart.
- You are there within 25 m of the place, or at the end of the way if the place is farther from any path. The position is then no longer read.
- A position known only to more than 200 m starts nothing.
- Where you are stays on the device, except for those questions, and is not kept there. It is not shared with the people on the trip.

### The plan on a small screen

- The days come first: a small title, one row with the search and a plus for stays, tickets and pins, and one row of tools. On the trip, the plan opens at the day it is.
- What belongs to the search ("Add to", the results) lies over the plan while the search is used, so nothing moves under the finger.
- A chosen stop is one card: when you arrive and how long you stay, then what is wrong next to the button that fixes it, then the facts, then the actions in one row.
- Times are always written as 24 hours. The browser's own time field follows the device and may say 04:00 PM, so fields take text: 16:00, 1600, 930 or 9.
- A missing meal is one quiet line.

### Riding there

"Start the ride" on Today, for a stop you reach by bus, metro, tram, train or ferry, opens `/trips/:tripId/ride/:placeId`: the walk to the stop, which line to take and towards where, how many stops are left, and the walk from the last stop.

- One question to Transitous when you start, from where you are: which journey of the chosen kind gets there first now. "Leaves at" says "by the timetable", unless the time comes from the vehicle itself. A new question only when you press "New way from here".
- Without a position, a connection or an answer, the typical journey of the plan can be used instead, without a time.
- You say when you are on board. If you forget, it is noticed once you have moved 250 m along the line.
- Stops are counted by your position on the line. Where none arrives for 45 seconds, such as underground, the time goes on from the last one, and every number says "about".
- "Get off next" one stop before, "Get off now" within 80 m. Phones that can, vibrate. It never moves on by itself: you say that you got off.
- Farther than 250 m from the line it says so, since you may have passed your stop.
- It works while the app is open and the screen is on. A page the phone closed picks up where it was, for 4 hours. What it keeps for that is the journey, not your position.

### Calendar and PDF

A page that only shows the trip, like a calendar: `/trips/:tripId/calendar`, also in the example and behind view links.

- On a computer, days stand side by side in rows of seven, with stops and tickets at their time. What overlaps shares the width. A set time that falls while an earlier stop is still going on gets a warning, also in the plan and in Plan my days. A suggested time uses the same usual visit lengths as the calendar, but only what is certain (lengths you gave, and the way) can refuse a time you choose. A night flight is cut at midnight and continues the next day.
- On a phone all days are in one row, three at a time, to swipe through. The hours stay at the side and the dates at the top. Down is the page itself, as on every other screen, so a swipe down flows the same. During the trip it starts at the day it is.
- Stays, and tickets without a time, are above the hours.
- A time nobody set is worked out from the stops before it. It says "about" and has a dashed edge.
- Pressing a stop or booking opens it in the plan.
- "Print or save as PDF" opens the browser's own printing. On paper it is white, A4 landscape, with one row of days on each page.

### Getting around a trip

- On a phone a bar at the bottom holds Today (on the days of the trip), Plan, Map and Budget, on every screen of the trip. Wider screens have one row at the top, in the same place on every screen: Your trips, Today, Plan, Budget, Packing and Calendar. The map is always beside the plan there.
- The top of the plan is short, so the days start high: search, "Stay, ticket or pin", "Plan my days" and the opening hours to check. People, Edit trip and Delete trip are under "More".

### The first time

- The first plan opened on a device starts with a look around in four steps: adding places, the days, "Plan my days", and the map. Each lights up the part it is about. Skip or Escape ends it.
- It is shown once on each device, and again from "Show me around" under "More".

- A new trip begins with three steps above its days: how you get there, where you sleep (not on a trip of one day) and what you want to see. Each opens where it is done and ticks itself off.
- When all are there but the days are empty, they point to "Plan my days". They leave once the plan is under way (six stops on the days), on the first day of the trip, or with Hide, which is kept on the device.

### Google Maps links

- A Google Maps link pasted in the search adds its place. The same works where a stay, a journey or a meal asks for a place, and a stay cannot be saved with a link as its name. Links from the website hold the exact position, which is kept.
- Links shared from a phone hold only the name, the address and a number for the place. The number gives an area that can be some kilometres off, so it only limits the search in OpenStreetMap: first by name, then by street. A place found only by its street says so.
- A place that is not found is never put at a guessed position. It keeps its name and address without a location.
- Browsers may not see where a short link leads, so `/api/map-link` opens it: a Cloudflare Worker online, Vite on this computer. It accepts only the code of a Google Maps link and answers only with a Google Maps address.
- Nothing else is read from Google: no reviews, photos or opening hours.

### Phone and offline
- The app can be installed. A new version waits until you choose to reload.
- Trips, budgets and years you opened are kept on the device and can be read offline, also after the sign-in has run out. Nothing can be changed offline. An open form stays open.
- Map areas you looked at while signed in are kept too. Files need a connection.
- Signing out removes all of it from the device. So does losing access to a trip, the next time the trip list loads.

### Year
- Each trip shows how many working days have no leave yet: weekends (Saturday and Sunday) and national holidays do not count. Holidays of only some regions are shown but not counted.
- One button marks leave for a whole trip. Days can also be marked one by one, full or half. Changing or deleting a trip leaves marked days as they are.
- A year without its own allowance uses the latest earlier one. Unused days are not carried over.
- Only the country and the year go to the holiday service.

### Stays and tickets
- Hotels, flights, trains, buses, ferries and car hire are bookings with real dates, separate from stops. Moving the trip does not move them; ones outside its dates are marked.
- A stop that is a place to stay asks for its nights, when it is added to a day, when its kind is chosen, and on the stop itself. Saving them makes it a stay with what was written on the stop, and moves its payments along. Until then it remains a stop, and among the ideas it is only a possibility.
- Each shows on its days, and stays also on the map. All are listed together with their total cost, which is not part of the day totals.
- Files (PDF, JPEG, PNG, WebP, HEIC, up to 10 MB) are private to the trip's members and open through links that last 5 minutes.
- Bookings are shown only once saved, unlike stops, because people rely on them while travelling.

- Journeys with both ends placed are drawn on the map along the shortest path over the globe. The map switches between the whole journey and the destination; choosing a stop goes to the destination.
- Airports come from a list inside the app (see NOTICE.md). Stations and ports come from the place search.
- A PDF added to a new flight or stay is read in the browser to fill in flight number, airports, dates, times and booking reference. Only fields the person has not touched are filled, and what is not found is left alone. Photos and scans are not read.
- Flight status is a web search link. Live delays need an outside service with a key and are undecided.

### Travel time
- Walking, cycling and driving are measured along the roads by the FOSSGIS route service (OSRM), without traffic. Driving times therefore read "from 13 min".
- Metro, tram, bus, train and ferry up to 150 km come from the timetables of Transitous: which lines, where to get on, off and change, and the real way they run. It is a typical journey late in the morning on a similar day soon (weekday, Saturday or Sunday), because timetables are only known some days ahead. It is never an exact departure.
  - The service allows open-source, non-commercial projects and about 720 requests a day, one per second here. Its sources are linked on the map.
  - Only the way to the chosen stop is drawn along its lines, with walks dotted and a ring where you get on and off. The overview stays straight.
  - "4 stops, 8 min" opens the names of all stops of a ride, which are also small dots on its line. When the service leaves one out, only the number is shown.
- Everything else, and any route that does not load, is estimated in the app from the straight-line distance, a detour allowance, typical speeds per transport mode and usual waiting time.
- A day you land on starts at the airport or station, and a day you leave on ends there, when the ticket has a place on the map, it is within 150 km of the stop and the times allow it.
- A day you check out starts at that stay, and a day you check in ends at the new one, unless the airport is there already. Both are then on the line of the day, with the way and its time, and not above it. Days you stay in one place have no line to the bed.
- Lines between the same places run side by side, on the right of the way you go, with arrows. At most four lanes.
- Choosing a stop brings out the way to it, dims the others, and moves the map there when it is not clearly in view. Choosing it again, or its day, goes back to the overview. An airport more than 10 km away is left out of the day's own view.
- **You cannot be at a stop before you can get there.** The soonest time is when you get to the stop before, plus the visit length you filled in, plus the way. A visit length that is not filled in counts as nothing, because it would be a guess.
  - The stop form shows that time, offers it, and does not save an earlier one. A meal you add moves later when needed.
  - When an earlier stop changes, the ones after it are not moved, since a ticket may be for a set time. They get a warning with a button for the soonest time.
- **Opening hours** belong to a stop: a week, breaks, closing after midnight, last entry, closed dates. They are confirmed (by someone on the trip, with the date), from OpenStreetMap and not confirmed, or not known. Not known is never shown as open.
  - OpenStreetMap covers few places (measured in three city centres: museums 25 to 76%, food 12 to 31%, sights 1 to 2%), and Google's terms forbid its data next to another map. So people confirm hours, and the app makes that quick: links to look them up, pasted text in English or Greek, one-click patterns.
  - A photo or screenshot is read on the device with Tesseract (English and Greek, about 9 MB, loaded only then) and never uploaded. It is read twice in different ways: days where the readings differ are marked. In 9 made-up pictures, 56 of 63 days were right and the other 7 were marked or left empty. Very slanted signs fail.
  - Greek pictures get two more readings, because 5 and 8 are taken for δ and "μ.μ." for "p.p.": digits come from a reading in English, and π.μ. or μ.μ. from one that knows only digits, π and μ. In 24 made-up Greek screenshots 164 of 168 days were right (103 before), and in 30 others 204 of 210. The rest were marked or left empty.
  - A new stop asks Nominatim once for its hours, by its OpenStreetMap number. A name is only sent when you press "Find on OpenStreetMap".
  - Warnings: closed that day, arriving before opening, after closing or after last entry, too little time. Each offers another time or the nearest day that works. Estimated times only warn when they are too late.
  - "Plan my days" keeps to known hours. A list shows what to confirm, and hours confirmed over 30 days ago come back in the last 30 days before the trip.
- Clicking a time compares walking, cycling and driving for that leg.
- The service is run by volunteers: at most one request per second, a minute's rest after a failure, answers kept on the device until sign-out, attribution and "Fix the map" on the map. It receives only the two positions. A public site must show a contact address.
- An answer that starts more than 1 km from the place is dropped: the service moves places at sea to the nearest road.
- The day's total appears once every leg has a transport mode.

### A chosen stop
- Arrival time and visit length change right on the stop, and are saved as you leave the field or pause. A time you cannot make is not saved, and the soonest one is offered. Pressing the time in the list goes straight to it.
- An empty day can be added at the end, or before or after any day. Later stops move one day on, bookings keep their real dates and are pointed out, and Undo takes the day out again. Trips of five days or more have a row of days to go straight to one.
- Edit has an address, which finds its own place on the map. Only a match on both the street and the area is taken by itself, it is shown before saving, and a stop already on the map moves only when you choose a place.
- Directions and Edit are always there. Opening hours, website, earlier, later, another day and remove are under More.

### Meal reminders
- Each day checks for a food stop around lunch (12:00 to 15:30) and dinner (19:00 to 22:30). A food stop with no time counts for the first empty meal.
- If one is missing, the day shows a gentle prompt in the right place on its line, with "Find a place nearby". A meal can be dismissed ("not needed").
- Days without stops stay quiet, and so do meals that fall before you land, during a journey or after you leave, going by the times on tickets.
- "Find a place nearby" offers food places from Ideas and restaurants and cafes within about 1 km, nearest first, with a link to reviews. The chosen place is added at 13:30 or 20:00, in its place on the line.
- The nearby search sends the stop's position rounded to about 100 m, and nothing else.

## Technical approach

**Stack:** Vite, React, TypeScript, React Router, TanStack Query, Supabase JS, MapLibre GL, dnd-kit, date-fns, vite-plugin-pwa. Tests: Vitest, Testing Library, pgTAP, Playwright. Node 24 and Docker are already installed; run the Supabase CLI through `npx`. Check current library docs when installing.

**External services**
- Map: OpenFreeMap (no key; keep attribution visible)
- Search: Photon (no key; fair use). Debounce 350 ms, minimum 3 characters, cancel stale requests, cache results. On failure, still allow dropping a pin.
- Search when Photon is not answering: Transitous (OpenStreetMap data; open-source and non-commercial apps only, credited on the map). Photon is then left alone for five minutes. Nominatim is not used for this, since it forbids searching while typing. Places to eat nearby come only from Photon.
- Holidays: Nager.Date `/api/v4/Holidays/{country}/{year}`. Cache results; if unavailable, show the year view without them.
- Only search text and approximate map position go to Photon or Transitous, never trip or user details. Only the code of a pasted short link goes to Google.

**Structure**
```
supabase/migrations/    tables, access rules, functions
supabase/tests/         access-rule tests
src/lib/                supabase client, money, dates, geo, settle-up
src/services/           places.ts, holidays.ts
server/                 opens short Google Maps links
src/features/           auth, trips, plan, map, budget, people, year, settings
e2e/                    browser tests
```

**Data**

| Table | Main contents |
|---|---|
| `profiles` | display name, country code |
| `trips` | name, start/end date, currency, budget, cover path, owner, `updated_at` |
| `trip_members` | trip, user, role (owner/editor), `left_at` |
| `trip_invites` | trip, hashed token, expiry (14 days), revoked flag |
| `trip_view_links` | trip, hashed token |
| `packing_items` | trip, title, who brings it, packed |
| `items` | trip, type, title, `day_index` (null = Ideas), `end_day_index`, position, time, place, destination, travel mode from the previous stop, visit duration, notes, link, booking ref, planned cost |
| `attachments` | item, storage path, filename |
| `expenses`, `expense_splits` | payer, amount, category, date, optional item; each person's share |
| `settlements` | from, to, amount, date |
| `leave_days`, `leave_allowances` | user, date, full/half day; user, year, days |

**Rules that matter**
- Store money as integer minor units, respecting each currency's decimals. Splits must sum exactly; assign rounding remainders deterministically.
- Store calendar dates as date-only values, never timestamps.
- `day_index` is relative to the start, so moving a trip moves its plan. If shortening it cuts days off, warn first, then move those items to Ideas.
- Row-level security on every table: only active members can access a trip; leave data is visible only to its owner. Use security-definer helpers with a fixed `search_path` to avoid recursive policies.
- Database functions handle multi-row operations atomically: create trip, join by token, change trip dates, save expense with splits.
- People who leave lose access but stay in the expense history.
- Attachments and covers use a private bucket with membership checks and signed URLs. Limit 10 MB; images and PDF only.
- Live updates: database triggers send an empty "changed" signal on a private channel per trip that only members can open. Screens then reload through the usual access rules.
- Clear the cached offline data on sign-out.
- Only the publishable Supabase key reaches the browser. Never commit `.env.local`.

## Build steps

Follow test-first development for logic and access rules. Commit after each step.

1. **Foundation:** initialise git; save this design to `docs/superpowers/specs/2026-12-23-trip-planner-design.md`; expand the steps into a task-level plan with the writing-plans skill; scaffold the app, tests and local Supabase.
2. **Visual direction:** use the frontend-design skill for type, colour, day palette and layout. Show you the Plan screen on computer and phone before styling the rest.
3. **Accounts and trips:** schema, access rules with tests, sign-up/in, trip list, create/edit/delete.
4. **Plan and map:** items, Ideas, place search, pins and lines, drag and drop, distances, item details. *First genuinely useful version; pause for your feedback.*
   - Includes meal reminders, then "Plan my days" once items can be edited.
5. **Sharing:** invite links, members, live updates.
6. **Bookings in one place:** stays, transport, file attachments, covers.
7. **Budget:** planned/actual totals, expenses, splits, settle-up.
8. **Year view:** trips, leave, allowance, holidays.
9. **Phone and offline:** touch polish, installable app, read-only offline mode, accessibility pass.
10. **Go live:** README and deployment setup. You create the Supabase account and project and enter any passwords or keys yourself. I'll ask before anything is published.

Supabase's free plan currently allows 2 active projects and 1 GB of files, and pauses projects after a week without activity (you can resume them).

## Verification

- **Unit:** date shifts, distances, ordering, currency rounding, uneven splits, settle-up balances summing to zero.
- **Access rules:** outsiders, removed members and signed-out visitors cannot read or change trips or files; editors cannot perform owner actions; expired and revoked invites fail.
- **Browser, two users:** A creates a trip and adds three stops; B joins by link; B moves a stop and A sees it without refreshing; B records a shared expense and both see the same balance.
- **Dates:** move a trip, then shorten it, and confirm no items are lost.
- **Year:** a trip crossing New Year appears correctly in both years.
- **Failure cases:** search down, holiday service down, connection lost, upload too large.
- **Visual:** check at 375 px and 1440 px in the built-in browser, including keyboard-only item moves.
- Run `npm run lint`, `npm run typecheck`, `npm test`, `npx supabase test db`, `npx playwright test` and `npm run build` before calling a step complete.
