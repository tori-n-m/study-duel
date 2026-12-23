# Study Duel

Play seven questions against the clock. Practice solo or send a one-opponent challenge after your round. Ranked duels and timed practice use a 15-second server deadline. Choose Untimed practice to study without a countdown. The higher number of correct answers wins. Equal scores draw.

## Local setup

Use Node 24 and npm. Run `npm ci`, then `npm run dev`. Open http://127.0.0.1:5173. For the compiled UI run `npm run build` and `npm start`.

For the overnight preview address on Windows, run `npm run preview` after building and open http://127.0.0.1:5174. Use one server at a time per database.

### Try a custom deck

Create an account, select **New deck**, enter a title and import [the sample statistics glossary](examples/statistics.csv). Leave Gemini unchecked. Select **Preview questions**, review the answers and save. Choose **Untimed practice** to try the deck or **Start ranked duel** to challenge a second local account.

For your own deck, click New deck and paste 7–50 unique term and definition pairs, one per line, or upload a TXT or DOCX glossary with one entry per paragraph. CSV and TSV imports accept two columns with an optional term and definition header. These imports run locally without Gemini. Review prompts, answers and explanations before saving.

    Un: one
    Deux: two
    Trois: three
    Quatre: four
    Cinq: five
    Six: six
    Sept: seven

To share a custom deck, select **Share a copy** and create a deck link. Signed-in recipients can save an independent copy with all questions, answers and explanations. Saving edits to the original or revoking its link stops new copies. Existing copies remain usable. Local links only work on the same computer.

For a local duel, open the copied challenge in a private window on the same computer and create another account. Return to the original window and refresh to see the result.

From Recent rounds, resume a game or reopen a result. New rounds save your choices so you can review explanations and filter to missed questions. Earlier rounds without saved choices still show their scores.

Download a PNG result card after solo practice or once both ranked players finish. Signed-in players can view the top ten for each accessible deck. New ranked wins earn three standings points and draws earn one. Accuracy breaks ties. Older matches without deck IDs are excluded.

Open **Question statistics** on your own decks to see aggregate accuracy, attempts and estimated difficulty for each question. Each accepted answer updates the question rating against the player rating, including solo practice. Practice never changes player ratings. Counts start when this feature is installed. Changing a prompt, choice or correct answer starts a separate history for that version.

## Question banks and difficulty

Each shared subject has 200 stored questions. Choose Easy, Medium, Hard or Mixed, then start a seven-question round. Mixed targets two easy, three medium and two hard questions while enough unseen prompts remain in each tier. After that, unseen prompts take priority. An account starting with an untouched subject can finish 28 consecutive mixed rounds with no repeat prompts. The 29th draws four new questions and three previously seen ones. A challenge always gives both players the same frozen questions, even if the guest has seen some of them.

The banks combine original questions with calculated problem variants and concept exercises. Different prompts may test the same skill. Difficulty labels describe the exercise design and are estimates. Observed performance separately updates question Elo for selection. No live AI call is needed to play. Private decks still hold 7 to 50 questions.

## Architecture and privacy

React, TypeScript, Tailwind and Vite serve the UI. A single Express process uses Node SQLite in ~/.study-duel/game.sqlite outside the repository. Set DUEL_DB to override the path. Accounts use scrypt hashes and seven-day HTTP-only session cookies. Matches store frozen questions, deadlines and feedback. Only completed ranked matches update ratings and streaks. Elo starts at 1000 with K=32 for the first 30 games and K=16 thereafter.

Optional AI generation defaults to gemini-3.1-flash-lite and reads GEMINI_API_KEY and GEMINI_MODEL from the server environment or a local ignored .env file. On Windows, the default local server can also load a Windows user-encrypted SecureString exported with Export-Clixml to ~/.study-duel/gemini.xml. An environment key takes priority. An explicit DUEL_DB disables the Windows fallback. Restart after configuring. When selected, this sends source material to Google Gemini and may incur usage fees. Supports TXT, DOCX, PDF, JPEG and PNG up to 5 MB. Text input uses the first 40,000 characters. Check generated facts before saving. The glossary path works offline.

## Local analytics

Run `npm run stats` after starting the updated app. This read-only report shows account and custom deck totals, completed practice rounds, challenges created, accepted and completed, and day-seven retention. Acceptance means a second player joined. Retention counts players who opened the signed-in app or submitted an answer on the seventh UTC calendar day after registration. Only cohorts whose seventh day has ended are eligible. Accounts created before tracking began are excluded from retention. A null percentage means there is no eligible denominator yet.

