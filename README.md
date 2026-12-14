# Data Hunt

A static, mobile-first football hunt for GitHub Pages. Plain HTML/CSS/JS with no
build step or backend. The only dependency is the QR library, loaded from jsDelivr.

- `play.html?id=<id>`: the page a clue QR opens.
  - **Puzzle clue:** the player gets one football logic game. Solving it reveals the
    WhatsApp group invite as a button and a QR code.
  - **Final task:** rounds of football trivia. Getting every answer right shows the
    "You won!" screen with Call and WhatsApp buttons.
- `admin.html`: create, edit and delete clues, export `puzzles.json`, and download QR PNGs.
- `puzzles.json`: the published clues. Rewards are encrypted, never stored in plain text.
- `games/`: the six puzzle games. `rounds.js`: the trivia round types.

## Puzzle games

Each puzzle clue has a **pool** of games. The first time a phone opens the clue it gets
one game at random and **generates its own layout** at the difficulty you chose, so players
don't share answers. The phone keeps that same puzzle on every refresh or re-scan. The choice is
stored in the phone's browser, so clearing browser data or switching to a private tab
or another browser can give a new puzzle.

| Game | What the player does |
|---|---|
| Clear the path | Slide defenders so the ball carrier can run out through the gap |
| Pass the ball | Turn players' passing lines until the ball reaches the goal |
| Floodlights | Each tap switches a light and its neighbours; get them all on |
| Penalty memory | Repeat the keeper's dives in order; each round adds one more |
| Mow the pitch | Mow every square exactly once without crossing your stripes |
| Wet pitch | The ball skids until it hits something; stop it exactly on the goal within the move limit |

Every layout is checked to be solvable when it is generated. In admin, **Try** plays a fresh
example layout. Players can retry as often as they like.

## Final task rounds

Every round is tap-an-answer, so players need no football knowledge to take part:
multiple choice, true or false, higher or lower, and "Who am I?" (clues plus names to pick from).

Each round can hold several alternative questions. Every phone gets **one question per
round**, picked at random and kept on that phone. Because phones can get different sets,
admin encrypts the reward once for every possible combination (up to 400 combinations).

Write a round in admin like this (blank line between alternative questions):

```
Who am I?
> I am from Portugal.
> My nickname is CR7.
Lionel Messi
*Cristiano Ronaldo
```

The first line is the question, `>` lines are clues, other lines are options, and `*` marks
the correct one. Players submit at the end. A wrong submission doesn't say which answer was
wrong; players can go back, change answers and resubmit as often as they like.

## GitHub Pages setup

1. Create a GitHub repository and push this folder. The `.gitignore` keeps `private/` out.
2. In the repo, open **Settings → Pages**. Set **Source** to *Deploy from a branch*,
   **Branch** to `main` and the folder to `/ (root)`. Save.
3. After a minute the site is live at `https://<user>.github.io/<repo>/`.

## Making the hunt

1. Open `https://<user>.github.io/<repo>/admin.html`, or a local copy (see below).
2. Enter the **Site base URL** from step 3 above and click **Save URL**.
3. Click **Load puzzles.json from this site**, or **Open private backup** if you have one.
4. **Puzzle clue:** give it a title and paste the WhatsApp group link. Add games to the pool
   (or **One of each game**), use **Try** to play each one, and **New layout** for a different one.
   When editing, leave the link blank to keep it.
5. **Final task:** add rounds as described above, plus the contact phone number with country code.
6. Click **Export puzzles.json**, replace the file in the repo, then commit and push.
7. Click **Export private backup** and save it in the `private/` folder. It holds your trivia
   answers, the links and the phone number. puzzles.json can't hold them, and you need the
   backup to edit the final task later.
8. Print the QR codes with **Download PNG** or **Download all PNGs**. Each image is at least
   1000 px wide and has the title and id underneath.

Clue QR codes contain only the random id, so you can change a clue later without reprinting.

`puzzles.json` currently has **Clue 1** (all six games on easy, unlocking the group link) and
the real **Final task** (4 rounds: 2×3×2×4 questions). Their private backup is
`private/datahunt-private-backup.json`. Open it in admin to edit them.

## Running locally

Web Crypto needs `https` or `localhost`, and `fetch` doesn't work from `file://`. Serve the folder:

```powershell
python -m http.server 8000
```

Then open http://localhost:8000/admin.html.

## Security notes

- Rewards are encrypted with AES-GCM, using a key derived with PBKDF2 (SHA-256,
  250,000 iterations). Nothing secret sits in `puzzles.json` in plain text.
- **Final task:** the key comes from all the correct answers, normalised (lowercase,
  trimmed, spaces collapsed). Only someone who knows every answer can unlock the phone number.
  With few rounds and options someone could still guess offline, so more questions and options help.
- **Puzzle clues:** a game has to check the solution on the phone, and each phone makes its
  own layout, so the key comes from the clue and puzzle ids. That stops casual peeking, but someone who reads the code could
  unlock the group link without solving anything. That's fine for a group invite, but don't
  put anything truly secret behind a puzzle.
- Never commit the `private/` folder or your trivia answers.
