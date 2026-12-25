# Spartan Field Sales

Open /sales-app/ on the same origin as the CRM after the normal Vite build. The CRM stays at /. For local setup follow the root README. No extra server, accounts, API keys or migrations are required.

Use HTTPS or localhost to install. In Chrome use Install app, or in Safari use Share → Add to Home Screen. Open online once to populate the offline cache. More → Reset demo resets only the sales demo.

## Walkthrough

1. Today → Mumbai branch → Next location shows a sample route. More → Attendance starts or ends a shift.
2. Nearby → choose radius and grade → customer → Site check-in. Test fake GPS, unusual travel or out-of-range first. Select Inside site to start and end a visit.
3. Scan card twice to review duplicates. Voice lead → Start → Stop opens an editable sample. Clients also accepts manual entries. Customer profiles support sample purchase orders and WhatsApp previews.
4. More → Call log → toggle recording for the example company line. Meeting → Start → Stop shows a sample transcript and a reminder action.
5. New quote → L&T → Fire lift → discount above zero → simulate approval → print or save as PDF. Rates are illustrative. The estimates use the CRM calculator.
6. Bell → payment → set reminder → export calendar event. More → Daily report downloads today's activity.

This is a standalone frontend demonstration. All customers, calls, receipts and route positions are samples. No device tracking, OCR, microphone access, SIM recording, AI processing, actual messaging, push or Tally connections. No audio files are created. Demo state stays in this browser, separate from the CRM. Use fictitious details only.

Run npm run lint, npm run build and node --import tsx --test src/lib/*.test.ts sales-app/model.test.ts.
