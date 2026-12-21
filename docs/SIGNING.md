# Signing Zamar's installers

Unsigned installers work, but Windows shows "Windows protected your PC" and macOS refuses to open the app until the person clicks **Open Anyway** in System Settings. Signing removes those warnings.

The build (`.github/workflows/build.yml`) signs **by itself** as soon as the secrets below exist. If they are missing, it builds exactly as before: unsigned on Windows and ad-hoc signed on Mac. Nothing else has to change. Pull requests from forks never see secrets, so they always build unsigned.

Secrets go in GitHub: **Settings → Secrets and variables → Actions → New repository secret**. "Variables" are on the tab next to it.

---

## Windows

Choose **one** of these two.

### Option A: SignPath (free for open-source projects)

SignPath Foundation gives free code signing to open-source projects like Zamar. The signature carries the name "SignPath Foundation".

1. Apply at <https://signpath.org/apply> with the GitHub link to Zamar.
2. When accepted, in the SignPath web app:
   - Create a project with slug `zamar` (or another name, see step 4).
   - Link it to the GitHub repository (they call this a "trusted build system": add **GitHub.com**).
   - Note the signing policy slug (usually `release-signing`).
   - Create an API token for a CI user that is allowed to submit signing requests.
3. In GitHub, add:
   - Secret `SIGNPATH_API_TOKEN`: the API token.
   - Variable `SIGNPATH_ORGANIZATION_ID`: your SignPath organisation id (a long id from the SignPath web app).
4. Only if your names differ from the defaults, add variables `SIGNPATH_PROJECT_SLUG` (default `zamar`) and `SIGNPATH_SIGNING_POLICY_SLUG` (default `release-signing`).

The build uploads the finished `Zamar-Setup-….exe`, waits for SignPath to sign it, and puts the signed one in the release. If you want the `Zamar.exe` *inside* the installer signed too, set up a SignPath "artifact configuration" for deep signing of the NSIS installer (SignPath's documentation shows how).

### Option B: your own certificate

Buy an OV or EV code signing certificate (for example from Certum, Sectigo or SSL.com). Note: since 2023 new certificates are usually delivered on a USB token or in a cloud signing service, which cannot be used as a file. If yours is a `.pfx` file:

1. Turn it into one line of text. On a Mac or Linux: `base64 -i zamar.pfx | tr -d '\n' > zamar.txt`. On Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("zamar.pfx")) > zamar.txt`.
2. Add secret `WIN_CSC_LINK`: the contents of `zamar.txt`.
3. Add secret `WIN_CSC_KEY_PASSWORD`: the certificate's password.
4. Delete `zamar.txt` from your computer.

If both are set up, your own certificate (Option B) is used and SignPath is skipped.

---

## macOS (signing and notarisation)

You need an Apple Developer account (99 USD a year) at <https://developer.apple.com>.

1. **Make the certificate.** On a Mac, open Xcode → Settings → Accounts → your team → **Manage Certificates** → **+** → **Developer ID Application**. (Or make it at developer.apple.com → Certificates.)
2. **Export it.** Open **Keychain Access**, find "Developer ID Application: *your name* (*TEAMID*)", right-click → **Export** → save as `zamar-mac.p12` with a password.
3. **Turn it into text:** `base64 -i zamar-mac.p12 | tr -d '\n' > zamar-mac.txt`
4. **Make an app-specific password** for notarisation at <https://account.apple.com> → Sign-In and Security → App-Specific Passwords. Call it "Zamar notarisation".
5. **Find your Team ID** at <https://developer.apple.com/account> → Membership details (10 letters and numbers).
6. Add these secrets in GitHub:

   | Secret | What to put in it |
   | --- | --- |
   | `CSC_LINK` | the contents of `zamar-mac.txt` |
   | `CSC_KEY_PASSWORD` | the password you chose when exporting |
   | `APPLE_TEAM_ID` | your Team ID |
   | `APPLE_ID` | the Apple ID email of the developer account |
   | `APPLE_APP_SPECIFIC_PASSWORD` | the app-specific password from step 4 |

7. Delete `zamar-mac.p12` and `zamar-mac.txt` from your computer (keep the certificate in your keychain).

What the build does:

- `CSC_LINK` + `CSC_KEY_PASSWORD` + `APPLE_TEAM_ID` → the app is signed with your Developer ID and the hardened runtime (permissions in `build/entitlements.mac.plist`).
- Also `APPLE_ID` + `APPLE_APP_SPECIFIC_PASSWORD` → the app is sent to Apple for notarisation (this adds 5–15 minutes to the build).
- Missing any of the first three → ad-hoc signature, exactly as before.

---

## Checking it worked

Open the build's log in GitHub Actions and look at the step **Choose how to sign**. It says which way each installer is signed, or shows a notice that it is not.

On a computer:

- **Windows:** right-click the installer → Properties → **Digital Signatures** tab shows the signer.
- **Mac:** in Terminal, `spctl -a -vv /Applications/Zamar.app` should say `accepted` and `source=Notarized Developer ID`.

When signing is working, the "Windows protected your PC" and "Open Anyway" paragraphs in the test build notes (in `build.yml`) can be removed.

## Certificates expire

Apple certificates last 5 years, Windows certificates 1–3 years. When one expires, repeat the steps and replace the secrets. Installers signed before the expiry date keep working.
