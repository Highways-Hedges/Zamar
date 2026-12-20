# Zamar languages

Zamar is written in English. This folder is where finished translations are shared.
Inside Zamar, **Settings → Get more languages** reads `index.json` here and downloads the language a church picks.
After that one download the language works with no internet.

## Translate Zamar into your language

1. In Zamar, switch to **Pro**, open **Settings** and press **Save a blank language file…**.
2. Open the file in any text editor. Set `"code"` (for example `"es"`, `"fr"`, `"pt-BR"`) and `"name"` (the language's own name, for example `"Español"`).
3. Translate the text after `"pro"` and `"simple"` for each entry.
   - `"simple"` must use plain, everyday words a first-time volunteer understands.
   - Keep anything in `{curly brackets}` exactly as it is.
   - Keep `\n` where it appears: it starts a new paragraph.
   - You do not have to finish. Anything left in English is shown in English.
4. In Zamar, press **Add a language file…** and try it.

## Share it

Open a pull request that adds your file as `languages/<code>.json` (lower case, for example `languages/es.json`) and one line in `index.json`:

```json
{ "code": "es", "name": "Español", "done": 950, "total": 1000 }
```

`done` and `total` are the numbers Zamar shows when you add the file.
