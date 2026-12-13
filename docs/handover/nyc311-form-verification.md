# NYC311 form verification and handover

Prepared December 13, 2026 for Swastik and the LemonAid team at Daanvir's request.

## Current result

The actual apartment-specific heat complaint form was opened through the official visible action using String Browser. Its heading was **Heat or Hot Water Complaint in Apartment**. The location page was inspected with all resident fields blank. No complaint was submitted. Opening this flow can create an unsubmitted city draft.

The complete required field list is still unverified. The generic LemonAid review fields should not be represented as the government form's confirmed schema. PR #62 implements filing infrastructure and simulated submission tests, but live form completion remains unverified. Keep `ENABLE_NYC311_FILING=0` until the portal adapter is validated.

## Verified official route and heat rule

Public entry page https://portal.311.nyc.gov/article/?kanumber=KA-01036

1. Expand **Heat or Hot Water Complaint Apartment**. This is an article accordion, identified by `data-toggle="collapse"` and `data-target`.
2. The visible action is **Report a heat or hot water problem affecting a single apartment.**
3. Activating it through normal UI opens **Heat or Hot Water Complaint in Apartment**.
4. The progress indicator shows **Step 1**, **Step 2**, **Who**, **Review**.

The other visible heat action concerns an entire residential building. It must not be selected for an apartment-specific report.

The official article was fetched again during this verification. During October 1 through May 31, from 6 AM to 10 PM, indoor temperature must be at least **68°F when outdoor temperature falls below 55°F**. From 10 PM to 6 AM, the indoor minimum is **62°F**, regardless of outdoor temperature. For the example of 65°F at 8 AM, the daytime requirement depends on the date and outdoor temperature. The threshold stated on this page is 68°F. Ask for the actual date, time and outdoor measurement if needed. Do not invent them or claim the portal requires measurement fields before inspecting Step 2.

Apartment complaints require contact information according to the same official article. The exact controls and validation for Who remain unverified.

## Actual first-page observation

The page text showed the following labels.

| Label | Observed behavior | Required status |
|---|---|---|
| Location Type | Visible label. Current extractor did not expose its underlying control. | Unverified |
| Address | Visible label with a custom address component. Extracted button has label `Select-Address-Where-Section`. | Unverified |
| Apartment # | Visible text input. Existing regex does not recognize the trailing `#`. | Unverified |
| Leave this field blank | Honeypot input. Never populate it. | Must stay blank |

Other controls included a navigation button with an empty extracted label. The extractor misses button `value` text. The native `required` and `aria-required` checks reported false for visible controls, which is insufficient evidence for Power Apps validation requirements.

The portal was inspected once through this heat entry action. No address, apartment, name, phone, email, temperature or complaint narrative was entered. Step 2, Who and Review were not traversed. Going beyond the address step requires actual location input and may persist further city draft state. Use an explicitly authorized real situation for that validation, or obtain an official test environment. Do not enter fabricated resident details to advance the government form.

## Concrete defects to fix

Relevant feature branch `daanvir/gemini-string-311`, PR https://github.com/Ronak-Pradhan/LemonAid/pull/62, latest fix commit `3f00ba2`.

- `netlify/server/lib/string/browser311.ts` observes standard inputs and selects but misses custom combobox/address components. Inspect their visible DOM and accessibility attributes through WebDriver. Include associated labels, disabled state, radio group identity, actual navigation button text/value, required-marker evidence and validation messages. Keep hidden fields and honeypots out of editable fields.
- `netlify/server/lib/string/run311.ts` recognizes only a small set of label patterns. `Apartment #` currently fails those patterns. Do not equate a regex miss with an unsupported complaint.
- Gemini currently receives controls only when multiple known regex patterns match. Unrecognized required fields receive no mapping attempt. The patterns are largely disjoint, so runtime Gemini mapping is seldom invoked. Extend sanitized semantic classification while keeping resident values and arbitrary page instructions out of model inputs.
- The runner treats exact matching dropdown options as necessary. Inspect the official option set for the specific problem and location before selecting. Do not send arbitrary free-text problems as an assumed dropdown option.
- `details311.ts` validates ZIP syntax only. It does not verify the ZIP against the building. It also accepts an address containing an apartment suffix while apartment is supplied separately. Reuse NYC address intelligence to resolve and review the structured address.
- `EscalateScreen.tsx` currently renders a fixed application form. Those labels are not derived from the dedicated government form's confirmed required fields. Keep the one-review experience, but back the form with a verified complaint-specific schema and explain any unsupported requirements.
- The runner currently catches pre-submit errors into a generic manual-filing outcome. Add non-sensitive reason codes and localized messages for missing information, unknown fields, unsupported options, authentication, CAPTCHA and portal validation failures.

## Suggested next implementation sequence

1. Read the files above and PR #62 before changing code. Preserve idempotency, private data handling, localization and confirmation-only escalation.
2. Fix first-page extraction using the observed real location-page evidence. Add fixtures of the actual structure with session identifiers, private values and hidden tokens removed.
3. Verify the exact location widget and navigation through normal UI. Avoid hidden metadata changes and undocumented submission endpoints.
4. With an authorized actual location, inspect Step 2 and Who. Record each visible label, allowed options, required evidence and conditional dependencies. Verify whether indoor temperature, outdoor temperature, observation time and landlord-notification facts are requested. Keep these unknown until observed.
5. Build the LemonAid review schema from those findings. Resolve actual values locally and send only sanitized field semantics and opaque control identifiers to Gemini.
6. Test form traversal, review mismatch, missing fields, CAPTCHA, confirmation and ambiguous outcomes against local fixtures. Runtime must require explicit final authorization and must never retry an ambiguous submission automatically.
7. Verify genuine end-to-end filing only for an authorized real complaint. A populated practice form and passing synthetic tests do not establish compatibility with the government portal.

## Keys and tests already verified

Both local credentials were present. Google's API confirmed availability of configured `gemini-3.5-flash-lite`, and a synthetic field-mapping request succeeded. String Browser created a session and rendered the official article and location page. No credentials or resident values appear in this document.

The feature branch previously passed `npm run check` with 318 tests across 51 files and `npm run build`. These tests include simulated submission, persistence and duplicate protection. They do not verify the later live form pages. The production build reports the existing large-bundle warning.

String Web Access returned `402 free_credit_exhausted` during this investigation. The separately configured String Browser worked for the inspection. Review account usage before further sessions.

This document is being published directly to main at Daanvir's explicit request. The implementation in PR #62 remains a separate review item.
