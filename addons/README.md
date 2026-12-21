# Zamar add-ons

An add-on is a single `.zamaraddon` file that gives other churches things you made:
slide looks, background pictures and videos, countdown videos, songs you are allowed
to share, Bibles and translations of Zamar's own words.

Add-ons are **content only**. Nothing inside an add-on ever runs as a program, so an
add-on cannot break Zamar on a Sunday morning. Zamar checks every add-on before it is
added and shows the person exactly what it contains.

This guide is for church volunteers and designers who want to make one. You do not
need to be a programmer: a text editor and a zip tool are enough.

## 1. What is inside a `.zamaraddon` file

It is an ordinary zip file, renamed. At the top level it must have a file called
`addon.json` (the "manifest") that describes the add-on and lists what it adds:

```
my-easter-looks.zamaraddon
├── addon.json
├── README.md              (optional, for people; Zamar ignores it)
├── backgrounds/
│   ├── cross-sunrise.jpg
│   └── lilies.mp4
└── songs/
    └── christ-the-lord-is-risen-today.xml
```

Folder names are up to you. Use plain names: letters, numbers, spaces, `-` and `_`.

## 2. `addon.json`

```json
{
  "zamarAddon": 1,
  "id": "org.gracechurch.easter-looks",
  "name": "Easter looks",
  "version": "1.0.0",
  "author": "Grace Church media team",
  "description": "Three Easter slide looks with sunrise backgrounds.",
  "homepage": "https://gracechurch.example.org/zamar",
  "minZamar": "1.0.0",
  "licence": "CC BY 4.0",
  "contents": {
    "looks": [],
    "backgrounds": [],
    "countdowns": [],
    "songs": [],
    "bibles": [],
    "languages": []
  }
}
```

| Field | What to put |
| --- | --- |
| `zamarAddon` | Always `1` for now. |
| `id` | A unique name, written like a reversed web address: lowercase letters, numbers, `-` and dots, e.g. `org.gracechurch.easter-looks`. Never change it between versions: Zamar uses it to know a new version replaces an old one. |
| `name` | Short name people see (up to 80 characters). |
| `version` | `major.minor.patch`, e.g. `1.0.0`. Raise it every time you publish a change. Zamar replaces an older version when a newer one is added, and refuses to go backwards. |
| `author` | You or your church. |
| `description` | One or two sentences. |
| `homepage` | Optional. Must start with `https://`. |
| `minZamar` | The oldest Zamar it works with, e.g. `1.0.0`. |
| `licence` | How others may use it, e.g. `CC0 1.0 (public domain)`, `CC BY 4.0`. Only share things you have the right to share. |
| `contents` | What it adds (below). Leave out kinds you do not use. |

## 3. The kinds of content

### Slide looks (`looks`)

A look is a set of slide settings people can pick with one click in
Settings → "Looks from add-ons". Leave out anything you do not want to change.

```json
"looks": [
  {
    "name": "Sunrise",
    "look": {
      "fontFamily": "Georgia, \"Times New Roman\", serif",
      "maxFontSize": 84,
      "color": "#FFFFFF",
      "shadow": true,
      "background": "#12204A",
      "backgroundImage": "backgrounds/cross-sunrise.jpg",
      "backgroundDim": 20,
      "align": "center"
    }
  }
]
```

| Setting | Allowed values |
| --- | --- |
| `fontFamily` | Font names only (letters, spaces, quotes, commas). Pick fonts every computer has, or list a fallback. |
| `maxFontSize` | 40 to 140 (pixels on a 1080-pixel-tall screen; words shrink to fit). |
| `color`, `background` | Colours as `#RRGGBB`. |
| `shadow`, `showVerseNumbers`, `contrastGuard` | `true` or `false`. |
| `align` | `"center"` or `"left"`. |
| `backgroundImage` | A picture inside the add-on (`.jpg`, `.png`, `.webp`, `.gif`). |
| `backgroundVideo` | A looping video inside the add-on (`.mp4`, `.webm`, `.mov`, `.m4v`). |
| `backgroundDim` | 0 to 80: how much to darken the picture so words stay readable. |
| `safeBottom` | 0 to 25: percent of the screen bottom that words keep clear of. |
| `bibleMaxChars` | 120 to 600: how much of a Bible passage fits on one slide. |

### Backgrounds (`backgrounds`)

Pictures and videos added to the church's Pictures & videos list. Videos loop
silently, like most worship backgrounds.

```json
"backgrounds": [
  { "file": "backgrounds/cross-sunrise.jpg", "name": "Cross at sunrise", "credit": "Photo: Jo Smith" },
  { "file": "backgrounds/lilies.mp4", "name": "Lilies (loop)" }
]
```

Use 1920 × 1080 pictures (JPG, quality around 85) and H.264 MP4 videos. Keep loops short
(10 to 30 seconds) so the whole add-on stays small.

### Countdown videos (`countdowns`)

Countdown videos ("Service starts in 5:00") are added to the Pictures & videos list,
set to play once with sound. Same format as backgrounds:

