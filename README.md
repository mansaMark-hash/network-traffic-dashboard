# PacketScope — Network Traffic Dashboard

An offline browser dashboard for practicing defensive network traffic analysis using **synthetic or consistently pseudonymized packet metadata**. It is a BSc Computer Science portfolio learning project, built with AI assistance for implementation and testing. Review and adapt it to demonstrate your own understanding.

## Quick start (Kali Linux, Windows or macOS)

1. Download or clone this repository:
   ```bash
   git clone https://github.com/mansaMark-hash/network-traffic-dashboard.git
   cd network-traffic-dashboard
   ```
2. Open `index.html` in a modern browser. On Kali, `xdg-open index.html` works if a desktop browser is available. There is no server, package install, account, or internet requirement for the dashboard itself.
3. The included synthetic demo loads automatically. Explore protocol counts, minute-by-minute activity, top sources, flagged patterns, and the packet metadata table.
4. Choose **Load sanitized CSV** to inspect a different valid local file, **Clear filters** to show all traffic, or **Reset to demo** to restore the example.

If your browser restricts scripts on local files, you may serve the folder on your own loopback interface only (no upload endpoint): `python3 -m http.server 8000 --bind 127.0.0.1`, then open `http://127.0.0.1:8000/`. Stop the local server with Ctrl+C after use.

## Dashboard features

| View | Purpose |
| --- | --- |
| Metrics | Count packets, sum recorded bytes, count distinct aliases, count review flags |
| Protocol mix | Compare TCP, UDP, ICMP, and OTHER packet counts |
| Timeline | Inspect the latest 60 nonempty UTC minutes in the filtered data |
| Top sources | Rank up to eight pseudonymous source aliases by byte volume |
| Review flags | Show packet bursts, unusual byte volume, and destination port variety |
| Packet table | Inspect the newest 100 rows in the selected dataset |
| Filters | Recalculate all metrics and flags by protocol and source alias |

The included 65-row dataset models ordinary lab traffic and three deliberate **review flags**. It does not describe an actual network or actual incident.

## Input format

Do not import raw captures, payloads, credentials or actual network addresses. Prepare an authorized six-column metadata export elsewhere, with all addresses consistently mapped to fictional documentation aliases before using this app. Learn and demo with the included synthetic fixture first.

The input is a UTF-8 text file with this exact header and one unquoted, comma-separated record per line:

```csv
timestamp,source,destination,protocol,destination_port,bytes
2026-01-01T12:00:00Z,192.0.2.10,198.51.100.20,TCP,443,615
2026-01-01T12:00:05Z,192.0.2.12,203.0.113.1,ICMP,0,84
```

- `timestamp`: a valid UTC date/time, YYYY-MM-DDTHH:mm:ssZ, whole seconds.
- `source`, `destination`: IPv4 documentation aliases only: 192.0.2.1–254, 198.51.100.1–254, or 203.0.113.1–254 (RFC 5737). Real addresses, IPv6, address octets 0 and 255 and hostnames are rejected.
- `protocol`: TCP, UDP, ICMP or OTHER (uppercase).
- `destination_port`: integer 1–65535 for TCP/UDP; 0 for ICMP/OTHER.
- `bytes`: integer 0–65535, representing recorded packet length, not payload contents. Zero means an explicitly recorded zero, not missing data.
- Limits: 10,000 rows and 2 MiB. No arbitrary CSV quoting or extra columns. Windows CRLF and a UTF-8 BOM are supported.

Invalid files are rejected without replacing the current dataset. File names aren't displayed. No packet acquisition, transmission or payload parsing is performed by this project.

## Review rules

All rules operate on the currently filtered data in **fixed UTC minute bins**.

- Packet burst: a source has at least 20 packets in one minute.
- High byte volume: a source has at least 18,000 bytes in one minute.
- Port variety: a source/destination pair has at least eight distinct TCP/UDP destination port numbers in one minute. Repeated port numbers, including the same number across TCP and UDP, count once.

Thresholds are intentionally small to make the synthetic exercise easy to reproduce. These flags are prompts for investigation, **not a verified attack, risk score, or production IDS**. For example, a legitimate backup might cause a byte-volume flag; a normal service inventory could show diverse ports. A lack of flags does not establish safety.

## Tests

Model and controller tests are dependency-free and use Node.js 22+:

```bash
node --test tests/*.test.cjs
```

For automated browser tests, install Python 3.12+ and Playwright in a separate virtual environment:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright==1.62.0
python -m playwright install chromium
python -m unittest discover -s tests -p 'test_browser.py' -v
```

On Windows, activate with `.venv\Scripts\activate` instead. On supported Linux distributions, Playwright may need system browser dependencies; see the Playwright installation documentation. Alternatively, set `CHROMIUM_EXECUTABLE` to a compatible installed Chromium executable. The browser tests exercise loading the demo, filters, local file selection, invalid-file rollback, and mobile layout. GitHub Actions defines separate model and Chromium checks.

## Project structure

```
index.html              Dashboard markup
styles.css              Responsive UI styles
model.js                Strict parser and pure analysis model
demo.js                 Embedded synthetic CSV for offline use
app.js                  Browser controller and safe DOM rendering
examples/synthetic.csv  Same dataset, available for local file selection
tests/                  Unit and real-browser integration tests
docs/                   Design and interview walkthrough
.github/workflows/      Automated CI
```

## Privacy and limits

All processing happens in the browser tab, with no cookies, local storage, external calls or tracking. The page sets a restrictive Content Security Policy and renders data as text. Nothing is saved automatically; reload or reset to discard the displayed dataset. Browser/OS history, memory and screenshots are outside the app's control. Pseudonymization is not anonymization: timestamps and traffic patterns can still be sensitive. Do not commit, share or upload derived real-world records. The included `.gitignore` excludes CSVs except the provided synthetic example and common capture formats, but is not a substitute for checking every staged file.

PacketScope is a metadata teaching tool, not a packet sniffer, threat-intelligence platform, production IDS, digital-forensics system, or compliance report. It does not inspect payloads, track bidirectional sessions, infer application identity from port numbers, identify users, discover live hosts, or distinguish benign and malicious behavior. Fixed-minute bins can miss activity spanning minute boundaries; filtering changes the data used for heuristics. The app accepts only IPv4 documentation aliases, so it cannot be used directly with production captures. Browser memory and display limits apply.

## Learn more / next steps

See [architecture and demo guide](docs/architecture.md) for a repeatable walkthrough, design decisions, and exercises. For internships, explain the difference between a packet count, byte count, and a review flag, and how you would validate false positives using authorized context.
