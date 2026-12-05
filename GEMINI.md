# NextRole · Job Analytics & Tracking

## Primary Chrome Profile for Testing & Scraping
- Always use the logged-in Chrome profile at `"C:\Users\FSOS\twitch-scraper-profile"` with remote debugging port 9223 as the primary browser session across all tasks and testing:
  ```powershell
  "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9223 --user-data-dir="C:\Users\FSOS\twitch-scraper-profile" --no-first-run --no-default-browser-check --flag-switches-begin --flag-switches-end
  ```
- Connect via CDP / Playwright at `http://127.0.0.1:9223`.
