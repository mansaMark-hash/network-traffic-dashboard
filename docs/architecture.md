# Architecture and learning walkthrough

## Data flow

```text
Embedded synthetic demo OR selected local CSV
          │
          ▼
parseCSV: strict schema, alias validation, numeric limits
          │
          ▼
in-memory array of normalized records
          │
          ▼
analyze: filter → aggregate per protocol / minute / source / pair
          │
          ├─► metrics, protocol mix, timeline, top talkers
          ├─► descriptive rule flags
          └─► newest packet metadata
          │
          ▼
app: textContent + semantic HTML progress bars and table
```

The model is independent of the DOM and returns newly aggregated data without mutating input rows. It uses single-pass grouping with Maps and Sets, followed by sorting; aggregation is approximately O(n), sorting O(n log n), memory O(n). Parsed input and rendered rows are bounded independently. The controller validates new data before replacing the existing view, and a generation counter prevents slow/stale file reads overriding a newer selection or reset. Strict validation rejects real IP addresses, arbitrary text fields, payloads and unexpected columns. The model is also exposed as a Node-compatible module for dependency-free tests.

## Two-minute demonstration

1. Open index.html. There are 65 packets, 44 TCP, 18 UDP and three ICMP. Five source aliases, four destination aliases and three review flags are displayed.
2. Choose TCP, then source 192.0.2.90. There are 22 records totaling 22,000 bytes in one UTC minute. Two rules fire: packet burst and high byte volume.
3. Clear filters and choose source 192.0.2.91. The demo includes ten distinct transport port numbers for one destination alias within one minute. Only port variety is flagged.
4. Select UDP and source 192.0.2.90 simultaneously. The view is empty because the filters don't match any records. Clear filters again.
5. Load examples/synthetic.csv from disk. Change one fictional alias to an address outside the documentation ranges in a temporary copy and try loading that copy. The invalid file is rejected; the loaded dataset remains in place.
6. Reset to the embedded demo and explain why byte volume and port variety are not evidence of a real intrusion.

## Analyst's follow-up questions

- Is the observed byte volume normal for the authorized training network at this time?
- Do logging coverage or dropped metadata rows change the result?
- Are several flags describing the same minute or independent events?
- Would investigating an apparent burst require authorization to inspect another source of telemetry? Who can provide that context?

## Exercises

1. Trace one synthetic record through parsing, filtering and the protocol summary.
2. Add a unit test for exactly seven unique port numbers versus eight.
3. Adjust demo thresholds and write down which benign and synthetic patterns become flagged. Explain the tradeoff between sensitivity and false positive rate.
4. Extend the model to report per-minute protocol counts. Add a deterministic test before editing the UI.
5. Design a mock incident note using just a fictional source alias, timestamps, rule name and count. Include uncertainty and a next verification step; don't label an alias as malicious just because a threshold was met.

All lab data in this repository is fictional. Do not use unauthorized real network data, and avoid publishing any sensitive metadata. This is an AI-assisted educational project rather than a claim of independent authorship, a production deployment or measured threat-detection accuracy.
