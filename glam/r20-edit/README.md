# GLAM R20 isolated preview editor

The preview editor is a separate Workers service. Do not put the editor source, test harness, or database in a public Pages manifest. Its only binding is EDIT, a dedicated preview D1 database. The staff path requires the preview Access application with the GLAM staff eligibility rule. The service verifies its own audience and issuer and rejects other hosts. The public GET /selection returns revision and product selections only.

Build from this directory using the static preview directory containing products0.json through products7.json and the preview Access application audience.

    python build.py "$PREVIEW" initial.json "$AUD" > worker.mjs

For offline testing, use Node 24 with an in-memory database. Never expose the harness beyond loopback. Start the preview on loopback port 8021 and the test service on port 8022, then run the browser tests with CHROME set to the Chromium executable.

    python -m http.server --bind 127.0.0.1 -d "$PREVIEW" 8021
    node harness.mjs "$AUD"
    python staff.py

The public preview includes a data-r20-preview status element and its connect-src allows the dedicated editor origin. A missing or invalid response falls back to the labelled sample. Reload storefront pages after saving. The initial lists are illustrative. Revision zero is the static baseline. Saves append a revision conditionally and never update catalogue rows. If confirmation is uncertain, reload and check before taking another action. To restore earlier selections, reselect them and save a new revision.
