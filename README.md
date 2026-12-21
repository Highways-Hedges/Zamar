# Zamar

**Free, offline worship projection for Windows and Mac.** Zamar puts song lyrics and Bible verses on your church projector. It needs no internet, no account and no subscription.

*Zamar* is the Hebrew word for making music in praise of God.

> Zamar is at version 1.0 and still new. Try it alongside your current software before relying on it for a service.

## Download

Go to **[Releases](https://github.com/Highways-Hedges/Zamar/releases)** and open **Latest test build**.

- **Windows 10 or 11:** download `Zamar-Setup-….exe` and run it. Windows may show a blue box saying "Windows protected your PC". Click **More info**, then **Run anyway**.
- **Mac (Apple Silicon or Intel):** download `Zamar-….dmg`, open it and drag Zamar into Applications. The first time you open Zamar, macOS will refuse. Go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**.

These warnings appear because test builds are not yet signed with a paid developer certificate. They will go away once signing is set up.

## What it does

- **Songs:** keep a song library, search by title or any line of the lyrics, and paste lyrics from a website with one-click clean-up (chords, verse numbers and clutter removed; verses and choruses found).
- **Bible:** look up verses by typing a reference however you like (`jn316`, `John 3:16`, `1 cor 13`, `ps23`) or by words. Long passages are spread across slides automatically, and each Bible's copyright line is shown.
- **Projector:** a separate full-screen window on your second screen. Zamar remembers which screen is the projector and puts the slides back when a cable is unplugged or the projector wakes up. Black screen (`B`) and clear text (`C`) are one key away.
- **Service order:** build the order of songs and readings for each service.
- **Safe on Sunday:** everything is saved the moment you change it, a backup is made every day, and if the computer or Zamar crashes, it reopens on the same slide.
- **Import:** OpenLyrics (also OpenLP's song export), ChordPro, CCLI SongSelect files, Word (.docx), plain text, and Bibles in OSIS, Zefania, Beblia or USFM format. Pro mode adds songs from OpenLP (songs.sqlite and .osz service files), FreeShow (.show), EasyWorship 6 and 7 (Songs.db with SongWords.db) and ProPresenter 4 to 6. Every import shows a preview first and can be undone in one click.
- **PowerPoint, Keynote and PDF:** drop a file on the window and choose "use the words" (a song with parts, or a slide show of words in your church's look) and/or "show the slides as they are" (each slide as a picture). Pictures are made by PowerPoint, Keynote or LibreOffice when installed, otherwise Zamar draws the slides itself. Everything works offline once brought in.
- **Transitions and word effects:** 49 ways for one slide to give way to the next (Fade, Push, Wipe, Cube, Dissolve, Page Curl, Honeycomb and more) and 72 word effects: ways for words to arrive (Typewriter too), to draw the eye (Underline, Bold Reveal, Font and Fill colour, repeated if you like) or to travel along a path, including one you draw yourself (all at once, line by line, word by word or letter by letter). Words and background change separately, so a moving background keeps playing while the words change. Lines can wait for Next, which suits sermon points. If the computer cannot keep up, Zamar falls back to a plain fade by itself.
- **Smart move:** when a line of words is on both the old and the new slide, it glides to its new place while the rest fades (like PowerPoint's Morph).
- **Sunday lock:** one click (with an optional PIN) stops songs, Bibles, looks and settings from being changed or deleted during the service. Showing slides, fixing a typo on screen and adding to the service still work.
- **Pre-service check:** one button checks the projector, every item in the service, missing pictures and videos, battery and today's backup, with a fix beside each problem.
- **Fix a typo on screen:** correct a word while it is showing; the song is corrected too.
- **Countdown, timer and messages:** a countdown to the start of the service, a talk timer for the singers' screen, and a message strip such as "Car AB 123 is blocking the gate".
- **Service file:** save a whole service with its songs, pictures and videos as one `.zamar` file and open it on another computer.
- **Find lost files:** when a picture or video has moved, point Zamar at a folder and it finds it again.
- **Two Bibles side by side:** show a verse in a second translation under the first.
- **Singers' screen:** a third screen facing the front shows the words now, the words coming next and the time.
- **Livestream:** only the words, over a see-through background, as a caption at the bottom or in the middle. In OBS add a Browser source with the link from Settings (`http://127.0.0.1:4826/stream/`); a plain green, blue or black window is there for capture cards and keyers.
- **Phone remote:** change slides from a phone or tablet on the same Wi-Fi. Turn it on in Settings (Pro), scan the QR code or type the 6-digit PIN. No app and no internet; the phone shows the slide on screen and the next one, the service list, and a search for songs and verses.
- **Help:** press `F1` for searchable help pages, written in both Simple and Pro words.
- **High-contrast look:** black, white and strong outlines for the Zamar window, for bright rooms or low vision.
- **Languages:** Zamar is in English. Settings has "Get more languages" to download a translation, and tools for volunteers to make one (see [languages/](languages/README.md)).
- **Easy to read:** Zamar measures whether the words can be read on your background picture and darkens the picture just enough when they cannot. A safe bottom margin keeps words clear of heads in the room.

## Bibles and copyright

Zamar ships with two public-domain Bibles: the **King James Version** and the **World English Bible**. Other translations are usually under copyright, so Zamar does not include them. Your church can import any Bible or song it holds the rights to project, for example under a CCLI licence. Zamar keeps and shows the copyright line of everything you import.

## Keyboard

| Key | Does |
| --- | --- |
| Space, → or Page Down | Next slide |
| ← or Page Up | Previous slide |
| 1–9 | Jump to slide |
| B | Black screen on and off |
| C | Clear the text (background stays) |
| L | Church logo, full screen |
| F1 | Help |
| Ctrl+F (⌘F on Mac) | Find a song |
| Ctrl+B (⌘B on Mac) | Look up a Bible verse |

## Where your data lives

Everything is in one folder, **Documents/Zamar**: `zamar.db` (songs, services, settings), `bibles/`, `media/` (background pictures), and `backups/` (the last 14 days and the last 8 Sundays). Copy that folder to move Zamar to another computer.

## For developers

Zamar is built with Electron, TypeScript and React, and stores data with SQLite (Node's built-in `node:sqlite`, so there are no native modules to compile).

```sh
npm install
npm run dev        # run Zamar with live reload
npm test           # unit tests (reference parser, slide splitter, importers, storage)
npm run typecheck
npm run bibles     # download and build the bundled public-domain Bibles (needs internet)
npm run dist:win   # or dist:mac / dist:linux, to build installers locally
```

Code layout:

- `src/main/`: the main process: library folder, database and migrations, backups, Bibles, importers, live state, projector window
- `src/preload/`: the small, typed bridge the windows use to talk to the main process
- `src/renderer/operator/`: the operator screens (React)
- `src/renderer/projector/`: the projector window, which only draws slides
- `src/renderer/common/SlideView.tsx`: the single slide renderer used by previews and the projector
- `src/shared/`: book names, the reference parser, song sections and slide splitting

GitHub Actions tests every change and builds the Windows installer and Mac disk image on real Windows and Mac machines. Every push to `main` refreshes the **Latest test build** release; pushing a tag such as `v0.2.0` makes a draft release.

## Licence

Zamar is free software under the [GNU General Public License v3.0 or later](LICENSE): anyone may use, share and change it, and copies must stay free and open.