The database stores registration and activity dates by player locally. The report prints aggregate counts only. No analytics service is contacted.

## Back up and restore local data

Run `npm run backup` while the app is running or stopped. SQLite copies the database to a new timestamped folder in `~/.study-duel/backups` and checks its integrity. The command prints the verified path. It never overwrites a previous backup. Keep these files private. They contain password hashes, sessions, notes stored in questions and match history. The separate Windows Gemini credential is excluded.

To inspect a backup safely, copy its game.sqlite into a new private directory. Set DUEL_DB to that copy and PORT to an unused port, then run `npm start` after building. Test the restored copy before switching databases. The server writes to the selected database, so keep the original backup unchanged. Restart with DUEL_DB unset to return to your normal database.

## Verification

Run `npm run check` for all checks, or run `npm test` for unit tests, `npm run build` for type checking and bundling, and `npx playwright test` with Chrome installed for isolated browser and API scenarios against an in-memory database.

## Before public beta

Loopback only. Public hosting needs persistent storage, HTTPS, secure cookies, account recovery, upload resource limits and abuse controls. Validate upload formats and generated question quality with representative course material before inviting users. Evaluate difficulty selection and retention once real usage data is available.


## Shared course library

The initial course banks contain original practice items for topics shared by introductory classes. They are independent study aids, not official exam questions. Topic references include College Board outlines for [Biology](https://apstudents.collegeboard.org/courses/ap-biology), [Chemistry](https://apstudents.collegeboard.org/courses/ap-chemistry), [Calculus AB](https://apstudents.collegeboard.org/courses/ap-calculus-ab), [Statistics](https://apstudents.collegeboard.org/courses/ap-statistics), [Microeconomics](https://apstudents.collegeboard.org/courses/ap-microeconomics) and [Psychology](https://apstudents.collegeboard.org/courses/ap-psychology).

Featured decks switch to Popular decks once three shared decks each have two or more distinct players. Counts include players who finished a solo or ranked duel or submitted an answer in a completed Knockout game. Each account or phone profile counts once per deck across modes. Private decks are excluded.
Select your Elo in the header to see your latest 20 ranked results and the rating before and after each game. Detailed history starts with games completed after installing the history feature. Older ratings and streaks are preserved.

The introductory college collection uses original questions informed by OpenStax topics in [algebra](https://openstax.org/books/college-algebra-2e/pages/4-1-linear-functions), [physics](https://openstax.org/books/college-physics-2e/pages/4-introduction-to-dynamics-newtons-laws-of-motion), [anatomy](https://openstax.org/books/anatomy-and-physiology-2e/pages/4-1-types-of-tissues), [sociology](https://openstax.org/books/introduction-sociology-3e/pages/6-1-types-of-groups), [financial accounting](https://openstax.org/books/principles-financial-accounting/pages/1-why-it-matters) and [writing](https://openstax.org/books/writing-guide/pages/19-1-writing-speaking-and-activism). Each deck targets a specific topic rather than an entire semester.

Additional course references include [Harvard CS50P](https://cs50.harvard.edu/python/notes/1/) and OpenStax chapters on [market targeting](https://openstax.org/books/principles-marketing/pages/5-5-selecting-target-markets), [macroeconomics](https://openstax.org/books/principles-finance/pages/3-2-macroeconomics) and [constitutional government](https://openstax.org/books/american-government-3e/pages/2-3-the-development-of-the-constitution).

## Live Knockout

Sign in, choose a shared deck and difficulty, and select **Live Knockout**. Copy the invite link and open it in another browser profile on the same PC. The full desktop preview stays on loopback. To invite phones, follow the steps below. A separate account must accept the invitation. The first player hosts and can start with 2 to 16 players. Guests confirm with **Ready to play**. Readiness expires after ten seconds without lobby updates. The host can remove unready guests before starting. After play, **Review answers** shows your own questions and explanations, with a missed-only filter. If the host leaves through the lobby button, the next player takes over. Unstarted invitations expire after 30 minutes.

The server draws the same seven questions for everyone when the host starts. It prioritizes questions unseen by the entire lobby, then favors fewer repeat viewers and older exposures within the difficulty mix. Every player starts with three lives. Each question closes after 15 seconds or once all remaining players lock in. Wrong or missing answers cost one life. A 4.5-second review shows the solution and explanation. After elimination the server withholds future questions and ignores further answers. The game ends after seven questions or when fewer than two players remain.

Survivors rank first, then eliminated players in reverse order of elimination. Correct answers break ties within each group. Exact ties share a rank. Each player's Elo change averages their head-to-head Elo changes against all other participants using pre-result ratings. Casual games leave ratings and streaks unchanged. Each competitive room counts as one rated game unless nobody submits an answer. In that case ratings, game counts and streaks stay unchanged. Only an outright winner extends their streak. Each account can participate in one Knockout room at a time. Use **Resume Knockout** on the home screen or reopen the invite link with the same account to reconnect. Clocks continue during disconnects and elapsed deadlines are processed when the server restarts.

### Joining from a phone

1. On the computer, open a shared deck in Live Knockout and click **Enable phone joining**. Use the production preview after building.
2. Connect phones to the same trusted home network. Scan the QR code or open the displayed address and enter the six-digit game code. Use the lobby address, since the computer IP can change.
3. Pick a nickname on the first visit and tap **Ready to play**. The host starts the match once all guests confirm. If the tab closes, open the same join address in that phone browser and choose **Resume Knockout** to recover a live game without its code.

Phone joining uses a separate HTTP listener on port 5175 and a private IPv4 /24 network. Only the join page, assets and phone game endpoint are served there. If Windows prompts, allow access only on your trusted private network. Guest Wi-Fi may isolate devices. Do not forward this port to the internet. Codes are temporary and stop working when the server restarts. A browser cookie identifies the phone player for up to 90 days on this IP. Clearing cookies, changing browsers or switching host IPs can lose access to that rating. Phone ratings are separate from desktop accounts.

### Playing another round

After a finished Knockout, the host selects **Host rematch**. Other players select **Join rematch** from their results while the invitation is active. Returning phones go straight to the new lobby without scanning again. Each player opts in and confirms readiness again. The rematch keeps the subject and difficulty and draws questions when the host starts. Each completed match has its own results and Elo calculation.

### Online games, friends and matchmaking

Choose a shared subject and difficulty. **Live duel** plays seven questions with two people. **Knockout** allows 2–16 people and eliminates players after three misses. Choose **Casual** to keep Elo, ranked games, and streaks unchanged or **Competitive** to play for Elo. The separate asynchronous ranked duel still uses its challenge link.

In a desktop lobby, select **Enable online joining**. Share the displayed /join address once. Players can bookmark it and enter the new six-digit code for each game. QR codes include the current code, so share the plain address for repeat visits. Only the guest service is forwarded. Anyone with the address and code can join until the game starts or fills. Use nicknames. Keep the host PC awake and the app running.

- **Same address across sessions** — On Windows, open **Set up a reusable link** in a lobby. Paste your [ngrok authtoken](https://dashboard.ngrok.com/get-started/your-authtoken) into Study Duel and select **Save on this PC**. Windows encrypts it for your user account. Enable online joining to start hosting on the free account's assigned domain. Visitors may see an ngrok confirmation page. [Free plan limits](https://ngrok.com/docs/pricing-limits/free-plan-limits) apply.
- **Temporary address** — With no token, Study Duel uses Cloudflare Quick Tunnels. Install cloudflared.exe in ~/.study-duel on Windows or cloudflared on PATH elsewhere. The address changes each hosting session. Guest profiles follow the browser and hostname.

Online hosting stays open between games for up to two hours from startup. Use **Stop hosting** on the home screen after games finish to end it early or switch providers. Restarting the server also ends hosting. Re-enable online joining for each new lobby. Before restarting the desktop preview, POST {} to /api/hostingStatus and skip the restart if active is true.

**Friends** shows a separate ten-character code. Exchange these codes, send a request, and accept it. Hosts can invite accepted friends from a live lobby and withdraw pending invitations. Full rooms disappear from the invitation list until a place opens. Recipients open Friends to see invitations. Requests and friendships belong to this server. A phone guest first needs to join a room by game code on the current address.

**Random battle** searches the current server for another open random lobby with the same subject, difficulty, format and stakes. If none exists, you host a waiting room. Stay on that screen to keep it discoverable. Use **Pause random search** to save a spot for a friend joining by code, then **Resume random search** to reopen matchmaking. When several competitive rooms qualify, the server prefers the closest average Elo. Leaving a random lobby or being removed skips that room for a minute during automatic searches. A direct code still works. Guests confirm readiness and the host starts. Private lobbies are excluded. There is no global player pool or simulated opponent.

On a returning phone, **Enter code** accepts six digits or a pasted Study Duel invitation. **Random battle** remembers your last subject, difficulty and format in that tab. Each new visit starts in Casual. **Recent competitive games** shows your last five rating changes on this phone profile.
