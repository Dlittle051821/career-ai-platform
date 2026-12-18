# Document Hub V1.0 — Responsive QA (this release)

The only interface change in this release is one sentence: a file still waiting for its security check after 20
minutes now reads "Received and stored safely. The security check is taking longer than usual — you don't need to
upload it again; it will open here as soon as the check finishes." It uses the existing note component — no new
styles, no layout change.

Method: production build of this release (`next build` + `next start`, switch `on`) against the local stand-in,
student with one pending file 35 minutes old; headless Chrome at each width, scrolled to the message; checked that the
message renders, lies inside the viewport and the page has no horizontal overflow. Screenshots in
`evidence/responsive/`.

| Width × height | Message shown | Inside viewport | Horizontal overflow | Result |
|---|---|---|---|---|
| 1280 × 800 | yes | yes | none | PASS |
| 1440 × 900 | yes | yes | none | PASS |
| 1920 × 1080 | yes | yes | none | PASS |
| 768 × 1024 | yes | yes | none | PASS |
| 1024 × 768 | yes | yes | none | PASS |
| 320 × 640 | yes | yes | none | PASS |
| 360 × 740 | yes | yes | none | PASS |
| 375 × 812 | yes | yes | none | PASS |
| 390 × 844 | yes | yes | none | PASS |
| 430 × 932 | yes | yes | none | PASS |
| 440 × 956 | yes | yes | none | PASS |

Not covered here: real devices, the Document Hub on real QA in a browser (switch off on QA Preview), and the rest of
the Hub, which is unchanged from Platform Enhancement V1.0 (see its mobile-responsiveness report).
