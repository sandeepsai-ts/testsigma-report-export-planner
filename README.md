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

## Hosting it for others

`index.html` is only the front end. It can be hosted anywhere (for example GitHub Pages), but Testsigma's API can't be called from a web page, so it always needs a relay running somewhere:

1. Deploy `server.mjs` to any Node host (Railway, Render, Fly, a VM). A `Dockerfile` and `package.json` are included. Set `ALLOW_ORIGIN` to the page's origin, for example `ALLOW_ORIGIN=https://yourname.github.io`.
2. Open the page with the relay in the link: `https://yourname.github.io/testsigma-report-export-planner/?relay=https://your-relay.example.com`
3. Or serve everything from the relay itself (it serves `index.html` at `/`) and leave the relay box empty.

The relay only forwards GET requests to the Testsigma hosts, allows only the origins you list, rate-limits each IP (`RATE_LIMIT_PER_MIN`, default 3000) and never stores or logs the API key. Because customers' keys pass through it, run it yourself and put it behind HTTPS.

## On-premise Testsigma

Run the relay inside the customer's network and point it at their server. The page then lists that server in the Region list.

```bash
EXTRA_HOSTS="onprem=https://testsigma.company.internal" node server.mjs
```

- Open `http://<relay-host>:8791/` (the relay serves the page too), choose "On-premise: onprem", paste the API key.
- Internal `http://` hosts are allowed in `EXTRA_HOSTS`. For a self-signed certificate, start Node with `NODE_EXTRA_CA_CERTS=/path/to/ca.pem`.
- Opening `index.html` on its own is not enough: the Testsigma API does not allow calls from other web origins, so something has to relay or sit on the same origin (a reverse-proxy path in front of both works too).
- The API paths and the export limit on an on-premise version may differ from the cloud docs. Check one small run first.

## Bulk export

- **Export all test case reports** asks Testsigma for a PDF for every counted test case that is within the step limit, two at a time. A suite over the limit also has **Export all its cases**.
- Progress shows as "N of M ready". **Stop queue** keeps the finished ones and stops the rest.
- **Download all ready** downloads every finished PDF one after another (about a second apart). The browser may ask once to allow multiple downloads.
- Each row can have its own screenshot and resolution; untouched rows use the defaults above the table.

## Status

Built from the Testsigma API docs and tested against a mock. Still to confirm on a real account:

- listing runs by plan ID
- whether step counts include every iteration of a data-driven test case
- how export progress is reported
- the exact layout of suite-level and case-level PDFs
