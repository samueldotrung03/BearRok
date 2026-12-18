# Website atelier design review

Light theme only. Gate items follow `.atelier/website-brief.md`: G1–G5, G7–G9, and G11 as written in `.atelier/redesign-brief.md`; G6, G10, and G12 as the website brief restates them.

## Home (`#home`)

The landing is one daylight page: promise, one action, then a hand-built Feed illustration with a single glass panel on the prepared Cosmo Hacks row.

- Hero. The old slogan, blue waves, the “BearRok” eyebrow, and the `project-feed.png` screenshot are gone. The heading is one sentence and starts below the header. The lapis action is “Watch the walkthrough”. A second text link goes to the evidence section. Meets W1, W2, W4, W7, W10, G7, G9, G12.
- Feed mock. Paper shell, “For you / Feed”, categories without counts, and three rows. Only Cosmo Hacks 2026 is presented as a real prepared example. The other two rows say “illustration”. The shell is `inert` and `aria-hidden`. The figcaption is the accessible description. Meets W4, G9, G12.
- Focal panel. One `.glass` panel sits below the illustration on narrow screens. From 1024 px a transform overlaps only the mockup’s lower outer edge, inset from the left, and it does not cover the Feed rows. The overlap does not change scroll height. It states the known event window and the unknown registration deadline, and opens the source notes. Meets W6, G5, G11.
- How it works. Four category labels sit in a horizontal tab row (two by two under 640 px), and the open card is full width underneath. The row is a subgrid, so the labels stay horizontal without `display: contents`. Order and ids are unchanged. Copy is sentence case. Feet say what is implemented, what is a prepared example, and what is a direction. Meets W1, G3, G7.
- Workflow. The navy band is a daylight paper diagram. The drawing is labeled as illustrated architecture with a simulated catalog. Role names are unchanged. Meets W2, W3, G7, G9.
- Evidence. Ask, check, and choose stay on paper. Cosmo dates are unchanged. May 10, 2027 stays labeled as sample UI data. Meets W1, G7, G12.
- Technology. Status that used to be screen-reader only is visible text. Meets G7, G12.
- Close. “Install the app now!” is now “Watch the walkthrough”, the same real destination as the hero. Meets W1, W10.

## Demo (`#demo-preview`)

The video file and poster are unchanged. The frame, heading, and notes are daylight. The one lapis action on this view is “Read the agent design”, sized to its label from 640 px up. The header action stays glass, and it is hidden on a phone so the header is one row. The Grok spotlight is the one glass panel. The disabled “Download is not ready” control is gone, and the route test no longer requires it. The video shows the same 2 px lapis ring when it is focused from the keyboard. Meets W5, W6, W10, G8, G9, G12.

## About (`#about-us`)

The campus painting is gone. The team sits on the canvas. Portraits are sepia line studies with an accessible name, not photos. The one lapis action is “Watch the walkthrough” in the page, sized to its label from 640 px up. The header copy of that action is the quiet glass style, and it is hidden on a phone. `#public-art` still hides on this view, which the route test requires. The fixed scene (compass, tower, grain, daylight) stays behind the page. Meets W2, W3, W8, G9, G12.

## Dialog

`#evidence-dialog` has a static title, “Source notes for Cosmo Hacks 2026”, and a Close button. Escape uses the native dialog. Focus returns to the control that opened it. The body still includes “Registration deadline unknown” and the May 10 sample-data sentence the route test matches. Meets G8, G10.

## Shared layer

