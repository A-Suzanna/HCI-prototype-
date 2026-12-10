# StudySpace

HCI final project: a web app for finding and holding a study seat on campus.
Built with plain HTML, CSS and JavaScript (no libraries, no build step).

## Files
- `index.html`  - the structure: every screen is a <section>
- `style.css`   - colors, layout and responsive rules (laptop, iPad, phone)
- `script.js`   - the logic: filters, seat map, booking form, hold countdown

## Run on localhost in VS Code
**Option A - Live Server (easiest)**
1. In VS Code, open the `studyspace` folder (File > Open Folder).
2. Install the extension "Live Server" (by Ritwick Dey).
3. Right-click `index.html` > "Open with Live Server".
   It opens at http://127.0.0.1:5500 and refreshes when you save.

**Option B - terminal (no extension)**
1. In VS Code: Terminal > New Terminal.
2. Run: `python -m http.server 8000`  (or `python3 ...` on Mac/Linux)
3. Open http://localhost:8000 in your browser.

(Double-clicking `index.html` also works, since there is no backend.)

## Demo tip
A checkbox at the bottom switches the hold between 1 minute (demo) and 20 minutes (real).
