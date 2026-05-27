// api/airtable-sync.js
// Vercel serverless function — proxies form submissions to Airtable
// Also handles one-time table creation via POST /api/airtable-sync?action=setup

const AT_TOKEN = "patJ0BGSZGN19CPak.cbbe019e014edd36199bab6d92b846ba42c4b4e3e868507e3b49e338917a6da8";
const AT_BASE  = "appCbByHsE9YfNwLb";
const AT_TABLE = "Attendees";
const AT_SHOULDER_TABLE = "Shoulder Events";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  if (req.method === "OPTIONS") return res.status(200).end();

  const url = new URL(req.url, `https://${req.headers.host}`);
  const action = url.searchParams.get("action") || req.query?.action;

  // ── GET: read shoulder events ──────────────────────────────────────────────
  if (req.method === "GET" && action === "shoulder-events") {
    const r = await fetch(
      `https://api.airtable.com/v0/${AT_BASE}/${encodeURIComponent(AT_SHOULDER_TABLE)}`,
      { headers: { "Authorization": `Bearer ${AT_TOKEN}` } }
    );
    const d = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: d?.error?.message });
    return res.status(200).json({ records: d.records });
  }

  // ── GET: read attendees ────────────────────────────────────────────────────
  if (req.method === "GET" && action === "attendees") {
    const r = await fetch(
      `https://api.airtable.com/v0/${AT_BASE}/${encodeURIComponent(AT_TABLE)}?pageSize=100`,
      { headers: { "Authorization": `Bearer ${AT_TOKEN}` } }
    );
    const d = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: d?.error?.message });
    // paginate if needed
    let records = d.records || [];
    let offset = d.offset;
    while (offset) {
      const r2 = await fetch(
        `https://api.airtable.com/v0/${AT_BASE}/${encodeURIComponent(AT_TABLE)}?pageSize=100&offset=${offset}`,
        { headers: { "Authorization": `Bearer ${AT_TOKEN}` } }
      );
      const d2 = await r2.json();
      records = [...records, ...(d2.records || [])];
      offset = d2.offset;
    }
    return res.status(200).json({ records });
  }

  // ── GET/POST: one-time setup — create Shoulder Events table ──────────────
  if (action === "setup") {
    const tableSchema = {
      name: "Shoulder Events",
      fields: [
        { name: "Event Name", type: "singleLineText" },
        { name: "Status", type: "singleSelect", options: { choices: [
          { name: "Planning" }, { name: "Confirmed" }, { name: "Cancelled" }
        ]}},
        { name: "Location", type: "singleLineText" },
        { name: "Dates", type: "singleLineText" },
        { name: "DA Contact", type: "singleLineText" },
        { name: "Host", type: "singleLineText" },
        { name: "Host Contact", type: "singleLineText" },
        { name: "Registration Deadline", type: "date", options: { dateFormat: { name: "iso" } } },
        { name: "Expected Headcount", type: "number", options: { precision: 0 } },
        { name: "Actual Headcount", type: "number", options: { precision: 0 } },
        { name: "Duration", type: "singleSelect", options: { choices: [
          { name: "Half day" }, { name: "Full day" }
        ]}},
        { name: "Team Dinner", type: "singleSelect", options: { choices: [
          { name: "Yes" }, { name: "No" }, { name: "Not sure yet" }
        ]}},
        { name: "Expected Attendees", type: "multilineText" },
        { name: "Confirmed Attendees", type: "multilineText" },
        { name: "Notes", type: "multilineText" },
        { name: "Created By", type: "singleLineText" },
      ]
    };
    const r = await fetch(
      `https://api.airtable.com/v0/meta/bases/${AT_BASE}/tables`,
      {
        method: "POST",
        headers: { "Authorization": `Bearer ${AT_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify(tableSchema),
      }
    );
    const d = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: d?.error?.message, detail: d });
    return res.status(200).json({ ok: true, tableId: d.id, name: d.name });
  }

  // ── POST: upsert shoulder event ────────────────────────────────────────────
  if (req.method === "POST" && action === "shoulder-event") {
    const raw = req.body;
    console.log("Shoulder event POST received:", JSON.stringify(raw));
    const fields = {};

    if (raw["Event Name"])         fields["Event Name"]          = raw["Event Name"];
    if (raw["Location"])           fields["Location"]            = raw["Location"];
    if (raw["Dates"])              fields["Dates"]               = raw["Dates"];
    if (raw["DA Contact"])         fields["DA Contact"]          = raw["DA Contact"];
    if (raw["Host"])               fields["Host"]                = raw["Host"];
    if (raw["Host Contact"])       fields["Host Contact"]        = raw["Host Contact"];
    if (raw["Expected Attendees"]) fields["Expected Attendees"]  = raw["Expected Attendees"];
    if (raw["Notes"])              fields["Notes"]               = raw["Notes"];
    if (raw["Created By"])         fields["Created By"]          = raw["Created By"];
    if (raw["Status"])             fields["Status"]              = raw["Status"];
    if (raw["Expected Headcount"]) fields["Expected Headcount"]  = Number(raw["Expected Headcount"]);

    // Map Duration to exact Airtable single-select options
    const durationMap = {
      "Half day (no overnight required)": "Half day",
      "Full day (overnight required)":    "Full day",
      "Half day": "Half day",
      "Full day": "Full day",
    };
    if (raw["Duration"] && durationMap[raw["Duration"]]) {
      fields["Duration"] = durationMap[raw["Duration"]];
    }

    // Map Team Dinner to exact Airtable single-select options
    const dinnerMap = {
      "yes":    "Yes",
      "no":     "No",
      "unsure": "Not sure yet",
      "Yes":    "Yes",
      "No":     "No",
      "Not sure yet": "Not sure yet",
    };
    if (raw["Team Dinner"] && dinnerMap[raw["Team Dinner"]]) {
      fields["Team Dinner"] = dinnerMap[raw["Team Dinner"]];
    }

    // Search for existing record by Event Name + Host
    const searchRes = await fetch(
      `https://api.airtable.com/v0/${AT_BASE}/${encodeURIComponent(AT_SHOULDER_TABLE)}?filterByFormula=${encodeURIComponent(`AND({Event Name}="${fields["Event Name"]}",{Host}="${fields["Host"]}")`)}&maxRecords=1`,
      { headers: { "Authorization": `Bearer ${AT_TOKEN}` } }
    );
    const searchData = await searchRes.json();
    const existingId = searchData.records?.[0]?.id;

    const method = existingId ? "PATCH" : "POST";
    const url = existingId
      ? `https://api.airtable.com/v0/${AT_BASE}/${encodeURIComponent(AT_SHOULDER_TABLE)}/${existingId}`
      : `https://api.airtable.com/v0/${AT_BASE}/${encodeURIComponent(AT_SHOULDER_TABLE)}`;
    const body = existingId ? JSON.stringify({ fields }) : JSON.stringify({ records: [{ fields }] });

    const atRes = await fetch(url, {
      method,
      headers: { "Authorization": `Bearer ${AT_TOKEN}`, "Content-Type": "application/json" },
      body,
    });
    const atData = await atRes.json();
    console.log("Shoulder event Airtable response:", atRes.status, JSON.stringify(atData));
    if (!atRes.ok) return res.status(atRes.status).json({ error: atData?.error?.message, detail: atData });
    return res.status(200).json({ ok: true });
  }

  // ── POST: upsert attendee (default) ───────────────────────────────────────
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const raw = req.body;
    const name = raw["Name"];
    if (!name) return res.status(400).json({ error: "No name provided" });

    // Always send every field — empty values explicitly null/clear previous entries
    const fields = {};

    const TEXT_FIELDS = [
      "Name","Region","Attendance Status","RSVP","Not Attending Reason",
      "Departing Airport","Arrival Airport","Early Stay Plan","Late Stay Plan",
      "Extended Stay Plan","Sharing","Sharing Partner","Room Notes","Room Type",
      "Room Number","Flight Status","Dietary Reqs","Dietary Detail","Food Notes",
      "Passport Country","Visa Status","Visa Notes","Emergency Name","Emergency Phone",
      "Accessibility","Activity Other Detail","Notes","Guest Type","Status",
    ];
    // Send value if present, empty string to clear — Airtable accepts "" to clear text fields
    TEXT_FIELDS.forEach(k => { fields[k] = raw[k] ? String(raw[k]) : ""; });

    // Date fields: send value if valid, null to clear
    const DATE_FIELDS = ["Arrival Date","Departure Date","Check In","Check Out"];
    DATE_FIELDS.forEach(k => {
      fields[k] = (raw[k] && /^\d{4}-\d{2}-\d{2}$/.test(raw[k])) ? raw[k] : null;
    });

    // Number: send value or null
    fields["Guest Count"] = (raw["Guest Count"] != null && raw["Guest Count"] !== "")
      ? Number(raw["Guest Count"]) : null;

    // Checkboxes: always send explicit boolean
    const CHECKBOX_FIELDS = ["City Tour","Camel","ATV","Cooking Class","Dancing Class","Activity Other","Registered","VIP"];
    CHECKBOX_FIELDS.forEach(k => { fields[k] = raw[k] === true || raw[k] === "true"; });

    // Strip null date fields — Airtable rejects null on date fields; omit instead
    DATE_FIELDS.forEach(k => { if (fields[k] === null) delete fields[k]; });
    if (fields["Guest Count"] === null) delete fields["Guest Count"];

    const searchRes = await fetch(
      `https://api.airtable.com/v0/${AT_BASE}/${encodeURIComponent(AT_TABLE)}?filterByFormula=${encodeURIComponent(`{Name}="${name}"`)}&maxRecords=1`,
      { headers: { "Authorization": `Bearer ${AT_TOKEN}` } }
    );
    const searchData = await searchRes.json();
    const existingId = searchData.records?.[0]?.id;

    if (existingId) {
      // Update existing record
      const patchRes = await fetch(
        `https://api.airtable.com/v0/${AT_BASE}/${encodeURIComponent(AT_TABLE)}/${existingId}`,
        {
          method: "PATCH",
          headers: { "Authorization": `Bearer ${AT_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ fields }),
        }
      );
      const patchData = await patchRes.json();
      if (!patchRes.ok) return res.status(patchRes.status).json({ error: patchData?.error?.message, detail: patchData });
      return res.status(200).json({ ok: true, action: "updated" });
    } else {
      // Create new record
      const createRes = await fetch(
        `https://api.airtable.com/v0/${AT_BASE}/${encodeURIComponent(AT_TABLE)}`,
        {
          method: "POST",
          headers: { "Authorization": `Bearer ${AT_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ records: [{ fields }] }),
        }
      );
      const createData = await createRes.json();
      if (!createRes.ok) return res.status(createRes.status).json({ error: createData?.error?.message, detail: createData });
      return res.status(200).json({ ok: true, action: "created" });
    }

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
