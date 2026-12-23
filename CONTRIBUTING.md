**English** · [Español](CONTRIBUTING.es.md)

# Contributing to OpenUkulele

Thanks for wanting to help! Every bit counts: fixing a bug, adding a chord, improving a text
or telling us what was hard to understand.

## Before you start

- **Have a question or a loose idea?** Start a thread in [Discussions](../../discussions). See where the project is heading in the [roadmap](ROADMAP.md).
- **Found a bug or have a concrete idea?** Open an [issue](../../issues/new/choose).
  For a bug, tell us what you did, what you expected, what happened, and on which phone or browser.
- **Want to code something?** Look at the issues labeled
  [`good first issue`](../../issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22):
  small tasks meant for getting started. Comment on the issue that you're taking it, so two people
  don't do it at once.
- **No need to ask to be assigned.** Leave that comment and send your pull request when it's ready.
  If an issue is already assigned but nothing has moved in two weeks, it's free: say so in a comment
  and go ahead.

## Run the app on your computer

Nothing to install or build: it's HTML, CSS and JavaScript.

```bash
git clone https://github.com/<your-user>/openukulele.git
cd openukulele
python serve.py        # open http://localhost:8790
```

The microphone works on `localhost`. If you change a file and don't see it, reload with
**Ctrl+Shift+R** (the app keeps a copy to work offline).

## How it's organized

| Where | What's there |
| --- | --- |
| `js/views/` | one screen per file: `songs.js` (songs and stage mode), `tuner.js`, `chords.js`, `game.js`, `ear.js`, `home.js` |
| `js/chords.js` | the chords and their diagrams (`frets` in G, C, E, A order) |
| `js/audio.js`, `js/listen.js` | microphone, tuner and chord recognition |
| `js/tune.js` | how the tuner decides a string is in tune (`node test/afinador.test.mjs`) |
| `js/sheet.js`, `js/cleanup.js` | reading, tidying and drawing chord sheets |
| `js/lessons.js`, `js/isle-songs.js` | the course and the songs that close each island (`node test/islas.test.mjs`) |
| `js/cue.js` | the two chords that work as a button in *Home* and the lessons |
| `js/hands.js` | choosing an option in *Home* with the A and G strings, and its explanation |
| `js/hand.js` | the drawing of the hand with its finger numbers |
| `js/merge.js` | combining two copies of someone's progress (`node test/juntar.test.mjs`) |
| `js/store.js` | what's saved in the browser, stars, achievements and streak |
| `js/sync.js`, `js/views/data.js` | save, load and account (the bridge side is `bridge/sync.js` and `bridge/account.js`; `node test/cuentas.test.mjs` tests it) |
| `css/app.css` | all the styles |
| `bridge/worker.js` | the Cloudflare bridge that looks up videos and chord sheets |
| `sw.js` | the offline copy: if you add a `.js` file, add it to `SHELL` |

Code comments are in Spanish; new ones can be in English or Spanish.

## Texts and languages

The app is in Spanish and English from the same code.

- **Every text the user sees goes through `t('key')`** from `js/i18n.js`. For plurals use `tn`,
  and for numbers and dates, `num` and `date`. No texts written directly in the code.
- **A new text goes in both dictionaries**, `js/lang/es.js` and `js/lang/en.js`, with the same key.
- Before sending, run `node test/i18n.test.mjs`. It checks both dictionaries have the same keys and the
  same `{variables}`, and that every key used in the code exists.
- **Don't translate** chord names or song titles.
- The rules in `js/cleanup.js` stay in Spanish: they tidy chord sheets that come in Spanish.

## Sending your change (pull request)

1. Fork, create a branch (`git checkout -b chord-bb7`) and make your change.
2. **Test it at phone size** (in Chrome: F12 → the phone icon). Most people use the app on their phone.
3. Check the console shows no errors.
4. If you added or changed texts, put them in both languages and run `node test/i18n.test.mjs`.
5. Open the *pull request* saying what you changed and why. If it changes something visible, add a screenshot.

## House rules

- **No copyrighted lyrics or chord sheets** in the repository, not even in examples or tests. Use made-up songs.
- **Accounts are optional:** each person's data lives in their browser. Saving a copy, the username and Google are up to them.
- **Simple, friendly texts.** The person using the app is learning ukulele, not programming.
- Buttons with their name, not just icons, and at least 44 px so they're easy to tap.

## Versions

The app uses three numbers, **MAJOR.MINOR.PATCH** (for example 1.2.3), shown in the settings gear.

- A fix bumps the last number (1.2.3 → 1.2.4); something new, the middle one (1.2.4 → 1.3.0).
- Change `VERSION` in `js/version.js` **and** in `sw.js` (`node test/version.test.mjs` checks they match):
  that's how phones pick up the new app.
- Write what's new in `CHANGELOG.md` and `CHANGELOG.es.md`, and in the `version.news.*` keys of both dictionaries.
- Each published version gets a GitHub *release* (`v1.2.3`).

## Keep the README up to date

After every change, check **both READMEs** (`README.md` in English and `README.es.md`) and the guides
(`SELF-HOSTING*.md`, `CONTRIBUTING*.md`):

- they describe what the app does today, in both languages, with the same content;
- the pictures show the app as it looks now. To retake them with sample data:
  `python serve.py 8792`, then `node docs/capture.mjs` (writes `docs/en/` and `docs/es/`).

By contributing you agree that your work is published under the project's [MIT license](LICENSE).