- Header. Sign In and “Not available yet” are removed. “Get Started” is “Watch the walkthrough”. That control is the solid lapis action only on Home. On Demo and About it is glass. Under 640 px the header action is hidden, and the bar is one row: the logo and a compact Home, Demo, and About Us group. The bar is opaque, so page content starts below it. Navigation is one glass group. Meets W6, W10, G2.
- Scene. One fixed layer, `z-index: -1`, `pointer-events: none`, `aria-hidden`. Daylight gradient, warm light, grain at opacity 0.05, sepia sketches along the right. A 40 s drift sits on an inner layer. Reduced motion removes the drift. Narrow screens hide the fixed sketches and show one bear study beside the mock. Meets W3, W8, G4, G9.
- Type and colour. Inter for the page. IM Fell English italic for notes, captions, and the two mirror lines. Colour literals in `styles.css` are only in `:root`. `--on-lapis` is the white token. The design check does not treat a hyphenated property such as `white-space` as a colour. Full-strength lapis is the main action, once per view. The mock’s selected chips use lapis pale. Meets W7, G1, G3, G6.
- Motion and focus. Entering a view adds `.is-entering` (600 ms, scale 1.015 to 1, `--ease-out`) unless reduced motion is on. The route test reads `hidden` immediately, so the view is hidden in the same turn. There is no delayed 420 ms exit. Changing views focuses that view’s heading with `preventScroll: true`. `#workflow` still scrolls to the section and focuses it. Scroll and focus listeners schedule at most one animation frame, write nothing when the measured values are unchanged, and do not call `scrollIntoView` or `focus()`. Nothing observes `document.body`. Meets W9, G4, G8.
- Focus, targets, names. A skip link is first. `:focus-visible` is a 2 px lapis ring on controls, including the walkthrough video. An `h1` that the script focuses on navigation keeps focus and shows no ring (`h1[tabindex="-1"]:focus { outline: none }`). Named controls are at least 44 px square. Main actions size to their label from 640 px up and stretch only below that. Decorative scene, sketches, grain, and the mock do not take clicks. Meets G2, G8, G9.

## Visible text, old line → new line

Document and header:

- BearRok — Find your next thing → BearRok — A next step, with its source
- From a student request to source-backed opportunities. Meet BearRok’s early agent backend and explore a clearly labeled prepared demo. → BearRok gathers communities, events, internships, and scholarships, and keeps a known detail next to an honest gap. Watch the prepared walkthrough.
- Sign In → (removed)
- Not available yet → (removed)
- Get Started → Watch the walkthrough

Hero:

- Find your chapter / Find your next thing → A next step, with its source in view
- BearRok (eyebrow above the hero heading) → (removed)
- Your next community, internship, project, or possibility starts with a question. BearRok is building agents to help you find a way in. → BearRok gathers communities, events, internships, and scholarships. It keeps what a source supports next to what that source does not say.
- Meet the mechanism → See how a result is checked
- Explore the technology → (removed)
- BearRok · Feed view → An illustration of the Feed, with the prepared Cosmo Hacks row
- SEE HOW IT WORKS → (removed)
- (new) For you
- (new) Feed
- (new) All
- (new) Internships
- (new) Events
- (new) Clubs
- (new) Competitions
- (new) Scholarships
- (new) Search by title, organizer, or place
- (new) Event
- (new) Cosmo Hacks 2026
- (new) Event window known
- (new) Registration deadline unknown
- (new) Save, Like, Dislike
- (new) Club, illustration
- (new) A campus club
- (new) A source would be named on this row
- (new) Internship, illustration
- (new) A role to check
- (new) Fit notes would be named on this row
- (new) Prepared example
- (new) The event window is known. The registration deadline is not.
- (new) Event window / Dec 19, 2026 to Jan 18, 2027
- (new) Registration deadline / Unknown
- (new) Read the source notes
- (new) the gap stays visible
- (new) check the source

How it works:

- THE IDEA → What you can look for
- Less hunting / More finding your place → Four kinds of next step
- A club announcement. An event page. An internship opening. A deadline in another tab. The idea is simple: bring the useful parts together, around you. → Open a category to read how that search is framed. These are directions the project can take, not a count of people or results.
- COMMUNITIES → Communities
- A community / Your kind of people → A community you can join
- Find people who share your interests. Your profile and interests guide the master, search managers, and shared worker fleet toward a way to join. → Your profile and interests give the master, the search managers, and the shared workers a place to start.
- ON DEMAND · IMPLEMENTED IN THE BACKEND → Implemented in the backend
- EVENTS → Events
- An event / A reason to create → An event, with the gap kept visible
- Find a project to build and people to build with. In our prepared Cosmo Hacks example, the event date is clear and the registration deadline stays unknown. → In the prepared Cosmo Hacks example, the event date is clear and the registration deadline stays unknown.
- Cosmo Hacks 2026 · source notes → Cosmo Hacks 2026 source notes
- SOURCE NOTES · EXPLORE IN THE PREPARED DEMO → Source notes from the prepared demo
- INTERNSHIPS → Internships
- An internship / A place to grow → An internship you can check
- Explore roles around your interests, experience, and location. Search managers divide the discovery work while independent checks review fit and current source details. → Search managers divide the discovery work. Separate checks review fit, and they review the details a source actually states.
- “Where can I put what I am learning into practice?” → “Where can I practice what I am learning?”
- PERSONAL CRITERIA · SOURCE-BACKED DETAILS → Personal criteria, with source-backed details
- SCHOLARSHIPS → Scholarships
- A scholarship / Room to go further → A scholarship, with the requirements in view
- Start with your background and goals. Bring eligibility, application requirements, and deadlines into focus, with missing details kept visible for you to check. → Start from your background and goals. Eligibility, requirements, and deadlines stay attached, and a missing detail stays visible.
- A DISCOVERY DIRECTION · CHECK EACH SOURCE → A discovery direction. Check each source