```json
"countdowns": [{ "file": "countdowns/five-minutes.mp4", "name": "Five minute countdown" }]
```

(Zamar's own built-in countdown, in the Sunday tools, keeps its usual look.)

### Songs (`songs`)

Only share songs that are in the public domain, or that you wrote and are happy to
share. Songs under copyright (most modern worship songs) must not go in add-ons.

Each entry points at a file Zamar can already read when bringing in songs:
OpenLyrics (`.xml`), ChordPro (`.cho`, `.chordpro`, `.chopro`, `.crd`), CCLI SongSelect
(`.txt`, `.usr`) or plain text (`.txt`). You can also use a `.json` file with one song or
a list, in Zamar's own shape:

```json
[
  {
    "title": "Christ the Lord Is Risen Today",
    "author": "Charles Wesley",
    "copyright": "Public domain",
    "lyrics": "[Verse 1]\nChrist the Lord is risen today, Alleluia!\nEarthly friends and angels say, Alleluia!",
    "arrangement": "",
    "linesPerSlide": 2
  }
]
```

```json
"songs": [{ "file": "songs/christ-the-lord-is-risen-today.xml" }, { "file": "songs/hymns.json" }]
```

If a church already has the same song, Zamar does not add it twice. If a church edits
a song that came from your add-on, the edited song becomes theirs: removing or updating
your add-on keeps it.

### Bibles (`bibles`)

Only Bibles you may share (public domain or an open licence). Accepted files: Zamar's
own `.zbible`, OSIS (`.xml`, `.osis`), Zefania XML or Beblia XML. Up to 60 MB each.

```json
"bibles": [{ "file": "bibles/kjv-1611.xml" }]
```

### Translations of Zamar (`languages`)

A language file made with Settings → "Save a blank language file…" (Pro) (the same
`.json` file used by "Get more languages"):

```json
"languages": [{ "file": "languages/cy.json" }]
```

If the church already has its own file for that language, theirs is kept.

## 4. Rules Zamar checks

An add-on is refused, with a plain message, if any of these are broken:

- `addon.json` is missing, is not valid JSON, or a field above is missing or wrong;
- it needs a newer Zamar than the one installed (`minZamar`);
- the whole add-on is more than **500 MB** unpacked, or has more than **1000** files;
- a file name tries to leave the add-on's folder (`..`, starting with `/`, drive letters, back-slashes);
- it holds a file type that is not allowed. Allowed: `.jpg .jpeg .png .webp .gif .mp4 .m4v .webm .mov .xml .osis .zbible .cho .chordpro .chopro .crd .txt .usr .json .md`. Programs, scripts, web pages and SVG pictures are never allowed;
- a file listed in `addon.json` is not in the zip;
- a song, Bible or language file cannot be read.

If anything fails, nothing at all is added.

## 5. Making the file and testing it

1. Put `addon.json` and your files in a folder.
2. Select **the contents** of the folder (not the folder itself) and make a zip:
   - Windows: select the files → right-click → Send to → Compressed (zipped) folder.
   - Mac: select the files → right-click → Compress.
3. Rename the zip from `.zip` to `.zamaraddon`.
4. In Zamar, open Settings → Add-ons → "Add from file…" (or drag the file onto that
   section, or double-click it). Check the list of contents, then press **Add**.
5. Try everything: pick each look, put each background on screen, open each song.
6. Test "Turn off" (everything should disappear from the lists) and "Remove".
7. Publishing a fix? Raise `version` and add it again: it replaces the old one.

The example in this folder is built by `npx tsx scripts/build-example-addon.ts`; it is
a good starting point to copy.

## 6. Getting listed in "Find add-ons"

"Find add-ons" in Zamar reads [`index.json`](index.json) from this folder. To be listed:

1. Host your `.zamaraddon` file somewhere with an `https://` link that never changes
   (a GitHub release works well), or ask for it to be kept in this folder.
2. Work out its size in bytes and its SHA-256 fingerprint:
   - Windows (PowerShell): `Get-FileHash my-addon.zamaraddon -Algorithm SHA256`
   - Mac: `shasum -a 256 my-addon.zamaraddon`
3. Open a pull request (or an issue) on the Zamar GitHub project adding an entry:

```json
{
  "id": "org.gracechurch.easter-looks",
  "name": "Easter looks",
  "description": "Three Easter slide looks with sunrise backgrounds.",
  "author": "Grace Church media team",
  "version": "1.0.0",
  "size": 18234567,
  "url": "https://github.com/gracechurch/zamar-easter/releases/download/v1.0.0/easter-looks.zamaraddon",
  "sha256": "…64 letters and numbers…",
  "minZamar": "1.0.0",
  "counts": { "looks": 3, "backgrounds": 3 }
}
```

Zamar downloads the file, refuses it if its size or fingerprint does not match the list,
then checks it exactly like a file added by hand. Each new version needs a new entry
(new `version`, `size` and `sha256`).

Reviewers check that the licence allows sharing, that songs and Bibles are public
domain or openly licensed, and that the looks are readable on a projector.
