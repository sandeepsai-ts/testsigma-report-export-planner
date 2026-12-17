# Test Report Export Planner

A small web page plus a read-only relay for large Testsigma test plans. It tells you whether a plan's report is too large to export in one go (Testsigma's export limit is currently 10,000 steps), and it requests a PDF per suite or per test case.

## Run it

```bash
node server.mjs
```

Open http://127.0.0.1:8791/ (do not open `index.html` as a file; the page needs the relay).

Needs Node 18 or newer. There are no dependencies.

## Use it

1. Pick your region, paste your Testsigma API key (Settings > API Keys), and enter a test plan ID or a run ID.
2. The page counts the steps in every test case and shows whether the run fits the limit, per suite and per case.
3. Export PDFs for a suite or a single test case. Testsigma builds the PDF; the page only requests it and gives you the download.

If the plan ID lookup doesn't work for your account, switch to Run ID (the "Execution ID" on the run result page).

## How it works

Testsigma's API does not allow calls made directly from a web page (CORS), so `server.mjs` relays them:

- GET only, and only to the Testsigma hosts for the US, EU and India regions.
- Paths must start with `/api/`.
- The API key is passed through on each request and is never stored or logged.
- On-premise hosts: set `EXTRA_HOSTS="name=https://host,other=https://host2"`.
- Port and bind address: `PORT` and `BIND` (defaults 8791 and 127.0.0.1). Keep it bound to localhost unless you put it behind your own HTTPS and access control, because it forwards whatever API key the caller sends.

## Status

Built from the Testsigma API docs and tested against a mock. Still to confirm on a real account:

- listing runs by plan ID
- whether step counts include every iteration of a data-driven test case
- how export progress is reported
- the exact layout of suite-level and case-level PDFs