Workflow:

- Agent workflow / From discovery to a personal feed → From a request to a feed
- (new) How the search is organized
- (new) This drawing illustrates the agent design. It uses a simulated catalog and in-memory state. A live Grok call remains unverified.
- Pause animation → Pause the flow
- Profile · feedback · schedule · request → Profile, feedback, schedule, or a request
- Profile, background & memory → Profile, background, and memory
- Category slice → One category slice
- Worker fleet · discover URLs → Shared workers find URLs
- Worker fleet · structure candidates → Shared workers structure candidates
- Worker fleet · kept results only → Kept results only
- Rank the feed · explain why → Rank the feed and explain why
- Save · like · dislike → Save, like, or dislike
- Illustrated architecture · simulated catalog and in-memory state; live Grok remains unverified. → Illustrated architecture, simulated catalog, live Grok still unverified

While the flow plays, the phase line changes. Old → new:

- Master · profile & memory → Master, profile and memory
- Four search managers · parallel → Four search managers, in parallel
- Validators · keep or reject → Validators, keep or reject
- Application readers · kept results → Application readers, kept results
- Presentation · rank & explain → Presentation, rank and explain
- Student feed · save, like, dislike → Student feed, save, like, dislike
- Memory → next run → Memory, then the next run

The selected-role sentence for manager 4 changed from a semicolon to two sentences: “Plans the fourth category slice. All four slots follow the student’s interests.”

Evidence:

- FOLLOW A RESULT → Can you trust a date
- A possibility becomes / something you can act on → The known part stays next to the gap
- ASK → Ask
- Start with / your own words. → Start with your own words
- The master uses your profile, background, and feedback to direct the search. Your preferences help the team find a useful place to begin. → The master uses your profile, background, and feedback to direct the search.
- PREPARED REQUEST / WEBSITE EXAMPLE → Prepared request
- Website walkthrough uses a fixed keyword filter. → This website walkthrough uses a fixed keyword filter.
- CHECK → Check
- Useful details. / Honest gaps. → Useful details, and the honest gaps
- An event window and a registration cutoff answer different questions. The prepared example keeps both visible. (rewritten from the previous check paragraph)
- PREPARED EXAMPLE / SOURCE REVIEW NOV 18 → Prepared example, reviewed November 18, 2026
- Registration deadline · sample → Registration deadline, sample
- Demo date only · organizer deadline remains unknown. → Demo date only. The organizer deadline remains unknown.
- CHOOSE → Choose
- The next step / stays yours. → The next step stays yours
- Follow the organizer’s instructions, check eligibility, and decide what fits. The source stays attached. (rewritten from the previous choose paragraph)
- PREPARED WEBSITE DEMO → Prepared website demo
- A place to connect. / A reason to create. → A place to connect, and a reason to create
- Project footage. Source notes. Clear unknowns. → Project footage, source notes, and clear unknowns.
- Hover or focus a step to follow it. Activate a step label to select it, or activate it again to clear it. (wording of the hint made into two calm sentences)

Technology:

- What runs today → What is real today
- What this project runs, and what it only points toward (heading rewritten into one sentence)
- Runtime & API → Runtime and API
- Evidence & storage → Evidence and storage
- This experience → This website
- The direction → Also in the app
- implemented client; live behavior unverified → Client in this build. Live behavior is unverified.
- (new, visible) In this build
- (new, visible) Architecture in this build. The default engine uses a simulated catalog.
- (new, visible) Shown in the app. The picture on this page is an illustration.
- (new, visible) This site does not sign in to the app.
- (new, visible) Shown in the app.

