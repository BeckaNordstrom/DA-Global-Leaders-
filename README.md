# DA Global Retreat 2027 — Registration Form

## Setup

1. Open `src/App.jsx`
2. Replace the two config values at the top of the file:
   - `AIRTABLE_TOKEN` — your Airtable personal access token
   - `AIRTABLE_BASE_ID` — the `appXXXXXXXX` from your Airtable base URL

## Deploy to Vercel

1. Push this folder to a GitHub repo
2. Import the repo in Vercel
3. No build settings needed — Vercel detects Create React App automatically
4. Deploy

## Airtable table required

Table name: `Attendees`
See field list in App.jsx FIELD_MAP for all required columns.

## Event Hub

Update the Event Hub to read from the same Airtable base using the same token and Base ID.