Close and footer:

- Your next thing / starts with curiosity → The source stays beside the next step
- Explore the prepared student journey. → The walkthrough is a prepared student journey. It uses the same source notes as the Cosmo Hacks example.
- Install the app now! → Watch the walkthrough
- Early prototype · November 2026 → Early prototype, November 2026

About:

- ABOUT US → About us
- BearRok is an early student-opportunity project exploring how agents can connect people with communities, events, and useful next steps. This site presents project screenshots, prepared footage, and an illustrated explanation of the agent system. → BearRok is an early project about connecting a student with communities, events, and a next step they can check. This site shows an illustration of the Feed, a prepared recording, and a drawing of the agent system.
- Anonymous portrait placeholder → Sepia sketch standing in for a portrait
- (new) Watch the walkthrough

Demo:

- PREPARED WALKTHROUGH → Prepared walkthrough
- A quick look at BearRok → A quiet look at the prepared demo
- (new) The recording is a prepared student feed. The notes below describe the agent code.
- (new) Read the agent design
- Download now! → (removed)
- The video shows a prepared student feed. The walkthrough below explains the agent code behind BearRok. → The video shows a prepared student feed. The notes below explain the agent code behind BearRok.
- What Grok does / behind the feed → What Grok does behind the feed
- GROK · SEARCH + STRUCTURED REASONING → Grok, search and structured reasoning
- A single sequential pass handles each phase in turn. Here, managers explore different slices concurrently, and shared URL deduplication limits repeated reading. Separate reviewers check student fit and current source status. → Managers explore different slices at the same time, and shared URL deduplication limits repeated reading. Separate reviewers check student fit and the current source.
- When enabled, X search can surface organizer announcements. Workers follow promising leads through the same reading and independent checking steps. → When it is enabled, X search can surface organizer announcements. Workers follow promising leads through the same reading and checking steps.
- Check fit and check whether it is open → Check fit and whether it is open
- Two reviewers make separate judgments. One checks whether the role meets this student’s criteria. The other checks whether the posting is real and open. A senior-only or closed role is rejected. Dates must have evidence. When no current page states a deadline, it stays unknown. → Two reviewers work separately. One checks whether the role meets this student’s criteria. The other checks whether the posting is real and open. A senior-only or closed role is rejected. A date needs evidence. When no current page states a deadline, the deadline stays unknown.

Dialog and utility:

- BEHIND THE RESULT → (removed as the eyebrow)
- × (Close source notes) → Close
- (new title) Source notes for Cosmo Hacks 2026
- ↑ → Top

Left as written: Home, Demo, About Us, BearRok, the team names, “View the agent system”, “Follow the build”, “Read the source notes” on the check panel, the Cosmo Hacks dates, “May 10, 2027”, the question chips for communities and scholarships, the example student request, the “X search is enabled” sentence, the video fallback sentence, and the Grok step headings other than the one listed above.

## Not verified

This session did not run `node`, a browser, or `website/scripts/design-check.cjs`, including after the focus-loop fix. The route test, the design check, contrast on a real screen, overflow at 390, 768, 1024, and 1440 px, 200% text, the focus ring, and the reduced-motion, reduced-transparency, and more-contrast settings are for the manager’s gate.

The pull request against `review/website-atelier` was not opened. This session may commit locally and may not push.

Other limits:

- The 420 ms leave cannot delay `hidden`. The route test reads it in the same turn. Only the 600 ms entrance runs.
- Sepia `#8B6B4A` on canvas `#FBF8F1` is near the 4.5:1 floor. It is used for notes and captions at 12 px and above.
- Home repeats “Watch the walkthrough” in the page and the close. The header uses that lapis action only on Home, and hides it under 640 px. Demo and About keep a quiet header action and one lapis action in the page.
- The compact deck measurements the route test looks for remain in the stylesheet. Later rules lay the four labels out as horizontal tabs.
- The deck’s required `100vw` measurement is only a custom property on that deck. It is not the page width.
