import React, { useState, useEffect, useRef, useCallback, createContext, useContext } from "react";

// ─── Persistent shared storage ───────────────────────────────────────────────

const KEYS = {
  hub:        "da_hub_v3",
  ahtSess:    "da_aht_sessions_v3",
  ahtComms:   "da_aht_comms_v2",
  ahtSupplies:"da_aht_supplies_v1",
  events:     "da_shoulder_events_v2",
  docs:       "da_docs_v2",
  vendors:    "da_vendors_v2",
  rooms:      "da_rooms_v4",
  ros:        "da_ros_v1",
};

async function storageGet(key) {
  try { const r = await window.storage.get(key, true); return r ? JSON.parse(r.value) : null; }
  catch { return null; }
}
async function storageSet(key, value) {
  try { await window.storage.set(key, JSON.stringify(value), true); }
  catch(e) { console.error("storage write failed", e); }
}

// ─── Airtable Attendees Hook ─────────────────────────────────────────────────

const AT_TOKEN   = "patJ0BGSZGN19CPak.cbbe019e014edd36199bab6d92b846ba42c4b4e3e868507e3b49e338917a6da8";
const AT_BASE    = "appCbByHsE9YfNwLb";
const AT_TABLE   = "Attendees";

// ── Airtable field ID map (confirmed from live schema) ───────────────────────
// MCP returns data under cellValuesByFieldId — field IDs as keys.
const AT_FLD = {
  name:             "fldmUItXh6u7rKt6D",
  region:           "fldaYZPPNi2nKXRsh",
  attendanceStatus: "fldsYWtFpvadJ7mKT",
  checkIn:          "fldyQlijoyrQVpjBJ",
  checkOut:         "fldIaAu0ldsD3bI2J",
  departingAirport: "fldsjmZbX465EvYiI",
  arrivalAirport:   "fldFUonDXCAWydVRA",
  guestCount:       "fldRUXBuAXUbeUMZF",
  sharing:          "fldSopKM6WElhVG4A",
  sharingPartner:   "fldbRsKhy2ZQtZahs",
  roomNotes:        "fldMzKFh1bnPJrbxH",
  roomType:         "fldbFMTIhMrmsUOn8",
  roomNumber:       "fldV1jQ3cWcWxMuRR",
  flightStatus:     "fldybURhzLSa7yyU2",
  dietaryReqs:      "fldzmSxCnGvFl5Qty",
  passportCountry:  "fldqWyEieyk0ZZCdC",
  visaStatus:       "fld2wPio8kXl798Kc",
  notes:            "fldYSZR6xN7EHRJFd",
  registered:       "fldVzROCAYHEA8gmQ",
  vip:              "fldDSPYDKPVaz3o6v",
  guestType:        "fldE8BnLrYeuXqvrH",
  status:           "fldgj2QsqHgbCjUnw",
};

function mapFromAirtable(record) {
  // MCP returns cellValuesByFieldId, not fields
  const f  = record?.cellValuesByFieldId ?? record?.fields ?? {};
  const id = record?.id ?? String(Math.random());
  const g  = (key) => f[AT_FLD[key]] ?? null;
  return {
    _airtableId:      id,
    id:               id,
    name:             g("name")             || "",
    region:           g("region")           || "",
    attendanceStatus: g("attendanceStatus") || "Invited",
    roomType:         g("roomType")         || "Deluxe Room",
    roomNumber:       g("roomNumber")       || "",
    checkIn:          g("checkIn")          || "2027-02-02",
    checkOut:         g("checkOut")         || "2027-02-05",
    flightStatus:     g("flightStatus")     || "Not booked",
    departingAirport: g("departingAirport") || "",
    arrivalAirport:   g("arrivalAirport")   || "",
    dietaryReqs:      g("dietaryReqs")      || "",
    passportCountry:  g("passportCountry")  || "",
    visaStatus:       g("visaStatus")       || "Not required",
    registered:       g("registered")       ?? false,
    vip:              g("vip")              ?? false,
    status:           g("status")           || "Not confirmed",
    notes:            g("notes")            || "",
    roomNotes:        g("roomNotes")        || "",
    guestCount:       g("guestCount")       || 1,
    sharing:          g("sharing")          || "Solo",
    sharingPartner:   g("sharingPartner")   || "",
    guestType:        g("guestType")        || "DA Colleague",
    bedding:          "King",
    flightIn:  "", flightOut: "", airline: "", flightRef: "", flightNotes: "",
    location:  "", email:      "",
  };
}

// Writes use field IDs — required by update_records_for_table
function mapToAirtable(person) {
  return {
    [AT_FLD.name]:             person.name,
    [AT_FLD.region]:           person.region,
    [AT_FLD.attendanceStatus]: person.attendanceStatus,
    [AT_FLD.roomType]:         person.roomType,
    [AT_FLD.roomNumber]:       person.roomNumber,
    [AT_FLD.checkIn]:          person.checkIn   || null,
    [AT_FLD.checkOut]:         person.checkOut  || null,
    [AT_FLD.flightStatus]:     person.flightStatus,
    [AT_FLD.departingAirport]: person.departingAirport,
    [AT_FLD.arrivalAirport]:   person.arrivalAirport,
    [AT_FLD.dietaryReqs]:      person.dietaryReqs,
    [AT_FLD.passportCountry]:  person.passportCountry,
    [AT_FLD.visaStatus]:       person.visaStatus,
    [AT_FLD.registered]:       person.registered || false,
    [AT_FLD.vip]:              person.vip        || false,
    [AT_FLD.status]:           person.status,
    [AT_FLD.notes]:            person.notes,
    [AT_FLD.roomNotes]:        person.roomNotes,
    [AT_FLD.guestCount]:       person.guestCount || null,
    [AT_FLD.sharing]:          person.sharing,
    [AT_FLD.sharingPartner]:   person.sharingPartner,
    [AT_FLD.guestType]:        person.guestType,
  };
}

// ── Airtable via Anthropic MCP ────────────────────────────────────────────────
// CORS blocks direct browser→Airtable. Route through Anthropic API with
// tool_choice forced — reads raw mcp_tool_result, no Claude prose involved.

const AT_TABLE_ID = "tblnEIMC0H4rTee4l";

async function mcpToolCall(toolName, toolInput) {
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      tool_choice: { type: "any" },
      mcp_servers: [{ type: "url", url: "https://mcp.airtable.com/mcp", name: "airtable" }],
      messages: [{ role: "user", content: `Call airtable tool ${toolName}: ${JSON.stringify(toolInput)}` }],
    }),
  });
  if (!resp.ok) throw new Error(`Anthropic API ${resp.status}`);
  const data = await resp.json();
  const resultBlock = (data.content || []).find(b => b.type === "mcp_tool_result");
  if (!resultBlock) throw new Error(`No mcp_tool_result. blocks=${JSON.stringify((data.content||[]).map(b=>b.type))}`);
  const raw = resultBlock.content?.[0]?.text ?? resultBlock.content;
  if (typeof raw === "string") return JSON.parse(raw);
  if (typeof raw === "object") return raw;
  throw new Error("Unparseable mcp_tool_result");
}

async function airtableFetchAll() {
  let records = [];
  let cursor  = undefined;
  for (let page = 0; page < 10; page++) {
    const result = await mcpToolCall("list_records_for_table", {
      baseId:   AT_BASE,
      tableId:  AT_TABLE_ID,
      pageSize: 8000,
      ...(cursor ? { cursor } : {}),
    });
    const recs = result?.records ?? [];
    records = records.concat(recs);
    if (!result?.nextCursor) break;
    cursor = result.nextCursor;
  }
  return records.map(mapFromAirtable);
}

async function airtablePatch(airtableId, fields) {
  const clean = Object.fromEntries(
    Object.entries(fields).filter(([, v]) => v !== undefined && v !== null)
  );
  await mcpToolCall("update_records_for_table", {
    baseId:  AT_BASE,
    tableId: AT_TABLE_ID,
    records: [{ id: airtableId, fields: clean }],
  });
}

function useAirtableAttendees() {
  const [people,   setPeopleRaw] = useState([]);
  const [loading,  setLoading]   = useState(true);
  const [error,    setError]     = useState(null);
  const [lastSync, setLastSync]  = useState(null);

  // Pending write queue: id → debounce timer handle
  const writeTimers = useRef({});
  // Latest known people array (for diff on write)
  const peopleRef   = useRef([]);
  peopleRef.current = people;

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const rows = await airtableFetchAll();
      setPeopleRaw(rows);
      setLastSync(new Date());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => { load(false); }, []);

  // Poll every 5 minutes (silent refresh — keeps rate limits comfortable)
  useEffect(() => {
    const id = setInterval(() => load(true), 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [load]);

  // setPeople: accepts same functional/value API as useState setter
  // Optimistically updates local state; debounces PATCH writes per record
  const setPeople = useCallback((updater) => {
    setPeopleRaw(prev => {
      const next = typeof updater === "function" ? updater(prev) : updater;

      // Diff: find records that changed
      const prevMap = Object.fromEntries(prev.map(p => [p.id, p]));
      next.forEach(person => {
        const old = prevMap[person.id];
        if (!old) return; // new record — would need POST; skip for now
        // Quick dirty-check: stringify changed fields
        if (JSON.stringify(old) === JSON.stringify(person)) return;
        // Debounce write per record (600ms)
        if (writeTimers.current[person.id]) clearTimeout(writeTimers.current[person.id]);
        writeTimers.current[person.id] = setTimeout(async () => {
          try {
            await airtablePatch(person._airtableId || person.id, mapToAirtable(person));
          } catch (e) {
            console.error("Airtable write error:", e.message);
          }
        }, 600);
      });

      return next;
    });
  }, []);

  return [people, setPeople, { loading, error, lastSync }];
}

// useSharedState: loads from shared storage on mount, saves every change (debounced 800ms)
function useSharedState(key, initial) {
  const [value, setValueRaw] = useState(initial);
  const timerRef = useRef(null);

  // Load on mount — if nothing in storage yet, write the seed so other apps can read it
  useEffect(() => {
    storageGet(key).then(v => {
      if (v !== null) {
        setValueRaw(v);
      } else {
        // Nothing stored yet — write the initial seed immediately so attendee view can read it
        storageSet(key, initial);
      }
    });
  }, [key]);

  // Poll for remote updates every 20 seconds
  useEffect(() => {
    const id = setInterval(async () => {
      const v = await storageGet(key);
      if (v !== null) setValueRaw(v);
    }, 20000);
    return () => clearInterval(id);
  }, [key]);

  const setValue = useCallback((newVal) => {
    setValueRaw(prev => {
      const resolved = typeof newVal === "function" ? newVal(prev) : newVal;
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => storageSet(key, resolved), 800);
      return resolved;
    });
  }, [key]);

  return [value, setValue];
}


// ─── Shared constants ────────────────────────────────────────────────────────

const STATUSES   = ["Not started","In progress","Complete","At risk","Blocked"];
const PRIORITIES = ["Low","Medium","High","Critical"];
const REGIONS    = ["APAC","Africa","Central Finance Ops","DEIB","Europe","Growth","Knowledge","LAC","Middle East","North America","People","Guest"];
const STAFF_NAMES = [
  "Abel Jose Dominguez Amancio",
  "Abena Amoakuh",
  "Abigail Smock",
  "Aditi Bawa",
  "Adolfo Torrego Boscarino",
  "Ahmad Danyal Khalil",
  "Ahmed Al Ashhab",
  "Aislyn Orji",
  "Aissatou Gaye",
  "Akshay Marathe",
  "Alden Toiv",
  "Alek Suni",
  "Alex Hoffberg",
  "Alexander Cox",
  "Alexandra Bracken",
  "Alexandra Clement-Jones",
  "Alexandra Webster",
  "Aline Ventura",
  "Alvaro Sanchez",
  "Alvin Huff",
  "Amanda Dawes Ibañez",
  "Amanda Lui Beck",
  "Amanuel Hadush Abay",
  "Amarilis Altagracia Aquino",
  "Aminta Claudette Gueye",
  "Amy Zhou",
  "Amélie Bouckenooghe",
  "Ana Lucia Dellien Iturri",
  "Ana Osorio",
  "Andrea Franco Gracia",
  "Andrea Ocando",
  "Andrew Bromley",
  "Aneesa Andrabi",
  "Anna Needs",
  "Anna Sakiqi",
  "Anna Walters",
  "Anorah John",
  "Anum Bashir",
  "Aroosa Khan",
  "Arqam Lodhi",
  "Ashleigh O'Mahony",
  "Awele Ajufo",
  "Ayate Temsamani",
  "Basheer Salaytah",
  "Becka Nordstrom",
  "Beth Ann Saracco-Manuel",
  "Biniyam Yigletu Weldekirkos",
  "Bruno Kunzler",
  "Caio Sato",
  "Camielle Headlam",
  "Camila Garcia",
  "Carla Cachis Gonzales",
  "Carla Fuente",
  "Carolina Araujo",
  "Caroline Schmutte",
  "Catherine Schult",
  "Celeste Carano",
  "Charity Whitehead",
  "Charlie Davis",
  "Chinwenwo Weli",
  "Chrissy Raymond",
  "Christina Auguste",
  "Christine Kidd",
  "Christopher Tingley",
  "Clara Lyle",
  "Clara Schettino",
  "Clay McCoy",
  "Colin Taylor",
  "Colleen Narlock",
  "Connor Reardon",
  "Cristian Velazco",
  "Daniel Bristow",
  "Daniella Choi",
  "Danya Kachkou",
  "Dayo Awolaja",
  "Deepika Ramachandran",
  "Deepthi Anilkumar",
  "Deidra Dilworth",
  "Denise Todd",
  "Derek Rodriguez",
  "Destini Hornbuckle",
  "Dharmesh Chauhan",
  "Diana Caceres",
  "Diana Engel Gerbase",
  "Diana Paredes",
  "Didier Faure",
  "Edem Dzodzomenyo",
  "Eden Baker",
  "Efeoghene Ekperigin",
  "Elizabeth Bennett",
  "Elizabeth Saunders",
  "Emilio Hungria",
  "Emily Akers",
  "Emily Mangan",
  "Emma Hayward",
  "Erica Hummel",
  "Erica Swanson",
  "Erica Williams",
  "Erick Sanchez",
  "Erin Dennis",
  "Eva Kanyagia",
  "Evalynn Rosado",
  "Evelyn Chavez",
  "Fabiola Alfaro",
  "Fatima Khan",
  "Fay Terrett",
  "Fiona Maher",
  "Fiorella Ormeno Incio",
  "Francis Benedict Corson",
  "Francisca Villalobos",
  "Frida Ngalesoni",
  "Gabrielle Espina",
  "Gary Reville",
  "Gedeon Ndakmissou",
  "Gina Karsten",
  "Grace Pynnonen",
  "Greta Serna",
  "Guetwendé Romaric Compaore",
  "Gui Trivellato",
  "Gustavo Castillo",
  "Hafsa Iqbal",
  "Hannah LaPalombara",
  "Harry Crimi",
  "Hayat Ebrahim Yesuf",
  "Holly Liu",
  "Howlader Nashara",
  "Hugues Boulnois",
  "Iani Zeigerman",
  "Ifeanyichukwu Okaro",
  "Ilham Bibi Asim Shah",
  "Isabella Carnauba",
  "Isabella Rozzino",
  "Ivan Markovic",
  "Izzuddin Alghifari",
  "Jacob Masina",
  "Jaeyoung (Brian) Kim",
  "James Echterhoff",
  "Javeria Siddiqui",
  "Jennifer Kishinevsky",
  "Jeremías Bravo",
  "Jerusalem Tamire",
  "Jess Lumsdaine",
  "Joaquín Miramont",
  "John Monahan",
  "Josep Casas",
  "Josh Wiseman",
  "Josh Wright",
  "Juan Riesco",
  "Juliana Barbosa",
  "Juliette Clara Ndao",
  "Julius Houehou",
  "Jussara Negromonte",
  "Kalkidan Seifu Chena",
  "Kate Boyle",
  "Kate Epstein",
  "Kate Frades",
  "Katerina Austerhuber",
  "Katharina Davies",
  "Katherine Highstrete",
  "Katherine Hosey",
  "Kathryn Cour",
  "Katie Barnum",
  "Kelly Crowley",
  "Kelly Salerno",
  "Kendal Anne Stewart",
  "Kenny Fennell",
  "Khadija Faisal",
  "Khady Marieme Dieye",
  "Khai Huei",
  "Kirsche Vincent",
  "Kyle Hurst",
  "Kyore Beun",
  "Lakshman Nirthanakumaran",
  "Lara El Feghaly",
  "Laura Urdapilleta",
  "Laura de la Rosa",
  "Laurel Blatchford",
  "Laurel Schmitt",
  "Lauren Ampat",
  "Lauren Smith",
  "Leigh Sandals",
  "Leilani Dashner",
  "Leonardo Furtado Melo",
  "Lindsay Kate Van Landeghem",
  "Livia Thompson",
  "Louisa Chinedu-Okeke",
  "Lucero Vargas",
  "Lucia Brizio",
  "Luciana Debenedetti",
  "Luciana Petrone",
  "Luisa Cardenas",
  "Luisa Souza",
  "Madison Mack",
  "Mara Eala",
  "Marc Anthony Branch",
  "Marc Janoff",
  "Marcela Delgado",
  "Maria Rodrigues",
  "Mariam Aamir",
  "Mariane Melo de Oliveira",
  "Maricielo de los Angeles Blascano La Hoz",
  "Marie Loeb",
  "Marion Browne",
  "Martin Wachs",
  "Maruxa Deza",
  "Matheus Guerra",
  "Matthew Ramirez",
  "Matthew Rowett",
  "Matthew Salguero",
  "Megan Reichert",
  "Meghan Fischback",
  "Melissa Abdallah",
  "Melon Adamou",
  "Michael Atta-Mensah",
  "Michael Barber",
  "Michael Greenblatt",
  "Michael Morris",
  "Michelle Thomassian",
  "Miguel Fernandez-Reyes",
  "Miguel Jaramillo",
  "Mohamed Fizman Bin Mohamed Jamal",
  "Monica Hidalgo Reynolds",
  "Muhammad Arslan Farid",
  "Muhammad Bilal Ali Khan",
  "Muhammad Ibrahim Hameed",
  "Muqueet Shahzad",
  "Myra Koelle",
  "Narjes Jafarian",
  "Natalia Coelho",
  "Natalia Gulick",
  "Neha Kulsh",
  "Nick Rodriguez",
  "Nicolas Ribeiro Dos Santos",
  "Olia Gladkova-Burgess",
  "Oyinkansola Oshodi",
  "Pablo Marzocca",
  "Palesa Thinta",
  "Pamela Flores",
  "Paul Kiekhaefer",
  "Paul Simon Yiu",
  "Paula Davila Ma",
  "Philip Hahn",
  "Pooja Patel",
  "Raahema Siddiqui",
  "Rebecca Davis",
  "Renee Sturcq",
  "Richard Eyre",
  "Rodrigo de Assis Pereira",
  "Romina Genovesi",
  "Ruth Thomas",
  "Ryan Nakazaki",
  "Sadegh Eghdami",
  "Salwa Saad",
  "Samanta Lea Castro Nash",
  "Samantha Larkin",
  "Sani Muhammad",
  "Sarah Canny",
  "Sarah Rinehart",
  "Sayaf Iqbal",
  "Sean Walsh",
  "Semere Mulugeta",
  "Shahan Farid Rao",
  "Shira DeCovnick",
  "Shirisha Nampalli",
  "Shiv Kumar Veerd",
  "Shivani Agrawal",
  "Shweta Tatkar",
  "Silvana Pozo Fortunic",
  "Sonya Suter",
  "Sophia Salazar",
  "Sophie Smalls",
  "Stephanie Hagspihl",
  "Tabitha Ngugi",
  "Talitha Dias",
  "Tania Mathurin",
  "Tatenda Shoko",
  "Tayla Murphy",
  "Thiago Lamelo",
  "Timothy Ponciano",
  "Tushar Vohra",
  "Uchechukwu Nwokediuko",
  "Usama Bin Maalik",
  "Uzair Akram",
  "Veronica Dickson La Rotta",
  "Victor Jimenez",
  "Vitoria Lima",
  "Wilsona Jalloh",
  "Yekaterina Cherednichenko",
  "Yukina Matsumoto",
  "Yvette-Teresa Pribitkin",
  "Zohra Sohail"
];

// OWNER_NAMES is now derived dynamically from the Vendors & Contacts tab.
// Any vendor with type "DA Contact" feeds into the owner dropdowns across the hub.
// Fallback seeds are used if no DA Contacts exist yet.
const OWNER_NAMES_FALLBACK = [
  "Becka Nordstrom","Mia","Sophie","Fiorella","Finance","Nick Rodriguez",
  "Anna Needs","Lauren Ampat","Edem","Juan","Diana","Olia","Gui","Fran",
  "Harry C.","Ginna","Scott","Leilani","Grace","Juliana","People",
  "Session leads","Practice leads","ELT","TBC"
];
// Hook: derive owner names from vendors with type "DA Contact"
function useOwnerNames(vendors) {
  const daContacts = (vendors || [])
    .filter(v => v.type === "DA Contact" && v.contact && v.contact.trim())
    .map(v => v.contact.trim());
  const unique = [...new Set(daContacts)];
  return unique.length > 0
    ? [...unique].sort()
    : OWNER_NAMES_FALLBACK;
}

const DAYS_AHT   = ["All","Day 0 (Mon 1)","Day 1 (Tue 2)","Day 2 (Wed 3)","Day 3 (Thu 4)"];

const SC = {
  "Not started":{ bg:"#f1f5f9", text:"#64748b", dot:"#cbd5e1" },
  "In progress":{ bg:"#fffbeb", text:"#92400e", dot:"#f59e0b" },
  "Complete":   { bg:"#f0fdf4", text:"#166534", dot:"#22c55e" },
  "At risk":    { bg:"#fef2f2", text:"#991b1b", dot:"#ef4444" },
  "Blocked":    { bg:"#fff1f2", text:"#9f1239", dot:"#f43f5e" },
  "N/A":        { bg:"#f8fafc", text:"#94a3b8", dot:"#e2e8f0" },
};
const PC = { Low:"#64748b", Medium:"#f59e0b", High:"#f97316", Critical:"#ef4444" };

// ─── Shared primitives ───────────────────────────────────────────────────────

function ProgressBar({ done, total, color="#22c55e" }) {
  const pct = total > 0 ? Math.min((done/total)*100,100) : 0;
  return (
    <div style={{ background:"#f1f5f9", borderRadius:6, height:6, overflow:"hidden", flex:1 }}>
      <div style={{ width:`${pct}%`, height:"100%", background:color, transition:"width 0.4s" }} />
    </div>
  );
}

function StatusPill({ value, onChange, includeNA }) {
  const c = SC[value] || SC["Not started"];
  const opts = includeNA ? [...STATUSES,"N/A"] : STATUSES;
  return (
    <select value={value} onChange={e => onChange(e.target.value)}
      style={{ background:c.bg, color:c.text, border:`1px solid ${c.dot}66`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 6px", cursor:"pointer", outline:"none" }}>
      {opts.map(s => <option key={s} value={s} style={{ background:"#fff", color:"#1e293b" }}>{s}</option>)}
    </select>
  );
}

function EC({ value, onChange, type="text", options, mono, rows }) {
  const [ed, setEd] = useState(false);
  if (options) return (
    <select value={value} onChange={e => onChange(e.target.value)}
      style={{ background:"transparent", border:"none", color:"#1e293b", fontSize:12, cursor:"pointer", outline:"none", width:"100%" }}>
      {options.map(o => <option key={o} value={o} style={{ background:"#fff" }}>{o}</option>)}
    </select>
  );
  if (rows) return (
    <textarea value={value} onChange={e => onChange(e.target.value)} rows={rows}
      style={{ background:"transparent", border:"none", color:"#1e293b", fontSize:12, width:"100%", resize:"vertical", outline:"none", lineHeight:1.6 }} />
  );
  if (ed) return (
    <input autoFocus type={type} value={value} onChange={e => onChange(e.target.value)} onBlur={() => setEd(false)}
      style={{ border:"1px solid #cbd5e1", borderRadius:4, padding:"2px 6px", fontSize:12, color:"#1e293b", background:"#fff", outline:"none", width:"100%" }} />
  );
  return (
    <span onClick={() => setEd(true)}
      style={{ cursor:"text", color:value ? (mono?"#3b82f6":"#1e293b") : "#94a3b8", fontSize:12, fontFamily:mono?"monospace":"inherit", display:"block", minWidth:40, minHeight:18 }}>
      {value || "—"}
    </span>
  );
}

// Normalise any time string to HH:MM 24-hour format.
// Accepts: "9", "9:3", "09:30", "9am", "9:30pm", "930", "1430"
function normaliseTime(raw) {
  if (!raw) return "";
  const s = raw.trim().toLowerCase();
  // Already HH:MM
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  // H:MM or HH:M
  const colons = s.match(/^(\d{1,2}):(\d{1,2})(am|pm)?$/);
  if (colons) {
    let h = parseInt(colons[1], 10);
    const m = parseInt(colons[2], 10);
    const mer = colons[3];
    if (mer === "pm" && h < 12) h += 12;
    if (mer === "am" && h === 12) h = 0;
    return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}`;
  }
  // 3 or 4-digit compact: "930" → "09:30", "1430" → "14:30"
  const compact = s.match(/^(\d{3,4})$/);
  if (compact) {
    const n = compact[1];
    const h = n.length === 3 ? parseInt(n[0],10) : parseInt(n.slice(0,2),10);
    const m = parseInt(n.slice(-2),10);
    if (h<24 && m<60) return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}`;
  }
  // Hour only "9" or "09"
  const hourOnly = s.match(/^(\d{1,2})(am|pm)?$/);
  if (hourOnly) {
    let h = parseInt(hourOnly[1], 10);
    const mer = hourOnly[2];
    if (mer === "pm" && h < 12) h += 12;
    if (mer === "am" && h === 12) h = 0;
    return `${String(h).padStart(2,"0")}:00`;
  }
  return s; // return as-is if unrecognised
}

// Shared time input: displays HH:MM, normalises on blur, styled consistently
function TimeInput({ value, onChange, style={} }) {
  const [draft, setDraft] = useState(value||"");
  // Keep draft in sync when value changes externally
  const [focused, setFocused] = useState(false);
  if (!focused && draft !== (value||"")) setDraft(value||"");
  return (
    <input
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const normalised = normaliseTime(draft);
        setDraft(normalised);
        onChange(normalised);
      }}
      placeholder="HH:MM"
      style={{
        border:"none", background:"transparent", fontFamily:"monospace",
        fontSize:12, fontWeight:700, color:"#3b82f6", outline:"none",
        width:"100%", cursor:"text", ...style
      }}
    />
  );
}

// DynEC for owner fields: reads DA Contacts from VendorContext automatically
function OwnerSelect({ value, onChange }) {
  const vendors = useContext(VendorContext);
  const daContacts = (vendors || [])
    .filter(v => v.type === "DA Contact" && v.contact && v.contact.trim())
    .map(v => v.contact.trim());
  const unique = [...new Set(daContacts)].sort();
  // Always show current value even if not in list (free-text fallback)
  const opts = value && !unique.includes(value) ? [value, ...unique] : unique;
  return <EC value={value} onChange={onChange} options={opts.length ? opts : undefined} />;
}

function StatRow({ items, extra }) {
  const complete = items.filter(r => r.status==="Complete").length;
  const inProg   = items.filter(r => r.status==="In progress").length;
  const atRisk   = items.filter(r => r.status==="At risk"||r.status==="Blocked").length;
  const total    = items.length;
  return (
    <div style={{ display:"flex", gap:20, marginBottom:16, alignItems:"center" }}>
      {[[`${complete}/${total}`,"Complete","#22c55e"],[`${inProg}`,"In progress","#f59e0b"],[`${atRisk}`,"At risk","#ef4444"],[`${total-complete-inProg-atRisk}`,"Not started","#94a3b8"],...(extra||[])].map(([v,l,c])=>(
        <div key={l} style={{ display:"flex", alignItems:"center", gap:5 }}>
          <span style={{ fontSize:16, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</span>
          <span style={{ fontSize:11, color:"#64748b" }}>{l}</span>
        </div>
      ))}
      <ProgressBar done={complete} total={total} />
    </div>
  );
}

function THead({ cols }) {
  return (
    <thead><tr style={{ background:"#f8fafc" }}>
      {cols.map(h => <th key={h} style={{ textAlign:"left", padding:"6px 8px", color:"#64748b", fontSize:10, letterSpacing:"0.06em", textTransform:"uppercase", borderBottom:"1px solid #e2e8f0", whiteSpace:"normal", lineHeight:1.3, verticalAlign:"bottom", minWidth:0 }}>{h}</th>)}
    </tr></thead>
  );
}

function AddBtn({ label, onClick }) {
  return <button onClick={onClick} style={{ marginTop:10, background:"#fff", border:"1px dashed #cbd5e1", color:"#64748b", borderRadius:6, padding:"5px 14px", cursor:"pointer", fontSize:11 }}>{label}</button>;
}

// ─── Reusable section components ─────────────────────────────────────────────

function OverviewSection({ data, setData, fields }) {
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14, marginBottom:14 }}>
        {fields.map(([key,label]) => (
          <div key={key} style={{ background:"#f8fafc", borderRadius:8, padding:"12px 16px", border:"1px solid #e2e8f0" }}>
            <div style={{ fontSize:10, letterSpacing:"0.1em", color:"#64748b", textTransform:"uppercase", marginBottom:4 }}>{label}</div>
            <EC value={data[key]||""} onChange={v => setData({...data,[key]:v})} />
          </div>
        ))}
      </div>
      <div style={{ background:"#f8fafc", borderRadius:8, padding:"12px 16px", border:"1px solid #e2e8f0" }}>
        <div style={{ fontSize:10, letterSpacing:"0.1em", color:"#64748b", textTransform:"uppercase", marginBottom:4 }}>Notes</div>
        <EC value={data.notes||""} onChange={v => setData({...data,notes:v})} rows={3} />
      </div>
    </div>
  );
}

const SPEND_TYPES = ["Invoice","Reimbursement","Other"];


// ─── AI Invoice Parser ────────────────────────────────────────────────────────
// Paste invoice text → Claude extracts ref, amount, date, category match → applies

async function parseInvoiceWithClaude(invoiceText, budgetCategories) {
  const categoryList = budgetCategories.map(c => `"${c}"`).join(", ");
  const prompt = `You are parsing an invoice for the DA Global Retreat 2027 (Kenzi Rose Garden, Marrakesh).

Extract the following from this invoice text and return ONLY valid JSON, no other text:
{
  "ref": "invoice reference number",
  "date": "YYYY-MM-DD",
  "amount_usd": 0,
  "amount_eur": 0,
  "currency": "USD or EUR",
  "vendor": "vendor name",
  "description": "brief description of what was paid",
  "status": "Submitted",
  "category_match": "best matching category from the list below or null if none match",
  "confidence": "high, medium, or low",
  "notes": "any important details"
}

Available budget categories: ${categoryList}

Rules:
- If amount is in EUR, convert to USD at 1.1629 and put converted amount in amount_usd
- If amount is in USD, put 0 in amount_eur
- For category_match, pick the single best match from the list above, or null
- date must be YYYY-MM-DD format
- Return ONLY the JSON object, no markdown, no explanation

Invoice text:
${invoiceText}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{ role: "user", content: prompt }]
    })
  });
  const data = await response.json();
  const text = data.content?.[0]?.text || "";
  // Strip any markdown fences
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

function InvoiceParser({ data, setData }) {
  const [open,     setOpen]     = useState(false);
  const [input,    setInput]    = useState("");
  const [mode,     setMode]     = useState("upload"); // "upload" | "paste"
  const [parsed,   setParsed]   = useState(null);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState("");
  const [applied,  setApplied]  = useState(false);
  const [selRow,   setSelRow]   = useState(null);
  const [fileName, setFileName] = useState("");

  const categories = data.map(r => r.category).filter(Boolean);

  // Read file as text (PDF text layer or plain text)
  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => setInput(ev.target.result);
    reader.readAsText(file); // works for .txt; PDF text layer often readable too
  };

  const handleParse = async () => {
    if (!input.trim()) return;
    setLoading(true); setError(""); setParsed(null); setApplied(false); setSelRow(null);
    try {
      const result = await parseInvoiceWithClaude(input, categories);
      setParsed(result);
      if (result.category_match) {
        const match = data.find(r => r.category === result.category_match);
        if (match) setSelRow(match.id);
      }
    } catch(e) {
      setError("Could not parse invoice. Try the paste tab and paste the invoice text directly.");
    }
    setLoading(false);
  };

  const handleApply = () => {
    if (!parsed || !selRow) return;
    const newInv = {
      id:     Date.now(),
      ref:    parsed.ref || "",
      date:   parsed.date || "",
      amount: parsed.amount_usd || 0,
      status: parsed.status || "Submitted",
    };
    setData(data.map(r => r.id === selRow
      ? { ...r, invoices: [...(r.invoices||[]), newInv] }
      : r
    ));
    setApplied(true);
    setTimeout(() => { setOpen(false); setInput(""); setParsed(null); setApplied(false); setSelRow(null); setFileName(""); }, 1200);
  };

  const confColor = { high:"#22c55e", medium:"#f59e0b", low:"#ef4444" };

  return (
    <div style={{ marginTop:10 }}>
      <button onClick={()=>{ setOpen(!open); setError(""); setParsed(null); setApplied(false); }}
        style={{ background:"#4f46e5", color:"#fff", border:"none", borderRadius:6, padding:"6px 14px", fontSize:12, fontWeight:600, cursor:"pointer", display:"flex", alignItems:"center", gap:6 }}>
        <span>⬆</span> Upload Invoice
      </button>

      {open && (
        <div style={{ marginTop:10, background:"#f8fafc", border:"1px solid #e2e8f0", borderRadius:10, padding:16 }}>
          {/* Mode tabs */}
          <div style={{ display:"flex", gap:0, marginBottom:14, borderBottom:"2px solid #e2e8f0" }}>
            {[["upload","⬆ Upload file"],["paste","✏ Paste text"]].map(([m,l])=>(
              <button key={m} onClick={()=>{ setMode(m); setInput(""); setFileName(""); setParsed(null); }}
                style={{ background:"transparent", border:"none", borderBottom:mode===m?"2px solid #4f46e5":"2px solid transparent",
                  marginBottom:"-2px", color:mode===m?"#4f46e5":"#64748b", padding:"7px 16px", cursor:"pointer", fontSize:12, fontWeight:mode===m?700:400 }}>
                {l}
              </button>
            ))}
          </div>

          {mode === "upload" ? (
            <div>
              <label style={{ display:"block", border:"2px dashed #c7d2fe", borderRadius:8, padding:"24px", textAlign:"center", cursor:"pointer", background:"#fff" }}>
                <div style={{ fontSize:24, marginBottom:8 }}>⬆</div>
                <div style={{ fontSize:12, fontWeight:600, color:"#4f46e5", marginBottom:4 }}>
                  {fileName ? fileName : "Click to choose a file"}
                </div>
                <div style={{ fontSize:11, color:"#94a3b8" }}>PDF, .txt, or .csv invoice files</div>
                <input type="file" accept=".pdf,.txt,.csv,.doc,.docx" onChange={handleFile}
                  style={{ display:"none" }} />
              </label>
              {fileName && input && (
                <div style={{ marginTop:8, fontSize:11, color:"#22c55e" }}>
                  ✓ {fileName} loaded ({input.length.toLocaleString()} characters)
                </div>
              )}
            </div>
          ) : (
            <div>
              <div style={{ fontSize:11, color:"#94a3b8", marginBottom:8 }}>
                Paste the invoice text, email body, or a description of the payment
              </div>
              <textarea
                value={input}
                onChange={e=>setInput(e.target.value)}
                placeholder={"e.g. Invoice C-P123-CL-260223-3177 from Naboo Group, €112,950.50, dated 23 Feb 2026…"}
                rows={6}
                style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:6, padding:"8px 10px", fontSize:12,
                  color:"#1e293b", background:"#fff", outline:"none", resize:"vertical", lineHeight:1.6, boxSizing:"border-box" }}
              />
            </div>
          )}

          <div style={{ display:"flex", gap:8, marginTop:12, alignItems:"center" }}>
            <button onClick={handleParse} disabled={loading || !input.trim()}
              style={{ background: loading?"#e2e8f0":(!input.trim()?"#e2e8f0":"#4f46e5"), color: (loading||!input.trim())?"#94a3b8":"#fff", border:"none", borderRadius:6,
                padding:"7px 16px", fontSize:12, fontWeight:600, cursor: (loading||!input.trim())?"not-allowed":"pointer" }}>
              {loading ? "Parsing…" : "Parse Invoice"}
            </button>
            <button onClick={()=>{ setOpen(false); setInput(""); setFileName(""); setParsed(null); }}
              style={{ background:"transparent", border:"1px solid #e2e8f0", color:"#64748b", borderRadius:6, padding:"7px 12px", fontSize:12, cursor:"pointer" }}>
              Cancel
            </button>
          </div>

          {error && (
            <div style={{ marginTop:10, color:"#ef4444", fontSize:12 }}>{error}</div>
          )}

          {parsed && !applied && (
            <div style={{ marginTop:14, background:"#fff", border:"1px solid #e2e8f0", borderRadius:8, padding:14 }}>
              <div style={{ fontSize:12, fontWeight:700, color:"#1e293b", marginBottom:10, display:"flex", alignItems:"center", gap:8 }}>
                Parsed Invoice
                {parsed.confidence && (
                  <span style={{ fontSize:10, fontWeight:600, color:confColor[parsed.confidence]||"#64748b", background:"#f8fafc", border:`1px solid ${confColor[parsed.confidence]||"#e2e8f0"}33`, borderRadius:4, padding:"1px 7px" }}>
                    {parsed.confidence} confidence
                  </span>
                )}
              </div>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:12 }}>
                {[
                  ["Ref",       parsed.ref||"—"],
                  ["Date",      parsed.date||"—"],
                  ["Amount USD","$"+(parsed.amount_usd||0).toLocaleString()],
                  ["Amount EUR", parsed.amount_eur ? "€"+(parsed.amount_eur||0).toLocaleString() : "—"],
                  ["Vendor",    parsed.vendor||"—"],
                  ["Status",    parsed.status||"Submitted"],
                ].map(([label, val])=>(
                  <div key={label} style={{ background:"#f8fafc", borderRadius:6, padding:"7px 10px" }}>
                    <div style={{ fontSize:9, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:2 }}>{label}</div>
                    <div style={{ fontSize:12, fontWeight:600, color:"#1e293b" }}>{val}</div>
                  </div>
                ))}
              </div>
              {parsed.notes && (
                <div style={{ fontSize:11, color:"#64748b", marginBottom:12, fontStyle:"italic" }}>{parsed.notes}</div>
              )}

              {/* Category selector */}
              <div style={{ marginBottom:12 }}>
                <div style={{ fontSize:11, fontWeight:600, color:"#1e293b", marginBottom:6 }}>
                  Apply to budget line:
                  {parsed.category_match && <span style={{ marginLeft:6, fontSize:10, color:"#22c55e" }}>✓ Auto-matched to "{parsed.category_match}"</span>}
                </div>
                <select value={selRow||""} onChange={e=>setSelRow(Number(e.target.value))}
                  style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:6, padding:"7px 10px", fontSize:12, color:"#1e293b", background:"#fff", outline:"none" }}>
                  <option value="">Select a budget line…</option>
                  {data.map(r=>(
                    <option key={r.id} value={r.id}>{r.category}</option>
                  ))}
                </select>
              </div>

              <button onClick={handleApply} disabled={!selRow}
                style={{ background: selRow?"#22c55e":"#e2e8f0", color: selRow?"#fff":"#94a3b8", border:"none", borderRadius:6,
                  padding:"8px 20px", fontSize:13, fontWeight:700, cursor: selRow?"pointer":"not-allowed", width:"100%" }}>
                Apply Invoice to Budget
              </button>
            </div>
          )}

          {applied && (
            <div style={{ marginTop:12, background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:8, padding:12, textAlign:"center" }}>
              <span style={{ fontSize:14 }}>✓</span>
              <span style={{ fontSize:13, fontWeight:600, color:"#166534", marginLeft:8 }}>Invoice applied successfully</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BudgetSection({ data, setData, spendLabel="Paid Against Planned ($)", derivedIds }) {
  const totalBudget    = data.reduce((s,r) => s+(parseFloat(r.allocated)||0),0);
  const totalPlanned   = data.reduce((s,r) => s+(parseFloat(r.committed)||0),0);
  const remaining      = totalBudget - totalPlanned;

  // Paid Against Planned: auto-derived from invoices with Paid/Approved/Submitted status
  const PAID_STATUSES  = ["Paid","Approved","Submitted"];
  const rowPaid = (row) => (row.invoices||[])
    .filter(inv => PAID_STATUSES.includes(inv.status))
    .reduce((s,inv) => s+(parseFloat(inv.amount)||0), 0);
  const totalPaid = data.reduce((s,r) => s + rowPaid(r), 0);
  const upd = (id,f,v) => setData(data.map(r => r.id===id?{...r,[f]:v}:r));
  const addInvoice = (id) => setData(data.map(r => r.id===id ? {...r, invoices:[...(r.invoices||[]),{id:Date.now(),ref:"",date:"",amount:0,status:"Pending"}]} : r));
  const updInv = (rowId,invId,f,v) => setData(data.map(r => r.id===rowId ? {...r, invoices:(r.invoices||[]).map(i => i.id===invId?{...i,[f]:v}:i)} : r));
  const delInv = (rowId,invId) => setData(data.map(r => r.id===rowId ? {...r, invoices:(r.invoices||[]).filter(i=>i.id!==invId)} : r));
  const SPEND_COLORS = {"Invoice":"#dbeafe","Reimbursement":"#fef9c3","Other":"#f3e8ff"};
  const SPEND_TEXT   = {"Invoice":"#1e40af","Reimbursement":"#854d0e","Other":"#6b21a8"};
  return (
    <div>
      {/* Four stat cards */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:12, marginBottom:8 }}>
        {[
          ["Total Budget",          "approved envelope",          "$"+totalBudget.toLocaleString(),  "#3b82f6"],
          ["Planned Expenditures",  "committed / contracted",     "$"+totalPlanned.toLocaleString(), totalPlanned>totalBudget?"#ef4444":"#f59e0b"],
          ["Paid Against Planned",  "invoices paid to date",      "$"+totalPaid.toLocaleString()+" ("+(totalPlanned>0?Math.round((totalPaid/totalPlanned)*100):0)+"%)",    totalPaid>totalPlanned?"#ef4444":"#22c55e"],
          ["Remaining",             "budget vs planned",          "$"+remaining.toLocaleString(),    remaining<0?"#ef4444":"#64748b"],
        ].map(([l,sub,v,c])=>(
          <div key={l} style={{ background:"#f8fafc", borderRadius:8, padding:"12px 16px", border:`1px solid ${c}33`, textAlign:"center" }}>
            <div style={{ fontSize:10, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:2 }}>{l}</div>
            <div style={{ fontSize:9, color:"#94a3b8", marginBottom:4 }}>{sub}</div>
            <div style={{ fontSize:18, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</div>
          </div>
        ))}
      </div>
      {/* Progress bars: planned vs budget, then paid vs planned */}
      <div style={{ marginBottom:12 }}>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:10, color:"#94a3b8", marginBottom:3 }}>
          <span>Planned vs Total Budget</span>
          <span>Paid vs Planned Expenditures</span>
        </div>
        <div style={{ background:"#f1f5f9", borderRadius:6, height:8, overflow:"hidden", position:"relative" }}>
          <div style={{ position:"absolute", left:0, top:0, height:"100%", width:`${Math.min(totalBudget>0?(totalPlanned/totalBudget)*100:0,100)}%`, background: totalPlanned>totalBudget?"#ef4444":"#f59e0b", borderRadius:6, transition:"width 0.4s" }} />
          <div style={{ position:"absolute", left:0, top:0, height:"100%", width:`${Math.min(totalBudget>0?(totalPaid/totalBudget)*100:0,100)}%`, background: totalPaid>totalPlanned?"#ef4444":"#22c55e", borderRadius:6, transition:"width 0.4s" }} />
        </div>
        <div style={{ display:"flex", gap:16, marginTop:5 }}>
          {[["#f59e0b","Planned Expenditures"],["#22c55e","Paid Against Planned"],["#f1f5f9","Remaining Budget"]].map(([c,l])=>(
            <div key={l} style={{ display:"flex", alignItems:"center", gap:4 }}>
              <span style={{ width:8, height:8, borderRadius:2, background:c, display:"inline-block", border:"1px solid #e2e8f0" }} />
              <span style={{ fontSize:10, color:"#64748b" }}>{l}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ overflowX:"auto" }}>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
          <THead cols={["Category","Type","Total Budget","Planned Expenditure","Paid Against Planned","Remaining","Notes",""]} />
          <tbody>{data.map(row=>{
            const alloc = parseFloat(row.allocated)||0;
            const comm  = parseFloat(row.committed)||0;
            const paid  = rowPaid(row);
            const remaining = alloc - comm;
            const uncommitted = comm - paid;
            const isDerived = derivedIds && derivedIds.has(row.id);
            return (
            <>
              <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background: isDerived?"#f0f9ff":"transparent", opacity: isDerived?0.85:1 }}>
                <td style={{ padding:"7px 10px", minWidth:160 }}>
                  {isDerived
                    ? <span style={{ fontSize:12, color:"#0369a1", display:"flex", alignItems:"center", gap:5 }}>
                        <span style={{ fontSize:9, background:"#bae6fd", color:"#0369a1", borderRadius:3, padding:"1px 5px", fontWeight:700, flexShrink:0 }}>auto</span>
                        {row.category}
                      </span>
                    : <EC value={row.category} onChange={v=>upd(row.id,"category",v)} />
                  }
                </td>
                <td style={{ padding:"7px 6px" }}>
                  <select value={row.type||"Invoice"} onChange={e=>upd(row.id,"type",e.target.value)}
                    style={{ background:SPEND_COLORS[row.type||"Invoice"], color:SPEND_TEXT[row.type||"Invoice"], border:`1px solid ${SPEND_TEXT[row.type||"Invoice"]}33`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 5px", cursor:"pointer", outline:"none" }}>
                    {SPEND_TYPES.map(t=><option key={t} value={t} style={{background:"#fff",color:"#1e293b"}}>{t}</option>)}
                  </select>
                </td>
                <td style={{ padding:"6px 8px" }}><EC value={String(row.allocated)} onChange={v=>upd(row.id,"allocated",v)} mono /></td>
                <td style={{ padding:"6px 8px", background:"#fffbeb" }}><EC value={String(row.committed||0)} onChange={v=>upd(row.id,"committed",v)} mono /></td>
                <td style={{ padding:"6px 8px", background:"#f0fdf4" }}>
                  <div style={{ fontFamily:"monospace", fontSize:12, color: rowPaid(row)>0?"#166534":"#94a3b8" }}>
                    ${rowPaid(row).toLocaleString()}
                    {rowPaid(row)>0 && comm>0 && (
                      <span style={{ fontSize:10, color:"#16a34a", marginLeft:4 }}>({Math.round((rowPaid(row)/comm)*100)}%)</span>
                    )}
                  </div>
                  {rowPaid(row)===0 && (row.invoices||[]).length===0 && (
                    <div style={{ fontSize:9, color:"#cbd5e1" }}>no invoices</div>
                  )}
                  {rowPaid(row)===0 && (row.invoices||[]).length>0 && (
                    <div style={{ fontSize:9, color:"#f59e0b" }}>pending</div>
                  )}
                </td>
                <td style={{ padding:"6px 8px" }}>
                  <div style={{ fontFamily:"monospace", fontSize:11, color: remaining<0?"#ef4444":"#64748b", fontWeight:600 }}>${remaining.toLocaleString()}</div>
                  {uncommitted > 0 && <div style={{ fontFamily:"monospace", fontSize:10, color:"#f59e0b" }}>${uncommitted.toLocaleString()} unspent</div>}
                </td>
                <td style={{ padding:"6px 8px" }}><EC value={row.notes} onChange={v=>upd(row.id,"notes",v)} /></td>

                <td style={{ padding:"7px 6px" }}>
                  {!isDerived && (
                    <button onClick={()=>setData(data.filter(r=>r.id!==row.id))} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button>
                  )}
                </td>
              </tr>

            </>
          )})}</tbody>
        </table>
      </div>
      <AddBtn label="+ Add row" onClick={() => setData([...data,{id:Date.now(),category:"",type:"Invoice",allocated:0,committed:0,spent:0,owner:"",notes:"",invoices:[]}])} />
      <InvoiceParser data={data} setData={setData} />
    </div>
  );
}

function MilestonesSection({ data, setData, linkedComms }) {
  const upd = (id,f,v) => setData(data.map(r => r.id===id?{...r,[f]:v}:r));
  const done = data.filter(r=>r.status==="Complete").length;
  const linkedMilestoneIds = new Set((linkedComms||[]).filter(c=>c.linkedMilestoneId).map(c=>c.linkedMilestoneId));
  return (
    <div>
      <div style={{ display:"flex", gap:12, alignItems:"center", marginBottom:14 }}>
        <span style={{ fontSize:12, color:"#64748b" }}>{done}/{data.length} complete</span>
        <ProgressBar done={done} total={data.length} />
        {linkedMilestoneIds.size > 0 && (
          <span style={{ fontSize:10, color:"#7c3aed", background:"#f3e8ff", border:"1px solid #d8b4fe", borderRadius:4, padding:"2px 7px", fontWeight:600 }}>
            🔗 {linkedMilestoneIds.size} linked to Comms
          </span>
        )}
      </div>
      <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
        <THead cols={["Milestone","Owner","Deadline","Status",""]} />
        <tbody>{data.map(row=>{
          const isLinked = linkedMilestoneIds.has(row.id);
          const linkedCommsItem = isLinked ? (linkedComms||[]).find(c=>c.linkedMilestoneId===row.id) : null;
          return (
            <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background: isLinked ? "#fdf8ff" : "transparent" }}>
              <td style={{ padding:"7px 10px", minWidth:200 }}>
                <EC value={row.milestone} onChange={v=>upd(row.id,"milestone",v)} />
              </td>
              <td style={{ padding:"7px 10px" }}><OwnerSelect value={row.owner} onChange={v=>upd(row.id,"owner",v)} /></td>
              <td style={{ padding:"7px 10px" }}><EC value={row.deadline} onChange={v=>upd(row.id,"deadline",v)} type="date" /></td>
              <td style={{ padding:"7px 10px" }}><StatusPill value={row.status} onChange={v=>upd(row.id,"status",v)} /></td>
              <td style={{ padding:"7px 8px", whiteSpace:"nowrap" }}>
                {isLinked && (
                  <span title={`Linked to Comms: "${linkedCommsItem?.item||""}"`}
                    style={{ fontSize:10, color:"#7c3aed", background:"#f3e8ff", border:"1px solid #d8b4fe", borderRadius:4, padding:"2px 6px", fontWeight:600, cursor:"default" }}>
                    🔗 Comms
                  </span>
                )}
              </td>
            </tr>
          );
        })}</tbody>
      </table>
      <AddBtn label="+ Add milestone" onClick={() => setData([...data,{id:Date.now(),milestone:"",owner:"",deadline:"",status:"Not started"}])} />
    </div>
  );
}

function TasksSection({ data, setData }) {
  const upd = (id,f,v) => setData(data.map(r => r.id===id?{...r,[f]:v}:r));
  return (
    <div>
      <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
        <THead cols={["Task","Owner","Deadline","Priority","Status",""]} />
        <tbody>{data.map(row=>(
          <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9" }}>
            <td style={{ padding:"7px 10px", minWidth:200 }}><EC value={row.task} onChange={v=>upd(row.id,"task",v)} /></td>
            <td style={{ padding:"7px 10px" }}><OwnerSelect value={row.owner} onChange={v=>upd(row.id,"owner",v)} /></td>
            <td style={{ padding:"7px 10px" }}><EC value={row.deadline} onChange={v=>upd(row.id,"deadline",v)} type="date" /></td>
            <td style={{ padding:"7px 10px" }}>
              <select value={row.priority} onChange={e=>upd(row.id,"priority",e.target.value)}
                style={{ background:"transparent", border:"none", color:PC[row.priority], fontSize:11, fontWeight:600, cursor:"pointer", outline:"none" }}>
                {PRIORITIES.map(p=><option key={p} value={p} style={{ background:"#fff", color:"#1e293b" }}>{p}</option>)}
              </select>
            </td>
            <td style={{ padding:"7px 10px" }}><StatusPill value={row.status} onChange={v=>upd(row.id,"status",v)} /></td>
            <td style={{ padding:"7px 10px" }}><button onClick={()=>setData(data.filter(r=>r.id!==row.id))} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button></td>
          </tr>
        ))}</tbody>
      </table>
      <AddBtn label="+ Add task" onClick={() => setData([...data,{id:Date.now(),task:"",owner:"",deadline:"",priority:"Medium",status:"Not started"}])} />
    </div>
  );
}

function CommsSection({ data, setData, linkedMilestones }) {
  const upd = (id,f,v) => setData(data.map(r => r.id===id?{...r,[f]:v}:r));
  const setLink = (id, milestoneId) => setData(data.map(r => r.id===id ? {...r, linkedMilestoneId: milestoneId||null} : r));
  const milestoneOpts = (linkedMilestones||[]).map(m => ({ id:m.id, label:m.milestone }));

  return (
    <div>
      {(data||[]).some(c=>c.linkedMilestoneId) && (
        <div style={{ background:"#fdf8ff", border:"1px solid #d8b4fe", borderRadius:6, padding:"7px 12px", marginBottom:10, fontSize:11, color:"#6b21a8", display:"flex", alignItems:"center", gap:6 }}>
          <span>🔗</span>
          <span>Linked rows sync automatically with Milestones — deadline, owner and status stay in step.</span>
        </div>
      )}
      <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
        <THead cols={["Comms Item","Channel","Audience","Send Date","Owner","Status","Notes","Link"]} />
        <tbody>{data.map(row=>{
          const linked = row.linkedMilestoneId;
          const linkedM = linked ? (linkedMilestones||[]).find(m=>m.id===linked) : null;
          return (
            <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background: linked ? "#fdf8ff" : "transparent" }}>
              <td style={{ padding:"7px 10px" }}><EC value={row.item} onChange={v=>upd(row.id,"item",v)} /></td>
              <td style={{ padding:"7px 10px" }}><EC value={row.channel} onChange={v=>upd(row.id,"channel",v)} /></td>
              <td style={{ padding:"7px 10px" }}><EC value={row.audience} onChange={v=>upd(row.id,"audience",v)} /></td>
              <td style={{ padding:"7px 10px" }}><EC value={row.sendDate} onChange={v=>upd(row.id,"sendDate",v)} type="date" /></td>
              <td style={{ padding:"7px 10px" }}><OwnerSelect value={row.owner} onChange={v=>upd(row.id,"owner",v)} /></td>
              <td style={{ padding:"7px 10px" }}><StatusPill value={row.status} onChange={v=>upd(row.id,"status",v)} /></td>
              <td style={{ padding:"6px 8px" }}><EC value={row.notes} onChange={v=>upd(row.id,"notes",v)} /></td>
              <td style={{ padding:"6px 8px", minWidth:140 }}>
                <select
                  value={linked||""}
                  onChange={e=>setLink(row.id, e.target.value ? parseInt(e.target.value) : null)}
                  style={{ background: linked?"#f3e8ff":"transparent", color: linked?"#7c3aed":"#94a3b8", border: linked?"1px solid #d8b4fe":"1px solid #e2e8f0", borderRadius:4, fontSize:10, fontWeight: linked?600:400, padding:"2px 6px", cursor:"pointer", outline:"none", width:"100%", maxWidth:160 }}
                  title={linkedM ? `Linked to: ${linkedM.milestone}` : "Link to a milestone"}
                >
                  <option value="">— no link —</option>
                  {milestoneOpts.map(m=>(
                    <option key={m.id} value={m.id} style={{ background:"#fff", color:"#1e293b" }}>
                      🔗 {m.label.length>40 ? m.label.slice(0,40)+"…" : m.label}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          );
        })}</tbody>
      </table>
      <AddBtn label="+ Add comms item" onClick={() => setData([...data,{id:Date.now(),item:"",channel:"",audience:"",sendDate:"",owner:"",status:"Not started",notes:"",linkedMilestoneId:null}])} />
    </div>
  );
}

const VISA_STATUSES = ["Not required","Required – pending","Required – submitted","Required – approved","N/A"];
const VS2_COLORS = {"Not required":"#f0fdf4","Required – pending":"#fef9c3","Required – submitted":"#dbeafe","Required – approved":"#dcfce7","N/A":"#f8fafc"};
const VS2_TEXT   = {"Not required":"#166534","Required – pending":"#854d0e","Required – submitted":"#1e40af","Required – approved":"#15803d","N/A":"#94a3b8"};
const GUEST_TYPES = ["DA Colleague","Essential Guest","Non-Essential Guest"];
const GT_COLORS  = {"DA Colleague":"#f1f5f9","Essential Guest":"#fef9c3","Non-Essential Guest":"#f3e8ff"};
const GT_TEXT    = {"DA Colleague":"#475569","Essential Guest":"#854d0e","Non-Essential Guest":"#6b21a8"};

const ATTENDANCE_STATUSES = ["Invited","Attending","Not Attending","Not Invited"];
const AT_BG   = {"Invited":"#eff6ff","Attending":"#f0fdf4","Not Attending":"#fff1f2","Not Invited":"#f1f5f9"};
const AT_TEXT = {"Invited":"#1e40af","Attending":"#166534","Not Attending":"#9f1239","Not Invited":"#64748b"};
// Statuses that mean the person should be removed from the rooming list
const REMOVE_FROM_ROOMING = new Set(["Not Attending","Not Invited","Invited"]);

function AttendeeCard({ person, onClose, onUpdate }) {
  if (!person) return null;
  const atStatus = person.attendanceStatus || "Invited";
  const Field = ({ label, value, field, type="text", options }) => {
    const [editing, setEditing] = useState(false);
    const [val, setVal] = useState(value || "");
    const save = () => { setEditing(false); if (val !== value) onUpdate(person.id, field, val); };
    return (
      <div style={{ marginBottom:12 }}>
        <div style={{ fontSize:10, fontWeight:700, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.06em", marginBottom:3 }}>{label}</div>
        {options ? (
          <select value={val} onChange={e=>{ setVal(e.target.value); onUpdate(person.id, field, e.target.value); }}
            style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:6, padding:"6px 8px", fontSize:12, color:"#1e293b", background:"#fff", outline:"none" }}>
            {options.map(o=><option key={o} value={o}>{o}</option>)}
          </select>
        ) : editing ? (
          type === "textarea"
            ? <textarea value={val} onChange={e=>setVal(e.target.value)} onBlur={save} autoFocus rows={3}
                style={{ width:"100%", border:"1px solid #3b82f6", borderRadius:6, padding:"6px 8px", fontSize:12, color:"#1e293b", resize:"vertical", outline:"none", boxSizing:"border-box" }} />
            : <input value={val} onChange={e=>setVal(e.target.value)} onBlur={save} autoFocus
                style={{ width:"100%", border:"1px solid #3b82f6", borderRadius:6, padding:"6px 8px", fontSize:12, color:"#1e293b", outline:"none", boxSizing:"border-box" }} />
        ) : (
          <div onClick={()=>setEditing(true)}
            style={{ padding:"6px 8px", borderRadius:6, border:"1px solid #e2e8f0", fontSize:12, color: val ? "#1e293b" : "#cbd5e1",
              cursor:"text", minHeight:32, background:"#fafafa", lineHeight:"1.4" }}>
            {val || <span style={{color:"#cbd5e1",fontStyle:"italic"}}>—</span>}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ position:"fixed", inset:0, zIndex:1000, display:"flex", alignItems:"flex-start", justifyContent:"flex-end" }}
      onClick={e=>{ if (e.target===e.currentTarget) onClose(); }}>
      {/* Backdrop */}
      <div style={{ position:"absolute", inset:0, background:"rgba(15,23,42,0.35)", backdropFilter:"blur(2px)" }} onClick={onClose} />
      {/* Card */}
      <div style={{ position:"relative", width:420, height:"100vh", overflowY:"auto", background:"#fff",
        boxShadow:"-8px 0 40px rgba(0,0,0,0.15)", display:"flex", flexDirection:"column" }}>
        {/* Header */}
        <div style={{ padding:"20px 20px 16px", borderBottom:"1px solid #f1f5f9", background:"#f8fafc", position:"sticky", top:0, zIndex:1 }}>
          <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:8 }}>
            <div>
              <div style={{ fontSize:18, fontWeight:700, color:"#1e293b", lineHeight:1.2 }}>{person.name || "—"}</div>
              <div style={{ fontSize:12, color:"#64748b", marginTop:2 }}>{person.region || "No region"} · {person.guestType || "DA Colleague"}</div>
            </div>
            <button onClick={onClose} style={{ background:"#f1f5f9", border:"none", borderRadius:6, width:28, height:28, cursor:"pointer", fontSize:16, color:"#64748b", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>✕</button>
          </div>
          <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
            <span style={{ fontSize:11, fontWeight:600, padding:"3px 8px", borderRadius:12, background:AT_BG[atStatus]||"#f1f5f9", color:AT_TEXT[atStatus]||"#64748b" }}>{atStatus}</span>
            {person.vip && <span style={{ fontSize:11, fontWeight:600, padding:"3px 8px", borderRadius:12, background:"#fef9c3", color:"#854d0e" }}>⭐ VIP</span>}
            {person.roomNumber && <span style={{ fontSize:11, fontWeight:600, padding:"3px 8px", borderRadius:12, background:"#eff6ff", color:"#3b82f6" }}>Room {person.roomNumber}</span>}
          </div>
        </div>

        {/* Body */}
        <div style={{ padding:"16px 20px", flex:1 }}>

          <div style={{ fontSize:11, fontWeight:700, color:"#3b82f6", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:12, paddingBottom:6, borderBottom:"1px solid #eff6ff" }}>Attendance</div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 16px" }}>
            <Field label="Attendance Status" value={atStatus} field="attendanceStatus" options={ATTENDANCE_STATUSES} />
            <Field label="Status" value={person.status} field="status" options={["Not confirmed","Confirmed","Pending","Cancelled"]} />
          </div>
          <Field label="Guest Type" value={person.guestType} field="guestType" options={GUEST_TYPES} />

          <div style={{ fontSize:11, fontWeight:700, color:"#3b82f6", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:12, paddingBottom:6, borderBottom:"1px solid #eff6ff", marginTop:4 }}>Travel & Identity</div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 16px" }}>
            <Field label="Passport Country" value={person.passportCountry} field="passportCountry" />
            <Field label="Visa Status" value={person.visaStatus} field="visaStatus" options={VISA_STATUSES} />
            <Field label="Departing Airport" value={person.departingAirport} field="departingAirport" />
            <Field label="Arrival Airport" value={person.arrivalAirport} field="arrivalAirport" />
          </div>
          <Field label="Flight Status" value={person.flightStatus} field="flightStatus" options={["Not booked","Booked","Confirmed","Cancelled","DA booking"]} />

          <div style={{ fontSize:11, fontWeight:700, color:"#3b82f6", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:12, paddingBottom:6, borderBottom:"1px solid #eff6ff", marginTop:4 }}>Accommodation</div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 16px" }}>
            <Field label="Room Number" value={person.roomNumber} field="roomNumber" />
            <Field label="Room Type" value={person.roomType} field="roomType" options={["Deluxe Room","Suite","Junior Suite","Superior Room"]} />
            <Field label="Check In" value={person.checkIn} field="checkIn" />
            <Field label="Check Out" value={person.checkOut} field="checkOut" />
            <Field label="Sharing" value={person.sharing} field="sharing" options={["Solo","Sharing"]} />
            <Field label="Sharing Partner" value={person.sharingPartner} field="sharingPartner" />
          </div>
          <Field label="Room Notes" value={person.roomNotes} field="roomNotes" type="textarea" />

          <div style={{ fontSize:11, fontWeight:700, color:"#3b82f6", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:12, paddingBottom:6, borderBottom:"1px solid #eff6ff", marginTop:4 }}>Other Details</div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 16px" }}>
            <Field label="Dietary Requirements" value={person.dietaryReqs} field="dietaryReqs" />
            <Field label="Guest Count" value={String(person.guestCount||1)} field="guestCount" />
          </div>
          <Field label="Notes" value={person.notes} field="notes" type="textarea" />

          {person._airtableId && (
            <div style={{ marginTop:16, padding:"8px 10px", background:"#f8fafc", borderRadius:6, border:"1px solid #e2e8f0", fontSize:10, color:"#94a3b8" }}>
              Airtable ID: {person._airtableId}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AttendeesSection({ data, setData, compact }) {
  const EXCLUDE_FROM_ROOMING = REMOVE_FROM_ROOMING;
  const [selectedPerson, setSelectedPerson] = useState(null);

  const upd = (id, f, v) => {
    setData(prev => prev.map(r => {
      if (r.id !== id) return r;
      const updated = { ...r, [f]: v };
      if (f === "attendanceStatus" && EXCLUDE_FROM_ROOMING.has(v)) {
        updated.roomNumber = "";
        updated.roomType = "Deluxe Room";
        updated.checkIn = "2027-02-02";
        updated.checkOut = "2027-02-05";
        updated.bedding = "King";
        updated.sharing = "Solo";
        updated.vip = false;
        updated.status = "Not confirmed";
        updated.flightStatus = "Cancelled";
      }
      // Keep selectedPerson in sync if it's the one being updated
      setSelectedPerson(prev => prev?.id === id ? { ...prev, [f]: v } : prev);
      return updated;
    }));
  };

  const [search, setSearch]             = useState("");
  const [filterAttendance, setFilterAttendance] = useState("All");
  const [filterRegion, setFilterRegion] = useState("All");
  const [sortByVisa, setSortByVisa]     = useState(false);

  const allData    = data||[];
  const total      = allData.length;
  const attending  = allData.filter(r=>r.attendanceStatus==="Attending").length;
  const invited    = allData.filter(r=>r.attendanceStatus==="Invited").length;
  const notAttend  = allData.filter(r=>EXCLUDE_FROM_ROOMING.has(r.attendanceStatus||"Invited")).length;
  const visaNeeded = !compact ? allData.filter(r=>r.visaStatus && r.visaStatus!=="Not required" && r.visaStatus!=="N/A").length : null;
  const regionOpts = ["All", ...new Set(allData.map(r=>r.region).filter(Boolean))].sort((a,b)=>a==="All"?-1:b==="All"?1:a.localeCompare(b));

  // Visa sort order: required statuses first, then not required/N/A
  const VISA_SORT_ORDER = {"Required – pending":0,"Required – submitted":1,"Required – approved":2,"Not required":3,"N/A":4};
  const visaRank = v => VISA_SORT_ORDER[v] ?? 3;

  const filtered = allData
    .filter(r =>
      (!search || r.name.toLowerCase().includes(search.toLowerCase()) || (r.region||"").toLowerCase().includes(search.toLowerCase())) &&
      (filterAttendance==="All" || (r.attendanceStatus||"Invited")===filterAttendance) &&
      (filterRegion==="All" || r.region===filterRegion)
    )
    .sort((a,b) => sortByVisa ? visaRank(a.visaStatus||"Not required") - visaRank(b.visaStatus||"Not required") : 0);

  const fullCols    = ["Name","Region","Guest Type","Passport Country","Visa Status","Attendance","Dietary","Notes",""];
  const compactCols = ["Name","Region","Attendance","Notes",""];

  return (
    <div>
      {selectedPerson && (
        <AttendeeCard person={selectedPerson} onClose={() => setSelectedPerson(null)} onUpdate={upd} />
      )}
      {!compact && allData.filter(r=>!EXCLUDE_FROM_ROOMING.has(r.attendanceStatus||"Invited") && !r.roomNumber).length > 0 && (
        <div style={{ background:"#fffbeb", border:"1px solid #fcd34d", borderRadius:6, padding:"7px 12px", marginBottom:10, fontSize:11, color:"#92400e", display:"flex", alignItems:"center", gap:6 }}>
          <span>⚠</span>
          <span><strong>{allData.filter(r=>!EXCLUDE_FROM_ROOMING.has(r.attendanceStatus||"Invited") && !r.roomNumber).length}</strong> attendee{allData.filter(r=>!EXCLUDE_FROM_ROOMING.has(r.attendanceStatus||"Invited") && !r.roomNumber).length!==1?"s":""} with no room assigned — go to Rooming List to fill in</span>
        </div>
      )}
      <div style={{ display:"flex", gap:16, marginBottom:14, alignItems:"center", flexWrap:"wrap" }}>
        <span style={{ fontSize:16, fontWeight:700, color:"#3b82f6", fontFamily:"monospace" }}>{total}</span><span style={{ fontSize:11, color:"#64748b" }}>Total</span>
        <span style={{ fontSize:16, fontWeight:700, color:"#22c55e", fontFamily:"monospace" }}>{attending}</span><span style={{ fontSize:11, color:"#64748b" }}>Attending</span>
        <span style={{ fontSize:16, fontWeight:700, color:"#3b82f6", fontFamily:"monospace" }}>{invited}</span><span style={{ fontSize:11, color:"#64748b" }}>Invited</span>
        <span style={{ fontSize:16, fontWeight:700, color:"#f43f5e", fontFamily:"monospace" }}>{notAttend}</span><span style={{ fontSize:11, color:"#64748b" }}>Not attending / not invited</span>
        {!compact && <><span style={{ fontSize:16, fontWeight:700, color:"#a78bfa", fontFamily:"monospace" }}>{visaNeeded}</span><span style={{ fontSize:11, color:"#64748b" }}>Visa required</span></>}
        <ProgressBar done={attending} total={total} color="#22c55e" />
      </div>

      {/* Filters */}
      {!compact && (
        <div style={{ display:"flex", gap:8, marginBottom:14, flexWrap:"wrap", alignItems:"center" }}>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name or region…"
            style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"5px 10px", fontSize:12, color:"#1e293b", background:"#fff", outline:"none", width:180 }} />
          <div style={{ borderLeft:"1px solid #e2e8f0", height:18 }} />
          {["All",...ATTENDANCE_STATUSES].map(s => {
            const isActive = filterAttendance===s;
            const bg  = s==="All" ? "#1e293b" : AT_BG[s]||"#f1f5f9";
            const txt = s==="All" ? "#fff"     : AT_TEXT[s]||"#64748b";
            return (
              <button key={s} onClick={()=>setFilterAttendance(s)}
                style={{ background:isActive?bg:"#fff", color:isActive?txt:"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer", fontWeight:isActive?600:400 }}>
                {s}
              </button>
            );
          })}
          <div style={{ borderLeft:"1px solid #e2e8f0", height:18 }} />
          <select value={filterRegion} onChange={e=>setFilterRegion(e.target.value)}
            style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"5px 10px", fontSize:12, color:"#475569", background:"#fff", outline:"none" }}>
            {regionOpts.map(r=><option key={r} value={r}>{r}</option>)}
          </select>
          <div style={{ borderLeft:"1px solid #e2e8f0", height:18 }} />
          <button onClick={()=>setSortByVisa(s=>!s)}
            style={{ background:sortByVisa?"#a78bfa":"#fff", color:sortByVisa?"#fff":"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer", fontWeight:sortByVisa?600:400, display:"flex", alignItems:"center", gap:4 }}>
            <span style={{ fontSize:10 }}>↕</span> Sort: Visa status
          </button>
          {(search||filterAttendance!=="All"||filterRegion!=="All"||sortByVisa) && (
            <button onClick={()=>{setSearch("");setFilterAttendance("All");setFilterRegion("All");setSortByVisa(false);}}
              style={{ background:"#f1f5f9", color:"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer" }}>
              Clear
            </button>
          )}
          <span style={{ fontSize:11, color:"#94a3b8", marginLeft:4 }}>
            {filtered.length} of {total}
          </span>
        </div>
      )}

      <div style={{ overflowX:"auto" }}>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
          <THead cols={compact ? compactCols : fullCols} />
          <tbody>{filtered.map(row=>{
            const atStatus = row.attendanceStatus || "Invited";
            const isExcluded = EXCLUDE_FROM_ROOMING.has(atStatus);
            return (
              <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", opacity: isExcluded ? 0.55 : 1 }}>
                <td style={{ padding:"7px 10px", minWidth:160 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                    <button onClick={() => setSelectedPerson(row)}
                      style={{ background:"none", border:"none", padding:0, cursor:"pointer", textAlign:"left", fontWeight:600, color:"#1e293b", fontSize:12, textDecoration:"underline", textDecorationColor:"#cbd5e1", textUnderlineOffset:2 }}>
                      {row.name || <span style={{color:"#cbd5e1",fontStyle:"italic"}}>—</span>}
                    </button>
                  </div>
                </td>
                <td style={{ padding:"7px 10px" }}><EC value={row.region} onChange={v=>upd(row.id,"region",v)} options={REGIONS} /></td>
                {!compact && <td style={{ padding:"7px 6px" }}>
                  <select value={row.guestType||"DA Colleague"} onChange={e=>upd(row.id,"guestType",e.target.value)}
                    style={{ background:GT_COLORS[row.guestType||"DA Colleague"], color:GT_TEXT[row.guestType||"DA Colleague"], border:"none", borderRadius:4, fontSize:10, fontWeight:600, padding:"2px 5px", cursor:"pointer", outline:"none" }}>
                    {GUEST_TYPES.map(t=><option key={t} value={t} style={{background:"#fff",color:"#1e293b"}}>{t}</option>)}
                  </select>
                </td>}
                {!compact && <td style={{ padding:"7px 10px" }}><EC value={row.passportCountry||""} onChange={v=>upd(row.id,"passportCountry",v)} /></td>}
                {!compact && <td style={{ padding:"7px 6px" }}>
                  <select value={row.visaStatus||"Not required"} onChange={e=>upd(row.id,"visaStatus",e.target.value)}
                    style={{ background:VS2_COLORS[row.visaStatus||"Not required"], color:VS2_TEXT[row.visaStatus||"Not required"], border:"none", borderRadius:4, fontSize:10, fontWeight:600, padding:"2px 5px", cursor:"pointer", outline:"none" }}>
                    {VISA_STATUSES.map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}</option>)}
                  </select>
                </td>}
                <td style={{ padding:"7px 6px" }}>
                  <select value={atStatus} onChange={e=>upd(row.id,"attendanceStatus",e.target.value)}
                    style={{ background:AT_BG[atStatus]||"#f1f5f9", color:AT_TEXT[atStatus]||"#64748b", border:`1px solid ${AT_BG[atStatus]||"#e2e8f0"}`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 6px", cursor:"pointer", outline:"none" }}>
                    {ATTENDANCE_STATUSES.map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}</option>)}
                  </select>
                </td>
                {!compact && <td style={{ padding:"7px 10px" }}><EC value={row.dietaryReqs||""} onChange={v=>upd(row.id,"dietaryReqs",v)} /></td>}
                <td style={{ padding:"7px 10px" }}><EC value={row.notes||""} onChange={v=>upd(row.id,"notes",v)} /></td>
                <td style={{ padding:"7px 10px" }}><button onClick={()=>setData((data||[]).filter(r=>r.id!==row.id))} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <AddBtn label="+ Add attendee" onClick={() => setData([...(data||[]), {
        id:Date.now(), name:"", region:"", guestType:"DA Colleague",
        passportCountry:"", visaStatus:"Not required",
        attendanceStatus:"Invited", dietaryReqs:"",
        roomNumber:"", roomType:"Deluxe Room", checkIn:"2027-02-02",
        checkOut:"2027-02-05", bedding:"King", sharing:"Solo",
        flightStatus:"Not booked", vip:false, status:"Not confirmed", notes:""
      }])} />
    </div>
  );
}

// ─── Inner tab bar ────────────────────────────────────────────────────────────

const HUB_TABS    = [{k:"overview",l:"Overview",i:"◈"},{k:"budget",l:"Budget",i:"$"},{k:"milestones",l:"Milestones",i:"◎"},{k:"tasks",l:"Tasks",i:"✦"},{k:"comms",l:"Comms",i:"⌂"},{k:"attendees",l:"Attendees",i:"✿"},{k:"runofshow",l:"Run of Show",i:"▶"},{k:"rooming",l:"Rooming List",i:"🛏"},{k:"flights",l:"Flights",i:"✈"},{k:"payment",l:"Payment Schedule",i:"📅"},{k:"beo",l:"BEO",i:"🍽"}];
const PP_TABS = [
  {k:"overview",   l:"Overview",   i:"◈"},
  {k:"agenda",     l:"Agenda",     i:"▶"},
  {k:"beo",        l:"BEO",        i:"🍽"},
  {k:"supplies",   l:"Supplies",   i:"📦"},
  {k:"budget",     l:"Budget",     i:"$"},
  {k:"milestones", l:"Milestones", i:"◎"},
  {k:"tasks",      l:"Tasks",      i:"✦"},
  {k:"comms",      l:"Comms",      i:"⌂"},
  {k:"attendees",  l:"Attendees",  i:"✿"},
];
const AHT_COLS = [
  {key:"presenterConfirmed", label:"Owner confirmed", group:"owners"},
  {key:"activityPlan",       label:"Activity plan",   group:"owners"},
  {key:"slides",             label:"Slides",          group:"owners"},
  {key:"roomAV",             label:"Room & AV",       group:"logistics"},
  {key:"lengthCheck",        label:"Length check",    group:"logistics"},
  {key:"hybrid",             label:"Hybrid / Zoom",   group:"logistics"},
  {key:"qualityCheck",       label:"Quality check",   group:"approval"},
];
const AHT_GROUPS = [
  {label:"owners",   display:"Owners & Content", bg:"#dbeafe", text:"#1e40af", keys:["presenterConfirmed","activityPlan","slides"]},
  {label:"logistics",display:"Logistics",         bg:"#fef9c3", text:"#854d0e", keys:["roomAV","lengthCheck","hybrid"]},
  {label:"approval", display:"Approval",          bg:"#dcfce7", text:"#166534", keys:["qualityCheck"]},
];


// ─── Run of Show section ──────────────────────────────────────────────────────

const ROS_DAYS = ["Day 0 (Mon 1 Feb)","Day 1 (Tue 2 Feb)","Day 2 (Wed 3 Feb)","Day 3 (Thu 4 Feb)"];
const ROS_CATEGORIES = ["All","Programme","F&B","Setup","Logistics","AV / Tech","Comms"];
const ROS_CAT_COLORS = {"Programme":"#dbeafe","F&B":"#fef9c3","Setup":"#f3e8ff","Logistics":"#dcfce7","AV / Tech":"#fee2e2","Comms":"#e0f2fe"};
const ROS_CAT_TEXT   = {"Programme":"#1e40af","F&B":"#854d0e","Setup":"#6b21a8","Logistics":"#166534","AV / Tech":"#991b1b","Comms":"#0369a1"};

// Maps AHT day keys → ROS day keys (and back)
const AHT_TO_ROS_DAY = {
  "Day 0 (Mon 1)": "Day 0 (Mon 1 Feb)",
  "Day 1 (Tue 2)": "Day 1 (Tue 2 Feb)",
  "Day 2 (Wed 3)": "Day 2 (Wed 3 Feb)",
  "Day 3 (Thu 4)": "Day 3 (Thu 4 Feb)",
};
const ROS_TO_AHT_DAY = Object.fromEntries(Object.entries(AHT_TO_ROS_DAY).map(([k,v])=>[v,k]));

// Seeded ROS items — linkedSessionId matches AHT_SESSIONS id
const INITIAL_ROS = [
  {id:1,  day:"Day 0 (Mon 1 Feb)", time:"14:00", event:"Supplies and setup – Atlas rooms",       people:"TBC",                   category:"Setup",    notes:"Set up registration desk, name tags, welcome packs.",  linkedSessionId:null},
  {id:2,  day:"Day 0 (Mon 1 Feb)", time:"15:00", event:"Site walkthrough with Kenzi AV team",    people:"Becka Nordstrom",       category:"Setup",    notes:"Review BEO, confirm room layouts, AV specs per Atlas room.", linkedSessionId:null},
  {id:3,  day:"Day 0 (Mon 1 Feb)", time:"16:00", event:"Name tag and welcome pack stuffing",     people:"TBC",                   category:"Setup",    notes:"Atlas boardroom or storage area.",                     linkedSessionId:null},
  {id:4,  day:"Day 0 (Mon 1 Feb)", time:"17:00", event:"Tech test – Atlas 1/2/3/4 (Plenary)",   people:"Becka Nordstrom",       category:"AV / Tech",notes:"Test hybrid, slides, mics, clicker.",                  linkedSessionId:2},
  {id:5,  day:"Day 0 (Mon 1 Feb)", time:"18:00", event:"GL & New Joiner meeting run-through",    people:"Becka Nordstrom",       category:"Programme",notes:"Atlas 1.",                                             linkedSessionId:1},
  {id:6,  day:"Day 0 (Mon 1 Feb)", time:"20:00", event:"Welcome Dinner – Jad Mahal",            people:"Becka Nordstrom",       category:"Programme",notes:"Opening remarks. 3-course menu + wine package.",       linkedSessionId:3},
  {id:7,  day:"Day 0 (Mon 1 Feb)", time:"22:00", event:"Dinner service ends",                    people:"",                      category:"F&B",      notes:"",                                                     linkedSessionId:null},
  {id:8,  day:"Day 1 (Tue 2 Feb)", time:"07:00", event:"Breakfast",                              people:"All",                   category:"F&B",      notes:"Hotel restaurant.",                                    linkedSessionId:4},
  {id:9,  day:"Day 1 (Tue 2 Feb)", time:"09:00", event:"Opening Plenary – Atlas 1/2/3/4",       people:"ELT",                   category:"Programme",notes:"Main keynote. Hybrid enabled.",                        linkedSessionId:5},
  {id:10, day:"Day 1 (Tue 2 Feb)", time:"10:30", event:"Live Training Sessions (×4 rooms)",     people:"Various",               category:"Programme",notes:"Atlas 1, 2, 3, 4. 60 min each.",                      linkedSessionId:6},
  {id:11, day:"Day 1 (Tue 2 Feb)", time:"12:00", event:"Lunch",                                  people:"All",                   category:"F&B",      notes:"Location TBC.",                                        linkedSessionId:null},
  {id:12, day:"Day 1 (Tue 2 Feb)", time:"14:00", event:"Afternoon Sessions",                     people:"Various",               category:"Programme",notes:"Sessions TBC. Hall d'Expo for showcase.",              linkedSessionId:null},
  {id:13, day:"Day 1 (Tue 2 Feb)", time:"17:00", event:"Sessions conclude",                      people:"",                      category:"Logistics",notes:"Rooms reset for Day 2.",                              linkedSessionId:null},
  {id:14, day:"Day 1 (Tue 2 Feb)", time:"19:00", event:"Self-organised dinners",                 people:"All",                   category:"F&B",      notes:"Reimbursement per person. Medina restaurants recommended.", linkedSessionId:null},
  {id:15, day:"Day 2 (Wed 3 Feb)", time:"07:00", event:"Breakfast",                              people:"All",                   category:"F&B",      notes:"",                                                     linkedSessionId:null},
  {id:16, day:"Day 2 (Wed 3 Feb)", time:"09:00", event:"Plenary 2 – Driving Impact",            people:"Becka Nordstrom",       category:"Programme",notes:"Atlas 1/2/3/4. Hybrid enabled.",                      linkedSessionId:null},
  {id:17, day:"Day 2 (Wed 3 Feb)", time:"10:30", event:"Breakout Sessions",                      people:"Various",               category:"Programme",notes:"Atlas 1, 2, 3, 4.",                                   linkedSessionId:null},
  {id:18, day:"Day 2 (Wed 3 Feb)", time:"12:00", event:"Lunch",                                  people:"All",                   category:"F&B",      notes:"",                                                     linkedSessionId:null},
  {id:19, day:"Day 2 (Wed 3 Feb)", time:"14:30", event:"Team Building & Social Activities",      people:"Various",               category:"Programme",notes:"Activities TBC.",                                      linkedSessionId:null},
  {id:20, day:"Day 2 (Wed 3 Feb)", time:"15:00", event:"Awards dinner walkthrough",              people:"Becka Nordstrom",       category:"AV / Tech",notes:"Test playlist, mics. Agafay Desert logistics confirm.", linkedSessionId:null},
  {id:21, day:"Day 2 (Wed 3 Feb)", time:"19:00", event:"Desert Party – Agafay Desert",           people:"All",                   category:"Programme",notes:"Transfer by minibus. DJ, entertainment, fire-breather.", linkedSessionId:null},
  {id:22, day:"Day 2 (Wed 3 Feb)", time:"22:00", event:"Closing remarks",                        people:"Becka Nordstrom",       category:"Programme",notes:"",                                                     linkedSessionId:null},
  {id:23, day:"Day 3 (Thu 4 Feb)", time:"07:00", event:"Breakfast",                              people:"All",                   category:"F&B",      notes:"Majority of colleagues depart today.",                 linkedSessionId:null},
  {id:24, day:"Day 3 (Thu 4 Feb)", time:"08:00", event:"Practice Breakfasts",                    people:"Practice leads",        category:"Programme",notes:"Atlas 1, 2.",                                          linkedSessionId:null},
  {id:25, day:"Day 3 (Thu 4 Feb)", time:"09:00", event:"Closing Session",                        people:"Becka Nordstrom / ELT", category:"Programme",notes:"Atlas 1/2/3/4. Agenda TBC.",                          linkedSessionId:null},
  {id:26, day:"Day 3 (Thu 4 Feb)", time:"12:00", event:"End of formal programme",                people:"",                      category:"Programme",notes:"",                                                     linkedSessionId:null},
];

function RunOfShowSection({ sessions }) {
  const [items, setItems] = useSharedState(KEYS.ros, INITIAL_ROS);
  const [filterDay, setFilterDay] = useState("All");
  const [filterCat, setFilterCat] = useState("All");
  const upd = (id,f,v) => setItems(prev => (prev||[]).map(r => r.id===id?{...r,[f]:v}:r));
  const del = (id) => setItems(prev => (prev||[]).filter(r => r.id!==id));
  const add = () => setItems(prev => [...(prev||[]),{id:Date.now(),day:"Day 1 (Tue 2 Feb)",time:"",event:"",people:"",category:"Programme",notes:"",linkedSessionId:null}]);
  const setLink = (rosId, sessionId) => setItems(prev => (prev||[]).map(r => r.id===rosId ? {...r, linkedSessionId: sessionId||null} : r));

  const allDays = ["All","Day 0 (Mon 1 Feb)","Day 1 (Tue 2 Feb)","Day 2 (Wed 3 Feb)","Day 3 (Thu 4 Feb)"];
  const allItems = items||[];
  const filtered = allItems.filter(r =>
    (filterDay==="All" || r.day===filterDay) &&
    (filterCat==="All" || r.category===filterCat)
  ).sort((a,b) => a.day===b.day ? a.time.localeCompare(b.time) : a.day.localeCompare(b.day));

  const sessionOpts = (sessions||[]).map(s => ({ id:s.id, label:`${s.day} ${s.time} – ${s.session}` }));
  const linkedCount = allItems.filter(r=>r.linkedSessionId).length;

  // Group by day for display
  const days = allDays.filter(d => d!=="All" && (filterDay==="All" || d===filterDay));

  return (
    <div>
      {linkedCount > 0 && (
        <div style={{ background:"#f5f3ff", border:"1px solid #c4b5fd", borderRadius:6, padding:"7px 12px", marginBottom:12, fontSize:11, color:"#5b21b6", display:"flex", alignItems:"center", gap:6 }}>
          <span>🔗</span>
          <span><strong>{linkedCount}</strong> ROS item{linkedCount!==1?"s":""} linked to Agenda sessions — time, day and session name sync automatically.</span>
        </div>
      )}
      {/* Filters */}
      <div style={{ display:"flex", gap:8, marginBottom:16, flexWrap:"wrap", alignItems:"center" }}>
        <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
          {allDays.map(d=>(
            <button key={d} onClick={()=>setFilterDay(d)}
              style={{ background:filterDay===d?"#1e293b":"#fff", color:filterDay===d?"#fff":"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"3px 10px", fontSize:11, cursor:"pointer", fontWeight:filterDay===d?600:400 }}>{d==="All"?"All Days":d}</button>
          ))}
        </div>
        <div style={{ borderLeft:"1px solid #e2e8f0", height:20 }} />
        {ROS_CATEGORIES.map(c=>(
          <button key={c} onClick={()=>setFilterCat(c)}
            style={{ background:filterCat===c?(ROS_CAT_COLORS[c]||"#f1f5f9"):"#fff", color:filterCat===c?(ROS_CAT_TEXT[c]||"#475569"):"#64748b", border:`1px solid ${filterCat===c?(ROS_CAT_TEXT[c]||"#475569")+"33":"#e2e8f0"}`, borderRadius:6, padding:"3px 10px", fontSize:11, cursor:"pointer", fontWeight:filterCat===c?600:400 }}>{c}</button>
        ))}
      </div>

      {/* Per-day groups */}
      {days.map(day => {
        const dayItems = filtered.filter(r => r.day===day);
        if (!dayItems.length) return null;
        return (
          <div key={day} style={{ marginBottom:24 }}>
            <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:10 }}>
              <div style={{ fontSize:13, fontWeight:700, color:"#1e293b" }}>{day}</div>
              <div style={{ flex:1, height:1, background:"#e2e8f0" }} />
              <span style={{ fontSize:11, color:"#64748b" }}>{dayItems.length} items</span>
            </div>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
              <THead cols={["Time","Event / Task","People","Category","Notes","Agenda link",""]} />
              <tbody>{dayItems.map((row,i)=>{
                const linked = row.linkedSessionId;
                const linkedSess = linked ? (sessions||[]).find(s=>s.id===linked) : null;
                return (
                  <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background: linked?"#faf5ff": i%2===0?"#fff":"#fafafa" }}>
                    <td style={{ padding:"7px 10px", whiteSpace:"nowrap" }}>
                      <TimeInput value={row.time} onChange={v=>upd(row.id,"time",v)} />
                    </td>
                    <td style={{ padding:"7px 10px", fontWeight:500, minWidth:200 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                        {linked && <span style={{ fontSize:9, color:"#7c3aed" }}>🔗</span>}
                        <EC value={row.event} onChange={v=>upd(row.id,"event",v)} />
                      </div>
                    </td>
                    <td style={{ padding:"7px 10px", minWidth:140 }}>
                      <EC value={row.people} onChange={v=>upd(row.id,"people",v)} />
                    </td>
                    <td style={{ padding:"7px 10px" }}>
                      <select value={row.category} onChange={e=>upd(row.id,"category",e.target.value)}
                        style={{ background:ROS_CAT_COLORS[row.category]||"#f1f5f9", color:ROS_CAT_TEXT[row.category]||"#475569", border:`1px solid ${ROS_CAT_TEXT[row.category]||"#475569"}33`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 5px", cursor:"pointer", outline:"none" }}>
                        {ROS_CATEGORIES.filter(c=>c!=="All").map(c=><option key={c} value={c} style={{background:"#fff",color:"#1e293b"}}>{c}</option>)}
                      </select>
                    </td>
                    <td style={{ padding:"7px 10px" }}>
                      <EC value={row.notes} onChange={v=>upd(row.id,"notes",v)} />
                    </td>
                    <td style={{ padding:"6px 8px", minWidth:160 }}>
                      <select
                        value={linked||""}
                        onChange={e=>setLink(row.id, e.target.value ? parseInt(e.target.value) : null)}
                        style={{ background:linked?"#f5f3ff":"transparent", color:linked?"#7c3aed":"#94a3b8", border:linked?"1px solid #c4b5fd":"1px solid #e2e8f0", borderRadius:4, fontSize:10, fontWeight:linked?600:400, padding:"2px 6px", cursor:"pointer", outline:"none", width:"100%", maxWidth:180 }}
                        title={linkedSess ? `Linked to: ${linkedSess.session}` : "Link to agenda session"}
                      >
                        <option value="">— no link —</option>
                        {sessionOpts.map(s=>(
                          <option key={s.id} value={s.id} style={{background:"#fff",color:"#1e293b"}}>
                            🔗 {s.label.length>45 ? s.label.slice(0,45)+"…" : s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ padding:"7px 10px" }}>
                      <button onClick={()=>del(row.id)} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        );
      })}
      <AddBtn label="+ Add item" onClick={add} />
    </div>
  );
}

function SidebarLayout({ tabs, active, setActive, children }) {
  return (
    <div style={{ display:"flex", gap:0, alignItems:"flex-start" }}>
      <div style={{ width:160, flexShrink:0, background:"#eef2ff", borderRight:"1px solid #c7d2fe", borderRadius:"8px 0 0 8px", padding:"8px 0", minHeight:340 }}>
        {tabs.map(({k,l,i})=>(
          <button key={k} onClick={()=>setActive(k)}
            style={{ display:"flex", alignItems:"center", gap:8, width:"100%", background:active===k?"#4f46e5":"transparent", color:active===k?"#fff":"#4338ca", border:"none", borderLeft:active===k?"3px solid #312e81":"3px solid transparent", padding:"9px 14px", cursor:"pointer", fontSize:12, fontWeight:active===k?600:400, textAlign:"left", transition:"all 0.15s" }}>
            <span style={{ fontSize:11, opacity:0.8 }}>{i}</span>{l}
          </button>
        ))}
      </div>
      <div style={{ flex:1, padding:"20px 24px", minWidth:0, background:"#fff", borderRadius:"0 8px 8px 0", border:"1px solid #e2e8f0", borderLeft:"none" }}>
        {children}
      </div>
    </div>
  );
}

// ─── Data ─────────────────────────────────────────────────────────────────────

const HUB_DATA = {
  overview:{ eventName:"DA Global Retreat 2027", dates:"Feb 1–5, 2027", location:"Kenzi Rose Garden, Marrakesh, Morocco", theme:"TBC", capacity:"~300 DA colleagues + 28 essential/non-essential guests", status:"In progress", notes:"Venue: Kenzi Rose Garden Marrakesh (via Naboo). Booking #C-P123. PO-2026100. Contract signed 23 Feb 2026. Deposit invoice €112,950.50 due 02 Apr 2026. Total Naboo quote: €549,553. Approved budget: $1,225,560 USD / $3,495 per person. Exchange rate: 1 EUR = 1.1629 USD. PM: Becka Nordstrom. Logistics: Naboo / Mia. Flights: Sophie / Naboo. Cancellation policy: 20% of total contract." },
  budget:[
    // Source: Budget & Tracking Kenzi sheet — Planned USD = EUR planned × 1.1629
    // Deposit invoice C-P123-CL-260223-3177 (€112,950.50) distributed proportionally
    // across budget lines per Naboo quote. Service fees (€35,903) → Event Manager line.
    {id:1,  category:"Guest Rooms (core event)",                       type:"Invoice",       allocated:300000, committed:214555, owner:"Mia",          notes:"Single occupancy Kenzi. €184,500 planned. Core nights Feb 2–5 (100+300+300+300 rooms).", invoices:[{id:1,ref:"C-P123-CL-260223-3177",date:"2026-02-23",amount:35709,status:"Submitted"},{id:2,ref:"C-P123-CL-2105-455939",date:"2026-05-21",amount:Math.round(200000*0.35*1.1629),status:"Submitted"}]},
    {id:2,  category:"Guest Rooms (early arrival)",                    type:"Invoice",       allocated:12750,  committed:15018,  owner:"Mia",          notes:"63 single-occupancy rooms. €12,915 planned. Over budget. Pre-Feb 2 arrivals (75 rooms × €200).", invoices:[{id:1,ref:"C-P123-CL-260223-3177",date:"2026-02-23",amount:2685,status:"Submitted"},{id:2,ref:"C-P123-CL-2105-455939",date:"2026-05-21",amount:Math.round(15000*0.35*1.1629),status:"Submitted"}]},
    {id:3,  category:"Event Space + DDR",                              type:"Invoice",       allocated:150000, committed:85822,  owner:"Mia",          notes:"Plenary + breakouts. €73,800 planned. DDR, meeting rooms, breakout rooms, additional plenary hire only.", invoices:[{id:1,ref:"C-P123-CL-260223-3177",date:"2026-02-23",amount:15768,status:"Submitted"},{id:2,ref:"C-P123-CL-2105-455939",date:"2026-05-21",amount:Math.round(116825*0.35*1.1629),status:"Submitted"}]},
    {id:4,  category:"Welcome Dinner – Night 0 (Jad Mahal)",           type:"Invoice",       allocated:45000,  committed:63168,  owner:"Becka Nordstrom", notes:"Jad Mahal. €54,320 planned. Over budget.", invoices:[{id:1,ref:"C-P123-CL-260223-3177",date:"2026-02-23",amount:9485,status:"Submitted"},{id:2,ref:"C-P123-CL-2105-455939",date:"2026-05-21",amount:Math.round(54320*0.35*1.1629),status:"Submitted"}]},
    {id:5,  category:"Closing Dinner – Night 2 (Desert Party)",        type:"Invoice",       allocated:75000,  committed:78472,  owner:"Becka Nordstrom", notes:"Desert Party. €67,480 planned. Over budget.", invoices:[{id:1,ref:"C-P123-CL-260223-3177",date:"2026-02-23",amount:11783,status:"Submitted"},{id:2,ref:"C-P123-CL-2105-455939",date:"2026-05-21",amount:Math.round(65760*0.35*1.1629),status:"Submitted"}]},
    {id:6,  category:"Dinner Reimbursement – Night 1",                 type:"Reimbursement", allocated:30000,  committed:19187,  owner:"Becka Nordstrom", notes:"Colleague self-select restaurant. €16,500 planned.", invoices:[{id:1,ref:"C-P123-CL-260223-3177",date:"2026-02-23",amount:4627,status:"Submitted"},{id:2,ref:"C-P123-CL-2105-455939",date:"2026-05-21",amount:Math.round(26500*0.35*1.1629),status:"Submitted"}]},
    {id:7,  category:"Flights – economy (Naboo)",                      type:"Invoice",       allocated:350000, committed:396139, owner:"Sophie",       notes:"Managed via Naboo. ~300 pax. €340,648 planned. Over budget.", invoices:[]},
    {id:8,  category:"Ground Transport (to and from hotel)",            type:"Invoice",       allocated:10000,  committed:9186,   owner:"Sophie",       notes:"Shuttles. €7,900 planned. Incl. 50-seat coaches (€5,400) + arrivals operation (€1,600).", invoices:[{id:1,ref:"C-P123-CL-260223-3177",date:"2026-02-23",amount:943,status:"Submitted"},{id:2,ref:"C-P123-CL-2105-455939",date:"2026-05-21",amount:Math.round(7000*0.35*1.1629),status:"Submitted"}]},
    {id:9,  category:"Audio Visual",                                    type:"Invoice",       allocated:35000,  committed:29653,  owner:"Mia",          notes:"3 days. €25,500 planned. AV Basic Set-up Day 1 Plenary (€5,000).", invoices:[{id:1,ref:"C-P123-CL-260223-3177",date:"2026-02-23",amount:7159,status:"Submitted"},{id:2,ref:"C-P123-CL-2105-455939",date:"2026-05-21",amount:Math.round(5000*0.35*1.1629),status:"Submitted"}]},
    {id:10, category:"Wifi",                                            type:"Invoice",       allocated:0,      committed:0,      owner:"Mia",          notes:"Triple checking. €0 planned.", invoices:[]},
    {id:11, category:"Essential Guest Per Diem (28)",                   type:"Reimbursement", allocated:122556, committed:0,      owner:"Becka Nordstrom", notes:"Included in headcount. €0 planned.", invoices:[]},
    {id:12, category:"Partner / AC Invite Costs (20)",                  type:"Reimbursement", allocated:87540,  committed:0,      owner:"Becka Nordstrom", notes:"Included in headcount. €0 planned.", invoices:[]},
    {id:13, category:"Visas",                                           type:"Invoice",       allocated:15500,  committed:11047,  owner:"Sophie",       notes:"19 visas at ~$500 each. €9,500 planned.", invoices:[]},
    {id:14, category:"Carbon Offsets",                                  type:"Other",         allocated:30000,  committed:30000,  owner:"Becka Nordstrom", notes:"Estimate. €25,431 planned.", invoices:[]},
    {id:15, category:"Keynote Speaker",                                 type:"Other",         allocated:0,      committed:0,      owner:"Becka Nordstrom", notes:"€0 planned.", invoices:[]},
    {id:16, category:"Photo / Video",                                   type:"Invoice",       allocated:0,      committed:0,      owner:"Becka Nordstrom", notes:"€0 planned. Abigail budget.", invoices:[]},
    {id:17, category:"Estimated Activity Fee",                          type:"Invoice",       allocated:45000,  committed:13954,  owner:"Becka Nordstrom", notes:"40 camel/ATV, 10 city tour. €12,000 planned via Naboo.", invoices:[]},
    {id:18, category:"Travel Expense Reimbursement",                    type:"Reimbursement", allocated:18000,  committed:17443,  owner:"Sophie",       notes:"€15,000 planned.", invoices:[]},
    {id:19, category:"Facilitator",                                     type:"Other",         allocated:0,      committed:0,      owner:"Becka Nordstrom", notes:"€0 planned.", invoices:[]},
    {id:20, category:"Event Manager Fee",                               type:"Invoice",       allocated:0,      committed:8721,   owner:"Mia",          notes:"€7,500 planned. Deposit portion: €1,125 (15% of €7,500). Service fees €35,903 non-refundable.", invoices:[{id:1,ref:"C-P123-CL-260223-3177",date:"2026-02-23",amount:1310,status:"Submitted"},{id:2,ref:"C-P123-CL-260223-3177-SVC",date:"2026-02-23",amount:41752,status:"Submitted"},{id:3,ref:"C-P123-CL-2105-455939",date:"2026-05-21",amount:Math.round(7500*0.35*1.1629),status:"Submitted"}]},
    {id:21, category:"Airport to Home Reimbursement",                   type:"Reimbursement", allocated:15000,  committed:17000,  owner:"Sophie",       notes:"€7,500 planned. Over budget.", invoices:[]},
    {id:22, category:"DA Gear / Swag",                                  type:"Invoice",       allocated:6000,   committed:0,      owner:"Sophie",       notes:"Comped with Naboo. €0 planned.", invoices:[]},
    {id:23, category:"Event Insurance",                                 type:"Invoice",       allocated:2500,   committed:7619,   owner:"Sophie",       notes:"€6,552 planned. Over budget. Checking with Shiv.", invoices:[]},
    {id:24, category:"Gift Exchange",                                   type:"Reimbursement", allocated:0,      committed:0,      owner:"Becka Nordstrom", notes:"€0 planned.", invoices:[]},
    {id:25, category:"Misc. (awards, gifts, printing, on-site)",        type:"Other",         allocated:20000,  committed:20000,  owner:"Becka Nordstrom", notes:"€16,954 planned. Incl. Single Hospitality Desk (€900) from deposit invoice C-P123-CL-2105-455939.", invoices:[{id:1,ref:"C-P123-CL-2105-455939",date:"2026-05-21",amount:Math.round(900*0.35*1.1629),status:"Submitted"}]},
    {id:26, category:"Event Platform",                                  type:"Invoice",       allocated:3000,   committed:0,      owner:"Mia",          notes:"Included in Naboo fees. €0 planned.", invoices:[]},
    {id:27, category:"Event Management Fee (Naboo 7%)",                 type:"Invoice",       allocated:0,      committed:23,     owner:"Mia",          notes:"7% agency fee on reduced scope. €20 planned.", invoices:[]},
    {id:28, category:"After Party / Club",                              type:"Invoice",       allocated:0,      committed:11629,  owner:"Becka Nordstrom", notes:"Not in original budget. €10,000 planned. Walking from Kenzi.", invoices:[]},
  ],
  milestones:[
    // ── PHASE 1: Contracting (Feb–Mar 2026) ─────────────────────────────────
    {id:1,  milestone:"Hotel confirmed & Naboo contract signed",                    owner:"Becka Nordstrom", deadline:"2026-02-23", status:"Complete"},
    {id:2,  milestone:"Deposit invoice paid – €112,950 (Naboo C-P123-CL-260223-3177)", owner:"Finance",     deadline:"2026-04-02", status:"In progress"},
    {id:3,  milestone:"Event insurance purchased",                                  owner:"Sophie",          deadline:"2026-04-30", status:"Not started"},
    {id:4,  milestone:"Visa requirements confirmed for all nationalities",           owner:"Sophie",          deadline:"2026-04-30", status:"Not started"},
    {id:5,  milestone:"Save the date sent to all attendees",                        owner:"Becka Nordstrom", deadline:"2026-04-15", status:"Not started"},

    // ── PHASE 2: Planning & Comms (May–Jul 2026) ────────────────────────────
    {id:6,  milestone:"⚠ QUERY Naboo – confirm contractual basis for May invoice C-P123-CL-2105-455939 (€102,730 due)",owner:"Finance",         deadline:"2026-05-28", status:"Not started"},
    {id:7,  milestone:"Flight bookings open (Naboo) – all attendees invited",       owner:"Sophie",          deadline:"2026-05-01", status:"Not started"},
    {id:8,  milestone:"Registration opens – dietary, visa, rooming preferences",    owner:"Becka Nordstrom", deadline:"2026-05-15", status:"Not started"},
    {id:9,  milestone:"High-level agenda framework approved by leadership",          owner:"Becka Nordstrom", deadline:"2026-06-01", status:"Not started"},
    {id:10, milestone:"All flights booked – 100% of confirmed attendees",           owner:"Sophie",          deadline:"2026-07-01", status:"Not started"},
    {id:11, milestone:"Session owners confirmed for all plenary and breakout slots", owner:"Becka Nordstrom", deadline:"2026-07-01", status:"Not started"},
    {id:12, milestone:"Carbon offset provider contracted",                           owner:"Becka Nordstrom", deadline:"2026-07-01", status:"Not started"},

    // ── PHASE 3: Content & Logistics (Aug–Oct 2026) ─────────────────────────
    {id:13, milestone:"Confirm Naboo balance payment amount and issue pre-stay invoice (due ~30 days before event)",  owner:"Finance",         deadline:"2026-08-01", status:"Not started"},
    {id:14, milestone:"Rooming list v1 submitted to Kenzi / Naboo",                 owner:"Sophie",          deadline:"2026-08-15", status:"Not started"},
    {id:15, milestone:"Session briefs issued to all session owners",                 owner:"Becka Nordstrom", deadline:"2026-08-15", status:"Not started"},
    {id:16, milestone:"AV specs confirmed with Kenzi AV team",                      owner:"Mia",             deadline:"2026-09-01", status:"Not started"},
    {id:17, milestone:"Desert Party (Agafay) logistics confirmed with Naboo",        owner:"Mia",             deadline:"2026-09-01", status:"Not started"},
    {id:18, milestone:"Jad Mahal menu finalised and approved",                       owner:"Mia",             deadline:"2026-09-15", status:"Not started"},
    {id:19, milestone:"Agenda published – session titles and owners visible",        owner:"Becka Nordstrom", deadline:"2026-10-01", status:"Not started"},
    {id:20, milestone:"Photo / video brief confirmed with Abigail",                  owner:"Becka Nordstrom", deadline:"2026-10-01", status:"Not started"},

    // ── PHASE 4: Finalisation (Nov–Dec 2026) ────────────────────────────────
    {id:21, milestone:"Naboo pre-stay invoice received and approved for payment (balance ~€333,873–€436,603)",  owner:"Finance",         deadline:"2026-11-01", status:"Not started"},
    {id:22, milestone:"All catering BEOs signed by Kenzi",                          owner:"Mia",             deadline:"2026-11-15", status:"Not started"},
    {id:23, milestone:"All session slides and materials submitted",                  owner:"Becka Nordstrom", deadline:"2026-11-15", status:"Not started"},
    {id:24, milestone:"Awards programme finalised",                                  owner:"Becka Nordstrom", deadline:"2026-11-30", status:"Not started"},
    {id:25, milestone:"Run of show v1 distributed to all leads",                     owner:"Becka Nordstrom", deadline:"2026-12-01", status:"Not started"},
    {id:26, milestone:"Newland Chase – all visas applied for",                       owner:"Sophie",          deadline:"2026-12-01", status:"Not started"},

    // ── PHASE 5: Final Prep (Jan 2027) ──────────────────────────────────────
    {id:27, milestone:"Naboo balance payment made in full – no later than 30 days before event (by 2 Jan 2027)",    owner:"Finance",         deadline:"2027-01-02", status:"Not started"},
    {id:28, milestone:"Final rooming list & dietary list sent to Kenzi",             owner:"Sophie",          deadline:"2027-01-07", status:"Not started"},
    {id:29, milestone:"Final attendee count confirmed to Naboo",                     owner:"Becka Nordstrom", deadline:"2027-01-07", status:"Not started"},
    {id:30, milestone:"Run of show final version signed off",                        owner:"Becka Nordstrom", deadline:"2027-01-15", status:"Not started"},
    {id:31, milestone:"Welcome packs, name tags and printed materials ready",        owner:"Mia",             deadline:"2027-01-20", status:"Not started"},
    {id:32, milestone:"On-site team briefed – roles, contacts, contingencies",       owner:"Becka Nordstrom", deadline:"2027-01-25", status:"Not started"},
    {id:33, milestone:"Pre-event comms sent – final logistics, dress code, schedule",owner:"Becka Nordstrom", deadline:"2027-01-25", status:"Not started"},

    // ── PHASE 6: Delivery & Close (Feb–Mar 2027) ────────────────────────────
    {id:34, milestone:"Event delivery – Global Retreat 2027 · Feb 1–5",             owner:"Becka Nordstrom", deadline:"2027-02-01", status:"Not started"},
    {id:35, milestone:"Post-event survey sent within 48 hours",                      owner:"Becka Nordstrom", deadline:"2027-02-07", status:"Not started"},
    {id:36, milestone:"All colleague reimbursements processed",                      owner:"Finance",         deadline:"2027-03-01", status:"Not started"},
    {id:37, milestone:"Final vendor invoices reconciled and closed",                 owner:"Finance",         deadline:"2027-03-15", status:"Not started"},
    {id:38, milestone:"Post-event report and lessons learned shared with leadership",owner:"Becka Nordstrom", deadline:"2027-03-15", status:"Not started"},
  ],
  tasks:[
    // ── Contracting & Compliance (Apr 2026) ──────────────────────────────────
    {id:1,  task:"Pay Naboo deposit invoice C-P123-CL-260223-3177 (€112,950)",    owner:"Finance",         deadline:"2026-04-02", priority:"Critical", status:"In progress"},
    {id:2,  task:"Confirm PO-2026100 raised and sent to Naboo",                    owner:"Finance",         deadline:"2026-04-02", priority:"Critical", status:"In progress"},
    {id:3,  task:"Get certificate of insurance — event & cancellation coverage",   owner:"Sophie",          deadline:"2026-04-30", priority:"High",     status:"Not started"},
    {id:4,  task:"Check Newland Chase visa requirements for all attendee nationalities", owner:"Sophie",    deadline:"2026-04-30", priority:"High",     status:"Not started"},
    {id:5,  task:"Confirm carbon offset provider and methodology",                  owner:"Becka Nordstrom", deadline:"2026-04-30", priority:"Medium",   status:"Not started"},

    // ── Registration & Flights (May–Jun 2026) ────────────────────────────────
    {id:6,  task:"Launch registration form — dietary, rooming, visa passport data", owner:"Becka Nordstrom", deadline:"2026-05-15", priority:"High",     status:"Not started"},
    {id:7,  task:"Open flight booking with Naboo — issue instructions to all staff",owner:"Sophie",          deadline:"2026-05-01", priority:"High",     status:"Not started"},
    {id:8,  task:"Set flight budget maximum per region and share with Naboo",       owner:"Sophie",          deadline:"2026-05-01", priority:"High",     status:"Not started"},
    {id:9,  task:"Confirm shoulder event attendee list and notify Kenzi of numbers",owner:"Becka Nordstrom", deadline:"2026-05-15", priority:"Medium",   status:"Not started"},
    {id:10, task:"Identify essential guests (non-DA) and issue invitations",        owner:"Becka Nordstrom", deadline:"2026-06-01", priority:"Medium",   status:"Not started"},

    // ── Agenda & Content (Jun–Aug 2026) ──────────────────────────────────────
    {id:11, task:"Get leadership sign-off on high-level agenda structure",          owner:"Becka Nordstrom", deadline:"2026-06-01", priority:"High",     status:"Not started"},
    {id:12, task:"Assign session owners and issue session brief template",           owner:"Becka Nordstrom", deadline:"2026-06-15", priority:"High",     status:"Not started"},
    {id:13, task:"Confirm keynote speaker (if applicable) and brief",               owner:"Becka Nordstrom", deadline:"2026-07-01", priority:"Medium",   status:"Not started"},
    {id:14, task:"Book facilitator if required and confirm brief",                   owner:"Becka Nordstrom", deadline:"2026-07-01", priority:"Medium",   status:"Not started"},
    {id:15, task:"Confirm all flights booked — chase outstanding bookings",         owner:"Sophie",          deadline:"2026-07-01", priority:"High",     status:"Not started"},
    {id:16, task:"Submit visa applications via Newland Chase for all who need one", owner:"Sophie",          deadline:"2026-07-15", priority:"Critical", status:"Not started"},

    // ── Logistics & Venue (Aug–Sep 2026) ─────────────────────────────────────
    {id:17, task:"Submit rooming list v1 to Kenzi / Naboo with check-in dates",    owner:"Sophie",          deadline:"2026-08-15", priority:"High",     status:"Not started"},
    {id:18, task:"Confirm AV spec for all Atlas rooms with Kenzi AV team",          owner:"Mia",             deadline:"2026-09-01", priority:"High",     status:"Not started"},
    {id:19, task:"Confirm Agafay Desert Party logistics with Naboo — transfers, setup, entertainment", owner:"Mia", deadline:"2026-09-01", priority:"High", status:"Not started"},
    {id:20, task:"Confirm Jad Mahal menu, privatisation time and wine package",     owner:"Mia",             deadline:"2026-09-15", priority:"High",     status:"Not started"},
    {id:21, task:"Arrange photographer and videographer brief",                     owner:"Becka Nordstrom", deadline:"2026-09-15", priority:"Medium",   status:"Not started"},
    {id:22, task:"Purchase DA gear / swag (if not comped by Naboo)",                owner:"Sophie",          deadline:"2026-09-30", priority:"Medium",   status:"Not started"},

    // ── Content Finalisation (Oct–Nov 2026) ──────────────────────────────────
    {id:23, task:"Publish agenda to event platform with session descriptions",      owner:"Becka Nordstrom", deadline:"2026-10-01", priority:"High",     status:"Not started"},
    {id:24, task:"Collect and review all session slides — first drafts",            owner:"Becka Nordstrom", deadline:"2026-11-01", priority:"High",     status:"Not started"},
    {id:25, task:"Sign off all catering BEOs with Kenzi F&B team",                  owner:"Mia",             deadline:"2026-11-15", priority:"Critical", status:"Not started"},
    {id:26, task:"Confirm hybrid / Zoom setup for plenary sessions",                owner:"Mia",             deadline:"2026-11-15", priority:"High",     status:"Not started"},
    {id:27, task:"Confirm awards categories, nominees and format with leadership",  owner:"Becka Nordstrom", deadline:"2026-11-30", priority:"High",     status:"Not started"},
    {id:28, task:"Draft run of show v1 and circulate to all leads",                 owner:"Becka Nordstrom", deadline:"2026-12-01", priority:"High",     status:"Not started"},
    {id:29, task:"Check visa status for all applicants — chase any outstanding",    owner:"Sophie",          deadline:"2026-12-01", priority:"Critical", status:"Not started"},

    // ── Final Prep (Jan 2027) ─────────────────────────────────────────────────
    {id:30, task:"Submit final rooming list and dietary requirements to Kenzi",     owner:"Sophie",          deadline:"2027-01-07", priority:"Critical", status:"Not started"},
    {id:31, task:"Confirm final attendee headcount with Naboo — attrition check",  owner:"Becka Nordstrom", deadline:"2027-01-07", priority:"Critical", status:"Not started"},
    {id:32, task:"Final slides and materials signed off by session owners",         owner:"Becka Nordstrom", deadline:"2027-01-15", priority:"High",     status:"Not started"},
    {id:33, task:"Sign off run of show final version",                              owner:"Becka Nordstrom", deadline:"2027-01-15", priority:"Critical", status:"Not started"},
    {id:34, task:"Send pre-event comms — logistics pack, schedule, dress code",     owner:"Becka Nordstrom", deadline:"2027-01-25", status:"Not started", priority:"High"},
    {id:35, task:"Brief all on-site team — roles, contacts, emergency protocols",   owner:"Becka Nordstrom", deadline:"2027-01-25", priority:"High",     status:"Not started"},
    {id:36, task:"Print welcome packs, name tags, signage",                         owner:"Mia",             deadline:"2027-01-25", priority:"Medium",   status:"Not started"},
    {id:37, task:"Confirm transport schedule — all airport transfers with Naboo",   owner:"Sophie",          deadline:"2027-01-25", priority:"High",     status:"Not started"},
    {id:38, task:"Walk venue with Kenzi team — check BEO setups, AV, signage",     owner:"Mia",             deadline:"2027-02-01", priority:"High",     status:"Not started"},

    // ── Post-Event (Feb–Mar 2027) ─────────────────────────────────────────────
    {id:39, task:"Send post-event survey within 48 hours of close",                 owner:"Becka Nordstrom", deadline:"2027-02-07", priority:"High",     status:"Not started"},
    {id:40, task:"Collect and reconcile all final invoices from Kenzi and Naboo",   owner:"Finance",         deadline:"2027-03-01", priority:"High",     status:"Not started"},
    {id:41, task:"Process all colleague reimbursements — flights, travel, per diem",owner:"Finance",         deadline:"2027-03-01", priority:"High",     status:"Not started"},
    {id:42, task:"Close carbon offset purchase based on final flight data",         owner:"Becka Nordstrom", deadline:"2027-03-01", priority:"Medium",   status:"Not started"},
    {id:43, task:"Compile post-event report — NPS, attendance, budget actuals",     owner:"Becka Nordstrom", deadline:"2027-03-15", priority:"High",     status:"Not started"},
    {id:44, task:"Share lessons learned with leadership — brief and recommendations",owner:"Becka Nordstrom", deadline:"2027-03-15", priority:"Medium",   status:"Not started"},
  ],
  comms:[
    {id:1, item:"Save the Date",         channel:"Email – all staff", audience:"All colleagues",  sendDate:"2026-04-15", owner:"Becka Nordstrom", status:"Not started", notes:"First announcement of Marrakesh 2027.", linkedMilestoneId:5},
    {id:2, item:"Registration opens",    channel:"Email + Slack",     audience:"All colleagues",  sendDate:"2026-05-15", owner:"Becka Nordstrom", status:"Not started", notes:"", linkedMilestoneId:8},
    {id:3, item:"Logistics guide",       channel:"Email",             audience:"All registered",  sendDate:"2026-12-01", owner:"Becka Nordstrom", status:"Not started", notes:"Hotel, flights, visa, agenda overview.", linkedMilestoneId:null},
    {id:4, item:"GL & New Joiner welcome",channel:"Email",            audience:"GLs + New Joiners",sendDate:"2027-01-25",owner:"Becka Nordstrom", status:"Not started", notes:"", linkedMilestoneId:null},
    {id:5, item:"Day 0 welcome push",    channel:"Platform push",     audience:"All attendees",   sendDate:"2027-02-01", owner:"Becka Nordstrom", status:"Not started", notes:"", linkedMilestoneId:34},
    {id:6, item:"Post-event all-staff",  channel:"Email + Slack",     audience:"All DA",          sendDate:"2027-02-10", owner:"Becka Nordstrom", status:"Not started", notes:"Wins, highlights, thank you.", linkedMilestoneId:35},
  ],
  attendees:[
    {id:1, name:"Becka Nordstrom",       region:"Central Finance Ops", team:"Comms & Change",  guestType:"DA Colleague", passportCountry:"USA", visaStatus:"Not required", registered:false, travelConfirmed:false, dietaryReqs:"", notes:"PM"},
    {id:2, name:"Fiorella Ormeno Incio", region:"LAC",                 team:"Consulting",       guestType:"DA Colleague", passportCountry:"Peru",visaStatus:"Not required", registered:false, travelConfirmed:false, dietaryReqs:"", notes:"AD – Marrakesh lead"},
  ],
};

const AHT_SESSIONS = [
  {id:1, day:"Day 0 (Mon 1)",time:"14:00",session:"GL & New Joiners Welcome",      room:"Atlas 1",     owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"N/A",      roomAV:"Not started",lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:"Pre-event welcome session for new joiners and GLs."},
  {id:2, day:"Day 0 (Mon 1)",time:"17:00",session:"Tech test – Plenary",           room:"Atlas 1/2/3/4",owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"N/A",       slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"Not started",  qualityCheck:"Not started",notes:"Full AV test. Hybrid, slides, mics."},
  {id:3, day:"Day 0 (Mon 1)",time:"19:00",session:"Welcome Dinner",                room:"Jad Mahal",   owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"N/A",      roomAV:"Not started",lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:"Opening remarks. 3-course dinner + wine."},
  {id:4, day:"Day 1 (Tue 2)",time:"07:00",session:"Breakfast",                     room:"TBC",         owner:"Becka Nordstrom",presenterConfirmed:"N/A",          activityPlan:"N/A",       slides:"N/A",      roomAV:"N/A",         lengthCheck:"N/A",          hybrid:"N/A",        qualityCheck:"N/A",          notes:"Hotel breakfast service."},
  {id:5, day:"Day 1 (Tue 2)",time:"09:00",session:"Opening Plenary",               room:"Atlas 1/2/3/4",owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"Not started",  qualityCheck:"Not started",notes:"Main keynote. Hybrid enabled."},
  {id:6, day:"Day 1 (Tue 2)",time:"10:30",session:"Live Training – Project Leaders",room:"Atlas 1",    owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:""},
  {id:7, day:"Day 1 (Tue 2)",time:"10:30",session:"Live Training – Central Teams", room:"Atlas 2",     owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:""},
  {id:8, day:"Day 1 (Tue 2)",time:"10:30",session:"Live Training – Associates",    room:"Atlas 4",     owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:""},
  {id:9, day:"Day 1 (Tue 2)",time:"10:30",session:"Live Training – Delivery Leaders",room:"Atlas 3",  owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:""},
  {id:10,day:"Day 1 (Tue 2)",time:"12:00",session:"Lunch",                         room:"TBC",         owner:"Becka Nordstrom",presenterConfirmed:"N/A",          activityPlan:"N/A",       slides:"N/A",      roomAV:"N/A",         lengthCheck:"N/A",          hybrid:"N/A",        qualityCheck:"N/A",          notes:""},
  {id:11,day:"Day 1 (Tue 2)",time:"14:00",session:"Afternoon Sessions",            room:"Atlas 1/2/3/4",owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:"Sessions TBC."},
  {id:12,day:"Day 1 (Tue 2)",time:"19:00",session:"Self-organised dinners",        room:"Outdoor",     owner:"Becka Nordstrom",presenterConfirmed:"N/A",          activityPlan:"N/A",       slides:"N/A",      roomAV:"N/A",         lengthCheck:"N/A",          hybrid:"N/A",        qualityCheck:"N/A",          notes:"Reimbursement per person."},
  {id:13,day:"Day 2 (Wed 3)",time:"07:00",session:"Breakfast",                     room:"TBC",         owner:"Becka Nordstrom",presenterConfirmed:"N/A",          activityPlan:"N/A",       slides:"N/A",      roomAV:"N/A",         lengthCheck:"N/A",          hybrid:"N/A",        qualityCheck:"N/A",          notes:""},
  {id:14,day:"Day 2 (Wed 3)",time:"09:00",session:"Plenary 2 – Driving Impact",    room:"Atlas 1/2/3/4",owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"Not started",  qualityCheck:"Not started",notes:"Confirm hybrid setup."},
  {id:15,day:"Day 2 (Wed 3)",time:"10:30",session:"Breakout Sessions",             room:"Atlas 1/2/3/4",owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:"Multiple rooms."},
  {id:16,day:"Day 2 (Wed 3)",time:"12:00",session:"Lunch",                         room:"TBC",         owner:"Becka Nordstrom",presenterConfirmed:"N/A",          activityPlan:"N/A",       slides:"N/A",      roomAV:"N/A",         lengthCheck:"N/A",          hybrid:"N/A",        qualityCheck:"N/A",          notes:""},
  {id:17,day:"Day 2 (Wed 3)",time:"14:30",session:"Team Building & Social Activities",room:"TBC",     owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"N/A",      roomAV:"N/A",         lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:"Activities TBC."},
  {id:18,day:"Day 2 (Wed 3)",time:"19:00",session:"Awards Dinner & Entertainment", room:"Agafay Desert",owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:"Desert Party. DJ, entertainment, fire-breather."},
  {id:19,day:"Day 3 (Thu 4)",time:"07:00",session:"Breakfast",                     room:"TBC",         owner:"Becka Nordstrom",presenterConfirmed:"N/A",          activityPlan:"N/A",       slides:"N/A",      roomAV:"N/A",         lengthCheck:"N/A",          hybrid:"N/A",        qualityCheck:"N/A",          notes:"Most colleagues depart today."},
  {id:20,day:"Day 3 (Thu 4)",time:"08:00",session:"Practice Breakfasts",           room:"Atlas 1",     owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"N/A",      roomAV:"N/A",         lengthCheck:"Not started",hybrid:"N/A",        qualityCheck:"Not started",notes:"Practice-led breakfasts."},
  {id:21,day:"Day 3 (Thu 4)",time:"09:00",session:"Closing Session",               room:"Atlas 1/2/3/4",owner:"Becka Nordstrom",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"Not started",  qualityCheck:"Not started",notes:"Agenda TBC."},
];

// ─── Agenda Tracker view
// ─── Agenda Tracker view ───────────────────────────────────────────────

function AHTGroupView({ sessions, setSessions, group, filterDay, setFilterDay, search, setSearch, health }) {
  const cols = AHT_COLS.filter(c => c.group === group.label);
  const upd = (id,f,v) => setSessions(prev => (prev||[]).map(s => s.id===id?{...s,[f]:v}:s));

  const filtered = sessions.filter(s =>
    (filterDay==="All" || s.day===filterDay) &&
    (!search || s.session.toLowerCase().includes(search.toLowerCase()) || s.owner.toLowerCase().includes(search.toLowerCase()))
  );

  // Group-level stats (for this group's cols only)
  const groupHealth = (row) => {
    const rel = cols.filter(c => row[c.key] !== "N/A");
    if (!rel.length) return "N/A";
    if (rel.some(c => row[c.key]==="At risk")) return "At risk";
    const done = rel.filter(c => row[c.key]==="Complete").length;
    if (done===rel.length) return "Complete";
    if (done/rel.length >= 0.5) return "In progress";
    return "Not started";
  };
  const complete = filtered.filter(r=>groupHealth(r)==="Complete").length;
  const atRisk   = filtered.filter(r=>groupHealth(r)==="At risk").length;
  const inProg   = filtered.filter(r=>groupHealth(r)==="In progress").length;

  return (
    <div>
      {/* Group badge + stats */}
      <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:16, flexWrap:"wrap" }}>
        <span style={{ background:group.bg, color:group.text, border:`1px solid ${group.text}33`, borderRadius:6, padding:"4px 14px", fontSize:12, fontWeight:700 }}>{group.display || group.label}</span>
        {[[`${complete}/${filtered.length}`,"Complete","#22c55e"],[`${inProg}`,"In progress","#f59e0b"],[`${atRisk}`,"At risk","#ef4444"]].map(([v,l,c])=>(
          <div key={l} style={{ display:"flex", alignItems:"center", gap:4 }}>
            <span style={{ fontSize:14, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</span>
            <span style={{ fontSize:11, color:"#64748b" }}>{l}</span>
          </div>
        ))}
        <ProgressBar done={complete} total={filtered.length} />
      </div>

      {/* Filters */}
      <div style={{ display:"flex", gap:8, marginBottom:14, flexWrap:"wrap", alignItems:"center" }}>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search sessions or owners…"
          style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"5px 10px", fontSize:12, color:"#1e293b", background:"#fff", outline:"none", width:200 }} />
        {DAYS_AHT.map(d=>(
          <button key={d} onClick={()=>setFilterDay(d)}
            style={{ background:filterDay===d?"#3b82f6":"#fff", color:filterDay===d?"#fff":"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer", fontWeight:filterDay===d?600:400 }}>
            {d}
          </button>
        ))}
      </div>

      {/* Table */}
      <div style={{ overflowX:"auto" }}>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:11, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
          <thead><tr style={{ background:"#f8fafc" }}>
            {["Health","Day","Time","Session","Room","Owner"].map(h=>(
              <th key={h} style={{ textAlign:"left", padding:"7px 8px", color:"#64748b", fontSize:9, letterSpacing:"0.08em", textTransform:"uppercase", borderBottom:"1px solid #e2e8f0", whiteSpace:"nowrap" }}>{h}</th>
            ))}
            {cols.map(c=>(
              <th key={c.key} style={{ textAlign:"center", padding:"7px 8px", background:group.bg, color:group.text, fontSize:9, letterSpacing:"0.08em", textTransform:"uppercase", borderBottom:`1px solid ${group.text}33`, whiteSpace:"nowrap" }}>{c.label}</th>
            ))}
            <th style={{ textAlign:"left", padding:"7px 8px", color:"#64748b", fontSize:9, letterSpacing:"0.08em", textTransform:"uppercase", borderBottom:"1px solid #e2e8f0" }}>Notes</th>
            <th style={{ borderBottom:"1px solid #e2e8f0" }}></th>
          </tr></thead>
          <tbody>{filtered.map((row,i)=>{
            const h = health(row);
            const hc = SC[h]||SC["Not started"];
            return (
              <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background:i%2===0?"#fff":"#fafafa" }}>
                <td style={{ padding:"6px 8px" }}>
                  <span style={{ display:"inline-flex", alignItems:"center", background:hc.bg, color:hc.text, border:`1px solid ${hc.dot}55`, borderRadius:4, padding:"2px 6px", fontSize:10, fontWeight:600, whiteSpace:"nowrap" }}>
                    <span style={{ width:7, height:7, borderRadius:"50%", background:hc.dot, display:"inline-block", marginRight:4 }} />{h}
                  </span>
                </td>
                <td style={{ padding:"6px 8px", color:"#64748b", fontSize:11, whiteSpace:"nowrap" }}>{row.day}</td>
                <td style={{ padding:"6px 8px", color:"#3b82f6", fontFamily:"monospace", fontSize:11 }}>{row.time}</td>
                <td style={{ padding:"6px 8px", fontWeight:600, fontSize:12 }}><EC value={row.session} onChange={v=>upd(row.id,"session",v)} /></td>
                <td style={{ padding:"6px 8px", color:"#64748b" }}><EC value={row.room} onChange={v=>upd(row.id,"room",v)} /></td>
                <td style={{ padding:"6px 8px" }}><OwnerSelect value={row.owner} onChange={v=>upd(row.id,"owner",v)} /></td>
                {cols.map(c=>(
                  <td key={c.key} style={{ padding:"6px 6px", textAlign:"center", background:i%2===0?group.bg+"44":group.bg+"66" }}>
                    <StatusPill value={row[c.key]} onChange={v=>upd(row.id,c.key,v)} includeNA />
                  </td>
                ))}
                <td style={{ padding:"6px 8px" }}><EC value={row.notes} onChange={v=>upd(row.id,"notes",v)} /></td>
                <td style={{ padding:"6px 8px" }}><button onClick={()=>setSessions(prev=>(prev||[]).filter(s=>s.id!==row.id))} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <AddBtn label="+ Add session" onClick={()=>setSessions([...sessions,{id:Date.now(),day:"Day 1 (Tue 2)",time:"",session:"",room:"",owner:"",presenterConfirmed:"Not started",activityPlan:"Not started",slides:"Not started",roomAV:"Not started",lengthCheck:"Not started",hybrid:"Not started",qualityCheck:"Not started",notes:""}])} />
    </div>
  );
}

const AHT_SIDEBAR = [
  {k:"agenda",   l:"Agenda Overview",   i:"📝", color:"#7c3aed"},
  {k:"owners",   l:"Owners & Content",  i:"✦",  color:"#1e40af"},
  {k:"logistics",l:"Logistics",         i:"◎",  color:"#854d0e"},
  {k:"approval", l:"Approval",          i:"✓",  color:"#166534"},
  {k:"supplies", l:"Supplies",          i:"📦", color:"#0f766e"},
  {k:"comms",    l:"Comms Tracker",     i:"⌂",  color:"#0369a1"},
  {k:"rooms",    l:"Room Planner",      i:"🏛",  color:"#0f766e"},
];


// ─── AHT Comms Tracker ────────────────────────────────────────────────────────

const AHT_COMMS_INITIAL = [
  // Pre-event
  {id:1,  phase:"Pre-event", item:"Save the Date",              channel:"Email – all staff",  audience:"All DA colleagues",       sendDate:"2026-04-01", owner:"Becka Nordstrom", status:"Not started", notes:"First comms about Marrakesh 2027."},
  {id:2,  phase:"Pre-event", item:"Registration opens",         channel:"Email + Slack",       audience:"All DA colleagues",       sendDate:"2026-06-01", owner:"Becka Nordstrom", status:"Not started", notes:"Link to registration platform."},
  {id:3,  phase:"Pre-event", item:"Visa guidance",              channel:"Email",               audience:"Colleagues needing visas",sendDate:"2026-06-01", owner:"Becka Nordstrom", status:"Not started", notes:"Visa requirements for Morocco."},
  {id:4,  phase:"Pre-event", item:"Logistics guide",            channel:"Email",               audience:"All registered",          sendDate:"2026-12-01", owner:"Becka Nordstrom", status:"Not started", notes:"Hotel, flights, airport info, agenda overview."},
  {id:5,  phase:"Pre-event", item:"Agenda published",           channel:"Email + platform",    audience:"All registered",          sendDate:"2027-01-01", owner:"Becka Nordstrom", status:"Not started", notes:"Full session schedule live."},
  {id:6,  phase:"Pre-event", item:"Final travel reminders",     channel:"Email",               audience:"All registered",          sendDate:"2027-01-20", owner:"Becka Nordstrom", status:"Not started", notes:"What to pack, Marrakesh tips, emergency contacts."},
  {id:7,  phase:"Pre-event", item:"GL & New Joiner welcome",    channel:"Email",               audience:"GLs + New Joiners",       sendDate:"2027-01-25", owner:"Becka Nordstrom", status:"Not started", notes:"Pre-event welcome and orientation info."},
  // On-site
  {id:8,  phase:"On-site",   item:"Day 0 welcome push",         channel:"Platform push",       audience:"All attendees",           sendDate:"2027-02-01", owner:"Becka Nordstrom", status:"Not started", notes:"Welcome to Marrakesh. Dinner details."},
  {id:9,  phase:"On-site",   item:"Day 1 morning reminder",     channel:"Platform push",       audience:"All attendees",           sendDate:"2027-02-02", owner:"Becka Nordstrom", status:"Not started", notes:"Breakfast, name tags, plenary start time."},
  {id:10, phase:"On-site",   item:"Day 2 morning reminder",     channel:"Platform push",       audience:"All attendees",           sendDate:"2027-02-03", owner:"Becka Nordstrom", status:"Not started", notes:"Breakfast and session reminders."},
  {id:11, phase:"On-site",   item:"Awards dinner reminder",     channel:"Platform push",       audience:"All attendees",           sendDate:"2027-02-03", owner:"Becka Nordstrom", status:"Not started", notes:"Desert Party transport and dress code."},
  {id:12, phase:"On-site",   item:"Day 3 farewell",             channel:"Platform push",       audience:"All attendees",           sendDate:"2027-02-04", owner:"Becka Nordstrom", status:"Not started", notes:"Safe travels + closing session reminder."},
  // Post-event
  {id:13, phase:"Post-event",item:"All-staff celebration comms",channel:"Email + Slack",       audience:"All DA",                  sendDate:"2027-02-10", owner:"Becka Nordstrom", status:"Not started", notes:"Highlights, wins, thank you message."},
  {id:14, phase:"Post-event",item:"Satisfaction survey",        channel:"Email",               audience:"All attendees",           sendDate:"2027-02-10", owner:"Becka Nordstrom", status:"Not started", notes:"NPS + open questions."},
  {id:15, phase:"Post-event",item:"ELT debrief deck",           channel:"Internal",            audience:"ELT",                     sendDate:"2027-02-28", owner:"Becka Nordstrom", status:"Not started", notes:"Outcomes, lessons learned, budget vs actual."},
]
const AHT_COMMS_PHASES = ["All","Pre-event","On-site","Post-event"];
const PHASE_COLORS = {"Pre-event":"#dbeafe","On-site":"#fef9c3","Post-event":"#dcfce7"};
const PHASE_TEXT   = {"Pre-event":"#1e40af","On-site":"#854d0e","Post-event":"#166534"};

function AHTCommsSection() {
  const [items, setItems] = useSharedState(KEYS.ahtComms, AHT_COMMS_INITIAL);
  const [filterPhase, setFilterPhase] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const upd = (id,f,v) => setItems(items.map(r => r.id===id?{...r,[f]:v}:r));

  const filtered = items.filter(r =>
    (filterPhase==="All" || r.phase===filterPhase) &&
    (filterStatus==="All" || r.status===filterStatus)
  );

  const complete  = items.filter(r=>r.status==="Complete").length;
  const inProg    = items.filter(r=>r.status==="In progress").length;
  const notStarted = items.filter(r=>r.status==="Not started").length;

  return (
    <div>
      {/* Stats */}
      <div style={{ display:"flex", gap:20, marginBottom:16, alignItems:"center", flexWrap:"wrap" }}>
        {[[`${complete}/${items.length}`,"Sent / complete","#22c55e"],[`${inProg}`,"In progress","#f59e0b"],[`${notStarted}`,"Not started","#94a3b8"]].map(([v,l,c])=>(
          <div key={l} style={{ display:"flex", alignItems:"center", gap:5 }}>
            <span style={{ fontSize:16, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</span>
            <span style={{ fontSize:11, color:"#64748b" }}>{l}</span>
          </div>
        ))}
        <ProgressBar done={complete} total={items.length} />
      </div>

      {/* Filters */}
      <div style={{ display:"flex", gap:8, marginBottom:14, flexWrap:"wrap", alignItems:"center" }}>
        {AHT_COMMS_PHASES.map(p=>(
          <button key={p} onClick={()=>setFilterPhase(p)}
            style={{ background:filterPhase===p?(PHASE_COLORS[p]||"#1e293b"):"#fff", color:filterPhase===p?(PHASE_TEXT[p]||"#fff"):"#64748b", border:`1px solid ${filterPhase===p?(PHASE_TEXT[p]||"#1e293b")+"33":"#e2e8f0"}`, borderRadius:6, padding:"4px 12px", fontSize:11, cursor:"pointer", fontWeight:filterPhase===p?600:400 }}>{p}</button>
        ))}
        <div style={{ borderLeft:"1px solid #e2e8f0", height:18 }} />
        {["All","Complete","In progress","Not started","At risk"].map(s=>(
          <button key={s} onClick={()=>setFilterStatus(s)}
            style={{ background:filterStatus===s?"#475569":"#fff", color:filterStatus===s?"#fff":"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer", fontWeight:filterStatus===s?600:400 }}>{s}</button>
        ))}
      </div>

      {/* Table */}
      <div style={{ overflowX:"auto" }}>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
          <THead cols={["Phase","Comms Item","Channel","Audience","Send Date","Owner","Status","Notes",""]} />
          <tbody>{filtered.map((row,i)=>{
            const sc = SC[row.status]||SC["Not started"];
            return (
              <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background:i%2===0?"#fff":"#fafafa" }}>
                <td style={{ padding:"7px 8px" }}>
                  <span style={{ background:PHASE_COLORS[row.phase]||"#f1f5f9", color:PHASE_TEXT[row.phase]||"#475569", borderRadius:4, padding:"2px 8px", fontSize:10, fontWeight:600, whiteSpace:"nowrap" }}>{row.phase}</span>
                </td>
                <td style={{ padding:"7px 10px", fontWeight:500, minWidth:180 }}><EC value={row.item} onChange={v=>upd(row.id,"item",v)} /></td>
                <td style={{ padding:"7px 10px" }}><EC value={row.channel} onChange={v=>upd(row.id,"channel",v)} /></td>
                <td style={{ padding:"7px 10px" }}><EC value={row.audience} onChange={v=>upd(row.id,"audience",v)} /></td>
                <td style={{ padding:"7px 10px", whiteSpace:"nowrap" }}><EC value={row.sendDate} onChange={v=>upd(row.id,"sendDate",v)} type="date" /></td>
                <td style={{ padding:"7px 10px" }}><OwnerSelect value={row.owner} onChange={v=>upd(row.id,"owner",v)} /></td>
                <td style={{ padding:"7px 8px" }}>
                  <select value={row.status} onChange={e=>upd(row.id,"status",e.target.value)}
                    style={{ background:sc.bg, color:sc.text, border:`1px solid ${sc.dot}55`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 6px", cursor:"pointer", outline:"none" }}>
                    {["Not started","In progress","Complete","At risk","Blocked"].map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}</option>)}
                  </select>
                </td>
                <td style={{ padding:"6px 8px" }}><EC value={row.notes} onChange={v=>upd(row.id,"notes",v)} /></td>
                <td style={{ padding:"7px 10px" }}><button onClick={()=>setItems(items.filter(r=>r.id!==row.id))} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <div style={{ display:"flex", gap:8, marginTop:10, flexWrap:"wrap" }}>
        {["Pre-event","On-site","Post-event"].map(phase=>(
          <button key={phase} onClick={()=>setItems([...items,{id:Date.now()+Math.random(),phase,item:"",channel:"",audience:"",sendDate:"",owner:"",status:"Not started",notes:""}])}
            style={{ background:"#fff", border:"1px dashed #cbd5e1", color:"#64748b", borderRadius:6, padding:"5px 12px", cursor:"pointer", fontSize:11 }}>+ {phase}</button>
        ))}
      </div>
    </div>
  );
}

function DailyOverview({ sessions, setSessions, ros }) {
  const days = ["Day 0 (Mon 1)","Day 1 (Tue 2)","Day 2 (Wed 3)","Day 3 (Thu 4)"];
  const [dragId, setDragId]     = useState(null);
  const [dragOver, setDragOver] = useState(null);
  const [modalSessionId, setModalSessionId] = useState(null);

  const health = (row) => {
    const rel = AHT_COLS.filter(f => row[f.key]!=="N/A");
    if (!rel.length) return "N/A";
    if (rel.some(f => row[f.key]==="At risk")) return "At risk";
    const done = rel.filter(f => row[f.key]==="Complete").length;
    if (done===rel.length) return "Complete";
    if (done/rel.length >= 0.5) return "In progress";
    return "Not started";
  };

  // Drag handlers — reorder within the same day by swapping times
  const handleDragStart = (e, id) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = "move";
  };
  const handleDragOver = (e, id) => {
    e.preventDefault();
    setDragOver(id);
  };
  const handleDrop = (e, targetId, day) => {
    e.preventDefault();
    if (!dragId || dragId === targetId) { setDragId(null); setDragOver(null); return; }
    setSessions(prev => {
      const src = (prev||[]).find(s => s.id === dragId);
      const tgt = (prev||[]).find(s => s.id === targetId);
      if (!src || !tgt || src.day !== tgt.day) return prev;
      return (prev||[]).map(s => {
        if (s.id === dragId)    return { ...s, time: tgt.time + "a" };
        if (s.id === targetId) return { ...s, time: src.time + "b" };
        return s;
      });
    });
    // Normalise times after swap
    setTimeout(() => {
      setSessions(prev => {
        const _prev = prev||[];
        const dayS   = _prev.filter(s => s.day === day).sort((a,b) => a.time.localeCompare(b.time));
        const others = _prev.filter(s => s.day !== day);
        return [...others, ...dayS.map(s => ({ ...s, time: s.time.replace(/[ab]$/,"") }))];
      });
    }, 50);
    setDragId(null);
    setDragOver(null);
  };

  const modalSession = modalSessionId ? (sessions||[]).find(s => s.id === modalSessionId) : null;
  const handleModalUpdate = (updated) => {
    if (setSessions) setSessions(prev => (prev||[]).map(s => s.id===updated.id ? updated : s));
  };

  return (
    <div>
      {modalSession && (
        <SessionDetailModal
          session={modalSession}
          ros={ros}
          onClose={() => setModalSessionId(null)}
          onUpdate={handleModalUpdate}
        />
      )}
      {days.map(day => {
        const daySessions = (sessions||[])
          .filter(s=>s.day===day)
          .sort((a,b)=>(a.time||"").localeCompare(b.time||""));
        if (!daySessions.length) return null;
        const complete = daySessions.filter(s=>health(s)==="Complete").length;
        return (
          <div key={day} style={{ marginBottom:28 }}>
            {/* Day header */}
            <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:12 }}>
              <div style={{ fontSize:13, fontWeight:700, color:"#1e293b" }}>{day}</div>
              <div style={{ flex:1, height:1, background:"#e2e8f0" }} />
              <span style={{ fontSize:11, color:"#64748b" }}>{complete}/{daySessions.length} sessions ready</span>
            </div>
            {/* Session cards */}
            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {daySessions.map(s => {
                const h = health(s);
                const hc = SC[h]||SC["Not started"];
                const isShoulderSession = s.isShoulderSession;
                const isDragging = dragId === s.id;
                const isOver     = dragOver === s.id;
                const groupDots = AHT_GROUPS.map(g => {
                  const gCols = AHT_COLS.filter(c=>c.group===g.label);
                  const rel = gCols.filter(c=>s[c.key]!=="N/A");
                  const done = rel.filter(c=>s[c.key]==="Complete").length;
                  const risk = rel.some(c=>s[c.key]==="At risk");
                  let col = "#e2e8f0";
                  if (risk) col = "#ef4444";
                  else if (rel.length && done===rel.length) col = "#22c55e";
                  else if (done>0) col = "#f59e0b";
                  return {label:g.label, color:col};
                });
                return (
                  <div key={s.id}
                    draggable={!isShoulderSession}
                    onDragStart={!isShoulderSession ? e => handleDragStart(e, s.id) : undefined}
                    onDragOver={e => handleDragOver(e, s.id)}
                    onDrop={e => handleDrop(e, s.id, day)}
                    onDragEnd={() => { setDragId(null); setDragOver(null); }}
                    onClick={() => setModalSessionId(s.id)}
                    style={{
                      display:"flex", alignItems:"center", gap:0,
                      background: isDragging?"#f5f3ff" : isOver?"#ede9fe" : "#fff",
                      borderRadius:8,
                      border: isOver?"2px solid #7c3aed" : isShoulderSession?"1px solid #fde68a":"1px solid #e2e8f0",
                      overflow:"hidden",
                      boxShadow: isDragging?"0 4px 12px #0000001a":"0 1px 2px #0000000a",
                      opacity: isDragging?0.5:1,
                      cursor:"pointer",
                      transition:"all 0.1s",
                    }}>

                    {/* Drag handle — only for main sessions */}
                    {!isShoulderSession && (
                      <div style={{ width:24, flexShrink:0, background:"#f8fafc", borderRight:"1px solid #e2e8f0", alignSelf:"stretch", display:"flex", alignItems:"center", justifyContent:"center", cursor:"grab" }}>
                        <span style={{ fontSize:9, color:"#cbd5e1" }}>⠿</span>
                      </div>
                    )}

                    {/* Time stripe */}
                    <div style={{ width:56, flexShrink:0, background: isShoulderSession?"#fffbeb":"#f8fafc", borderRight:"1px solid #e2e8f0", padding:"12px 0", textAlign:"center" }}>
                      <div style={{ fontSize:12, fontWeight:700, color:"#3b82f6", fontFamily:"monospace" }}>{s.time||"—"}</div>
                    </div>
                    {/* Health stripe */}
                    <div style={{ width:4, flexShrink:0, alignSelf:"stretch", background: isShoulderSession?"#f59e0b":hc.dot }} />
                    {/* Main content */}
                    <div style={{ flex:1, padding:"10px 14px" }}>
                      <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:3 }}>
                        {isShoulderSession && (
                          <span style={{ fontSize:9, fontWeight:700, color:"#92400e", background:"#fef3c7", border:"1px solid #fde68a", borderRadius:3, padding:"1px 5px", flexShrink:0 }}>
                            {s.shoulderEventName||"Shoulder Event"}
                          </span>
                        )}
                        <div style={{ fontSize:13, fontWeight:600, color:"#1e293b" }}>{s.session}</div>
                      </div>
                      <div style={{ display:"flex", gap:12, alignItems:"center" }}>
                        <span style={{ fontSize:11, color:"#64748b" }}>{s.room}</span>
                        <span style={{ fontSize:11, color:"#94a3b8" }}>·</span>
                        <span style={{ fontSize:11, color:"#475569" }}>{s.owner}</span>
                      </div>
                    </div>
                    {/* Group status dots */}
                    <div style={{ display:"flex", flexDirection:"column", gap:4, padding:"10px 14px", alignItems:"flex-end" }}>
                      {groupDots.map(d=>(
                        <div key={d.label} style={{ display:"flex", alignItems:"center", gap:5 }}>
                          <span style={{ fontSize:10, color:"#94a3b8" }}>{d.label}</span>
                          <span style={{ width:8, height:8, borderRadius:"50%", background:d.color, display:"inline-block" }} />
                        </div>
                      ))}
                    </div>
                    {/* Overall badge */}
                    <div style={{ width:90, flexShrink:0, background:hc.bg, borderLeft:"1px solid #e2e8f0", padding:"0 12px", display:"flex", alignItems:"center", justifyContent:"center", alignSelf:"stretch" }}>
                      <span style={{ fontSize:10, fontWeight:700, color:hc.text }}>{h}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}



// ─── Session Detail Modal ─────────────────────────────────────────────────────

function SessionDetailModal({ session, onClose, onUpdate, ros }) {
  if (!session) return null;
  const s = session;
  const upd = (f, v) => onUpdate({ ...s, [f]: v });
  const tc = SESSION_TYPE_C[s.type] || SESSION_TYPE_C["Other"];
  const rosLinked = (ros||[]).find(r => r.linkedSessionId === s.id);

  const AHT_FIELDS = [
    ["presenterConfirmed","Presenter confirmed"],
    ["activityPlan","Activity plan"],
    ["slides","Slides"],
    ["roomAV","Room & AV"],
    ["lengthCheck","Length check"],
    ["hybrid","Hybrid / Zoom"],
    ["qualityCheck","Quality check"],
  ];

  // Overall health
  const rel = AHT_FIELDS.filter(([k]) => s[k] !== "N/A");
  const health = rel.length === 0 ? "N/A"
    : rel.some(([k]) => s[k] === "At risk") ? "At risk"
    : rel.every(([k]) => s[k] === "Complete") ? "Complete"
    : rel.filter(([k]) => s[k] === "Complete").length / rel.length >= 0.5 ? "In progress"
    : "Not started";
  const hc = SC[health] || SC["Not started"];

  return (
    <div
      onClick={onClose}
      style={{ position:"fixed", inset:0, background:"rgba(15,23,42,0.45)", zIndex:1000, display:"flex", alignItems:"center", justifyContent:"center", padding:24 }}>
      <div
        onClick={e => e.stopPropagation()}
        style={{ background:"#fff", borderRadius:12, boxShadow:"0 20px 60px #0000002a", width:"100%", maxWidth:680, maxHeight:"90vh", overflowY:"auto", display:"flex", flexDirection:"column" }}>

        {/* Header */}
        <div style={{ padding:"18px 24px 14px", borderBottom:"1px solid #e2e8f0", display:"flex", alignItems:"flex-start", gap:12 }}>
          <div style={{ flex:1 }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
              <span style={{ background:tc.bg, color:tc.text, fontSize:10, fontWeight:700, padding:"2px 8px", borderRadius:4 }}>{s.type}</span>
              {rosLinked && <span style={{ fontSize:10, color:"#7c3aed", background:"#f5f3ff", border:"1px solid #d8b4fe", borderRadius:4, padding:"2px 8px", fontWeight:600 }}>🔗 In ROS</span>}
              <span style={{ background:hc.bg, color:hc.text, fontSize:10, fontWeight:600, padding:"2px 8px", borderRadius:4 }}>{health}</span>
            </div>
            <input
              value={s.session}
              onChange={e => upd("session", e.target.value)}
              style={{ border:"none", fontSize:18, fontWeight:700, color:"#1e293b", outline:"none", width:"100%", background:"transparent" }}
              placeholder="Session name…"
            />
          </div>
          <button onClick={onClose}
            style={{ background:"transparent", border:"none", fontSize:20, color:"#94a3b8", cursor:"pointer", lineHeight:1, padding:"2px 4px", flexShrink:0 }}>✕</button>
        </div>

        {/* Core fields */}
        <div style={{ padding:"16px 24px", display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:12, borderBottom:"1px solid #f1f5f9" }}>
          <div>
            <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:4 }}>Day</div>
            <select value={s.day} onChange={e=>upd("day",e.target.value)}
              style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"5px 8px", fontSize:12, color:"#1e293b", background:"#f8fafc", outline:"none", width:"100%" }}>
              {AGENDA_DAYS.map(d=><option key={d.key} value={d.key}>{d.label}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:4 }}>Time</div>
            <TimeInput value={s.time} onChange={v=>upd("time",v)}
              style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"5px 8px", fontSize:12, background:"#f8fafc", width:"100%" }} />
          </div>
          <div>
            <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:4 }}>Type</div>
            <select value={s.type} onChange={e=>upd("type",e.target.value)}
              style={{ background:tc.bg, color:tc.text, border:"none", borderRadius:6, padding:"5px 8px", fontSize:12, fontWeight:700, cursor:"pointer", outline:"none", width:"100%" }}>
              {SESSION_TYPES.map(t=><option key={t} value={t} style={{background:"#fff",color:"#1e293b"}}>{t}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:4 }}>Room</div>
            <select value={s.room||"TBC"} onChange={e=>upd("room",e.target.value)}
              style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"5px 8px", fontSize:12, color:"#475569", background:"#f8fafc", cursor:"pointer", outline:"none", width:"100%" }}>
              {ROOM_OPTIONS.map(r=><option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:4 }}>Owner</div>
            <div style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"5px 8px", background:"#f8fafc" }}>
              <OwnerSelect value={s.owner||""} onChange={v=>upd("owner",v)} />
            </div>
          </div>
        </div>

        {/* AHT readiness fields */}
        <div style={{ padding:"16px 24px", borderBottom:"1px solid #f1f5f9" }}>
          <div style={{ fontSize:11, fontWeight:700, color:"#475569", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:12 }}>Readiness</div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:10 }}>
            {AHT_FIELDS.map(([k,label])=>(
              <div key={k} style={{ background:"#f8fafc", borderRadius:8, padding:"10px 12px" }}>
                <div style={{ fontSize:9, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:6 }}>{label}</div>
                <StatusPill value={s[k]||"Not started"} onChange={v=>upd(k,v)} includeNA />
              </div>
            ))}
          </div>
        </div>

        {/* Notes */}
        <div style={{ padding:"16px 24px" }}>
          <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:6 }}>Notes</div>
          <textarea
            value={s.notes||""}
            onChange={e=>upd("notes",e.target.value)}
            rows={3}
            placeholder="Add notes…"
            style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:8, padding:"10px 12px", fontSize:12, color:"#1e293b", background:"#f8fafc", outline:"none", resize:"vertical", lineHeight:1.6, boxSizing:"border-box" }}
          />
        </div>
      </div>
    </div>
  );
}

// ─── Agenda Overview ──────────────────────────────────────────────────────────
// Master session list. Editing name/time/room here syncs to all AHT views.
// Drag-and-drop reorders within a day.

const AGENDA_DAYS = [
  { key:"Day 0 (Mon 1)", label:"Day 0 – Mon 1 Feb", short:"Mon 1" },
  { key:"Day 1 (Tue 2)", label:"Day 1 – Tue 2 Feb", short:"Tue 2" },
  { key:"Day 2 (Wed 3)", label:"Day 2 – Wed 3 Feb", short:"Wed 3" },
  { key:"Day 3 (Thu 4)", label:"Day 3 – Thu 4 Feb", short:"Thu 4" },
];

const SESSION_TYPES = ["Plenary","Breakout","Workshop","Panel","Social","Dining","Logistics","Other"];
const SESSION_TYPE_C = {
  "Plenary":   { bg:"#dbeafe", text:"#1e40af" },
  "Breakout":  { bg:"#ede9fe", text:"#5b21b6" },
  "Workshop":  { bg:"#fef9c3", text:"#854d0e" },
  "Panel":     { bg:"#fce7f3", text:"#9d174d" },
  "Social":    { bg:"#dcfce7", text:"#166534" },
  "Dining":    { bg:"#f0fdf4", text:"#15803d" },
  "Logistics": { bg:"#f1f5f9", text:"#475569" },
  "Other":     { bg:"#f8fafc", text:"#64748b" },
};

const ROOM_OPTIONS = ["Atlas 1/2/3/4","Atlas 3","Atlas 4","Atlas 2","Atlas 1","Hall d\'Expo",
  "Boardroom 1","Boardroom 2","Boardroom 3","Boardroom 4","Boardroom 5","Boardroom 6","Boardroom 7","Boardroom 8",
  "Jad Mahal","Agafay Desert","Outdoor","TBC"];

// Maps the room display-name used in AgendaOverview → CONTRACTED_ROOMS id
const ROOM_NAME_TO_ID = {
  "Atlas 1/2/3/4": "atlas1234",
  "Atlas 3":        "atlas3",
  "Atlas 4":        "atlas4",
  "Atlas 2":        "atlas2",
  "Atlas 1":        "atlas1",
  "Hall d\'Expo":  "expo",
  "Boardroom 1":    "board1",
  "Boardroom 2":    "board2",
  "Boardroom 3":    "board3",
  "Boardroom 4":    "board4",
  "Boardroom 5":    "board5",
  "Boardroom 6":    "board6",
  "Boardroom 7":    "board7",
  "Boardroom 8":    "board8",
  "Jad Mahal":      "jadMahal",
  "Agafay Desert":  "agafay",
};

function AgendaOverviewSection({ sessions, setSessions, ros, addRosFromSession }) {
  const [activeDay, setActiveDay]     = useState("Day 0 (Mon 1)");
  const [dragId,    setDragId]        = useState(null);
  const [dragOver,  setDragOver]      = useState(null);
  const [editingId, setEditingId]     = useState(null);
  const [modalSessionId, setModalSessionId] = useState(null);

  const daySessions = sessions
    .filter(s => s.day === activeDay)
    .sort((a,b) => a.time.localeCompare(b.time));

  const upd = (id, f, v) => setSessions(prev => (prev||[]).map(s => s.id===id ? {...s,[f]:v} : s));
  const del = (id) => setSessions(prev => (prev||[]).filter(s => s.id!==id));
  const add = () => {
    const lastTime = daySessions.length ? daySessions[daySessions.length-1].time : "09:00";
    setSessions(prev => [...(prev||[]), {
      id: Date.now(), day: activeDay, time: lastTime,
      session:"New session", room:"TBC", owner:"", type:"Plenary",
      presenterConfirmed:"Not started", activityPlan:"Not started", slides:"Not started",
      roomAV:"Not started", lengthCheck:"Not started", hybrid:"Not started", qualityCheck:"Not started",
      notes:""
    }]);
  };

  // Drag handlers — reorder within the day by swapping times
  const handleDragStart = (id) => setDragId(id);
  const handleDragOver  = (e, id) => { e.preventDefault(); setDragOver(id); };
  const handleDrop      = (targetId) => {
    if (!dragId || dragId === targetId) { setDragId(null); setDragOver(null); return; }
    setSessions(prev => {
      const src = (prev||[]).find(s=>s.id===dragId);
      const tgt = (prev||[]).find(s=>s.id===targetId);
      if (!src || !tgt) return prev;
      return (prev||[]).map(s => {
        if (s.id===dragId)   return {...s, time: tgt.time + (dragId > targetId ? "a":"b")};
        if (s.id===targetId) return {...s, time: src.time + (dragId > targetId ? "b":"a")};
        return s;
      });
    });
    // Normalize times after swap (strip suffixes)
    setTimeout(() => {
      setSessions(prev => {
        const _prev = prev||[];
        const dayS  = _prev.filter(s=>s.day===activeDay).sort((a,b)=>a.time.localeCompare(b.time));
        const others = _prev.filter(s=>s.day!==activeDay);
        return [...others, ...dayS.map(s=>({...s, time:s.time.replace(/[ab]$/,"") }))];
      });
    }, 50);
    setDragId(null); setDragOver(null);
  };

  // Summary stats
  const totalAll = sessions.length;
  const confirmed = sessions.filter(s=>s.presenterConfirmed==="Complete").length;
  const readyAll  = sessions.filter(s=>["presenterConfirmed","activityPlan","slides","roomAV","lengthCheck","qualityCheck"].every(k=>s[k]==="Complete"||s[k]==="N/A")).length;

  const modalSession = modalSessionId ? (sessions||[]).find(s => s.id === modalSessionId) : null;
  const handleModalUpdate = (updated) => setSessions(prev => (prev||[]).map(s => s.id===updated.id ? updated : s));

  return (
    <div>
      {modalSession && (
        <SessionDetailModal
          session={modalSession}
          ros={ros}
          onClose={() => setModalSessionId(null)}
          onUpdate={handleModalUpdate}
        />
      )}
      {/* Top stats */}
      <div style={{ display:"flex", gap:20, marginBottom:16, alignItems:"center", paddingBottom:12, borderBottom:"1px solid #f1f5f9", flexWrap:"wrap" }}>
        {[
          [`${totalAll}`, "total sessions", "#7c3aed"],
          [`${confirmed}/${totalAll}`, "presenter confirmed", "#3b82f6"],
          [`${readyAll}/${totalAll}`, "fully ready", "#22c55e"],
        ].map(([v,l,c])=>(
          <div key={l} style={{ display:"flex", alignItems:"center", gap:5 }}>
            <span style={{ fontSize:16, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</span>
            <span style={{ fontSize:11, color:"#64748b" }}>{l}</span>
          </div>
        ))}
        <div style={{ flex:1 }}>
          <ProgressBar done={readyAll} total={totalAll} color="#7c3aed" />
        </div>
        <button onClick={add}
          style={{ background:"#7c3aed", color:"#fff", border:"none", borderRadius:6, padding:"6px 14px", fontSize:12, fontWeight:600, cursor:"pointer" }}>
          + Add session
        </button>
      </div>

      {/* Day tabs */}
      <div style={{ display:"flex", gap:0, marginBottom:18, borderBottom:"2px solid #e2e8f0" }}>
        {AGENDA_DAYS.map(d => {
          const count = sessions.filter(s=>s.day===d.key).length;
          return (
            <button key={d.key} onClick={()=>setActiveDay(d.key)}
              style={{ background:"transparent", border:"none", borderBottom:activeDay===d.key?"2px solid #7c3aed":"2px solid transparent",
                marginBottom:"-2px", color:activeDay===d.key?"#7c3aed":"#64748b",
                padding:"8px 18px", cursor:"pointer", fontSize:12, fontWeight:activeDay===d.key?700:400 }}>
              {d.label}
              <span style={{ marginLeft:6, background:"#f1f5f9", borderRadius:10, padding:"1px 7px", fontSize:10, color:"#64748b" }}>{count}</span>
            </button>
          );
        })}
      </div>

      {/* Session list — draggable */}
      <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
        {daySessions.length === 0 && (
          <div style={{ color:"#94a3b8", fontSize:13, padding:"24px 0", textAlign:"center" }}>
            No sessions yet for this day — click + Add session above
          </div>
        )}
        {daySessions.map((s, idx) => {
          const tc   = SESSION_TYPE_C[s.type] || SESSION_TYPE_C["Other"];
          const isDragging = dragId === s.id;
          const isOver     = dragOver === s.id;
          const editing    = editingId === s.id;
          const rosLinked  = (ros||[]).find(r => r.linkedSessionId === s.id);

          return (
            <div key={s.id}
              draggable
              onDragStart={() => handleDragStart(s.id)}
              onDragOver={e  => handleDragOver(e, s.id)}
              onDrop={()     => handleDrop(s.id)}
              onDragEnd={()  => { setDragId(null); setDragOver(null); }}
              onClick={e => {
                const tag = e.target.tagName.toLowerCase();
                if (tag === "input" || tag === "select" || tag === "button" || tag === "textarea") return;
                setModalSessionId(s.id);
              }}
              style={{
                background: isDragging?"#f5f3ff": isOver?"#ede9fe": rosLinked?"#faf5ff":"#fff",
                border: isOver?"2px solid #7c3aed": rosLinked?"1px solid #d8b4fe":"1px solid #e2e8f0",
                borderRadius:8, padding:"0", cursor:"pointer", opacity: isDragging?0.5:1,
                boxShadow: isDragging?"0 4px 12px #0000001a":"0 1px 2px #0000000a",
                transition:"all 0.1s", overflow:"hidden"
              }}>

              {/* Main row */}
              <div style={{ display:"flex", alignItems:"stretch", gap:0 }}>
                {/* Drag handle + index */}
                <div style={{ width:36, flexShrink:0, background:"#f8fafc", borderRight:"1px solid #e2e8f0",
                  display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:2, padding:"8px 0" }}>
                  <span style={{ fontSize:9, color:"#cbd5e1", lineHeight:1 }}>⠿</span>
                  <span style={{ fontSize:10, color:"#94a3b8", fontFamily:"monospace", fontWeight:700 }}>{idx+1}</span>
                </div>

                {/* Time */}
                <div style={{ width:70, flexShrink:0, borderRight:"1px solid #f1f5f9", padding:"10px 8px", display:"flex", alignItems:"center" }}>
                  <TimeInput value={s.time} onChange={v=>upd(s.id,"time",v)} style={{ fontSize:13 }} />
                </div>

                {/* Type pill */}
                <div style={{ width:90, flexShrink:0, borderRight:"1px solid #f1f5f9", padding:"10px 8px", display:"flex", alignItems:"center" }}>
                  <select value={s.type} onChange={e=>upd(s.id,"type",e.target.value)}
                    style={{ background:tc.bg, color:tc.text, border:"none", borderRadius:4,
                      fontSize:10, fontWeight:700, padding:"2px 4px", cursor:"pointer", outline:"none", width:"100%" }}>
                    {SESSION_TYPES.map(t=><option key={t} value={t} style={{background:"#fff",color:"#1e293b"}}>{t}</option>)}
                  </select>
                </div>

                {/* Session name — main editable field */}
                <div style={{ flex:1, padding:"10px 12px", display:"flex", alignItems:"center", gap:6 }}>
                  {rosLinked && (
                    <span title={`Linked in Run of Show: ${rosLinked.event}`}
                      style={{ fontSize:9, color:"#7c3aed", flexShrink:0 }}>🔗</span>
                  )}
                  <input value={s.session} onChange={e=>upd(s.id,"session",e.target.value)}
                    placeholder="Session name…"
                    style={{ border:"none", background:"transparent", fontSize:13, fontWeight:600,
                      color:"#1e293b", outline:"none", width:"100%", cursor:"text" }} />
                </div>

                {/* Room */}
                <div style={{ width:160, flexShrink:0, borderLeft:"1px solid #f1f5f9", padding:"10px 8px", display:"flex", alignItems:"center" }}>
                  <select value={s.room||"TBC"} onChange={e=>upd(s.id,"room",e.target.value)}
                    style={{ background:"transparent", border:"none", fontSize:11, color:"#475569",
                      cursor:"pointer", outline:"none", width:"100%" }}>
                    {ROOM_OPTIONS.map(r=><option key={r} value={r}>{r}</option>)}
                  </select>
                </div>

                {/* Health dots — quick visual from AHT fields */}
                <div style={{ width:90, flexShrink:0, borderLeft:"1px solid #f1f5f9", padding:"10px 8px", display:"flex", alignItems:"center", gap:3, flexWrap:"wrap" }}>
                  {[["presenterConfirmed","P"],["slides","S"],["roomAV","AV"],["qualityCheck","QC"]].map(([k,lbl])=>{
                    const v = s[k];
                    const c = v==="Complete"?"#22c55e":v==="In progress"?"#f59e0b":v==="N/A"?"#e2e8f0":"#cbd5e1";
                    return <span key={k} title={lbl+": "+v} style={{ width:8, height:8, borderRadius:"50%", background:c, display:"inline-block" }} />;
                  })}
                </div>

                {/* Actions */}
                <div style={{ width:80, flexShrink:0, borderLeft:"1px solid #f1f5f9", padding:"6px", display:"flex", alignItems:"center", justifyContent:"center", gap:4 }}>
                  {!rosLinked && addRosFromSession && (
                    <button onClick={()=>addRosFromSession(s)} title="Add to Run of Show"
                      style={{ background:"#f5f3ff", color:"#7c3aed", border:"1px solid #d8b4fe", borderRadius:4, fontSize:9, padding:"2px 5px", cursor:"pointer", fontWeight:600, whiteSpace:"nowrap" }}>
                      + ROS
                    </button>
                  )}
                  <button onClick={()=>setEditingId(editing?null:s.id)}
                    style={{ background: editing?"#7c3aed":"transparent", color: editing?"#fff":"#94a3b8", border:"1px solid", borderColor: editing?"#7c3aed":"#e2e8f0", borderRadius:4, fontSize:10, padding:"2px 5px", cursor:"pointer" }}>
                    {editing?"▲":"▼"}
                  </button>
                  <button onClick={()=>del(s.id)}
                    style={{ background:"transparent", border:"none", color:"#fca5a5", cursor:"pointer", fontSize:13 }}>✕</button>
                </div>
              </div>

              {/* Expanded AHT fields */}
              {editing && (
                <div style={{ borderTop:"1px solid #f1f5f9", padding:"12px 14px", background:"#fafafa", display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:10 }}>
                  {[
                    ["presenterConfirmed","Presenter confirmed"],
                    ["activityPlan","Activity plan"],
                    ["slides","Slides"],
                    ["roomAV","Room & AV"],
                    ["lengthCheck","Length check"],
                    ["hybrid","Hybrid / Zoom"],
                    ["qualityCheck","Quality check"],
                  ].map(([k,label])=>(
                    <div key={k}>
                      <div style={{ fontSize:9, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:3 }}>{label}</div>
                      <StatusPill value={s[k]||"Not started"} onChange={v=>upd(s.id,k,v)} includeNA />
                    </div>
                  ))}
                  <div>
                    <div style={{ fontSize:9, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:3 }}>Notes</div>
                    <EC value={s.notes||""} onChange={v=>upd(s.id,"notes",v)} />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add button at bottom */}
      {daySessions.length > 0 && (
        <button onClick={add} style={{ marginTop:10, background:"#fff", border:"1px dashed #c4b5fd", color:"#7c3aed", borderRadius:6, padding:"6px 16px", cursor:"pointer", fontSize:12, width:"100%" }}>
          + Add session to {AGENDA_DAYS.find(d=>d.key===activeDay)?.short}
        </button>
      )}
    </div>
  );
}

// ─── Room Planner ─────────────────────────────────────────────────────────────

// Kenzi Rose Garden rooms — sourced from kenzi-hotels.com/en/kenzi-rose-garden/meetings-and-events-in-marrakech
const CONTRACTED_ROOMS = [
  // Main conference rooms
  { id:"atlas1234", name:"Atlas 1/2/3/4 (Full)",   sqm:1000, capTheatre:1000, capClass:600, capUShape:290, capBanquet:null, type:"Plenary",   notes:"Full combined plenary. Main conference hall. Dividable into 4 rooms." },
  { id:"atlas3",    name:"Atlas 3",                  sqm:262,  capTheatre:200,  capClass:160, capUShape:70,  capBanquet:null, type:"Plenary",   notes:"Largest single Atlas room. Overflow plenary or large breakout." },
  { id:"atlas4",    name:"Atlas 4",                  sqm:200,  capTheatre:200,  capClass:160, capUShape:70,  capBanquet:null, type:"Breakout",  notes:"Large breakout room." },
  { id:"atlas2",    name:"Atlas 2",                  sqm:121,  capTheatre:80,   capClass:60,  capUShape:35,  capBanquet:null, type:"Breakout",  notes:"Medium breakout room." },
  { id:"atlas1",    name:"Atlas 1",                  sqm:99,   capTheatre:40,   capClass:30,  capUShape:20,  capBanquet:null, type:"Breakout",  notes:"Smaller breakout room." },
  { id:"expo",      name:"Hall d'Expo",              sqm:256,  capTheatre:null, capClass:null, capUShape:null, capBanquet:null, type:"Exhibition", notes:"Exhibition hall. 256m². Customisable layout for workshops." },
  // Boardrooms (×8 — 12 to 20 pax each)
  { id:"board1",    name:"Boardroom 1",              sqm:null, capTheatre:null, capClass:null, capUShape:null, capBanquet:null, type:"Boardroom", notes:"12–20 pax. Secretary pool access. Wi-Fi. Optional direct-dial phone." },
  { id:"board2",    name:"Boardroom 2",              sqm:null, capTheatre:null, capClass:null, capUShape:null, capBanquet:null, type:"Boardroom", notes:"12–20 pax." },
  { id:"board3",    name:"Boardroom 3",              sqm:null, capTheatre:null, capClass:null, capUShape:null, capBanquet:null, type:"Boardroom", notes:"12–20 pax." },
  { id:"board4",    name:"Boardroom 4",              sqm:null, capTheatre:null, capClass:null, capUShape:null, capBanquet:null, type:"Boardroom", notes:"12–20 pax." },
  { id:"board5",    name:"Boardroom 5",              sqm:null, capTheatre:null, capClass:null, capUShape:null, capBanquet:null, type:"Boardroom", notes:"12–20 pax." },
  { id:"board6",    name:"Boardroom 6",              sqm:null, capTheatre:null, capClass:null, capUShape:null, capBanquet:null, type:"Boardroom", notes:"12–20 pax." },
  { id:"board7",    name:"Boardroom 7",              sqm:null, capTheatre:null, capClass:null, capUShape:null, capBanquet:null, type:"Boardroom", notes:"12–20 pax." },
  { id:"board8",    name:"Boardroom 8",              sqm:null, capTheatre:null, capClass:null, capUShape:null, capBanquet:null, type:"Boardroom", notes:"12–20 pax." },
  // Dining & social spaces
  { id:"jadMahal",  name:"Jad Mahal",                sqm:null, capTheatre:null, capClass:null, capUShape:null, capBanquet:300,  type:"Dining",    notes:"Privatised restaurant. 300 pax banquet. Contracted for Welcome Dinner Night 0." },
];

const PLANNER_DAYS = [
  { key:"Day 0 (Mon 1)", label:"Day 0 – Mon 1 Feb", short:"Mon 1" },
  { key:"Day 1 (Tue 2)", label:"Day 1 – Tue 2 Feb", short:"Tue 2" },
  { key:"Day 2 (Wed 3)", label:"Day 2 – Wed 3 Feb", short:"Wed 3" },
  { key:"Day 3 (Thu 4)", label:"Day 3 – Thu 4 Feb", short:"Thu 4" },
];

const INITIAL_ROOM_PLAN = [
  // Atlas 1/2/3/4 — Main plenary
  { id:1,  roomId:"atlas1234", day:"Day 0 (Mon 1)", time:"19:00", event:"Tech test & AV rehearsal",    owner:"Becka Nordstrom", status:"Confirmed",   notes:"Full plenary AV test. Hybrid, slides, clicker, mics." },
  { id:2,  roomId:"atlas1234", day:"Day 1 (Tue 2)", time:"09:00", event:"Opening Plenary",              owner:"Becka Nordstrom", status:"Confirmed",   notes:"90 min. Hybrid enabled." },
  { id:3,  roomId:"atlas1234", day:"Day 2 (Wed 3)", time:"09:00", event:"Plenary 2 – Driving Impact",   owner:"Becka Nordstrom", status:"In progress", notes:"Confirm hybrid setup." },
  { id:4,  roomId:"atlas1234", day:"Day 3 (Thu 4)", time:"09:00", event:"Closing Session",              owner:"Becka Nordstrom", status:"Not started", notes:"Agenda TBC." },
  // Atlas 3 — Large breakout / overflow
  { id:5,  roomId:"atlas3",    day:"Day 1 (Tue 2)", time:"10:30", event:"Live Training – Delivery Leaders", owner:"Becka Nordstrom", status:"Not started", notes:"" },
  { id:6,  roomId:"atlas3",    day:"Day 2 (Wed 3)", time:"10:30", event:"Breakout session",              owner:"Becka Nordstrom", status:"Not started", notes:"" },
  { id:7,  roomId:"atlas3",    day:"Day 3 (Thu 4)", time:"09:30", event:"Breakout session",              owner:"Becka Nordstrom", status:"Not started", notes:"" },
  // Atlas 4
  { id:8,  roomId:"atlas4",    day:"Day 1 (Tue 2)", time:"10:30", event:"Live Training – Associates",   owner:"Becka Nordstrom", status:"Not started", notes:"" },
  { id:9,  roomId:"atlas4",    day:"Day 2 (Wed 3)", time:"10:30", event:"Breakout session",              owner:"Becka Nordstrom", status:"Not started", notes:"" },
  { id:10, roomId:"atlas4",    day:"Day 3 (Thu 4)", time:"09:30", event:"Breakout session",              owner:"Becka Nordstrom", status:"Not started", notes:"" },
  // Atlas 2
  { id:11, roomId:"atlas2",    day:"Day 1 (Tue 2)", time:"10:30", event:"Live Training – Central Teams", owner:"Becka Nordstrom", status:"Not started", notes:"" },
  { id:12, roomId:"atlas2",    day:"Day 2 (Wed 3)", time:"10:30", event:"Breakout session",              owner:"Becka Nordstrom", status:"Not started", notes:"" },
  { id:13, roomId:"atlas2",    day:"Day 3 (Thu 4)", time:"09:30", event:"Practice Breakfast",            owner:"Becka Nordstrom", status:"Not started", notes:"" },
  // Atlas 1
  { id:14, roomId:"atlas1",    day:"Day 0 (Mon 1)", time:"15:00", event:"New Joiner & GL Welcome",       owner:"Becka Nordstrom", status:"Confirmed",   notes:"" },
  { id:15, roomId:"atlas1",    day:"Day 1 (Tue 2)", time:"10:30", event:"Live Training – Project Leaders",owner:"Becka Nordstrom", status:"Not started", notes:"" },
  { id:16, roomId:"atlas1",    day:"Day 2 (Wed 3)", time:"14:30", event:"Team Building – Board Game Café",owner:"Becka Nordstrom",status:"Not started", notes:"" },
  { id:17, roomId:"atlas1",    day:"Day 3 (Thu 4)", time:"09:30", event:"Practice Breakfast",            owner:"Becka Nordstrom", status:"Not started", notes:"" },
  // Hall d'Expo
  { id:18, roomId:"expo",      day:"Day 1 (Tue 2)", time:"14:00", event:"Tech Stack & Innovation showcase", owner:"Becka Nordstrom", status:"Not started", notes:"Exhibition-style layout." },
  // Boardroom 1 — ELT
  { id:19, roomId:"board1",    day:"Day 1 (Tue 2)", time:"08:00", event:"ELT Morning sync",              owner:"Becka Nordstrom", status:"Not started", notes:"" },
  { id:20, roomId:"board1",    day:"Day 2 (Wed 3)", time:"08:00", event:"ELT Morning sync",              owner:"Becka Nordstrom", status:"Not started", notes:"" },
  { id:21, roomId:"board1",    day:"Day 3 (Thu 4)", time:"08:00", event:"ELT Morning sync",              owner:"Becka Nordstrom", status:"Not started", notes:"" },
  // Dining
  { id:22, roomId:"jadMahal",  day:"Day 0 (Mon 1)", time:"20:00", event:"Welcome Dinner",                owner:"Becka Nordstrom", status:"Confirmed",   notes:"3-course menu + wine. Nick & Fiorella opening remarks." },
  { id:23, roomId:"agafay",    day:"Day 2 (Wed 3)", time:"19:00", event:"Closing Dinner / Desert Party", owner:"Becka Nordstrom", status:"In progress", notes:"DJ, entertainment, fire-breather. Transfer by minibus." },
];

const ROOM_TYPE_COLORS = {
  "Plenary":    { bg:"#dbeafe", text:"#1e40af" },
  "Breakout":   { bg:"#ede9fe", text:"#5b21b6" },
  "Boardroom":  { bg:"#fef9c3", text:"#854d0e" },
  "Dining":     { bg:"#dcfce7", text:"#166534" },
  "Exhibition": { bg:"#e0f2fe", text:"#0369a1" },
  "Storage":    { bg:"#f1f5f9", text:"#64748b" },
};

const EVENT_STATUSES = ["Confirmed","In progress","Not started","At risk","Cancelled"];
const EVENT_STATUS_C = {
  "Confirmed":   { bg:"#f0fdf4", text:"#166534", dot:"#22c55e" },
  "In progress": { bg:"#fffbeb", text:"#92400e", dot:"#f59e0b" },
  "Not started": { bg:"#f8fafc", text:"#64748b", dot:"#cbd5e1" },
  "At risk":     { bg:"#fef2f2", text:"#991b1b", dot:"#ef4444" },
  "Cancelled":   { bg:"#fdf2f8", text:"#9d174d", dot:"#ec4899" },
};

function RoomPlannerSection({ sessions, setSessions }) {
  const [viewDay, setViewDay]   = useState("Day 1 (Tue 2)");
  const [viewMode, setViewMode] = useState("grid");
  const [dragging, setDragging] = useState(null);
  const [dragOver, setDragOver] = useState(null);
  const [blockedFlash, setBlockedFlash] = useState(null); // {roomId, slot} — briefly highlight rejected cell
  // Room visibility — default: show Atlas rooms + Expo + Jad Mahal; boardrooms hidden until toggled
  const [visibleRoomIds, setVisibleRoomIds] = useState(
    new Set(["atlas1234","atlas3","atlas4","atlas2","atlas1","expo","jadMahal"])
  );
  const toggleRoom = (id) => setVisibleRoomIds(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const toggleGroup = (type) => {
    const groupIds = CONTRACTED_ROOMS.filter(r=>r.type===type).map(r=>r.id);
    const allOn = groupIds.every(id => visibleRoomIds.has(id));
    setVisibleRoomIds(prev => {
      const next = new Set(prev);
      groupIds.forEach(id => allOn ? next.delete(id) : next.add(id));
      return next;
    });
  };

  const handleDragStart = (ev, eventObj) => {
    setDragging({ id: eventObj.id, roomId: eventObj.roomId, time: eventObj.time });
    ev.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (ev, roomId, slot, atlasBlocked) => {
    ev.preventDefault();
    if (atlasBlocked) {
      ev.dataTransfer.dropEffect = "none";
      setDragOver({ roomId, slot, blocked: true });
      return;
    }
    ev.dataTransfer.dropEffect = "move";
    setDragOver({ roomId, slot, blocked: false });
  };

  const handleDrop = (ev, roomId, slot, atlasBlocked) => {
    ev.preventDefault();
    if (!dragging || atlasBlocked) {
      if (atlasBlocked) {
        setBlockedFlash({ roomId, slot });
        setTimeout(() => setBlockedFlash(null), 600);
      }
      setDragging(null); setDragOver(null); return;
    }
    const roomName = Object.entries(ROOM_NAME_TO_ID).find(([,v])=>v===roomId)?.[0] || "";
    setSessions(prev => (prev||[]).map(s =>
      s.id === dragging.id ? { ...s, time: slot, room: roomName } : s
    ));
    setDragging(null);
    setDragOver(null);
  };

  const handleDragEnd = () => { setDragging(null); setDragOver(null); };

  // Derive room events from the master sessions list (Agenda Overview source of truth)
  const sessionsForDay = (sessions || []).filter(s => s.day === viewDay);

  const dayEvents = sessionsForDay
    .filter(s => s.room && ROOM_NAME_TO_ID[s.room])
    .map(s => ({
      id:     s.id,
      roomId: ROOM_NAME_TO_ID[s.room],
      day:    s.day,
      time:   s.time,
      event:  s.session,
      owner:  s.owner,
      status: s.presenterConfirmed === "Complete" ? "Confirmed"
            : s.presenterConfirmed === "At risk"  ? "At risk"
            : s.presenterConfirmed === "In progress" ? "In progress"
            : "Not started",
      notes:  s.notes || "",
      _session: s,
    }));

  // Edit goes back to the master sessions list via functional updater (avoids stale closure)
  const upd = (id, f, v) => {
    const fieldMap = { event:"session", owner:"owner", status:"presenterConfirmed", notes:"notes", time:"time", room:"room" };
    const sessionField = fieldMap[f] || f;
    setSessions(prev => (prev||[]).map(s => s.id===id ? {...s, [sessionField]: v} : s));
  };
  const del = (id) => setSessions(prev => (prev||[]).filter(s => s.id!==id));

  const add = (roomId, day) => {
    const roomName = Object.entries(ROOM_NAME_TO_ID).find(([,v])=>v===roomId)?.[0] || "TBC";
    setSessions(prev => [...(prev||[]), {
      id: Date.now(), day, time:"09:00", session:"New session", room:roomName,
      owner:"", type:"Plenary",
      presenterConfirmed:"Not started", activityPlan:"Not started", slides:"Not started",
      roomAV:"Not started", lengthCheck:"Not started", hybrid:"Not started", qualityCheck:"Not started",
      notes:""
    }]);
  };

  const confirmedN = dayEvents.filter(r => r.status==="Confirmed").length;
  const atRiskN    = dayEvents.filter(r => r.status==="At risk").length;

  // Show all contracted rooms — Atlas, Hall d'Expo, all Boardrooms, Jad Mahal
  // Plus any session rooms not already in the list (e.g. Agafay)
  const coreRoomIds = new Set(CONTRACTED_ROOMS.map(r=>r.id));
  const extraRoomIds = dayEvents.map(e=>e.roomId).filter(id => !coreRoomIds.has(id));
  const allRooms = [
    ...CONTRACTED_ROOMS,
    ...extraRoomIds.map(id => ({ id, name:id, type:"Other", notes:"" })),
  ];
  const activeRooms = allRooms.filter(rm =>
    visibleRoomIds.has(rm.id) || dayEvents.some(e => e.roomId===rm.id)
  );
  const roomGroups = [
    { type:"Plenary",    label:"Plenary",        ids: CONTRACTED_ROOMS.filter(r=>r.type==="Plenary").map(r=>r.id) },
    { type:"Exhibition", label:"Expo",            ids: CONTRACTED_ROOMS.filter(r=>r.type==="Exhibition").map(r=>r.id) },
    { type:"Boardroom",  label:"Boardrooms (×8)", ids: CONTRACTED_ROOMS.filter(r=>r.type==="Boardroom").map(r=>r.id) },
    { type:"Dining",     label:"Dining",          ids: CONTRACTED_ROOMS.filter(r=>r.type==="Dining").map(r=>r.id) },
  ];

  return (
    <div>
      {/* Header stats */}
      <div style={{ display:"flex", gap:16, marginBottom:16, alignItems:"center", flexWrap:"wrap" }}>
        {[
          [`${dayEvents.length}`, "sessions", "#3b82f6"],
          [`${confirmedN}`, "confirmed", "#22c55e"],
          [`${atRiskN}`, "at risk", "#ef4444"],
          [`${CONTRACTED_ROOMS.length}`, "rooms contracted", "#64748b"],
        ].map(([v,l,c]) => (
          <div key={l} style={{ display:"flex", alignItems:"center", gap:5 }}>
            <span style={{ fontSize:16, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</span>
            <span style={{ fontSize:11, color:"#64748b" }}>{l}</span>
          </div>
        ))}
        <div style={{ flex:1 }} />
        {/* View toggle */}
        <div style={{ display:"flex", gap:4 }}>
          {[["grid","⊞ Grid"],["list","≡ List"]].map(([m,l]) => (
            <button key={m} onClick={()=>setViewMode(m)}
              style={{ background:viewMode===m?"#1e293b":"#fff", color:viewMode===m?"#fff":"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer", fontWeight:viewMode===m?600:400 }}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Room group toggles */}
      <div style={{ display:"flex", gap:6, marginBottom:12, flexWrap:"wrap", alignItems:"center" }}>
        <span style={{ fontSize:11, color:"#94a3b8", marginRight:2 }}>Show rooms:</span>
        {roomGroups.map(g => {
          const allOn = g.ids.every(id => visibleRoomIds.has(id));
          const someOn = g.ids.some(id => visibleRoomIds.has(id));
          return (
            <button key={g.type} onClick={() => toggleGroup(g.type)}
              style={{
                background:allOn?"#1e293b":someOn?"#f1f5f9":"#fff",
                color:allOn?"#fff":someOn?"#475569":"#94a3b8",
                border:`1px solid ${allOn?"#1e293b":someOn?"#cbd5e1":"#e2e8f0"}`,
                borderRadius:6, padding:"3px 10px", fontSize:11, cursor:"pointer", fontWeight:allOn||someOn?600:400
              }}>
              {g.label}
            </button>
          );
        })}
      </div>

      {/* Day tabs */}
      <div style={{ display:"flex", gap:6, marginBottom:16, borderBottom:"2px solid #e2e8f0", paddingBottom:0 }}>
        {PLANNER_DAYS.map(d => (
          <button key={d.key} onClick={()=>setViewDay(d.key)}
            style={{ background:"transparent", border:"none", borderBottom:viewDay===d.key?"2px solid #0f766e":"2px solid transparent", marginBottom:"-2px", color:viewDay===d.key?"#0f766e":"#64748b", padding:"8px 16px", cursor:"pointer", fontSize:12, fontWeight:viewDay===d.key?700:400 }}>
            {d.label}
            <span style={{ marginLeft:6, background:"#f1f5f9", borderRadius:10, padding:"1px 6px", fontSize:10, color:"#64748b" }}>
              {(sessions||[]).filter(s => s.day === d.key && s.room && ROOM_NAME_TO_ID[s.room]).length}
            </span>
          </button>
        ))}
      </div>

      {/* ── GRID VIEW ── */}
      {viewMode==="grid" && (
        <div style={{ overflowX:"auto" }}>
          <div style={{ display:"grid", gridTemplateColumns:`80px repeat(${activeRooms.length}, minmax(160px, 1fr))`, gap:0, minWidth: 80 + activeRooms.length * 160 }}>

            {/* Room header row */}
            <div style={{ background:"#f8fafc", borderBottom:"2px solid #e2e8f0", padding:"8px 6px", fontSize:10, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em" }}>Time</div>
            {activeRooms.map(rm => {
              const tc = ROOM_TYPE_COLORS[rm.type] || ROOM_TYPE_COLORS["Storage"];
              return (
                <div key={rm.id} style={{ background:"#f8fafc", borderBottom:"2px solid #e2e8f0", borderLeft:"1px solid #e2e8f0", padding:"8px 10px" }}>
                  <div style={{ fontSize:12, fontWeight:700, color:"#1e293b" }}>{rm.name}</div>
                  <div style={{ display:"flex", gap:4, marginTop:3, alignItems:"center" }}>
                    <span style={{ background:tc.bg, color:tc.text, borderRadius:3, padding:"1px 6px", fontSize:9, fontWeight:600 }}>{rm.type}</span>
                    {rm.capTheatre && <span style={{ fontSize:10, color:"#94a3b8" }}>theatre {rm.capTheatre}</span>}
                  </div>
                </div>
              );
            })}

            {/* Time slots — generate 07:00–22:00 in 30-min increments */}
            {Array.from({length:31}, (_,i) => {
              const totalMins = 7*60 + i*30;
              const hh = String(Math.floor(totalMins/60)).padStart(2,"0");
              const mm = String(totalMins%60).padStart(2,"0");
              const slot = `${hh}:${mm}`;
              const slotEvents = dayEvents.filter(e => e.time===slot);
              const isHour = mm==="00";
              return [
                // Time label
                <div key={`t${slot}`} style={{ background: isHour?"#f8fafc":"#fff", borderBottom:"1px solid #f1f5f9", borderRight:"1px solid #e2e8f0", padding:"4px 6px", fontSize:10, fontFamily:"monospace", color: isHour?"#475569":"#cbd5e1", fontWeight:isHour?600:400, minHeight:32, display:"flex", alignItems:"flex-start", paddingTop:6 }}>
                  {isHour ? slot : ""}
                </div>,
                // Room cells
                ...activeRooms.map(rm => {
                  const ev = dayEvents.find(e => e.roomId===rm.id && e.time===slot);
                  // Block individual Atlas rooms when atlas1234 is in use at this slot
                  const atlasBlocked = ["atlas1","atlas2","atlas3","atlas4"].includes(rm.id)
                    && dayEvents.some(e => e.roomId==="atlas1234" && e.time===slot);
                  const sc = ev ? (EVENT_STATUS_C[ev.status]||EVENT_STATUS_C["Not started"]) : null;
                  const isFlashing = blockedFlash?.roomId===rm.id && blockedFlash?.slot===slot;
                  const isDragOverThis = dragOver?.roomId===rm.id && dragOver?.slot===slot && dragging;
                  const isDragOverBlocked = isDragOverThis && dragOver?.blocked;
                  return (
                    <div key={`${rm.id}${slot}`}
                      onDragOver={e => handleDragOver(e, rm.id, slot, atlasBlocked)}
                      onDrop={e => handleDrop(e, rm.id, slot, atlasBlocked)}
                      onDragLeave={() => setDragOver(null)}
                      style={{ borderBottom:"1px solid #f1f5f9", borderLeft:"1px solid #e2e8f0", minHeight:32,
                        background: isFlashing ? "#fee2e2"
                          : atlasBlocked ? "#f1f5f9"
                          : isDragOverBlocked ? "#fff1f2"
                          : isDragOverThis ? "#eff6ff"
                          : isHour?"#fafafa":"#fff",
                        outline: isFlashing ? "2px solid #ef4444"
                          : isDragOverBlocked ? "2px solid #fca5a5"
                          : isDragOverThis ? "2px solid #3b82f6" : "none",
                        outlineOffset:"-2px",
                        cursor: atlasBlocked && dragging ? "not-allowed" : "default",
                        padding:ev?"0":"0", position:"relative", transition:"background 0.1s" }}>
                      {atlasBlocked && !ev && (
                        <div style={{ width:"100%", height:"100%", minHeight:32, display:"flex", alignItems:"center", justifyContent:"center" }}>
                          <span style={{ fontSize:9, color: isDragOverBlocked ? "#ef4444" : "#cbd5e1", letterSpacing:"0.06em", textTransform:"uppercase", userSelect:"none", fontWeight: isDragOverBlocked ? 700 : 400 }}>
                            {isDragOverBlocked ? "🚫 blocked" : "in use"}
                          </span>
                        </div>
                      )}
                      {ev && (
                        <div
                          draggable
                          onDragStart={e => handleDragStart(e, ev)}
                          onDragEnd={handleDragEnd}
                          style={{ margin:2, background: dragging?.id===ev.id ? "#dbeafe" : sc.bg,
                            border:`1px solid ${dragging?.id===ev.id ? "#3b82f6" : sc.dot+"55"}`,
                            borderRadius:5, padding:"4px 8px",
                            cursor:"grab", opacity: dragging?.id===ev.id ? 0.6 : 1,
                            transition:"opacity 0.15s" }}>
                          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:4 }}>
                            <span style={{ fontSize:11, fontWeight:600, color: dragging?.id===ev.id ? "#1e40af" : sc.text, lineHeight:1.3 }}>
                              {ev.event||"(unnamed)"}
                            </span>
                            <button onClick={()=>del(ev.id)} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:11, padding:0, lineHeight:1, flexShrink:0 }}>✕</button>
                          </div>
                          {ev.owner && <div style={{ fontSize:10, color:"#64748b", marginTop:2 }}>{ev.owner}</div>}
                          <div style={{ marginTop:3 }}>
                            <select value={ev.status} onChange={e=>upd(ev.id,"status",e.target.value)}
                              style={{ background:"transparent", border:"none", fontSize:9, color: dragging?.id===ev.id ? "#1e40af" : sc.text, fontWeight:600, cursor:"pointer", outline:"none", padding:0 }}>
                              {EVENT_STATUSES.map(s=><option key={s} value={s}>{s}</option>)}
                            </select>
                          </div>
                        </div>
                      )}
                      {!ev && !atlasBlocked && (
                        <div onClick={()=>add(rm.id, viewDay)} title={`Add event at ${slot} in ${rm.name}`}
                          style={{ width:"100%", height:"100%", minHeight:32, cursor:"pointer", opacity:0 }}
                          onMouseEnter={e=>e.currentTarget.style.opacity="1"}
                          onMouseLeave={e=>e.currentTarget.style.opacity="0"}>
                          <div style={{ fontSize:16, color:"#e2e8f0", textAlign:"center", lineHeight:"32px" }}>+</div>
                        </div>
                      )}
                    </div>
                  );
                })
              ];
            }).flat()}
          </div>
        </div>
      )}

      {/* ── LIST VIEW ── */}
      {viewMode==="list" && (
        <div>
          {CONTRACTED_ROOMS.map(rm => {
            const roomEvents = dayEvents.filter(e => e.roomId===rm.id);
            const tc = ROOM_TYPE_COLORS[rm.type] || ROOM_TYPE_COLORS["Storage"];
            return (
              <div key={rm.id} style={{ marginBottom:16, background:"#fff", borderRadius:8, border:"1px solid #e2e8f0", overflow:"hidden", boxShadow:"0 1px 2px #0000000a" }}>
                {/* Room header */}
                <div style={{ background:"#f8fafc", padding:"10px 16px", display:"flex", alignItems:"center", gap:10, borderBottom:"1px solid #e2e8f0" }}>
                  <span style={{ background:tc.bg, color:tc.text, borderRadius:4, padding:"2px 8px", fontSize:10, fontWeight:700 }}>{rm.type}</span>
                  <span style={{ fontSize:13, fontWeight:700, color:"#1e293b" }}>{rm.name}</span>
                  {rm.cap && <span style={{ fontSize:11, color:"#94a3b8" }}>cap {rm.cap}</span>}
                  <div style={{ flex:1 }} />
                  {rm.notes && <span style={{ fontSize:10, color:"#94a3b8", fontStyle:"italic" }}>{rm.notes}</span>}
                </div>
                {/* Events */}
                {roomEvents.length === 0 ? (
                  <div style={{ padding:"10px 16px", color:"#94a3b8", fontSize:12, display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                    <span>No events scheduled</span>
                    <button onClick={()=>add(rm.id, viewDay)} style={{ background:"#f8fafc", border:"1px dashed #cbd5e1", color:"#64748b", borderRadius:6, padding:"3px 10px", fontSize:11, cursor:"pointer" }}>+ Add event</button>
                  </div>
                ) : (
                  <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
                    <THead cols={["Time","Event","Owner","Status","Notes",""]} />
                    <tbody>
                      {roomEvents.sort((a,b)=>a.time.localeCompare(b.time)).map(ev => {
                        const sc = EVENT_STATUS_C[ev.status]||EVENT_STATUS_C["Not started"];
                        return (
                          <tr key={ev.id} style={{ borderBottom:"1px solid #f1f5f9" }}>
                            <td style={{ padding:"7px 10px", fontFamily:"monospace", fontSize:11, color:"#3b82f6", whiteSpace:"nowrap" }}>
                              <TimeInput value={ev.time} onChange={v=>upd(ev.id,"time",v)} />
                            </td>
                            <td style={{ padding:"7px 10px", fontWeight:500, minWidth:180 }}>
                              <EC value={ev.event} onChange={v=>upd(ev.id,"event",v)} />
                            </td>
                            <td style={{ padding:"7px 10px" }}>
                              <OwnerSelect value={ev.owner} onChange={v=>upd(ev.id,"owner",v)} />
                            </td>
                            <td style={{ padding:"7px 8px" }}>
                              <select value={ev.status} onChange={e=>upd(ev.id,"status",e.target.value)}
                                style={{ background:sc.bg, color:sc.text, border:`1px solid ${sc.dot}55`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 6px", cursor:"pointer", outline:"none" }}>
                                {EVENT_STATUSES.map(s=><option key={s} value={s}>{s}</option>)}
                              </select>
                            </td>
                            <td style={{ padding:"7px 10px" }}><EC value={ev.notes} onChange={v=>upd(ev.id,"notes",v)} /></td>
                            <td style={{ padding:"7px 6px" }}><button onClick={()=>del(ev.id)} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button></td>
                          </tr>
                        );
                      })}
                      <tr>
                        <td colSpan={6} style={{ padding:"6px 10px" }}>
                          <button onClick={()=>add(rm.id, viewDay)} style={{ background:"#f8fafc", border:"1px dashed #cbd5e1", color:"#64748b", borderRadius:6, padding:"3px 10px", fontSize:11, cursor:"pointer" }}>+ Add event</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AgendaHealthTracker() {
  const [sessions, setSessions] = useSharedState(KEYS.ahtSess, AHT_SESSIONS);
  const [ros, setRos]           = useSharedState(KEYS.ros, INITIAL_ROS);
  const [supplies, setSupplies] = useSharedState(KEYS.ahtSupplies, AHT_SUPPLIES_SEED);
  const [shoulderEvents]        = useSharedState(KEYS.events, []);
  const [people]                = useSharedState(KEYS.rooms, INITIAL_ROOMS_SEED);
  const [activeGroup, setActiveGroup] = useState("agenda");
  const [filterDay, setFilterDay] = useState("All");
  const [search, setSearch] = useState("");

  // Map a date string to the nearest AHT day key.
  // Handles ISO format (2027-02-01), natural language ("Mon 1 Feb 2027"), or partial.
  const datesToAHTDay = (dates) => {
    if (!dates) return "Day 0 (Mon 1)";
    const d = dates.toLowerCase();
    // ISO date: 2027-02-04 → Day 3, 2027-02-03 → Day 2, etc.
    if (/2027-02-04/.test(d)) return "Day 3 (Thu 4)";
    if (/2027-02-03/.test(d)) return "Day 2 (Wed 3)";
    if (/2027-02-02/.test(d)) return "Day 1 (Tue 2)";
    if (/2027-02-01/.test(d)) return "Day 0 (Mon 1)";
    // Natural language
    if (d.includes("4 feb") || d.includes("thu 4") || d.includes("thursday")) return "Day 3 (Thu 4)";
    if (d.includes("3 feb") || d.includes("wed 3") || d.includes("wednesday")) return "Day 2 (Wed 3)";
    if (d.includes("2 feb") || d.includes("tue 2") || d.includes("tuesday"))  return "Day 1 (Tue 2)";
    return "Day 0 (Mon 1)";
  };

  // Derive read-only shoulder sessions from shoulder event agendas.
  // These are merged into the view but stored separately (not in ahtSess).
  const shoulderSessions = (shoulderEvents || []).flatMap(ev => {
    const agenda = (ev.pre?.agenda || []);
    const eventLevelDay = datesToAHTDay(ev.pre?.overview?.dates);
    const eventName = ev.pre?.overview?.eventName || ev.name;
    return agenda.map(s => ({
      ...s,
      id: `shoulder-${ev.id}-${s.id}`,
      // Use per-session date if set, otherwise fall back to event-level date
      day: s.date ? datesToAHTDay(s.date) : eventLevelDay,
      session: s.session,
      room: s.room || "TBC",
      owner: s.owner || "",
      type: "Shoulder Event",
      shoulderEventName: eventName,
      isShoulderSession: true,
      // AHT health fields — all N/A since shoulder events manage their own tracking
      presenterConfirmed:"N/A", activityPlan:"N/A", slides:"N/A",
      roomAV:"N/A", lengthCheck:"N/A", hybrid:"N/A", qualityCheck:"N/A",
    }));
  });

  // Combined view: main sessions + shoulder sessions (shoulder sessions are read-only in AHT)
  const allSessions = [...(sessions||[]), ...shoulderSessions];

  // Sync: when a session changes time/day/name/owner, push to linked ROS items
  const setSessionsWithSync = (newSessions) => {
    setSessions(prev => {
      const next = typeof newSessions === "function" ? newSessions(prev) : newSessions;
      setRos(rosPrev => (rosPrev||[]).map(r => {
        if (!r.linkedSessionId) return r;
        const sess = next.find(s => s.id === r.linkedSessionId);
        if (!sess) return r;
        const old  = (prev||[]).find(s => s.id === r.linkedSessionId);
        if (!old)  return r;
        let updated = {...r};
        if (old.time    !== sess.time)    updated.time    = sess.time;
        if (old.session !== sess.session) updated.event   = sess.session;
        if (old.owner   !== sess.owner)   updated.people  = sess.owner;
        if (old.day     !== sess.day)     updated.day     = AHT_TO_ROS_DAY[sess.day] || updated.day;
        return updated;
      }));
      return next;
    });
  };

  // Allow agenda section to push a new linked ROS item
  const addRosFromSession = (sess) => {
    const newItem = {
      id: Date.now(),
      day: AHT_TO_ROS_DAY[sess.day] || "Day 1 (Tue 2 Feb)",
      time: sess.time,
      event: sess.session,
      people: sess.owner || "",
      category: "Programme",
      notes: sess.notes || "",
      linkedSessionId: sess.id,
    };
    setRos(prev => [...(prev||[]), newItem]);
  };

  const health = (row) => {
    const rel = AHT_COLS.filter(f => row[f.key]!=="N/A");
    if (!rel.length) return "N/A";
    if (rel.some(f => row[f.key]==="At risk")) return "At risk";
    const done = rel.filter(f => row[f.key]==="Complete").length;
    if (done===rel.length) return "Complete";
    if (done/rel.length >= 0.5) return "In progress";
    return "Not started";
  };

  // Stats count only main sessions (shoulder sessions are all N/A)
  const complete = sessions.filter(s=>health(s)==="Complete").length;
  const atRisk   = sessions.filter(s=>health(s)==="At risk").length;
  const inProg   = sessions.filter(s=>health(s)==="In progress").length;
  const total    = sessions.length;
  const shoulderCount = shoulderSessions.length;

  const currentGroup = AHT_GROUPS.find(g=>g.label===activeGroup);

  return (
    <div>
      {/* Overall stats bar */}
      <div style={{ display:"flex", gap:20, marginBottom:16, alignItems:"center", flexWrap:"wrap", paddingBottom:12, borderBottom:"1px solid #e2e8f0" }}>
        {[[`${complete}/${total}`,"Sessions ready","#22c55e"],[`${inProg}`,"In progress","#f59e0b"],[`${atRisk}`,"At risk","#ef4444"],[`${total-complete-inProg-atRisk}`,"Not started","#94a3b8"]].map(([v,l,c])=>(
          <div key={l} style={{ display:"flex", alignItems:"center", gap:5 }}>
            <span style={{ fontSize:16, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</span>
            <span style={{ fontSize:11, color:"#64748b" }}>{l}</span>
          </div>
        ))}
        {shoulderCount > 0 && (
          <div style={{ display:"flex", alignItems:"center", gap:5 }}>
            <span style={{ fontSize:16, fontWeight:700, color:"#f59e0b", fontFamily:"monospace" }}>{shoulderCount}</span>
            <span style={{ fontSize:11, color:"#64748b" }}>shoulder sessions</span>
          </div>
        )}
        <ProgressBar done={complete} total={total} />
      </div>

      {/* Sidebar layout */}
      <div style={{ display:"flex", gap:0, alignItems:"flex-start" }}>
        <div style={{ width:160, flexShrink:0, background:"#eef2ff", borderRight:"1px solid #c7d2fe", borderRadius:"8px 0 0 8px", padding:"8px 0", minHeight:300 }}>
          {AHT_SIDEBAR.map(tab=>{
            const isActive = activeGroup===tab.k;
            return (
              <button key={tab.k} onClick={()=>setActiveGroup(tab.k)}
                style={{ display:"flex", alignItems:"center", gap:8, width:"100%", background:isActive?"#4f46e5":"transparent", color:isActive?"#fff":"#4338ca", border:"none", borderLeft:isActive?"3px solid #312e81":"3px solid transparent", padding:"9px 14px", cursor:"pointer", fontSize:12, fontWeight:isActive?600:400, textAlign:"left", transition:"all 0.15s" }}>
                <span style={{ fontSize:11, opacity:0.8 }}>{tab.i}</span>{tab.l}
              </button>
            );
          })}
        </div>
        <div style={{ flex:1, padding:"20px 24px", minWidth:0, background:"#fff", borderRadius:"0 8px 8px 0", border:"1px solid #e2e8f0", borderLeft:"none" }}>
          {/* Agenda overview: editable main sessions only; shoulder sessions visible via allSessions in daily/room views */}
          {activeGroup==="agenda" && <AgendaOverviewSection sessions={sessions} setSessions={setSessionsWithSync} ros={ros} addRosFromSession={addRosFromSession} />}
          {activeGroup==="supplies" && <SuppliesSection
            data={supplies} setData={setSupplies}
            attendeeCount={(people||[]).filter(p=>!REMOVE_FROM_ROOMING.has(p.attendanceStatus||"Invited")).length}
            sessionCount={(sessions||[]).length}
          />}
          {activeGroup==="comms" && <AHTCommsSection />}
          {activeGroup==="rooms" && <RoomPlannerSection sessions={allSessions} setSessions={setSessionsWithSync} />}
          {currentGroup && activeGroup!=="agenda" && activeGroup!=="supplies" && activeGroup!=="comms" && activeGroup!=="rooms" && (
            <AHTGroupView
              sessions={sessions}
              setSessions={setSessionsWithSync}
              group={currentGroup}
              filterDay={filterDay}
              setFilterDay={setFilterDay}
              search={search}
              setSearch={setSearch}
              health={health}
            />
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Shoulder Events tracker ─────────────────────────────────────────────────

const PLACEHOLDER_NAMES = ["Africa Team Day","MESA Team Day","LAC Team Day","APAC Team Day","Europe Team Day","North America Team Day"];

function makeBlankEvent(name) {
  const blankPhase = {
    overview: { eventName:name, dates:"", location:"Kenzi Rose Garden, Marrakesh", capacity:"", status:"Planning", registrationDeadline:"" },
    agenda: [],
    beo: { meetingType:"Full day", teamDinner:"No", headcount:"", dinnerVenue:"", dinnerNotes:"", coffeeBreaks:2, lunchIncluded:true, notes:"", customItems:[] },
    supplies: [],
    budget: [],
    milestones: [],
    tasks: [],
    comms: [],
    attendees: [],
  };
  return { id: Date.now() + Math.random(), name, pre: { ...blankPhase, overview:{...blankPhase.overview} }, post: { ...blankPhase, overview:{ completedDate:"", finalHeadcount:"", finalBudget:"", npsScore:"", status:"Pending", nextRetreat:"" } } };
}

const SEED_EVENT = {
  id: 1,
  name: "Africa Team Day",
  pre: {
    overview: { eventName:"Africa Team Day", dates:"Mon 1 Feb 2027", location:"Kenzi Rose Garden, Marrakesh", capacity:"30", status:"Planning", registrationDeadline:"2026-12-01" },
    agenda: [
      { id:1, time:"09:00", session:"Welcome & introductions", room:"Atlas 1", owner:"", notes:"" },
      { id:2, time:"09:30", session:"Team priorities — 2027", room:"Atlas 1", owner:"", notes:"" },
      { id:3, time:"11:00", session:"Working session", room:"Atlas 1", owner:"", notes:"" },
      { id:4, time:"12:30", session:"Lunch", room:"TBC", owner:"", notes:"" },
      { id:5, time:"14:00", session:"Afternoon workshop", room:"Atlas 1", owner:"", notes:"" },
      { id:6, time:"16:00", session:"Close & next steps", room:"Atlas 1", owner:"", notes:"" },
    ],
    budget: [],
    milestones: [
      { id:1, milestone:"Confirm attendee list", owner:"Becka Nordstrom", deadline:"2026-10-01", status:"Not started", notes:"" },
      { id:2, milestone:"Book venue space with Kenzi", owner:"Becka Nordstrom", deadline:"2026-10-15", status:"Not started", notes:"" },
      { id:3, milestone:"Send save the date to team", owner:"Becka Nordstrom", deadline:"2026-11-01", status:"Not started", notes:"" },
    ],
    tasks: [
      { id:1, task:"Draft agenda", owner:"Becka Nordstrom", deadline:"2026-11-15", priority:"High", status:"Not started", notes:"" },
      { id:2, task:"Arrange catering", owner:"Becka Nordstrom", deadline:"2026-12-01", priority:"Medium", status:"Not started", notes:"" },
    ],
    comms: [],
    attendees: [],
  },
  post: {
    overview: { completedDate:"", finalHeadcount:"", finalBudget:"", npsScore:"", status:"Pending", nextRetreat:"" },
    agenda: [], supplies: [], budget: [], milestones: [], tasks: [], comms: [], attendees: [],
  },
};

// ─── Supplies Order ───────────────────────────────────────────────────────────

const SUPPLY_STATUSES = ["To order","Ordered","Received","Cancelled"];
const SUPPLY_STATUS_C = {
  "To order":  { bg:"#f1f5f9", text:"#475569", dot:"#cbd5e1" },
  "Ordered":   { bg:"#fffbeb", text:"#92400e", dot:"#f59e0b" },
  "Received":  { bg:"#f0fdf4", text:"#166534", dot:"#22c55e" },
  "Cancelled": { bg:"#fef2f2", text:"#991b1b", dot:"#ef4444" },
};
const SUPPLY_CATEGORIES = ["All","Materials","AV","Other"];

const AHT_SUPPLIES_SEED = [
  {id:1, category:"Materials", item:"Brown Paper",               qty:"26", status:"To order", owner:"Becka Nordstrom", notes:"Sheets. One per session room."},
  {id:2, category:"Materials", item:"Stickies",                  qty:"52", status:"To order", owner:"Becka Nordstrom", notes:"Packs. Two packs per session room."},
  {id:3, category:"Materials", item:"Dots",                      qty:"26", status:"To order", owner:"Becka Nordstrom", notes:"Sheets. One per session room."},
  {id:4, category:"Materials", item:"Tape",                      qty:"26", status:"To order", owner:"Becka Nordstrom", notes:"Rolls. One per session room. Auto-added with Brown Paper."},
  {id:5, category:"Materials", item:"Markers",                   qty:"305",status:"To order", owner:"Becka Nordstrom", notes:"Markers. Attendees + 5 spares."},
  {id:6, category:"AV",        item:"Hybrid joiner or presenter",qty:"26", status:"To order", owner:"Mia",            notes:"One per session requiring hybrid/remote joining."},
];

// Master supply item catalogue — the 6 standard DA facilitation items
// qtyRule: "per-attendee" | "per-session" | "fixed" | "manual"
const SUPPLY_ITEMS_MASTER = [
  { category:"Materials", item:"Brown Paper",              qtyRule:"per-session",  qtyFn:(_,s)=>String(s||0),                   notes:"Sheets. One per session room." },
  { category:"Materials", item:"Stickies",                 qtyRule:"per-session",  qtyFn:(_,s)=>String(s*2||0),                 notes:"Packs. Two packs per session room." },
  { category:"Materials", item:"Dots",                     qtyRule:"per-session",  qtyFn:(_,s)=>String(s||0),                   notes:"Sheets. One sheet per session room." },
  { category:"Materials", item:"Tape",                     qtyRule:"per-session",  qtyFn:(_,s)=>String(s||0),                   notes:"Rolls. One per session room. Auto-added with Brown Paper." },
  { category:"Materials", item:"Markers",                  qtyRule:"per-attendee", qtyFn:(a)=>String((a||0)+5),                 notes:`Markers. Attendees + 5 spares.` },
  { category:"AV",        item:"Hybrid joiner or presenter",qtyRule:"per-session", qtyFn:(_,s)=>String(s||0),                   notes:"One per session requiring hybrid/remote joining." },
];

const SUPPLY_ITEM_OPTIONS = ["(custom item)", ...SUPPLY_ITEMS_MASTER.map(i=>i.item)];

function SuppliesSection({ data, setData, attendeeCount=0, sessionCount=0 }) {
  const items = data || [];

  const upd = (id, f, v) => setData(prev => (prev||[]).map(r => r.id===id ? {...r,[f]:v} : r));
  const del = (id) => setData(prev => (prev||[]).filter(r => r.id!==id));

  const selectItem = (id, itemName) => {
    if (itemName === "(custom item)") { upd(id, "item", ""); return; }
    const master = SUPPLY_ITEMS_MASTER.find(m => m.item === itemName);
    if (!master) { upd(id, "item", itemName); return; }
    const autoQty = master.qtyFn(attendeeCount, sessionCount);
    setData(prev => {
      let next = (prev||[]).map(r => r.id===id
        ? { ...r, item: master.item, category: master.category, qty: autoQty, notes: master.notes }
        : r
      );
      // Auto-add Tape when Brown Paper is selected (if not already in the list)
      if (itemName === "Brown Paper" && !next.some(r => r.item === "Tape")) {
        const tapeMaster = SUPPLY_ITEMS_MASTER.find(m => m.item === "Tape");
        next = [...next, {
          id: Date.now()+1, category:"Materials", item:"Tape",
          qty: tapeMaster ? tapeMaster.qtyFn(attendeeCount, sessionCount) : String(sessionCount||0),
          status:"To order", owner:"", notes: tapeMaster?.notes || "Rolls.", _autoAdded:true,
        }];
      }
      return next;
    });
  };

  const recalcQty = (id) => {
    const row = items.find(r => r.id === id);
    if (!row) return;
    const master = SUPPLY_ITEMS_MASTER.find(m => m.item === row.item);
    if (!master) return;
    upd(id, "qty", master.qtyFn(attendeeCount, sessionCount));
  };

  const add = () => setData(prev => [...(prev||[]), {
    id: Date.now(), category:"Other", item:"", qty:"", status:"To order", owner:"", notes:""
  }]);

  const [filterCat, setFilterCat] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");

  const filtered = items.filter(r =>
    (filterCat==="All" || r.category===filterCat) &&
    (filterStatus==="All" || r.status===filterStatus)
  );

  const toOrder  = items.filter(r=>r.status==="To order").length;
  const ordered  = items.filter(r=>r.status==="Ordered").length;
  const received = items.filter(r=>r.status==="Received").length;
  const autoItems = items.filter(r => SUPPLY_ITEMS_MASTER.find(m=>m.item===r.item));

  return (
    <div>
      {/* Stats */}
      <div style={{ display:"flex", gap:16, marginBottom:14, alignItems:"center", flexWrap:"wrap" }}>
        {[[`${toOrder}`,"To order","#94a3b8"],[`${ordered}`,"Ordered","#f59e0b"],[`${received}/${items.length}`,"Received","#22c55e"]].map(([v,l,c])=>(
          <div key={l} style={{ display:"flex", alignItems:"center", gap:5 }}>
            <span style={{ fontSize:16, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</span>
            <span style={{ fontSize:11, color:"#64748b" }}>{l}</span>
          </div>
        ))}
        <ProgressBar done={received} total={items.length} color="#22c55e" />
        {attendeeCount > 0 && (
          <span style={{ fontSize:11, color:"#64748b", marginLeft:4 }}>
            · <span style={{ fontWeight:600, color:"#3b82f6" }}>{attendeeCount}</span> attendees
            {sessionCount > 0 && <>, <span style={{ fontWeight:600, color:"#7c3aed" }}>{sessionCount}</span> sessions</>}
          </span>
        )}
        {autoItems.length > 0 && attendeeCount > 0 && (
          <button onClick={() => autoItems.forEach(r => recalcQty(r.id))}
            style={{ background:"#eff6ff", color:"#1e40af", border:"1px solid #bfdbfe", borderRadius:6, padding:"3px 10px", fontSize:11, cursor:"pointer", fontWeight:600, marginLeft:"auto" }}>
            ↺ Recalc all qty
          </button>
        )}
      </div>

      {/* Filters */}
      <div style={{ display:"flex", gap:6, marginBottom:12, flexWrap:"wrap", alignItems:"center" }}>
        {SUPPLY_CATEGORIES.map(c=>(
          <button key={c} onClick={()=>setFilterCat(c)}
            style={{ background:filterCat===c?"#1e293b":"#fff", color:filterCat===c?"#fff":"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"3px 10px", fontSize:11, cursor:"pointer", fontWeight:filterCat===c?600:400 }}>
            {c}
          </button>
        ))}
        <div style={{ borderLeft:"1px solid #e2e8f0", height:18 }} />
        {["All",...SUPPLY_STATUSES].map(s=>{
          const sc = SUPPLY_STATUS_C[s]||{bg:"#1e293b",text:"#fff"};
          const isActive = filterStatus===s;
          return (
            <button key={s} onClick={()=>setFilterStatus(s)}
              style={{ background:isActive?(s==="All"?"#1e293b":sc.bg):"#fff", color:isActive?(s==="All"?"#fff":sc.text):"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"3px 10px", fontSize:11, cursor:"pointer", fontWeight:isActive?600:400 }}>
              {s}
            </button>
          );
        })}
        <button onClick={add} style={{ marginLeft:"auto", background:"#3b82f6", color:"#fff", border:"none", borderRadius:6, padding:"4px 12px", fontSize:11, fontWeight:600, cursor:"pointer" }}>
          + Add item
        </button>
      </div>

      {/* Table */}
      <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
        <THead cols={["Category","Item","Qty","Status","Owner","Notes",""]} />
        <tbody>{filtered.map((row,i)=>{
          const sc = SUPPLY_STATUS_C[row.status]||SUPPLY_STATUS_C["To order"];
          const master = SUPPLY_ITEMS_MASTER.find(m=>m.item===row.item);
          const isCustom = !master;
          const autoQty = master ? master.qtyFn(attendeeCount, sessionCount) : null;
          const qtyMismatch = autoQty && row.qty !== autoQty;
          return (
            <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background:i%2===0?"#fff":"#fafafa" }}>
              <td style={{ padding:"6px 8px" }}>
                <select value={row.category||"Other"} onChange={e=>upd(row.id,"category",e.target.value)}
                  style={{ background:"transparent", border:"none", fontSize:11, color:"#475569", cursor:"pointer", outline:"none" }}>
                  {SUPPLY_CATEGORIES.filter(c=>c!=="All").map(c=><option key={c} value={c}>{c}</option>)}
                </select>
              </td>
              <td style={{ padding:"6px 8px", fontWeight:500, minWidth:180 }}>
                <select
                  value={row.item && SUPPLY_ITEM_OPTIONS.includes(row.item) ? row.item : "(custom item)"}
                  onChange={e => selectItem(row.id, e.target.value)}
                  style={{ background:"transparent", border:"none", fontSize:11, color:"#1e293b", cursor:"pointer", outline:"none", width:"100%", maxWidth:200 }}>
                  {SUPPLY_ITEM_OPTIONS.map(o=><option key={o} value={o}>{o}</option>)}
                </select>
                {isCustom && (
                  <input value={row.item||""} onChange={e=>upd(row.id,"item",e.target.value)}
                    placeholder="Custom item name…"
                    style={{ border:"1px solid #e2e8f0", borderRadius:4, padding:"2px 6px", fontSize:11, color:"#1e293b", background:"#f8fafc", outline:"none", width:"100%", marginTop:2 }} />
                )}
              </td>
              <td style={{ padding:"6px 8px", width:80 }}>
                <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                  <EC value={row.qty} onChange={v=>upd(row.id,"qty",v)} mono />
                  {qtyMismatch && (
                    <button onClick={()=>recalcQty(row.id)} title={`Auto-qty is ${autoQty} — click to update`}
                      style={{ background:"#eff6ff", color:"#1e40af", border:"1px solid #bfdbfe", borderRadius:3, fontSize:9, padding:"1px 4px", cursor:"pointer", flexShrink:0, fontWeight:600 }}>
                      {autoQty}↑
                    </button>
                  )}
                </div>
              </td>
              <td style={{ padding:"6px 6px" }}>
                <select value={row.status} onChange={e=>upd(row.id,"status",e.target.value)}
                  style={{ background:sc.bg, color:sc.text, border:`1px solid ${sc.dot}55`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 5px", cursor:"pointer", outline:"none" }}>
                  {SUPPLY_STATUSES.map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}</option>)}
                </select>
              </td>
              <td style={{ padding:"6px 8px" }}><OwnerSelect value={row.owner||""} onChange={v=>upd(row.id,"owner",v)} /></td>
              <td style={{ padding:"6px 8px" }}><EC value={row.notes} onChange={v=>upd(row.id,"notes",v)} /></td>
              <td style={{ padding:"6px 6px" }}>
                <button onClick={()=>del(row.id)} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button>
              </td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

function ShoulderAgendaSection({ data, setData, eventName }) {
  const items = data || [];
  const upd = (id, f, v) => setData(items.map(r => r.id===id ? {...r,[f]:v} : r));
  const del = (id) => setData(items.filter(r => r.id!==id));
  const add = () => setData([...items, {
    id: Date.now(), date:"", time:"09:00", session:"New session", room:"TBC", owner:"", notes:""
  }]);

  const [dragId, setDragId]     = useState(null);
  const [dragOver, setDragOver] = useState(null);

  const sorted = [...items].sort((a,b) => {
    const da = a.date||"", db = b.date||"";
    if (da !== db) return da.localeCompare(db);
    return (a.time||"").localeCompare(b.time||"");
  });

  const handleDragStart = (e, id) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e, id) => {
    e.preventDefault();
    if (id !== dragId) setDragOver(id);
  };

  const handleDrop = (e, targetId) => {
    e.preventDefault();
    if (!dragId || dragId === targetId) { setDragId(null); setDragOver(null); return; }
    const src = items.find(r => r.id === dragId);
    const tgt = items.find(r => r.id === targetId);
    if (!src || !tgt) { setDragId(null); setDragOver(null); return; }
    // Swap times (and dates if different) so drop re-sorts to the target position
    setData(items.map(r => {
      if (r.id === dragId)    return { ...r, date: tgt.date, time: tgt.time + "a" };
      if (r.id === targetId) return { ...r, date: src.date, time: src.time + "b" };
      return r;
    }));
    // Normalise time suffixes
    setTimeout(() => setData(prev =>
      (prev||[]).map(r => ({ ...r, time: (r.time||"").replace(/[ab]$/,"") }))
    ), 50);
    setDragId(null);
    setDragOver(null);
  };

  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:14 }}>
        <span style={{ fontSize:12, color:"#64748b" }}>{items.length} session{items.length!==1?"s":""}</span>
        <span style={{ fontSize:11, color:"#94a3b8" }}>· drag rows to reorder</span>
        <div style={{ flex:1 }} />
        <button onClick={add}
          style={{ background:"#f59e0b", color:"#fff", border:"none", borderRadius:6, padding:"5px 12px", fontSize:11, fontWeight:600, cursor:"pointer" }}>
          + Add session
        </button>
      </div>
      {items.length === 0 ? (
        <div style={{ color:"#94a3b8", fontSize:13, padding:"24px 0", textAlign:"center" }}>
          No sessions yet — click + Add session to build the agenda
        </div>
      ) : (
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
          <THead cols={["","Date","Time","Session","Room","Owner","Notes",""]} />
          <tbody>{sorted.map((row, i) => {
            const isDragging = dragId === row.id;
            const isOver     = dragOver === row.id;
            return (
              <tr key={row.id}
                draggable
                onDragStart={e => handleDragStart(e, row.id)}
                onDragOver={e => handleDragOver(e, row.id)}
                onDrop={e => handleDrop(e, row.id)}
                onDragEnd={() => { setDragId(null); setDragOver(null); }}
                style={{
                  borderBottom:"1px solid #f1f5f9",
                  background: isDragging?"#f5f3ff" : isOver?"#ede9fe" : i%2===0?"#fff":"#fafafa",
                  opacity: isDragging ? 0.5 : 1,
                  boxShadow: isOver ? "inset 0 -2px 0 #7c3aed" : "none",
                  transition:"all 0.1s",
                }}>
                {/* Drag handle */}
                <td style={{ padding:"7px 6px", width:20, cursor:"grab", color:"#cbd5e1", textAlign:"center", userSelect:"none" }}>⠿</td>
                <td style={{ padding:"7px 10px", width:120 }}>
                  <EC value={row.date||""} onChange={v=>upd(row.id,"date",v)} type="date" />
                </td>
                <td style={{ padding:"7px 10px", width:80 }}>
                  <TimeInput value={row.time} onChange={v=>upd(row.id,"time",v)} />
                </td>
                <td style={{ padding:"7px 10px", minWidth:160, fontWeight:500 }}>
                  <EC value={row.session} onChange={v=>upd(row.id,"session",v)} />
                </td>
                <td style={{ padding:"7px 10px" }}>
                  <EC value={row.room} onChange={v=>upd(row.id,"room",v)} options={ROOM_OPTIONS} />
                </td>
                <td style={{ padding:"7px 10px" }}>
                  <OwnerSelect value={row.owner||""} onChange={v=>upd(row.id,"owner",v)} />
                </td>
                <td style={{ padding:"7px 10px" }}>
                  <EC value={row.notes} onChange={v=>upd(row.id,"notes",v)} />
                </td>
                <td style={{ padding:"7px 8px" }}>
                  <button onClick={()=>del(row.id)} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button>
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      )}
    </div>
  );
}

function ShoulderOverviewSection({ overview, setOverview, agenda }) {
  // Derive date range from agenda items that have a date set
  const agendaDates = (agenda||[]).map(s=>s.date).filter(Boolean).sort();
  const derivedDates = agendaDates.length === 0
    ? ""
    : agendaDates.length === 1
      ? formatShortDate(agendaDates[0])
      : `${formatShortDate(agendaDates[0])} – ${formatShortDate(agendaDates[agendaDates.length-1])}`;

  function formatShortDate(iso) {
    if (!iso) return "";
    const [,m,d] = iso.split("-");
    const months = ["","Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return `${parseInt(d,10)} ${months[parseInt(m,10)]} 2027`;
  }

  const fields = [
    ["eventName","Event Name"],
    ["location","Location"],
    ["capacity","Capacity"],
    ["status","Status"],
    ["registrationDeadline","Registration Deadline"],
  ];

  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14, marginBottom:14 }}>

        {/* Dates — derived from agenda, read-only */}
        <div style={{ background:"#f0fdf4", borderRadius:8, padding:"12px 16px", border:"1px solid #bbf7d0" }}>
          <div style={{ fontSize:10, letterSpacing:"0.1em", color:"#64748b", textTransform:"uppercase", marginBottom:4 }}>
            Dates
            <span style={{ marginLeft:6, fontSize:9, color:"#22c55e", fontWeight:600, textTransform:"none", letterSpacing:0 }}>
              ← from Agenda tab
            </span>
          </div>
          <div style={{ fontSize:12, color: derivedDates?"#15803d":"#94a3b8", fontWeight:derivedDates?600:400 }}>
            {derivedDates || "Add dates in Agenda tab"}
          </div>
        </div>

        {/* DA Contact */}
        <div style={{ background:"#f8fafc", borderRadius:8, padding:"12px 16px", border:"1px solid #e2e8f0" }}>
          <div style={{ fontSize:10, letterSpacing:"0.1em", color:"#64748b", textTransform:"uppercase", marginBottom:4 }}>DA Contact</div>
          <OwnerSelect value={overview.daContact||""} onChange={v=>setOverview({...overview,daContact:v})} />
        </div>

        {/* Standard fields */}
        {fields.map(([key,label]) => (
          <div key={key} style={{ background:"#f8fafc", borderRadius:8, padding:"12px 16px", border:"1px solid #e2e8f0" }}>
            <div style={{ fontSize:10, letterSpacing:"0.1em", color:"#64748b", textTransform:"uppercase", marginBottom:4 }}>{label}</div>
            <EC value={overview[key]||""} onChange={v=>setOverview({...overview,[key]:v})} />
          </div>
        ))}
      </div>
      <div style={{ background:"#f8fafc", borderRadius:8, padding:"12px 16px", border:"1px solid #e2e8f0" }}>
        <div style={{ fontSize:10, letterSpacing:"0.1em", color:"#64748b", textTransform:"uppercase", marginBottom:4 }}>Notes</div>
        <EC value={overview.notes||""} onChange={v=>setOverview({...overview,notes:v})} rows={3} />
      </div>
    </div>
  );
}

// ─── Shoulder Event Budget Auto-population ───────────────────────────────────

// ─── Shoulder Event Budget — linked to global hub budget ─────────────────────
// Maps shoulder event cost categories → global hub budget line ids.
// Figures shown are proportional shares of the global line (headcount ratio).
const SHOULDER_TO_GLOBAL = [
  {
    category: "Venue / Room hire",
    globalIds: [3],   // Event Space + DDR
    type: "Invoice",
    agendaMatch: (agenda) => agenda.filter(s => s.room && s.room !== "TBC"),
    noteFn: (agenda, hc) => {
      const rooms = [...new Set(agenda.filter(s=>s.room&&s.room!=="TBC").map(s=>s.room))];
      return rooms.length ? `Rooms used: ${rooms.join(", ")}` : "";
    },
  },
  {
    category: "Guest Rooms",
    globalIds: [1, 2], // Guest Rooms core + early
    type: "Invoice",
    agendaMatch: () => [],
    noteFn: (agenda, hc) => hc > 0 ? `${hc} attendees` : "",
  },
  {
    category: "Catering / F&B",
    globalIds: [4, 5, 6], // Welcome dinner, Desert party, Night 1 reimbursement
    type: "Invoice",
    agendaMatch: (agenda) => {
      const kw = ["lunch","dinner","breakfast","catering","coffee","refreshment","f&b","meal","food","break"];
      return agenda.filter(s => kw.some(k => (s.session||"").toLowerCase().includes(k)));
    },
    noteFn: (agenda, hc) => {
      const kw = ["lunch","dinner","breakfast","catering","coffee","refreshment","f&b","meal","food","break"];
      const meals = agenda.filter(s => kw.some(k => (s.session||"").toLowerCase().includes(k)));
      const mealList = [...new Set(meals.map(s=>s.session))].join(", ");
      return [mealList, hc>0?`${hc} attendees`:""].filter(Boolean).join(" · ");
    },
  },
  {
    category: "Audio Visual",
    globalIds: [9], // Audio Visual
    type: "Invoice",
    agendaMatch: (agenda) => {
      const kw = ["av","audio","visual","tech","hybrid","zoom","screen","projector","mic","sound"];
      return agenda.filter(s => kw.some(k=>(s.session||"").toLowerCase().includes(k)||(s.room||"").toLowerCase().includes(k)));
    },
    noteFn: (agenda) => {
      const kw = ["av","audio","visual","tech","hybrid","zoom","screen","projector","mic","sound"];
      const av = agenda.filter(s => kw.some(k=>(s.session||"").toLowerCase().includes(k)||(s.room||"").toLowerCase().includes(k)));
      return av.length ? `${av.length} AV session${av.length!==1?"s":""}: ${av.map(s=>s.session).join(", ")}` : "";
    },
  },
  {
    category: "Supplies & Materials",
    globalIds: [25, 22], // Misc + DA Gear/Swag
    type: "Invoice",
    agendaMatch: () => [],
    noteFn: (agenda, hc, supplies) => {
      const cats = [...new Set((supplies||[]).map(s=>s.category).filter(Boolean))];
      const items = (supplies||[]).map(s=>`${s.item}${s.qty?` ×${s.qty}`:""}`);
      return [cats.join(", "), items.slice(0,4).join(", ")+(items.length>4?` +${items.length-4} more`:"")].filter(Boolean).join(" — ");
    },
  },
  {
    category: "Travel & Reimbursements",
    globalIds: [18, 21], // Travel Expense Reimbursement + Airport to Home
    type: "Reimbursement",
    agendaMatch: () => [],
    noteFn: (agenda, hc) => hc > 0 ? `${hc} attendees` : "",
  },
];

// Total confirmed attendees for the main global event (used as denominator for proportional share)
const GLOBAL_TOTAL_PAX = 300;

function deriveShoulderBudget(pre, globalBudget) {
  const agenda    = pre.agenda    || [];
  const supplies  = pre.supplies  || [];
  const attendees = pre.attendees || [];
  const headcount = attendees.filter(a => !REMOVE_FROM_ROOMING.has(a.attendanceStatus||"Invited")).length
    || parseInt(pre.overview?.capacity) || 0;
  const ratio = headcount > 0 ? headcount / GLOBAL_TOTAL_PAX : 0;

  const rows = [];
  let nextId = -1;

  SHOULDER_TO_GLOBAL.forEach(mapping => {
    // Find matching global lines
    const globalLines = (globalBudget||[]).filter(g => mapping.globalIds.includes(g.id));
    if (!globalLines.length) return;

    // Skip if this mapping requires agenda evidence and there's none
    const evidence = mapping.agendaMatch(agenda, headcount, supplies);
    const hasEvidence = mapping.agendaMatch === (() => []) || evidence.length > 0
      || mapping.category === "Guest Rooms"
      || mapping.category === "Travel & Reimbursements"
      || mapping.category === "Supplies & Materials";

    // For supplies: skip if no supplies items
    if (mapping.category === "Supplies & Materials" && (supplies||[]).length === 0) return;
    // For AV: skip if no AV sessions
    if (mapping.category === "Audio Visual" && evidence.length === 0) return;
    // For F&B: skip if no meal sessions
    if (mapping.category === "Catering / F&B" && evidence.length === 0) return;
    // For rooms: skip if no rooms in agenda
    if (mapping.category === "Venue / Room hire" && evidence.length === 0) return;

    const globalAllocated  = globalLines.reduce((s,g) => s+(parseFloat(g.allocated)||0), 0);
    const globalCommitted  = globalLines.reduce((s,g) => s+(parseFloat(g.committed)||0), 0);
    const shareAllocated   = ratio > 0 ? Math.round(globalAllocated  * ratio) : 0;
    const shareCommitted   = ratio > 0 ? Math.round(globalCommitted  * ratio) : 0;

    const globalCats = globalLines.map(g=>g.category).join(", ");
    const noteBase   = mapping.noteFn(agenda, headcount, supplies);
    const shareNote  = ratio > 0 ? ` · ${headcount}/${GLOBAL_TOTAL_PAX} pax share (${Math.round(ratio*100)}%)` : " · set headcount in Attendees tab to calculate share";
    const globalRef  = `Global: ${globalCats} — $${globalAllocated.toLocaleString()} allocated / $${globalCommitted.toLocaleString()} committed`;

    rows.push({
      id: nextId--,
      category: mapping.category,
      type: mapping.type,
      allocated:  shareAllocated,
      committed:  shareCommitted,
      owner: "",
      notes: [noteBase, shareNote, globalRef].filter(Boolean).join("\n"),
      invoices: [],
      _derived: true,
      _globalRef: globalCats,
    });
  });

  return rows;
}

function ShoulderBudgetSection({ pre, setSection, globalBudget, beoRows = [] }) {
  const derived = deriveShoulderBudget(pre, globalBudget);
  const manual  = (pre.budget || []).filter(r => !r._derived);
  const allRows = [...beoRows, ...derived, ...manual];

  const setManual = updater => {
    const next = typeof updater === "function" ? updater(manual) : updater;
    setSection(next);
  };

  const totalGlobalAllocated = derived.reduce((s,r)=>s+(parseFloat(r.allocated)||0),0);
  const totalGlobalCommitted = derived.reduce((s,r)=>s+(parseFloat(r.committed)||0),0);
  const totalBEO = beoRows.reduce((s,r)=>s+(parseFloat(r.allocated)||0),0);

  return (
    <div>
      {beoRows.length > 0 && (
        <div style={{ background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:8, padding:"12px 16px", marginBottom:12 }}>
          <div style={{ fontSize:12, fontWeight:700, color:"#15803d", marginBottom:4 }}>🍽 BEO F&B costs — auto from BEO tab</div>
          <div style={{ fontSize:11, color:"#166534" }}>
            {beoRows.map(r => <div key={r.id}>{r.description}: <strong>${(r.allocated||0).toLocaleString()}</strong></div>)}
            <div style={{ marginTop:6, fontWeight:700 }}>Total F&B: ${Math.round(totalBEO).toLocaleString()}</div>
          </div>
          <div style={{ fontSize:10, color:"#94a3b8", marginTop:4 }}>Update headcount or format in the BEO tab to recalculate.</div>
        </div>
      )}
      <div style={{ background:"#f0f9ff", border:"1px solid #bae6fd", borderRadius:8, padding:"12px 16px", marginBottom:14 }}>
        <div style={{ fontSize:12, fontWeight:700, color:"#0369a1", marginBottom:6 }}>
          Budget derived from global retreat budget
        </div>
        <div style={{ fontSize:11, color:"#0369a1", lineHeight:1.6 }}>
          Figures below are proportional shares of the corresponding global event budget lines, based on attendee headcount.
          These are <strong>read-only reference figures</strong> — costs sit in the main global budget. Add any shoulder-event-specific costs using <em>+ Add row</em>.
        </div>
        {totalGlobalAllocated > 0 && (
          <div style={{ display:"flex", gap:20, marginTop:10, paddingTop:10, borderTop:"1px solid #bae6fd" }}>
            <div><span style={{ fontSize:11, color:"#64748b" }}>This event's share — allocated: </span><span style={{ fontFamily:"monospace", fontWeight:700, color:"#0369a1" }}>${totalGlobalAllocated.toLocaleString()}</span></div>
            <div><span style={{ fontSize:11, color:"#64748b" }}>committed: </span><span style={{ fontFamily:"monospace", fontWeight:700, color:"#0369a1" }}>${totalGlobalCommitted.toLocaleString()}</span></div>
          </div>
        )}
      </div>
      <BudgetSection
        data={allRows}
        setData={next => setManual(next.filter(r => !r._derived))}
        spendLabel="Committed ($)"
        derivedIds={new Set([...derived.map(r=>r.id), ...beoRows.map(r=>r.id)])}
      />
    </div>
  );
}

// ─── Shoulder Event BEO Section ───────────────────────────────────────────────
// Per-event BEO: meeting format, F&B selections, auto-derived cost lines

const SE_BEO_RATES = {
  halfDayDelegateEUR: 50.00,  // half-day delegate rate (coffee + lunch)
  fullDayDelegateEUR: 85.00,  // full-day delegate rate (2× coffee + lunch)
  teamDinnerEUR:      75.00,  // per-person dinner estimate
  meetingRoomEUR:     1000.00,// per breakout room per day
};

function deriveBEOBudgetRows(beo) {
  const pax = parseInt(beo?.headcount) || 0;
  if (!pax) return [];
  const rows = [];
  const rate = beo?.meetingType === "Half day" ? SE_BEO_RATES.halfDayDelegateEUR : SE_BEO_RATES.fullDayDelegateEUR;
  rows.push({
    id: "_beo_delegate",
    _derived: true,
    _beo: true,
    category: "F&B",
    description: `${beo?.meetingType || "Full day"} delegate rate (${pax} pax × €${rate})`,
    allocated: Math.round(pax * rate * 1.1629),
    committed: 0,
    notes: "Auto from BEO — Kenzi Rose Garden rate",
  });
  if (beo?.teamDinner === "Yes") {
    rows.push({
      id: "_beo_dinner",
      _derived: true,
      _beo: true,
      category: "F&B",
      description: `Team dinner (${pax} pax × €${SE_BEO_RATES.teamDinnerEUR})${beo?.dinnerVenue ? " — " + beo.dinnerVenue : ""}`,
      allocated: Math.round(pax * SE_BEO_RATES.teamDinnerEUR * 1.1629),
      committed: 0,
      notes: beo?.dinnerNotes || "Auto from BEO — estimate",
    });
  }
  (beo?.customItems || []).forEach(item => {
    if (!item.description || !item.totalEUR) return;
    rows.push({
      id: `_beo_custom_${item.id}`,
      _derived: true,
      _beo: true,
      category: "F&B",
      description: item.description,
      allocated: Math.round((parseFloat(item.totalEUR)||0) * 1.1629),
      committed: 0,
      notes: item.notes || "",
    });
  });
  return rows;
}

function ShoulderBEOSection({ beo, setBeo, eventName, headcountHint }) {
  const b = beo || { meetingType:"Full day", teamDinner:"No", headcount:"", dinnerVenue:"", dinnerNotes:"", coffeeBreaks:2, lunchIncluded:true, notes:"", customItems:[] };
  const upd = (f, v) => setBeo({ ...b, [f]: v });
  const pax = parseInt(b.headcount) || parseInt(headcountHint) || 0;
  const rate = b.meetingType === "Half day" ? SE_BEO_RATES.halfDayDelegateEUR : SE_BEO_RATES.fullDayDelegateEUR;

  const delegateCostEUR  = pax * rate;
  const dinnerCostEUR    = b.teamDinner === "Yes" ? pax * SE_BEO_RATES.teamDinnerEUR : 0;
  const customCostEUR    = (b.customItems||[]).reduce((s,i) => s + (parseFloat(i.totalEUR)||0), 0);
  const totalEUR         = delegateCostEUR + dinnerCostEUR + customCostEUR;
  const totalUSD         = Math.round(totalEUR * 1.1629);

  const ToggleGroup = ({ label, value, options, onChange }) => (
    <div style={{ marginBottom:14 }}>
      <div style={{ fontSize:10, fontWeight:700, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.06em", marginBottom:6 }}>{label}</div>
      <div style={{ display:"flex", gap:6 }}>
        {options.map(o => (
          <button key={o} onClick={() => onChange(o)}
            style={{ padding:"6px 16px", borderRadius:6, border:"1px solid", fontSize:12, fontWeight:600, cursor:"pointer",
              background: value===o ? "#1e293b" : "#fff",
              color:      value===o ? "#fff"    : "#64748b",
              borderColor:value===o ? "#1e293b" : "#e2e8f0" }}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div>
      {/* Cost summary banner */}
      <div style={{ background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:8, padding:"12px 16px", marginBottom:16, display:"flex", gap:24, alignItems:"center", flexWrap:"wrap" }}>
        <div>
          <div style={{ fontSize:10, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.06em", marginBottom:2 }}>Estimated F&B Total</div>
          <div style={{ fontSize:20, fontWeight:700, color:"#15803d", fontFamily:"monospace" }}>€{Math.round(totalEUR).toLocaleString()}</div>
          <div style={{ fontSize:11, color:"#64748b" }}>${totalUSD.toLocaleString()} USD</div>
        </div>
        <div style={{ width:1, background:"#bbf7d0", alignSelf:"stretch" }} />
        <div style={{ fontSize:11, color:"#166534", lineHeight:1.8 }}>
          <div>🍳 {b.meetingType} delegate rate: <strong>€{Math.round(delegateCostEUR).toLocaleString()}</strong> ({pax} pax × €{rate})</div>
          {b.teamDinner === "Yes" && <div>🍽 Team dinner: <strong>€{Math.round(dinnerCostEUR).toLocaleString()}</strong> ({pax} pax × €{SE_BEO_RATES.teamDinnerEUR})</div>}
          {customCostEUR > 0 && <div>➕ Additional items: <strong>€{Math.round(customCostEUR).toLocaleString()}</strong></div>}
          <div style={{ fontSize:10, color:"#94a3b8", marginTop:4 }}>Costs auto-push to Budget tab. Rates based on Kenzi Rose Garden C-P123.</div>
        </div>
      </div>

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:20 }}>
        <div>
          <ToggleGroup label="Meeting format" value={b.meetingType} options={["Full day","Half day"]} onChange={v=>upd("meetingType",v)} />
          <ToggleGroup label="Team dinner" value={b.teamDinner} options={["No","Yes"]} onChange={v=>upd("teamDinner",v)} />

          <div style={{ marginBottom:14 }}>
            <div style={{ fontSize:10, fontWeight:700, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.06em", marginBottom:6 }}>Headcount</div>
            <input type="number" value={b.headcount} onChange={e=>upd("headcount",e.target.value)}
              placeholder={headcountHint ? `${headcountHint} (from overview)` : "Enter expected attendees"}
              style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"7px 10px", fontSize:12, width:"100%", outline:"none", boxSizing:"border-box" }} />
            {!b.headcount && headcountHint && <div style={{ fontSize:10, color:"#94a3b8", marginTop:3 }}>Using capacity from Overview ({headcountHint})</div>}
          </div>
        </div>

        <div>
          {/* Meeting format detail */}
          <div style={{ background:"#f8fafc", border:"1px solid #e2e8f0", borderRadius:8, padding:"12px 14px", marginBottom:12 }}>
            <div style={{ fontSize:11, fontWeight:700, color:"#1e293b", marginBottom:8 }}>
              {b.meetingType === "Half day" ? "Half Day" : "Full Day"} includes:
            </div>
            <div style={{ fontSize:11, color:"#475569", lineHeight:2 }}>
              {b.meetingType === "Half day" ? (
                <>
                  <div>☕ 1× coffee break</div>
                  <div>🥗 Buffet lunch</div>
                  <div>💧 Beverage package</div>
                  <div>🏛 Meeting room hire</div>
                </>
              ) : (
                <>
                  <div>☕ 2× coffee breaks</div>
                  <div>🥗 Buffet lunch</div>
                  <div>💧 Beverage package</div>
                  <div>🏛 Meeting room hire</div>
                </>
              )}
              <div style={{ marginTop:6, fontSize:10, color:"#94a3b8" }}>
                Rate: €{rate}/person · €{Math.round(SE_BEO_RATES.meetingRoomEUR).toLocaleString()}/room
              </div>
            </div>
          </div>

          {/* Team dinner detail */}
          {b.teamDinner === "Yes" && (
            <div style={{ background:"#fefce8", border:"1px solid #fde68a", borderRadius:8, padding:"12px 14px", marginBottom:12 }}>
              <div style={{ fontSize:11, fontWeight:700, color:"#92400e", marginBottom:8 }}>Team Dinner Details</div>
              <div style={{ marginBottom:8 }}>
                <div style={{ fontSize:10, color:"#64748b", marginBottom:3 }}>Venue (optional)</div>
                <input value={b.dinnerVenue||""} onChange={e=>upd("dinnerVenue",e.target.value)}
                  placeholder="e.g. Jad Mahal, Kenzi Rose Garden"
                  style={{ border:"1px solid #fde68a", borderRadius:6, padding:"6px 8px", fontSize:12, width:"100%", outline:"none", boxSizing:"border-box", background:"#fff" }} />
              </div>
              <div>
                <div style={{ fontSize:10, color:"#64748b", marginBottom:3 }}>Dinner notes</div>
                <textarea value={b.dinnerNotes||""} onChange={e=>upd("dinnerNotes",e.target.value)} rows={2}
                  placeholder="Menu preferences, dietary considerations, timing…"
                  style={{ border:"1px solid #fde68a", borderRadius:6, padding:"6px 8px", fontSize:12, width:"100%", outline:"none", resize:"vertical", boxSizing:"border-box", background:"#fff" }} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* BEO checklist */}
      <div style={{ background:"#fff", border:"1px solid #e2e8f0", borderRadius:8, padding:"14px 16px", marginBottom:14 }}>
        <div style={{ fontSize:11, fontWeight:700, color:"#1e293b", marginBottom:10 }}>BEO Sign-off Checklist</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
          {[
            ["contactApproved",  "Venue contact confirmed"],
            ["menuApproved",     "Menu approved"],
            ["numbersSent",      "Final numbers sent to venue"],
            ["beoSigned",        "BEO signed"],
          ].map(([key, label]) => (
            <label key={key} style={{ display:"flex", alignItems:"center", gap:8, fontSize:12, color:"#475569", cursor:"pointer" }}>
              <input type="checkbox" checked={!!b[key]} onChange={e=>upd(key, e.target.checked)}
                style={{ width:14, height:14, accentColor:"#22c55e", cursor:"pointer" }} />
              <span style={{ color: b[key] ? "#15803d" : "#475569", fontWeight: b[key] ? 600 : 400 }}>{label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Additional F&B items */}
      <div style={{ marginBottom:8 }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:8 }}>
          <div style={{ fontSize:11, fontWeight:700, color:"#1e293b" }}>Additional F&B Items</div>
          <button onClick={() => upd("customItems", [...(b.customItems||[]), { id:Date.now(), description:"", totalEUR:"", notes:"" }])}
            style={{ fontSize:11, color:"#3b82f6", background:"#eff6ff", border:"1px solid #bfdbfe", borderRadius:5, padding:"2px 10px", cursor:"pointer" }}>
            + Add
          </button>
        </div>
        {(b.customItems||[]).length === 0 && (
          <div style={{ fontSize:11, color:"#94a3b8", fontStyle:"italic" }}>No additional items — use + Add for extras like AV, entertainment, or bar tab.</div>
        )}
        {(b.customItems||[]).map((item, i) => (
          <div key={item.id} style={{ display:"grid", gridTemplateColumns:"1fr 120px 1fr auto", gap:8, marginBottom:6, alignItems:"center" }}>
            <input value={item.description} onChange={e=>upd("customItems",(b.customItems||[]).map((c,j)=>j===i?{...c,description:e.target.value}:c))}
              placeholder="Description"
              style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"6px 8px", fontSize:12, outline:"none" }} />
            <input type="number" value={item.totalEUR} onChange={e=>upd("customItems",(b.customItems||[]).map((c,j)=>j===i?{...c,totalEUR:e.target.value}:c))}
              placeholder="€ total"
              style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"6px 8px", fontSize:12, outline:"none" }} />
            <input value={item.notes||""} onChange={e=>upd("customItems",(b.customItems||[]).map((c,j)=>j===i?{...c,notes:e.target.value}:c))}
              placeholder="Notes"
              style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"6px 8px", fontSize:12, outline:"none" }} />
            <button onClick={() => upd("customItems",(b.customItems||[]).filter((_,j)=>j!==i))}
              style={{ background:"transparent", border:"none", color:"#fca5a5", cursor:"pointer", fontSize:14 }}>✕</button>
          </div>
        ))}
      </div>

      {/* General notes */}
      <div>
        <div style={{ fontSize:10, fontWeight:700, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.06em", marginBottom:4 }}>BEO Notes</div>
        <textarea value={b.notes||""} onChange={e=>upd("notes",e.target.value)} rows={3}
          placeholder="Special requirements, setup notes, allergen flags…"
          style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"8px 10px", fontSize:12, width:"100%", outline:"none", resize:"vertical", boxSizing:"border-box" }} />
      </div>
    </div>
  );
}

function ShoulderEventDetail({ event, onUpdate, globalBudget }) {
  const [innerTab, setInnerTab] = useState("overview");
  const data = event.pre;
  const setSection = s => updater => {
    const current = event.pre[s];
    const next = typeof updater === "function" ? updater(current) : updater;
    onUpdate({ ...event, pre: { ...event.pre, [s]: next } });
  };
  const setBeo = newBeo => onUpdate({ ...event, pre: { ...event.pre, beo: newBeo } });
  const allItems = [...data.milestones, ...data.tasks];
  const done = allItems.filter(r => r.status === "Complete").length;
  const beoRows = deriveBEOBudgetRows(data.beo);
  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", marginBottom:16, borderBottom:"1px solid #e2e8f0", paddingBottom:12 }}>
        <span style={{ fontSize:11, color:"#64748b", paddingRight:4 }}>{done}/{allItems.length} items complete</span>
        <div style={{ width:80, marginLeft:8 }}><ProgressBar done={done} total={allItems.length} /></div>
        {beoRows.length > 0 && (
          <span style={{ marginLeft:"auto", fontSize:10, color:"#15803d", background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:4, padding:"2px 8px" }}>
            🍽 BEO: ${beoRows.reduce((s,r)=>s+(r.allocated||0),0).toLocaleString()} in budget
          </span>
        )}
      </div>
      <SidebarLayout tabs={PP_TABS} active={innerTab} setActive={setInnerTab}>
        {innerTab==="overview"   && <ShoulderOverviewSection overview={data.overview} setOverview={setSection("overview")} agenda={data.agenda||[]} />}
        {innerTab==="agenda"     && <ShoulderAgendaSection data={data.agenda||[]} setData={setSection("agenda")} eventName={event.name} />}
        {innerTab==="beo"        && <ShoulderBEOSection beo={data.beo} setBeo={setBeo} eventName={event.name} headcountHint={data.overview?.capacity} />}
        {innerTab==="supplies"   && <SuppliesSection
            data={data.supplies||[]} setData={setSection("supplies")}
            attendeeCount={(data.attendees||[]).filter(a=>!REMOVE_FROM_ROOMING.has(a.attendanceStatus||"Invited")).length || parseInt(data.overview?.capacity)||0}
            sessionCount={(data.agenda||[]).length}
          />}
        {innerTab==="budget"     && <ShoulderBudgetSection pre={data} setSection={v => onUpdate({ ...event, pre: { ...event.pre, budget: v } })} globalBudget={globalBudget} beoRows={beoRows} />}
        {innerTab==="milestones" && <MilestonesSection data={data.milestones} setData={setSection("milestones")} />}
        {innerTab==="tasks"      && <TasksSection data={data.tasks} setData={setSection("tasks")} />}
        {innerTab==="comms"      && <CommsSection data={data.comms} setData={setSection("comms")} />}
        {innerTab==="attendees"  && <AttendeesSection data={data.attendees} setData={setSection("attendees")} compact />}
      </SidebarLayout>
    </div>
  );
}


// ── Airtable Shoulder Events hook ────────────────────────────────────────────
const SE_TABLE_ID = "tbloCKAWy64uHykfG";
const SE_FLD = {
  eventName:            "fldCVC6MC3OMuUDuR",
  status:               "fldUg8VlTPlJyvzYv",
  location:             "fldURcALZBuEISxin",
  dates:                "fldLPJBiXujBlNtBF",
  daContact:            "fldMHUxaGcbImaDZ0",
  host:                 "fldXX6Q9nXIR66xBL",
  hostContact:          "fldLBLuWcTt08Uzpc",
  registrationDeadline: "fldbZAQsivd9is3gy",
  expectedHeadcount:    "fldRdWMZLpS2Le0aj",
  actualHeadcount:      "fldwMRLOBwScU8Ncm",
  duration:             "fldoonUcqQOEg8DPs",
  teamDinner:           "fldD748AAAkVzIMza",
  expectedAttendees:    "fldYNkqhHf9eIDejG",
  confirmedAttendees:   "fldG8uQmNq9Y0G2ub",
  notes:                "fldGZ6jY7K1VfPI3X",
};

// Map one Airtable shoulder event record → hub overview fields
function mapSeFromAirtable(record) {
  const f  = record?.cellValuesByFieldId ?? record?.fields ?? {};
  const id = record?.id ?? String(Math.random());
  const g  = (key) => {
    const val = f[SE_FLD[key]];
    // singleSelect fields return {id, name, color} — extract name
    if (val && typeof val === "object" && val.name) return val.name;
    return val ?? null;
  };
  return {
    _airtableId:          id,
    eventName:            g("eventName")            || "",
    status:               g("status")               || "Planning",
    location:             g("location")             || "Kenzi Rose Garden, Marrakesh",
    dates:                g("dates")                || "",
    daContact:            g("daContact")            || "",
    host:                 g("host")                 || "",
    hostContact:          g("hostContact")          || "",
    registrationDeadline: g("registrationDeadline") || "",
    capacity:             String(g("expectedHeadcount") || ""),
    actualHeadcount:      String(g("actualHeadcount")   || ""),
    duration:             g("duration")             || "",
    teamDinner:           g("teamDinner")            || "",
    expectedAttendees:    g("expectedAttendees")     || "",
    confirmedAttendees:   g("confirmedAttendees")    || "",
    notes:                g("notes")                || "",
  };
}

// Merge Airtable shoulder events into local hub events:
// - Airtable records are the source of truth for overview fields
// - Local storage preserves agenda, tasks, milestones, budget etc.
// - New Airtable records get a blank hub event created for them
// - Local-only events (no _airtableId) are kept as-is
function mergeShoulderEvents(localEvents, atRecords) {
  const result = [...localEvents];
  atRecords.forEach(atOverview => {
    const existing = result.find(e => e._airtableId === atOverview._airtableId);
    if (existing) {
      // Sync overview fields from Airtable into the existing local event
      existing.name = atOverview.eventName || existing.name;
      existing.pre  = {
        ...existing.pre,
        overview: {
          ...existing.pre.overview,
          eventName:            atOverview.eventName,
          dates:                atOverview.dates,
          location:             atOverview.location,
          status:               atOverview.status,
          daContact:            atOverview.daContact,
          capacity:             atOverview.capacity,
          registrationDeadline: atOverview.registrationDeadline,
          notes:                atOverview.notes,
          host:                 atOverview.host,
          hostContact:          atOverview.hostContact,
          duration:             atOverview.duration,
          teamDinner:           atOverview.teamDinner,
          expectedAttendees:    atOverview.expectedAttendees,
          confirmedAttendees:   atOverview.confirmedAttendees,
          actualHeadcount:      atOverview.actualHeadcount,
        },
      };
    } else {
      // New record from Airtable — create a blank event with overview populated
      const blank = makeBlankEvent(atOverview.eventName || "New Event");
      blank._airtableId = atOverview._airtableId;
      blank.name        = atOverview.eventName || "New Event";
      blank.pre.overview = {
        ...blank.pre.overview,
        eventName:            atOverview.eventName,
        dates:                atOverview.dates,
        location:             atOverview.location,
        status:               atOverview.status,
        daContact:            atOverview.daContact,
        capacity:             atOverview.capacity,
        registrationDeadline: atOverview.registrationDeadline,
        notes:                atOverview.notes,
        host:                 atOverview.host,
        hostContact:          atOverview.hostContact,
        duration:             atOverview.duration,
        teamDinner:           atOverview.teamDinner,
        expectedAttendees:    atOverview.expectedAttendees,
        confirmedAttendees:   atOverview.confirmedAttendees,
        actualHeadcount:      atOverview.actualHeadcount,
      };
      result.push(blank);
    }
  });
  return result;
}

async function fetchAirtableShoulderEvents() {
  const result = await mcpToolCall("list_records_for_table", {
    baseId:   AT_BASE,
    tableId:  SE_TABLE_ID,
    pageSize: 100,
  });
  const recs = result?.records ?? [];
  return recs.map(mapSeFromAirtable);
}

function PrePostTracker() {
  const initialEvents = [
    SEED_EVENT,
    ...PLACEHOLDER_NAMES.map((name, i) => ({ ...makeBlankEvent(name), id: i + 2 })),
  ];
  const [events, setEvents] = useSharedState(KEYS.events, initialEvents);
  const [hub] = useSharedState(KEYS.hub, HUB_DATA);
  const globalBudget = hub?.budget || HUB_DATA.budget;
  const [activeId, setActiveId] = useState(initialEvents[0].id);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");
  const [seSync, setSeSync] = useState({ loading:true, error:null, lastSync:null });
  // Track Airtable IDs the user has explicitly deleted so the sync doesn't re-add them
  const deletedAtIds = useRef(new Set());

  // Load Airtable shoulder events on mount and every 5 minutes
  const loadShoulderEventsFromAirtable = useCallback(async () => {
    try {
      const atRecords = await fetchAirtableShoulderEvents();
      if (atRecords.length > 0) {
        const filtered = atRecords.filter(r => !deletedAtIds.current.has(r._airtableId));
        setEvents(prev => {
          const merged = mergeShoulderEvents(
            prev.map(e => ({...e})),
            filtered
          );
          return merged;
        });
      }
      setSeSync({ loading:false, error:null, lastSync:new Date() });
    } catch(e) {
      setSeSync(prev => ({ ...prev, loading:false, error:e.message }));
    }
  }, []);

  useEffect(() => { loadShoulderEventsFromAirtable(); }, []);
  useEffect(() => {
    const id = setInterval(loadShoulderEventsFromAirtable, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [loadShoulderEventsFromAirtable]);

  const activeEvent = events.find(e => e.id === activeId);
  const updateEvent = updated => setEvents(events.map(e => e.id === updated.id ? updated : e));
  const addEvent = () => {
    const ne = makeBlankEvent("New Event");
    setEvents([...events, ne]);
    setActiveId(ne.id);
  };

  const startRename = (e, ev) => {
    e.stopPropagation();
    setEditingId(ev.id);
    setEditingName(ev.name);
  };
  const commitRename = () => {
    if (editingName.trim()) setEvents(events.map(e => e.id===editingId ? {...e, name:editingName.trim()} : e));
    setEditingId(null);
  };

  // Status dot for each event
  const eventStatus = (ev) => {
    const items = [...ev.pre.milestones,...ev.pre.tasks,...ev.post.milestones,...ev.post.tasks];
    if (!items.length) return "#cbd5e1";
    const done = items.filter(r=>r.status==="Complete").length;
    if (items.some(r=>r.status==="At risk"||r.status==="Blocked")) return "#ef4444";
    if (done===items.length) return "#22c55e";
    if (done>0) return "#f59e0b";
    return "#cbd5e1";
  };

  return (
    <div style={{ display:"flex", gap:0, alignItems:"flex-start", minHeight:480 }}>
      {/* Event list sidebar */}
      <div style={{ width:192, flexShrink:0, background:"#f0fdf4", borderRight:"1px solid #bbf7d0", borderRadius:"8px 0 0 8px", padding:"8px 0", minHeight:480 }}>
        <div style={{ fontSize:9, letterSpacing:"0.1em", color:"#16a34a", textTransform:"uppercase", fontWeight:700, padding:"6px 14px 4px" }}>Shoulder Events</div>
        <div style={{ padding:"0 14px 8px", display:"flex", alignItems:"center", gap:4 }}>
          <span style={{ width:5, height:5, borderRadius:"50%", background: seSync.error?"#ef4444":seSync.loading?"#f59e0b":"#22c55e", display:"inline-block", flexShrink:0 }} />
          <span style={{ fontSize:9, color: seSync.error?"#ef4444":"#86efac" }}>
            {seSync.loading ? "Syncing…" : seSync.error ? "Sync error" : `Airtable · ${seSync.lastSync?.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}`}
          </span>
        </div>
        {events.map(ev=>(
          <div key={ev.id} onClick={()=>setActiveId(ev.id)}
            style={{ display:"flex", alignItems:"center", gap:7, padding:"7px 10px 7px 12px", cursor:"pointer", background:activeId===ev.id?"#16a34a":"transparent", borderLeft:activeId===ev.id?"3px solid #14532d":"3px solid transparent", transition:"all 0.15s" }}>
            <span style={{ width:7, height:7, borderRadius:"50%", background:eventStatus(ev), flexShrink:0 }} />
            {editingId===ev.id ? (
              <input
                autoFocus
                value={editingName}
                onChange={e=>setEditingName(e.target.value)}
                onBlur={commitRename}
                onKeyDown={e=>{if(e.key==="Enter")commitRename();}}
                onClick={e=>e.stopPropagation()}
                style={{ flex:1, border:"1px solid #86efac", borderRadius:4, padding:"1px 5px", fontSize:11, color:"#14532d", background:"#fff", outline:"none", minWidth:0 }}
              />
            ) : (
              <span style={{ flex:1, fontSize:12, fontWeight:activeId===ev.id?600:400, color:activeId===ev.id?"#fff":"#15803d", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{ev.name}</span>
            )}
            {editingId!==ev.id && (
              <div style={{ display:"flex", gap:2, flexShrink:0 }}>
                <button onClick={e=>startRename(e,ev)}
                  style={{ background:"transparent", border:"none", color:activeId===ev.id?"#bbf7d0":"#86efac", fontSize:11, cursor:"pointer", padding:"0 2px", lineHeight:1 }}>✎</button>
                <button onClick={e=>{
                  e.stopPropagation();
                  if (!window.confirm(`Delete "${ev.name}"? This cannot be undone.`)) return;
                  // Register Airtable ID so sync doesn't re-add it
                  if (ev._airtableId) {
                    deletedAtIds.current.add(ev._airtableId);
                    // Delete from Airtable (fire and forget)
                    mcpToolCall("delete_records_for_table", {
                      baseId:    AT_BASE,
                      tableId:   SE_TABLE_ID,
                      recordIds: [ev._airtableId],
                    }).catch(err => console.warn("Airtable delete failed:", err.message));
                  }
                  const remaining = events.filter(r=>r.id!==ev.id);
                  setEvents(remaining);
                  if (activeId===ev.id) setActiveId(remaining.length ? remaining[0].id : null);
                }}
                  style={{ background:"transparent", border:"none", color:activeId===ev.id?"#fca5a5":"#fca5a5", fontSize:12, cursor:"pointer", padding:"0 2px", lineHeight:1, opacity:0.6 }}
                  title="Delete event">✕</button>
              </div>
            )}
          </div>
        ))}
        <button onClick={addEvent}
          style={{ display:"flex", alignItems:"center", gap:6, width:"100%", background:"transparent", border:"none", borderTop:"1px dashed #86efac", color:"#16a34a", padding:"8px 14px", cursor:"pointer", fontSize:11, marginTop:4 }}>
          + Add event
        </button>
      </div>

      {/* Detail panel */}
      <div style={{ flex:1, padding:"20px 24px", background:"#fff", borderRadius:"0 8px 8px 0", border:"1px solid #e2e8f0", borderLeft:"none", minWidth:0 }}>
        {activeEvent ? (
          <>
            <div style={{ fontSize:16, fontWeight:700, color:"#1e293b", marginBottom:16, display:"flex", alignItems:"center", gap:8 }}>
              {activeEvent.name}
              <span style={{ width:8, height:8, borderRadius:"50%", background:eventStatus(activeEvent), display:"inline-block" }} />
            </div>
            <ShoulderEventDetail event={activeEvent} onUpdate={updateEvent} globalBudget={globalBudget} />
          </>
        ) : (
          <div style={{ color:"#94a3b8", fontSize:13, paddingTop:40, textAlign:"center" }}>Select an event from the left</div>
        )}
      </div>
    </div>
  );
}

// ─── Main planning hub view ───────────────────────────────────────────────────



// ─── Rooming List section ─────────────────────────────────────────────────────

const ROOM_TYPES = ["Standard King","Standard Twin","Standard Double","Ocean View King","Ocean View Twin","Suite","VIP Suite"];
const CHECKIN_STATUS = ["Not confirmed","Confirmed","Checked in","Checked out"];
const CK_COLORS = {"Not confirmed":"#f1f5f9","Confirmed":"#dbeafe","Checked in":"#dcfce7","Checked out":"#f8fafc"};
const CK_TEXT   = {"Not confirmed":"#64748b","Confirmed":"#1e40af","Checked in":"#166534","Checked out":"#94a3b8"};

// Rooms loaded from / seeded to shared storage — see useStorage hook below
const INITIAL_ROOMS_SEED = [
  {"id": 1, "name": "Bruno Kunzler", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "bruno.kunzler@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 2, "name": "Pamela Flores", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Chile", "email": "pamela.flores@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 3, "name": "Fiona Maher", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ireland", "email": "fiona.maher@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 4, "name": "Jess Lumsdaine", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "jess.lumsdaine@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 5, "name": "Louisa Chinedu-Okeke", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Nigeria", "email": "louisa.chinedu@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 6, "name": "Luisa Cardenas", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "luisa.cardenas@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 7, "name": "Awele Ajufo", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "awele.ajufo@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 8, "name": "Talitha Dias", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "talitha.dias@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 9, "name": "Evelyn Chavez", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "evelyn.chavez@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 10, "name": "Ana Lucia Dellien Iturri", "region": "Growth", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ireland", "email": "ana.dellien@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 11, "name": "Kathryn Cour", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "katie.cour@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 12, "name": "Kate Frades", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "kate.frades@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 13, "name": "Vitoria Lima", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "vitoria.lima@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 14, "name": "Diana Engel Gerbase", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "diana.gerbase@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 15, "name": "Philip Hahn", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "philip.hahn@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 16, "name": "Tania Mathurin", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "tania.mathurin@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 17, "name": "Yvette-Teresa Pribitkin", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "tesa.pribitkin@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 18, "name": "Chrissy Raymond", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "chrissy.raymond@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 19, "name": "Meghan Fischback", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ireland", "email": "meghan.fischback@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 20, "name": "Renee Sturcq", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "renee.sturcq@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 21, "name": "Elizabeth Bennett", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "elizabeth.bennett@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 22, "name": "Lauren Smith", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "lauren.smith@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 23, "name": "Joaquín Miramont", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Chile", "email": "joaquin.miramont@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 24, "name": "Kyle Hurst", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "kyle.hurst@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 25, "name": "Muhammad Ibrahim Hameed", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "ibrahim.hameed@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 26, "name": "Shweta Tatkar", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "shweta.tatkar@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 27, "name": "Camila Garcia", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "camila.garcia@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 28, "name": "Natalia Gulick", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "natalia.gulick@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 29, "name": "Hannah LaPalombara", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "hannah.lapalombara@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 30, "name": "Usama Bin Maalik", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "usama.binmaalik@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 31, "name": "Aline Ventura", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "aline.ventura@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 32, "name": "Paul Simon Yiu", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Philippines", "email": "paul.simon.yiu@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 33, "name": "Katherine Hosey", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "katherine.hosey@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 34, "name": "Ahmad Danyal Khalil", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "ahmad.danyalkhalil@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 35, "name": "Khai Huei", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Australia", "email": "khai.ng@deliveryassociates.com", "employmentType": "Fixed-term Employee"},
  {"id": 36, "name": "Kenny Fennell", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "kenny.aranafennell@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 37, "name": "Alexander Cox", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "alexander.cox@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 38, "name": "Connor Reardon", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "connor.reardon@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 39, "name": "Kalkidan Seifu Chena", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ethiopia", "email": "kalkidan.seifu@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 40, "name": "Amanuel Hadush Abay", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ethiopia", "email": "amanuel.hadushabay@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 41, "name": "Livia Thompson", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "livia.thompson@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 42, "name": "Jaeyoung (Brian) Kim", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "brian.kim@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 43, "name": "Danya Kachkou", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "danya.kachkou@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 44, "name": "Erica Swanson", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "erica.swanson@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 45, "name": "Michael Morris", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "michael.morris@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 46, "name": "Ayate Temsamani", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "ayate.temsamani@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 47, "name": "Francis Benedict Corson", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "ben.corson@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 48, "name": "Shivani Agrawal", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UAE", "email": "shivani.agrawal@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 49, "name": "Mariane Melo de Oliveira", "region": "Growth", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "mariane.melo@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 50, "name": "Abel Jose Dominguez Amancio", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "abel.dominguez@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 51, "name": "John Monahan", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "jack.monahan@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 52, "name": "Sean Walsh", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "sean.walsh@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 53, "name": "Kate Boyle", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "kate.boyle@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 54, "name": "Abena Amoakuh", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "abena.amoakuh@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 55, "name": "Laurel Schmitt", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "laurel.schmitt@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 56, "name": "Samanta Lea Castro Nash", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Mexico", "email": "lea.castro@deliveryassociates.com", "employmentType": "Fixed-term Employee"},
  {"id": 57, "name": "Gabrielle Espina", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "gabrielle.espina@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 58, "name": "Samantha Larkin", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "samantha.larkin@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 59, "name": "Eden Baker", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Australia", "email": "eden.baker@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 60, "name": "Akshay Marathe", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "Akshay.Marathe@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 61, "name": "Frida Ngalesoni", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Tanzania", "email": "frida.Ngalesoni@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 62, "name": "Nicolas Ribeiro Dos Santos", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "nicolas.ribeiro@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 63, "name": "Wilsona Jalloh", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Sierra Leone", "email": "wilsona.jalloh@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 64, "name": "Nick Rodriguez", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "nick.rodriguez@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 65, "name": "Daniella Choi", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "daniella.choi@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 66, "name": "Emily Akers", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Uganda", "email": "emily.akers@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 67, "name": "Lucia Brizio", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "lucia.brizio@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 68, "name": "Lauren Ampat", "region": "Knowledge", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "lauren.kurczewski@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 69, "name": "Natalia Coelho", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "natalia.coelho@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 70, "name": "Melon Adamou", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ethiopia", "email": "melon.adamou@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 71, "name": "Hafsa Iqbal", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UAE", "email": "hafsa.iqbal@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 72, "name": "Rebecca Davis", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "rebecca.davis@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 73, "name": "Alden Toiv", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "alden.toiv@deliveryassociates.com", "employmentType": "Fixed-term Employee"},
  {"id": 74, "name": "Basheer Salaytah", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Qatar", "email": "basheer.salaytah@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 75, "name": "Marion Browne", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ireland", "email": "marion.browne@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 76, "name": "Ahmed Al Ashhab", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Jordan", "email": "ahmed.alashhab@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 77, "name": "Melissa Abdallah", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Qatar", "email": "melissa.abdallah@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 78, "name": "Andrea Ocando", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "andrea.ocando@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 79, "name": "Amy Zhou", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "amy.zhou@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 80, "name": "Anum Bashir", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "anum.bashir@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 81, "name": "Daniel Bristow", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Netherlands", "email": "daniel.bristow@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 82, "name": "Beth Ann Saracco-Manuel", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "beth.ann.saracco@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 83, "name": "Mara Eala", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "mara.eala@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 84, "name": "Derek Rodriguez", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "derek.rodriguez@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 85, "name": "Muqueet Shahzad", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "muqueet.shahzad@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 86, "name": "Izzuddin Alghifari", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Indonesia", "email": "Izzuddin.alghifari@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 87, "name": "Raahema Siddiqui", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "raahema.siddiqui@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 88, "name": "Catherine Schult", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "Catherine.Schult@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 89, "name": "Carolina Araujo", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "carolina.araujo@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 90, "name": "Fiorella Ormeno Incio", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "The Bahamas", "email": "fiorella.ormeno@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 91, "name": "Juan Riesco", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "juan.riesco@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 92, "name": "Jussara Negromonte", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "jussara.negromonte@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 93, "name": "Cristian Velazco", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "The Bahamas", "email": "cristian.velazco@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 94, "name": "Gui Trivellato", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "guilherme.trivellato@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 95, "name": "Miguel Fernandez-Reyes", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "miguel.fernandezreyes@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 96, "name": "Kirsche Vincent", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "kirsche.vincent@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 97, "name": "Leigh Sandals", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "leigh.sandals@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 98, "name": "Anna Sakiqi", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "anna.sakiqi@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 99, "name": "Denise Todd", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "denise.todd@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 100, "name": "Didier Faure", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "didier.faure@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 101, "name": "Michael Barber", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "michael.barber@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 102, "name": "Ilham Bibi Asim Shah", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "ilham.asim@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 103, "name": "Myra Koelle", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "Myra.Koelle@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 104, "name": "Sonya Suter", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "sonya.suter@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 105, "name": "Amélie Bouckenooghe", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "amelie.bouckenooghe@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 106, "name": "Alexandra Clement-Jones", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "alexandra.clement-jones@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 107, "name": "Thiago Lamelo", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "thiago.lamelo@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 108, "name": "Deepthi Anilkumar", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UAE", "email": "deepthi.anilkumar@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 109, "name": "Kyore Beun", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Argentina", "email": "kyore.beun@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 110, "name": "Kendal Anne Stewart", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "kendal.stewart@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 111, "name": "Howlader Nashara", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "howlader.nashara@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 112, "name": "Hugues Boulnois", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Qatar", "email": "hugues.boulnois@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 113, "name": "Anna Needs", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Australia", "email": "anna.needs@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 114, "name": "Romina Genovesi", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Greece", "email": "romina.genovesi@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 115, "name": "Alek Suni", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "alek.suni@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 116, "name": "Biniyam Yigletu Weldekirkos", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ethiopia", "email": "biniyam.yigletu@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 117, "name": "Josh Wright", "region": "Knowledge", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "New Zealand", "email": "Josh.wright@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 118, "name": "Katie Barnum", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "katie.barnum@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 119, "name": "Sarah Rinehart", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Australia", "email": "sarah.rinehart@deliveryassociates.com", "employmentType": "Fixed-term Employee"},
  {"id": 120, "name": "Matthew Rowett", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "matt.rowett@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 121, "name": "Dayo Awolaja", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Nigeria", "email": "dayo.awolaja@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 122, "name": "Deidra Dilworth", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "deidra.dilworth@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 123, "name": "Erin Dennis", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "erin.dennis@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 124, "name": "Maria Rodrigues", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "maria.rodrigues@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 125, "name": "Yekaterina Cherednichenko", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Qatar", "email": "kate.cherednichenko@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 126, "name": "Kelly Salerno", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "kelly.salerno@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 127, "name": "Martin Wachs", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Argentina", "email": "martin.wachs@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 128, "name": "Matthew Salguero", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "matthew.salguero@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 129, "name": "Aditi Bawa", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "aditi.bawa@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 130, "name": "Iani Zeigerman", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "iani.zeigerman@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 131, "name": "Celeste Carano", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "celeste.carano@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 132, "name": "Aroosa Khan", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UAE", "email": "aroosa.khan@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 133, "name": "Diana Paredes", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "diana.paredes@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 134, "name": "Katherine Highstrete", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "kate.highstrete@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 135, "name": "Emilio Hungria", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Dominican Republic", "email": "emilio.hungria@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 136, "name": "Leilani Dashner", "region": "DEIB", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "leilani.dashner@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 137, "name": "Colleen Narlock", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "colleen.narlock@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 138, "name": "Sarah Canny", "region": "Knowledge", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "sarah.canny@deliveryassociates.com", "employmentType": "Fixed-term Employee"},
  {"id": 139, "name": "Francisca Villalobos", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Chile", "email": "francisca.villalobos@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 140, "name": "Alvin Huff", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "alvin.huff@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 141, "name": "Richard Eyre", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "richard.eyre@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 142, "name": "Juliana Barbosa", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "juliana.barbosa@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 143, "name": "Madison Mack", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "madison.mack@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 144, "name": "Salwa Saad", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Lebanon", "email": "salwa.saad@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 145, "name": "Lara El Feghaly", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UAE", "email": "lara.elfeghaly@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 146, "name": "Marcela Delgado", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Spain", "email": "marcela.delgado@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 147, "name": "Michael Atta-Mensah", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ghana", "email": "michael.atta-mensah@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 148, "name": "Sophie Smalls", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "sophie.smalls@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 149, "name": "Josep Casas", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Spain", "email": "josep.casas@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 150, "name": "Fatima Khan", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "fatima.khan@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 151, "name": "Grace Pynnonen", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "grace.pynnonen@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 152, "name": "Abigail Smock", "region": "Growth", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "abigail.smock@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 153, "name": "Erica Hummel", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "erica.hummel@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 154, "name": "Alex Hoffberg", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "alex.hoffberg@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 155, "name": "Matthew Ramirez", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "matthew.ramirez@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 156, "name": "Emily Mangan", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "emily.mangan@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 157, "name": "Marie Loeb", "region": "Knowledge", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "marie.loeb@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 158, "name": "Ivan Markovic", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "ivan.markovic@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 159, "name": "Muhammad Bilal Ali Khan", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "bilal.khan@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 160, "name": "Michelle Thomassian", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "michelle.thomassian@deliveryassociates.com", "employmentType": "Fixed-term Employee"},
  {"id": 161, "name": "Aissatou Gaye", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Senegal", "email": "aissatou.gaye@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 162, "name": "Olia Gladkova-Burgess", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Netherlands", "email": "olia.gladkovaburgess@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 163, "name": "Dharmesh Chauhan", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "dharmesh.chauhan@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 164, "name": "Stephanie Hagspihl", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "stephanie.hagspihl@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 165, "name": "Kate Epstein", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Australia", "email": "kate.epstein@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 166, "name": "Elizabeth Saunders", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "elizabeth.saunders@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 167, "name": "Shiv Kumar Veerd", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "shiv.veerd@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 168, "name": "Christine Kidd", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "christine.kidd@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 169, "name": "Yukina Matsumoto", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Japan", "email": "yukina.matsumoto@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 170, "name": "Mariam Aamir", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UAE", "email": "mariam.aamir@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 171, "name": "Semere Mulugeta", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ethiopia", "email": "semere.mulugeta@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 172, "name": "Efeoghene Ekperigin", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Canada", "email": "efe.ekperigin@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 173, "name": "Amanda Lui Beck", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "abeck@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 174, "name": "Sayaf Iqbal", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "sayaf.iqbal@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 175, "name": "Diana Caceres", "region": "Knowledge", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "diana.caceres@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 176, "name": "Pooja Patel", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "pooja.patel@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 177, "name": "Lucero Vargas", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "lucero.vargas@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 178, "name": "Kelly Crowley", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "kell.crowley@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 179, "name": "Laura Urdapilleta", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "laura.urdapilleta@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 180, "name": "Jacob Masina", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "jacob.masina@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 181, "name": "Shahan Farid Rao", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "shahan.rao@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 182, "name": "Carla Cachis Gonzales", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "carla.gonzales@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 183, "name": "Miguel Jaramillo", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "miguel.jaramillo@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 184, "name": "Aislyn Orji", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "aislyn.orji@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 185, "name": "Timothy Ponciano", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "tim.ponciano@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 186, "name": "Gary Reville", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ireland", "email": "gary.reville@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 187, "name": "Evalynn Rosado", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "evalynn.rosado@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 188, "name": "Greta Serna", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Mexico", "email": "greta.serna@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 189, "name": "Alexandra Bracken", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "alexandra.bracken@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 190, "name": "Harry Crimi", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "harry.crimi@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 191, "name": "Gina Karsten", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "gina.karsten@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 192, "name": "Alvaro Sanchez", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Mexico", "email": "alvaro.sanchez@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 193, "name": "James Echterhoff", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "James.Echterhoff@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 194, "name": "Luciana Petrone", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Argentina", "email": "luciana.petrone@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 195, "name": "Isabella Carnauba", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "isabella.carnauba@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 196, "name": "Josh Wiseman", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Australia", "email": "josh.wiseman@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 197, "name": "Pablo Marzocca", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "pablo.marzocca@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 198, "name": "Deepika Ramachandran", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "deepika.ramachandran@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 199, "name": "Palesa Thinta", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Cote D'Ivoire", "email": "palesa.thinta@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 200, "name": "Erick Sanchez", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "erick.sanchez@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 201, "name": "Jennifer Kishinevsky", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "jennifer.kishinevsky@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 202, "name": "Christina Auguste", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "christina.auguste@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 203, "name": "Edem Dzodzomenyo", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "edem.dzodzomenyo@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 204, "name": "Oyinkansola Oshodi", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "kansola.oshodi@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 205, "name": "Rodrigo de Assis Pereira", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "rodrigo.pereira@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 206, "name": "Javeria Siddiqui", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "javeria.siddiqui@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 207, "name": "Muhammad Arslan Farid", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "arslan.faridrao@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 208, "name": "Lakshman Nirthanakumaran", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Australia", "email": "Lakshman.Nirthanakumaran@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 209, "name": "Narjes Jafarian", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Qatar", "email": "narjes.jafarian@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 210, "name": "Luciana Debenedetti", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "luciana.debenedetti@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 211, "name": "Mohamed Fizman Bin Mohamed Jamal", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Qatar", "email": "fizman.jamal@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 212, "name": "Aminta Claudette Gueye", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Senegal", "email": "aminta.gueye@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 213, "name": "Amarilis Altagracia Aquino", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Dominican Republic", "email": "amarilis.altagracia@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 214, "name": "Fabiola Alfaro", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "fabiola.alfaro@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 215, "name": "Colin Taylor", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "colin.taylor@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 216, "name": "Gedeon Ndakmissou", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Central African Republic", "email": "gedeon.vei@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 217, "name": "Hayat Ebrahim Yesuf", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ethiopia", "email": "hayat.ebrahim@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 218, "name": "Luisa Souza", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "luisa.costa@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 219, "name": "Uchechukwu Nwokediuko", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Nigeria", "email": "Uchechukwu.Nwokediuko@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 220, "name": "Ifeanyichukwu Okaro", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Nigeria", "email": "Ifeanyi.okaro@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 221, "name": "Tabitha Ngugi", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Rwanda", "email": "tabitha.ngugi@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 222, "name": "Guetwendé Romaric Compaore", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Central African Republic", "email": "romaric.compaore@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 223, "name": "Clara Schettino", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "clara.schettino@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 224, "name": "Tayla Murphy", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Australia", "email": "tayla.murphy@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 225, "name": "Khadija Faisal", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "khadija.faisal@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 226, "name": "Uzair Akram", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UAE", "email": "uzair.akram@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 227, "name": "Veronica Dickson La Rotta", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "veronica.dickson@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 228, "name": "Julius Houehou", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Togo", "email": "julius.houehou@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 229, "name": "Caio Sato", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "caio.sato@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 230, "name": "Destini Hornbuckle", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "destini.hornbuckle@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 231, "name": "Ana Osorio", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "ana.osorio@deliveryassociates.com", "employmentType": "Fixed-term Employee"},
  {"id": 232, "name": "Charity Whitehead", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "charity.whitehead@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 233, "name": "Sophia Salazar", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "sophia.salazar@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 234, "name": "Andrea Franco Gracia", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ecuador", "email": "andrea.francogracia@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 235, "name": "Jerusalem Tamire", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Ethiopia", "email": "jerusalem.tamire@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 236, "name": "Ashleigh O'Mahony", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "ashleigh.omahony@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 237, "name": "Laurel Blatchford", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "laurel.blatchford@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 238, "name": "Arqam Lodhi", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Netherlands", "email": "arqam.lodhi@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 239, "name": "Sadegh Eghdami", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "sadegh.eghdami@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 240, "name": "Ruth Thomas", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UAE", "email": "ruth.thomas@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 241, "name": "Fay Terrett", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "fay.terrett@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 242, "name": "Andrew Bromley", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "andrew.bromley@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 243, "name": "Paula Davila Ma", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "paula.davila@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 244, "name": "Adolfo Torrego Boscarino", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "Adolfo.Torrego@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 245, "name": "Becka Nordstrom", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "becka.nordstrom@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 246, "name": "Anna Walters", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "anna.walters@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 247, "name": "Caroline Schmutte", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Germany", "email": "caroline.schmutte.ext@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 248, "name": "Lindsay Kate Van Landeghem", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "lindsay.vanlandeghem@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 249, "name": "Shirisha Nampalli", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Australia", "email": "shirisha.nampalli@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 250, "name": "Tatenda Shoko", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Zimbabwe", "email": "tatenda.shoko@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 251, "name": "Clay McCoy", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "clay.mccoy@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 252, "name": "Anorah John", "region": "APAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Australia", "email": "anorah.john@deliveryassociates.com", "employmentType": "Contractor"},
  {"id": 253, "name": "Amanda Dawes Ibañez", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Chile", "email": "amanda.dawes@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 254, "name": "Marc Janoff", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "marc.janoff@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 255, "name": "Erica Williams", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "erica.williams@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 256, "name": "Carla Fuente", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Spain", "email": "carla.fuente@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 257, "name": "Michael Greenblatt", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "michael.greenblatt@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 258, "name": "Juliette Clara Ndao", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Senegal", "email": "juliette.ndao@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 259, "name": "Eva Kanyagia", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Zambia", "email": "eva.kanyagia@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 260, "name": "Emma Hayward", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "emma.hayward@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 261, "name": "Gustavo Castillo", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "gustavo.castillo@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 262, "name": "Shira DeCovnick", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "shira.decovnick@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 263, "name": "Maricielo de los Angeles Blascano La Hoz", "region": "Knowledge", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "maricielo.blascano@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 264, "name": "Holly Liu", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "holly.liu@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 265, "name": "Aneesa Andrabi", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "aneesa.andrabi@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 266, "name": "Katharina Davies", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "katharina.davies@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 267, "name": "Laura de la Rosa", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Dominican Republic", "email": "laura.delarosa@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 268, "name": "Camielle Headlam", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "camielle.headlam@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 269, "name": "Monica Hidalgo Reynolds", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Spain", "email": "monica.hidalgo@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 270, "name": "Clara Lyle", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "clara.lyle@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 271, "name": "Chinwenwo Weli", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Rwanda", "email": "chinwenwo.weli@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 272, "name": "Victor Jimenez", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "victor.jimenez@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 273, "name": "Alexandra Webster", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "allie.webster@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 274, "name": "Katerina Austerhuber", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UAE", "email": "katerina.austerhuber@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 275, "name": "Megan Reichert", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "Megan.Reichert@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 276, "name": "Marc Anthony Branch", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "marcanthony.branch@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 277, "name": "Leonardo Furtado Melo", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "leonardo.furtado@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 278, "name": "Silvana Pozo Fortunic", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "silvana.pozo@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 279, "name": "Jeremías Bravo", "region": "Central Finance Ops", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Argentina", "email": "jeremias.bravo@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 280, "name": "Zohra Sohail", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Pakistan", "email": "zohra.sohail@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 281, "name": "Tushar Vohra", "region": "Middle East", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UAE", "email": "tushar.vohra@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 282, "name": "Isabella Rozzino", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "isabella.rozzino@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 283, "name": "Matheus Guerra", "region": "People", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Brazil", "email": "matheus.guerra@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 284, "name": "Neha Kulsh", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "neha.kulsh@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 285, "name": "Khady Marieme Dieye", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Burkina Faso", "email": "khadymarieme.dieye@deliveryassociates.com", "employmentType": "Long term contractor"},
  {"id": 286, "name": "Ryan Nakazaki", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "Ryan.Nakazaki@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 287, "name": "Christopher Tingley", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "Chris.Tingley@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 288, "name": "Charlie Davis", "region": "Europe", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "UK", "email": "charlie.davis@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 289, "name": "Paul Kiekhaefer", "region": "North America", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "USA", "email": "paul.kiekhaefer@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 290, "name": "Maruxa Deza", "region": "LAC", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Peru", "email": "maruxa.deza@deliveryassociates.com", "employmentType": "Permanent Employee"},
  {"id": 291, "name": "Sani Muhammad", "region": "Africa", "roomNumber": "", "roomType": "Deluxe Room", "checkIn": "2027-02-02", "checkOut": "2027-02-05", "bedding": "King", "sharing": "Solo", "vip": false, "status": "Not confirmed", "notes": "", "attendanceStatus": "Invited", "location": "Nigeria", "email": "sani.muhammad@deliveryassociates.com", "employmentType": "Long term contractor"}
];


// Arrival airports per the Naboo Detailed Flight Study (C-P123)
// CMN = Casablanca Mohammed V International (connecting to Marrakesh)
// RAK = Marrakesh Menara (direct to Marrakesh)
const ARRIVAL_AIRPORT_BY_REGION = {
  "Argentina":           "CMN", // via Madrid (MAD)
  "Australia":           "RAK", // via Dubai (DXB)
  "Benin":               "CMN",
  "Brazil":              "CMN",
  "Burkina Faso":        "CMN",
  "Cameroon":            "CMN",
  "Central African Republic": "CMN", // via Douala (DLA)
  "Chile":               "CMN", // via Paris (CDG)
  "Costa Rica":          "CMN",
  "Côte d'Ivoire":       "CMN",
  "Dominican Republic":  "CMN",
  "Ecuador":             "CMN", // via Madrid (MAD)
  "Ethiopia":            "CMN",
  "Gambia":              "CMN",
  "Ghana":               "CMN",
  "Greece":              "RAK", // via Paris (CDG)
  "Indonesia":           "RAK", // via Doha (DOH)
  "Ireland":             "RAK",
  "Japan":               "RAK",  // via various
  "Jordan":              "CMN", // via Madrid (MAD)
  "Kenya":               "RAK", // via Doha (DOH)
  "Lebanon":             "CMN",
  "Mexico":              "CMN", // via Madrid (MAD)
  "Netherlands":         "RAK",
  "Nigeria":             "CMN",
  "Pakistan":            "RAK", // via Doha (DOH)
  "Peru":                "CMN", // via Madrid (MAD)
  "Qatar":               "RAK",
  "Rwanda":              "RAK", // via Doha (DOH)
  "Senegal":             "CMN",
  "Sierra Leone":        "CMN",
  "Spain":               "RAK",
  "The Bahamas":         "CMN", // via Miami (MIA)
  "Togo":                "CMN",
  "UAE":                 "RAK", // via Dubai (DXB)
  "Uganda":              "RAK", // via Doha (DOH)
  "UK":                  "RAK",
  "USA":                 "CMN",
  "Zambia":              "RAK", // via Dubai (DXB)
  "Zimbabwe":            "RAK", // via Dubai (DXB)
};

// Derive arrival airport from region field on person record
function getArrivalAirport(person) {
  if (person.arrivalAirport) return person.arrivalAirport;
  // Try to match region to a country in the lookup
  const region = person.region || "";
  // Direct match
  if (ARRIVAL_AIRPORT_BY_REGION[region]) return ARRIVAL_AIRPORT_BY_REGION[region];
  // Region-to-country fallback
  const regionMap = {
    "North America": "USA", "LAC": "Brazil", "Europe": "UK",
    "Africa": "Ghana", "Middle East": "UAE", "APAC": "Australia",
    "People": "UK", "Growth": "USA", "Knowledge": "USA",
    "Central Finance Ops": "UK", "DEIB": "USA",
  };
  const country = regionMap[region];
  return country ? (ARRIVAL_AIRPORT_BY_REGION[country] || "CMN") : "CMN";
}

const FLIGHT_STATUS_COLORS = {
  "Booked":     { bg:"#f0fdf4", text:"#166534" },
  "Pending":    { bg:"#fffbeb", text:"#92400e" },
  "Not booked": { bg:"#f1f5f9", text:"#475569" },
  "Cancelled":  { bg:"#fef2f2", text:"#991b1b" },
};
const FLIGHT_STATUSES = ["Not booked","Pending","Booked","Cancelled"];

function FlightsSection({ people, setPeople }) {
  const rows = (people || []).filter(r => !REMOVE_FROM_ROOMING.has(r.attendanceStatus||"Invited"));
  const upd = (id,f,v) => setPeople(prev => (prev||[]).map(r => r.id===id?{...r,[f]:v}:r));
  const [search, setSearch]     = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [filterRegion, setFilterRegion] = useState("All");

  const filtered = rows.filter(r =>
    (!search || r.name.toLowerCase().includes(search.toLowerCase())) &&
    (filterStatus==="All" || (r.flightStatus||"Not booked")===filterStatus) &&
    (filterRegion==="All" || r.region===filterRegion)
  );

  const booked     = rows.filter(r=>(r.flightStatus||"Not booked")==="Booked").length;
  const pending    = rows.filter(r=>(r.flightStatus||"Not booked")==="Pending").length;
  const notBooked  = rows.filter(r=>!r.flightStatus||r.flightStatus==="Not booked").length;
  const cancelled  = rows.filter(r=>(r.flightStatus||"Not booked")==="Cancelled").length;
  const regions    = ["All",...new Set(rows.map(r=>r.region).filter(Boolean))].sort();

  const cmnCount = rows.filter(r => getArrivalAirport(r) === "CMN").length;
  const rakCount = rows.filter(r => getArrivalAirport(r) === "RAK").length;

  return (
    <div>
      {/* Stats */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:12, marginBottom:12 }}>
        {[["Booked",booked,"#22c55e"],["Pending",pending,"#f59e0b"],["Not booked",notBooked,"#94a3b8"],["Cancelled",cancelled,"#ef4444"]].map(([l,v,c])=>(
          <div key={l} style={{ background:"#f8fafc", borderRadius:8, padding:"12px 16px", border:`1px solid ${c}33`, textAlign:"center" }}>
            <div style={{ fontSize:10, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:2 }}>{l}</div>
            <div style={{ fontSize:20, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</div>
            <div style={{ fontSize:10, color:"#94a3b8" }}>{Math.round(v/rows.length*100)}% of {rows.length}</div>
          </div>
        ))}
      </div>

      {/* Arrival airport summary */}
      <div style={{ display:"flex", gap:10, marginBottom:14 }}>
        {[["RAK – Marrakesh Menara (direct)",rakCount,"#3b82f6"],["CMN – Casablanca Mohammed V (connecting)",cmnCount,"#f59e0b"]].map(([l,v,c])=>(
          <div key={l} style={{ background:"#f8fafc", borderRadius:8, padding:"8px 14px", border:`1px solid ${c}33`, display:"flex", alignItems:"center", gap:8 }}>
            <span style={{ fontSize:14, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</span>
            <span style={{ fontSize:11, color:"#475569" }}>{l}</span>
          </div>
        ))}
        <div style={{ fontSize:10, color:"#94a3b8", alignSelf:"center", marginLeft:4 }}>Per Naboo flight study. Override per person where needed.</div>
      </div>

      <ProgressBar done={booked} total={rows.length} />

      {/* Filters */}
      <div style={{ display:"flex", gap:8, marginBottom:14, marginTop:14, flexWrap:"wrap", alignItems:"center" }}>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name…"
          style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"5px 10px", fontSize:12, color:"#1e293b", background:"#fff", outline:"none", width:160 }} />
        <div style={{ borderLeft:"1px solid #e2e8f0", height:18 }} />
        {["All",...FLIGHT_STATUSES].map(s=>(
          <button key={s} onClick={()=>setFilterStatus(s)}
            style={{ background:filterStatus===s?(FLIGHT_STATUS_COLORS[s]?.bg||"#1e293b"):"#fff", color:filterStatus===s?(FLIGHT_STATUS_COLORS[s]?.text||"#fff"):"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer", fontWeight:filterStatus===s?600:400 }}>{s}</button>
        ))}
        <div style={{ borderLeft:"1px solid #e2e8f0", height:18 }} />
        <select value={filterRegion} onChange={e=>setFilterRegion(e.target.value)}
          style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"5px 10px", fontSize:12, color:"#475569", background:"#fff", outline:"none" }}>
          {regions.map(r=><option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      {/* Table */}
      <div style={{ overflowX:"auto" }}>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
          <THead cols={["Name","Region","Departing Airport","Arrival Airport","Flight In","Flight Out","Airline","Confirmation #","Flight Status","Notes"]} />
          <tbody>{filtered.map((row,i)=>{
            const sc = FLIGHT_STATUS_COLORS[row.flightStatus||"Not booked"];
            const arrivalAirport = getArrivalAirport(row);
            return (
              <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background:i%2===0?"#fff":"#fafafa" }}>
                <td style={{ padding:"7px 10px", fontWeight:600, minWidth:160 }}>{row.name}</td>
                <td style={{ padding:"7px 10px", color:"#64748b" }}>{row.region||"—"}</td>
                <td style={{ padding:"7px 10px" }}><EC value={row.departingAirport||""} onChange={v=>upd(row.id,"departingAirport",v)} mono /></td>
                <td style={{ padding:"7px 10px" }}>
                  <select value={row.arrivalAirport||arrivalAirport} onChange={e=>upd(row.id,"arrivalAirport",e.target.value)}
                    style={{ background:row.arrivalAirport||arrivalAirport==="RAK"?"#eff6ff":"#fffbeb",
                      color:row.arrivalAirport||arrivalAirport==="RAK"?"#1e40af":"#92400e",
                      border:"none", borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 6px", cursor:"pointer", outline:"none" }}>
                    <option value="RAK">RAK – Marrakesh Menara</option>
                    <option value="CMN">CMN – Casablanca Mohammed V</option>
                  </select>
                </td>
                <td style={{ padding:"7px 10px" }}><EC value={row.flightIn||""} onChange={v=>upd(row.id,"flightIn",v)} mono /></td>
                <td style={{ padding:"7px 10px" }}><EC value={row.flightOut||""} onChange={v=>upd(row.id,"flightOut",v)} mono /></td>
                <td style={{ padding:"7px 10px" }}><EC value={row.airline||""} onChange={v=>upd(row.id,"airline",v)} /></td>
                <td style={{ padding:"7px 10px" }}><EC value={row.flightRef||""} onChange={v=>upd(row.id,"flightRef",v)} mono /></td>
                <td style={{ padding:"7px 8px" }}>
                  <select value={row.flightStatus||"Not booked"} onChange={e=>upd(row.id,"flightStatus",e.target.value)}
                    style={{ background:sc.bg, color:sc.text, border:`1px solid ${sc.text}33`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 6px", cursor:"pointer", outline:"none" }}>
                    {FLIGHT_STATUSES.map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}</option>)}
                  </select>
                </td>
                <td style={{ padding:"6px 8px" }}><EC value={row.flightNotes||""} onChange={v=>upd(row.id,"flightNotes",v)} /></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </div>
  );
}

function RoomingListSection({ people, setPeople }) {
  // Only include people who are Invited or Attending (not excluded by attendance status)
  const allPeople = people || [];
  const rooms    = allPeople.filter(r => !REMOVE_FROM_ROOMING.has(r.attendanceStatus||"Invited"));
  const setRooms = (updater) => {
    setPeople(prev => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      // next is the filtered subset; merge back into full array
      const nextMap = Object.fromEntries(next.map(r=>[r.id,r]));
      return (prev||[]).map(r => nextMap[r.id] ? nextMap[r.id] : r).filter(r => !REMOVE_FROM_ROOMING.has(r.attendanceStatus||"Invited") ? true : true);
    });
  };
  // Simpler: since rooms is a filtered view, upd goes directly to setPeople
  const upd = (id,f,v) => setPeople(prev => (prev||[]).map(r => r.id===id?{...r,[f]:v}:r));
  const removeRoom = (id) => setPeople(prev => (prev||[]).filter(r => r.id!==id));

  const [filterStatus, setFilterStatus] = useState("All");
  const [filterVIP, setFilterVIP] = useState("All");
  const [search, setSearch] = useState("");

  const filtered = rooms.filter(r =>
    (filterStatus==="All" || r.status===filterStatus) &&
    (filterVIP==="All" || (filterVIP==="VIP" ? r.vip : !r.vip)) &&
    (!search || r.name.toLowerCase().includes(search.toLowerCase()) || (r.region||"").toLowerCase().includes(search.toLowerCase()))
  );

  const confirmed = rooms.filter(r=>r.status==="Confirmed"||r.status==="Checked in").length;
  const vipCount  = rooms.filter(r=>r.vip).length;
  const earlyArr  = rooms.filter(r=>r.checkIn && r.checkIn<"2027-02-02").length;

  // ── Per-night occupancy tracker ──────────────────────────────────────────
  // Build all dates that appear in the data
  const NIGHT_LABELS = {
    "2027-01-30": "Fri 30 Jan",
    "2027-01-31": "Sat 31 Jan",
    "2027-02-01": "Sun 1 Feb",
    "2027-02-02": "Mon 2 Feb (GLS)",
    "2027-02-03": "Tue 2 Feb (Day 1)",
    "2027-02-04": "Wed 3 Feb (Day 2)",
    "2027-02-05": "Thu 4 Feb (Day 3)",
    "2027-02-06": "Fri 6 Feb",
    "2027-02-07": "Sat 7 Feb",
    "2027-02-08": "Sun 8 Feb",
    "2027-02-09": "Mon 9 Feb",
  };
  const NIGHTS = Object.keys(NIGHT_LABELS).sort();
  // A person occupies a room on a night if checkIn <= night < checkOut
  const nightCounts = NIGHTS.map(night => ({
    date: night,
    label: NIGHT_LABELS[night],
    total: rooms.filter(r => r.checkIn && r.checkOut && r.checkIn <= night && r.checkOut > night).length,
    confirmed: rooms.filter(r => r.checkIn && r.checkOut && r.checkIn <= night && r.checkOut > night && (r.status==="Confirmed"||r.status==="Checked in")).length,
  }));
  const maxOcc = Math.max(...nightCounts.map(n => n.total), 1);
  const CONTRACT_ROOMS = 375; // 75 early + 300 core per quote

  return (
    <div>
      {/* Room Reduction Allowance table */}
      <div style={{ background:"#fff", border:"1px solid #e2e8f0", borderRadius:8, padding:"14px 16px", marginBottom:16 }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
          <div style={{ fontSize:12, fontWeight:700, color:"#1e293b" }}>Room Reduction Allowances</div>
          <div style={{ flex:1, height:1, background:"#e2e8f0" }} />
          <span style={{ fontSize:10, color:"#64748b", background:"#f8fafc", border:"1px solid #e2e8f0", borderRadius:4, padding:"2px 8px" }}>Kenzi Rose Garden · Booking #C-P123</span>
        </div>
        <div style={{ fontSize:11, color:"#94a3b8", marginBottom:12 }}>Reducing rooms after each deadline triggers a penalty on the full contract value (€549,553). The table below shows the minimum rooms you must retain at each attrition step to avoid the next penalty tier.</div>

        {/* Attrition steps — main table */}
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, marginBottom:14 }}>
          <thead>
            <tr style={{ background:"#f8fafc", borderBottom:"2px solid #e2e8f0" }}>
              {["Deadline","Penalty tier","Max you can release","Minimum rooms to keep","Financial exposure","Notes"].map(h=>(
                <th key={h} style={{ padding:"7px 10px", textAlign:"left", fontSize:10, color:"#64748b", fontWeight:700, textTransform:"uppercase", letterSpacing:"0.06em", whiteSpace:"nowrap" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              {
                deadline:    "Before Feb 2026",
                tier:        "None",
                tierColor:   "#22c55e",
                release:     375,
                keep:        0,
                exposure:    "€0",
                expColor:    "#22c55e",
                notes:       "Full cancellation possible at no cost",
              },
              {
                deadline:    "Feb – May 2026",
                tier:        "10%",
                tierColor:   "#22c55e",
                release:     337,  // 375 - 10% of 375 = 337.5 → 338 to keep; release 337
                keep:        38,   // 10% of 375
                exposure:    "€54,955",
                expColor:    "#22c55e",
                notes:       "10% of contract (€549,553) if cancelled entirely",
              },
              {
                deadline:    "May – Aug 2026",
                tier:        "20%",
                tierColor:   "#f59e0b",
                release:     300,  // release down to 75 (early arrival block minimum)
                keep:        75,   // 20% of 375 = 75
                exposure:    "€109,911",
                expColor:    "#f59e0b",
                notes:       "Must retain at minimum the early arrival block (75 rooms)",
              },
              {
                deadline:    "Aug – Nov 2026",
                tier:        "50%",
                tierColor:   "#f59e0b",
                release:     188, // 375 - 50% = 187.5 → keep 188; release 187
                keep:        188,
                exposure:    "€274,777",
                expColor:    "#f59e0b",
                notes:       "Half the contract value at risk — reduce early",
              },
              {
                deadline:    "After Nov 2026",
                tier:        "100%",
                tierColor:   "#ef4444",
                release:     0,
                keep:        375,
                exposure:    "€549,553",
                expColor:    "#ef4444",
                notes:       "No reduction possible without full financial liability",
              },
            ].map((row, i) => (
              <tr key={i} style={{ borderBottom:"1px solid #f1f5f9", background: row.tierColor==="#ef4444"?"#fff9f9": row.tierColor==="#f59e0b"&&i===3?"#fffdf5":"#fff" }}>
                <td style={{ padding:"8px 10px", fontWeight:600, color:"#1e293b", whiteSpace:"nowrap" }}>{row.deadline}</td>
                <td style={{ padding:"8px 10px" }}>
                  <span style={{ background: row.tierColor+"22", color:row.tierColor, fontWeight:700, fontSize:11, padding:"2px 8px", borderRadius:10 }}>{row.tier}</span>
                </td>
                <td style={{ padding:"8px 10px" }}>
                  <span style={{ fontFamily:"monospace", fontWeight:700, fontSize:13, color: row.release===0?"#cbd5e1":"#1e293b" }}>
                    {row.release === 0 ? "—" : row.release}
                  </span>
                  {row.release > 0 && <span style={{ fontSize:10, color:"#94a3b8", marginLeft:4 }}>rooms</span>}
                </td>
                <td style={{ padding:"8px 10px" }}>
                  <span style={{ fontFamily:"monospace", fontWeight:700, fontSize:14, color: row.keep===0?"#22c55e":row.tierColor }}>
                    {row.keep === 0 ? "0" : row.keep}
                  </span>
                  <span style={{ fontSize:10, color:"#94a3b8", marginLeft:4 }}>rooms</span>
                </td>
                <td style={{ padding:"8px 10px", color:row.expColor, fontWeight:700, fontSize:12 }}>{row.exposure}</td>
                <td style={{ padding:"8px 10px", color:"#94a3b8", fontSize:11 }}>{row.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Current headcount context */}
        <div style={{ background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:6, padding:"8px 12px", fontSize:11, color:"#166534", display:"flex", gap:16, alignItems:"center", flexWrap:"wrap" }}>
          <span style={{ fontWeight:700 }}>📊 Current position:</span>
          <span>Contracted: <strong>375 rooms</strong></span>
          <span>Core block: <strong>300 rooms</strong> (Nights 1–3)</span>
          <span>Early arrival: <strong>75 rooms</strong> (Night 0)</span>
          <span style={{ color:"#64748b" }}>Naboo service fee (€35,903) is fully earned regardless of any reduction.</span>
        </div>
      </div>
      {/* Per-night occupancy tracker */}
      <div style={{ background:"#fff", border:"1px solid #e2e8f0", borderRadius:8, padding:"14px 16px", marginBottom:16 }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:12 }}>
          <div style={{ fontSize:12, fontWeight:700, color:"#1e293b" }}>Rooms Per Night</div>
          <div style={{ flex:1, height:1, background:"#e2e8f0" }} />
          <div style={{ display:"flex", gap:12 }}>
            {[["#3b82f6","Tracked"],["#22c55e","Confirmed"],["#e2e8f0","Contract capacity ("+CONTRACT_ROOMS+")"]].map(([c,l])=>(
              <div key={l} style={{ display:"flex", alignItems:"center", gap:4 }}>
                <span style={{ width:8, height:8, borderRadius:2, background:c, display:"inline-block" }} />
                <span style={{ fontSize:10, color:"#64748b" }}>{l}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ display:"flex", gap:6, alignItems:"flex-end", overflowX:"auto", paddingBottom:4 }}>
          {nightCounts.map(n => {
            const barH = Math.max(Math.round((n.total / CONTRACT_ROOMS) * 80), 2);
            const confH = Math.max(Math.round((n.confirmed / CONTRACT_ROOMS) * 80), 1);
            const isCore = n.date >= "2027-02-02" && n.date <= "2027-02-05";
            const isOver = n.total > CONTRACT_ROOMS;
            return (
              <div key={n.date} style={{ flex:"0 0 auto", minWidth:62, display:"flex", flexDirection:"column", alignItems:"center", gap:3 }}>
                <div style={{ fontSize:10, fontWeight:700, color: isOver?"#ef4444":"#1e293b", fontFamily:"monospace" }}>{n.total}</div>
                <div style={{ position:"relative", width:42, height:80, background:"#f1f5f9", borderRadius:4, overflow:"hidden" }}>
                  {/* Contract line */}
                  <div style={{ position:"absolute", bottom: "100%", left:0, right:0, borderTop:"1px dashed #94a3b8", marginBottom:0 }} />
                  {/* Total bar */}
                  <div style={{ position:"absolute", bottom:0, left:0, right:0, height:barH, background: isOver?"#fecaca":isCore?"#bfdbfe":"#dbeafe", borderRadius:4, transition:"height 0.3s" }} />
                  {/* Confirmed bar */}
                  <div style={{ position:"absolute", bottom:0, left:0, right:0, height:confH, background: isCore?"#3b82f6":"#93c5fd", borderRadius:4, transition:"height 0.3s" }} />
                </div>
                <div style={{ fontSize:9, color: isCore?"#1e40af":"#64748b", fontWeight: isCore?700:400, textAlign:"center", lineHeight:1.3, maxWidth:62 }}>{n.label}</div>
              </div>
            );
          })}
          {/* Contract capacity reference column */}
          <div style={{ flex:"0 0 auto", minWidth:62, display:"flex", flexDirection:"column", alignItems:"center", gap:3 }}>
            <div style={{ fontSize:10, fontWeight:700, color:"#94a3b8", fontFamily:"monospace" }}>{CONTRACT_ROOMS}</div>
            <div style={{ position:"relative", width:42, height:80, background:"#f8fafc", borderRadius:4, border:"1px dashed #cbd5e1" }}>
              <div style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center" }}>
                <span style={{ fontSize:8, color:"#94a3b8", textAlign:"center", lineHeight:1.3 }}>max</span>
              </div>
            </div>
            <div style={{ fontSize:9, color:"#94a3b8", textAlign:"center", lineHeight:1.3 }}>Contract<br/>capacity</div>
          </div>
        </div>
        {/* Summary row */}
        <div style={{ display:"flex", gap:16, marginTop:10, paddingTop:10, borderTop:"1px solid #f1f5f9", flexWrap:"wrap" }}>
          {nightCounts.filter(n => n.date >= "2027-02-01" && n.date <= "2027-02-05").map(n => (
            <div key={n.date} style={{ fontSize:11, color:"#475569" }}>
              <span style={{ fontWeight:600, color:"#1e293b" }}>{n.label.split(" ").slice(0,3).join(" ")}:</span>{" "}
              {n.total} rooms
              {n.total > CONTRACT_ROOMS && <span style={{ color:"#ef4444", fontWeight:600 }}> ⚠ over contract</span>}
              {n.confirmed > 0 && <span style={{ color:"#22c55e" }}> ({n.confirmed} confirmed)</span>}
            </div>
          ))}
        </div>
      </div>
      {rooms.some(r=>!r.name) && (
        <div style={{ background:"#fffbeb", border:"1px solid #fcd34d", borderRadius:6, padding:"7px 12px", marginBottom:10, fontSize:11, color:"#92400e", display:"flex", alignItems:"center", gap:6 }}>
          <span>⚠</span>
          <span><strong>{rooms.filter(r=>!r.name).length}</strong> room row{rooms.filter(r=>!r.name).length!==1?"s":""} with no name — go to Attendees to assign</span>
        </div>
      )}
      <div style={{ display:"flex", gap:20, marginBottom:16, alignItems:"center", flexWrap:"wrap" }}>
        {[[`${rooms.length}`,"Total rooms","#3b82f6"],[`${confirmed}/${rooms.length}`,"Confirmed","#22c55e"],[`${vipCount}`,"VIP rooms","#a78bfa"],[`${earlyArr}`,"Early arrivals","#f59e0b"]].map(([v,l,c])=>(
          <div key={l} style={{ display:"flex", alignItems:"center", gap:5 }}>
            <span style={{ fontSize:16, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</span>
            <span style={{ fontSize:11, color:"#64748b" }}>{l}</span>
          </div>
        ))}
        <ProgressBar done={confirmed} total={rooms.length} />
      </div>

      {/* Filters */}
      <div style={{ display:"flex", gap:8, marginBottom:14, flexWrap:"wrap", alignItems:"center" }}>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name or region…"
          style={{ border:"1px solid #e2e8f0", borderRadius:6, padding:"5px 10px", fontSize:12, color:"#1e293b", background:"#fff", outline:"none", width:180 }} />
        {["All",...CHECKIN_STATUS].map(s=>(
          <button key={s} onClick={()=>setFilterStatus(s)}
            style={{ background:filterStatus===s?(CK_COLORS[s]||"#1e293b"):"#fff", color:filterStatus===s?(CK_TEXT[s]||"#fff"):"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer", fontWeight:filterStatus===s?600:400 }}>{s}</button>
        ))}
        <div style={{ borderLeft:"1px solid #e2e8f0", height:18 }} />
        {[["All","All"],["VIP","VIP only"],["Non-VIP","Non-VIP"]].map(([v,l])=>(
          <button key={v} onClick={()=>setFilterVIP(v)}
            style={{ background:filterVIP===v?"#a78bfa":"#fff", color:filterVIP===v?"#fff":"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer", fontWeight:filterVIP===v?600:400 }}>{l}</button>
        ))}
      </div>

      {/* Table */}
      <div style={{ overflowX:"auto" }}>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
          <THead cols={["Name","Room No.","Room Type","Check-in","Check-out","Flight Status","Bedding","Sharing","VIP","Status","Notes",""]} />
          <tbody>{filtered.map((row,i)=>(
            <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background: row.vip ? "#faf5ff" : i%2===0?"#fff":"#fafafa" }}>
              <td style={{ padding:"7px 10px", fontWeight:row.vip?700:400, minWidth:160 }}><EC value={row.name} onChange={v=>upd(row.id,"name",v)} options={STAFF_NAMES} /></td>
              <td style={{ padding:"7px 10px" }}><EC value={row.roomNumber} onChange={v=>upd(row.id,"roomNumber",v)} mono /></td>
              <td style={{ padding:"7px 8px" }}>
                <select value={row.roomType} onChange={e=>upd(row.id,"roomType",e.target.value)}
                  style={{ background:"#f8fafc", border:"none", borderRadius:4, fontSize:11, color:"#475569", padding:"2px 5px", cursor:"pointer", outline:"none" }}>
                  {ROOM_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                </select>
              </td>
              <td style={{ padding:"7px 10px" }}><EC value={row.checkIn} onChange={v=>upd(row.id,"checkIn",v)} type="date" /></td>
              <td style={{ padding:"7px 10px" }}><EC value={row.checkOut} onChange={v=>upd(row.id,"checkOut",v)} type="date" /></td>
              <td style={{ padding:"7px 8px" }}>
                <select value={row.flightStatus||"Not booked"} onChange={e=>upd(row.id,"flightStatus",e.target.value)}
                  style={{ background:{"Booked":"#f0fdf4","Not booked":"#f1f5f9","Pending":"#fffbeb","Cancelled":"#fef2f2"}[row.flightStatus||"Not booked"]||"#f1f5f9",
                    color:{"Booked":"#166534","Not booked":"#475569","Pending":"#92400e","Cancelled":"#991b1b"}[row.flightStatus||"Not booked"]||"#475569",
                    border:"none", borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 5px", cursor:"pointer", outline:"none" }}>
                  {["Not booked","Pending","Booked","Cancelled"].map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}</option>)}
                </select>
              </td>
              <td style={{ padding:"7px 10px" }}><EC value={row.bedding} onChange={v=>upd(row.id,"bedding",v)} /></td>
              <td style={{ padding:"7px 10px" }}><EC value={row.sharing} onChange={v=>upd(row.id,"sharing",v)} /></td>
              <td style={{ padding:"7px 10px", textAlign:"center" }}>
                <input type="checkbox" checked={row.vip||false} onChange={e=>upd(row.id,"vip",e.target.checked)} style={{ accentColor:"#a78bfa", cursor:"pointer" }} />
              </td>
              <td style={{ padding:"7px 8px" }}>
                <select value={row.status} onChange={e=>upd(row.id,"status",e.target.value)}
                  style={{ background:CK_COLORS[row.status]||"#f1f5f9", color:CK_TEXT[row.status]||"#64748b", border:"none", borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 5px", cursor:"pointer", outline:"none" }}>
                  {CHECKIN_STATUS.map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}</option>)}
                </select>
              </td>
              <td style={{ padding:"6px 8px" }}><EC value={row.notes} onChange={v=>upd(row.id,"notes",v)} /></td>
              <td style={{ padding:"7px 10px" }}><button onClick={()=>removeRoom(row.id)} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <AddBtn label="+ Add person" onClick={() => setPeople(prev => [...(prev||[]), {
        id:Date.now(), name:"", region:"", guestType:"DA Colleague",
        passportCountry:"", visaStatus:"Not required",
        attendanceStatus:"Invited", dietaryReqs:"",
        roomNumber:"", roomType:"Deluxe Room", checkIn:"2027-02-02",
        checkOut:"2027-02-05", bedding:"King", sharing:"Solo",
        flightStatus:"Not booked", vip:false, status:"Not confirmed", notes:""
      }])} />
    </div>
  );
}

// ─── Gantt chart section ──────────────────────────────────────────────────────

function GanttSection({ milestones, tasks }) {
  const all = [
    ...milestones.filter(m=>m.deadline).map(m=>({...m, label:m.milestone, type:"Milestone", color:"#4f46e5"})),
    ...tasks.filter(t=>t.deadline).map(t=>({...t, label:t.task, type:"Task",
      color: t.priority==="Critical"?"#ef4444":t.priority==="High"?"#f97316":t.priority==="Medium"?"#f59e0b":"#94a3b8"})),
  ].sort((a,b)=>a.deadline<b.deadline?-1:1);

  if (!all.length) return <div style={{color:"#94a3b8",fontSize:13,padding:"20px 0"}}>No dated milestones or tasks to display.</div>;

  const dates = all.map(r=>new Date(r.deadline));
  const minD  = new Date(Math.min(...dates));
  const maxD  = new Date(Math.max(...dates));
  minD.setDate(minD.getDate()-3);
  maxD.setDate(maxD.getDate()+3);
  const span  = (maxD-minD)/(1000*60*60*24);
  const pct   = d => ((new Date(d)-minD)/(1000*60*60*24))/span*100;

  const SC_DOT = {"Complete":"#22c55e","In progress":"#f59e0b","Not started":"#cbd5e1","At risk":"#ef4444","Blocked":"#f43f5e"};

  // Month markers
  const months = [];
  const cur = new Date(minD.getFullYear(), minD.getMonth(), 1);
  while (cur<=maxD) {
    months.push({label:cur.toLocaleString("default",{month:"short",year:"2-digit"}), pct:Math.max(0,((cur-minD)/(1000*60*60*24))/span*100)});
    cur.setMonth(cur.getMonth()+1);
  }

  return (
    <div>
      <div style={{fontSize:11,color:"#64748b",marginBottom:12}}>
        {all.length} items · {all.filter(r=>r.status==="Complete").length} complete · {all.filter(r=>r.status==="At risk"||r.status==="Blocked").length} at risk
      </div>
      {/* Timeline header */}
      <div style={{position:"relative",height:20,marginBottom:4,marginLeft:220}}>
        {months.map((m,i)=>(
          <div key={i} style={{position:"absolute",left:`${m.pct}%`,fontSize:9,color:"#94a3b8",letterSpacing:"0.06em",textTransform:"uppercase",whiteSpace:"nowrap"}}>{m.label}</div>
        ))}
      </div>
      {/* Rows */}
      <div style={{display:"flex",flexDirection:"column",gap:4}}>
        {all.map((row,i)=>(
          <div key={row.id+row.type} style={{display:"flex",alignItems:"center",gap:8}}>
            {/* Label */}
            <div style={{width:220,flexShrink:0,display:"flex",alignItems:"center",gap:6}}>
              <span style={{width:7,height:7,borderRadius: row.type==="Milestone"?"2px":"50%",background:row.color,flexShrink:0}}/>
              <span style={{fontSize:11,color:"#1e293b",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",flex:1}} title={row.label}>{row.label}</span>
            </div>
            {/* Bar track */}
            <div style={{flex:1,position:"relative",height:20,background:"#f8fafc",borderRadius:4,overflow:"visible"}}>
              {/* Grid lines */}
              {months.map((m,mi)=> m.pct>0 && m.pct<100 ? <div key={mi} style={{position:"absolute",left:`${m.pct}%`,top:0,bottom:0,width:1,background:"#e2e8f0"}} /> : null)}
              {/* Diamond/dot marker */}
              <div style={{
                position:"absolute",
                left:`calc(${pct(row.deadline)}% - 8px)`,
                top:"50%",transform:"translateY(-50%)",
                width:14,height:14,
                background:row.type==="Milestone"?"#fff":row.color,
                border:`2px solid ${row.color}`,
                borderRadius:row.type==="Milestone"?2:"50%",
                boxShadow:"0 1px 3px #00000022",
                zIndex:2,
              }}>
                {row.type==="Milestone" && <div style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%) rotate(45deg)",width:7,height:7,background:row.color,borderRadius:1}}/>}
              </div>
              {/* Date label */}
              <div style={{position:"absolute",left:`calc(${pct(row.deadline)}% + 10px)`,top:"50%",transform:"translateY(-50%)",fontSize:9,color:"#94a3b8",whiteSpace:"nowrap"}}>
                {new Date(row.deadline).toLocaleDateString("en-GB",{day:"numeric",month:"short"})}
              </div>
            </div>
            {/* Status dot */}
            <div style={{width:8,height:8,borderRadius:"50%",background:SC_DOT[row.status]||"#cbd5e1",flexShrink:0}}/>
          </div>
        ))}
      </div>
      {/* Legend */}
      <div style={{display:"flex",gap:16,marginTop:16,paddingTop:12,borderTop:"1px solid #f1f5f9"}}>
        {[["Milestone (◆)","#4f46e5"],["Critical","#ef4444"],["High","#f97316"],["Medium","#f59e0b"],["Low","#94a3b8"]].map(([l,c])=>(
          <div key={l} style={{display:"flex",alignItems:"center",gap:4}}>
            <span style={{width:8,height:8,borderRadius:2,background:c,display:"inline-block"}}/>
            <span style={{fontSize:10,color:"#64748b"}}>{l}</span>
          </div>
        ))}
      </div>
    </div>
  );
}



// ─── Invoice Tracker Panel ────────────────────────────────────────────────────
const PAID_STATUSES_TRACKER = ["Paid","Approved","Submitted"];

function InvoiceTrackerPanel() {
  const [hub, setHub] = useSharedState(KEYS.hub, HUB_DATA);
  const [filterStatus, setFilterStatus] = useState("All");

  const allInvoices = (hub.budget || []).flatMap(row =>
    (row.invoices || []).map(inv => ({ ...inv, budgetCategory:row.category, budgetId:row.id }))
  );

  const invoiceMap = {};
  allInvoices.forEach(inv => {
    const key = inv.ref || `no-ref-${inv.id}`;
    if (!invoiceMap[key]) invoiceMap[key] = { ref:inv.ref, date:inv.date, status:inv.status, lines:[], totalAmount:0 };
    invoiceMap[key].lines.push({ category:inv.budgetCategory, budgetId:inv.budgetId, invId:inv.id, amount:parseFloat(inv.amount)||0 });
    invoiceMap[key].totalAmount += parseFloat(inv.amount)||0;
  });
  const consolidated = Object.values(invoiceMap);
  const filtered = filterStatus==="All" ? consolidated : consolidated.filter(inv=>inv.status===filterStatus);

  const updStatus = (ref, newStatus) => setHub(h => ({
    ...h, budget:(h.budget||[]).map(row => ({
      ...row, invoices:(row.invoices||[]).map(inv =>
        (inv.ref||`no-ref-${inv.id}`)===ref ? {...inv,status:newStatus} : inv
      )
    }))
  }));

  const delInvoice = (ref) => setHub(h => ({
    ...h, budget:(h.budget||[]).map(row => ({
      ...row, invoices:(row.invoices||[]).filter(inv=>(inv.ref||`no-ref-${inv.id}`)!==ref)
    }))
  }));

  const totalInvoiced = consolidated.reduce((s,inv)=>s+inv.totalAmount,0);
  const totalPaid     = consolidated.filter(inv=>PAID_STATUSES_TRACKER.includes(inv.status)).reduce((s,inv)=>s+inv.totalAmount,0);
  const totalPending  = consolidated.filter(inv=>inv.status==="Pending").reduce((s,inv)=>s+inv.totalAmount,0);

  const INV_STATUS_C = {
    "Pending":   { bg:"#f1f5f9", text:"#475569", dot:"#cbd5e1" },
    "Submitted": { bg:"#dbeafe", text:"#1e40af", dot:"#3b82f6" },
    "Approved":  { bg:"#fffbeb", text:"#92400e", dot:"#f59e0b" },
    "Paid":      { bg:"#f0fdf4", text:"#166534", dot:"#22c55e" },
    "Rejected":  { bg:"#fef2f2", text:"#991b1b", dot:"#ef4444" },
  };

  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12, marginBottom:14 }}>
        {[["Total Invoiced","$"+Math.round(totalInvoiced).toLocaleString(),"#3b82f6"],["Paid / Approved / Submitted","$"+Math.round(totalPaid).toLocaleString(),"#22c55e"],["Pending","$"+Math.round(totalPending).toLocaleString(),"#f59e0b"]].map(([l,v,c])=>(
          <div key={l} style={{ background:"#f8fafc", borderRadius:8, padding:"10px 14px", border:`1px solid ${c}22`, textAlign:"center" }}>
            <div style={{ fontSize:9, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:3 }}>{l}</div>
            <div style={{ fontSize:16, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{ display:"flex", gap:6, marginBottom:12, flexWrap:"wrap" }}>
        {["All","Pending","Submitted","Approved","Paid","Rejected"].map(s=>{
          const sc = INV_STATUS_C[s]||{bg:"#f1f5f9",text:"#475569",dot:"#cbd5e1"};
          const isActive = filterStatus===s;
          const count = s==="All" ? consolidated.length : consolidated.filter(i=>i.status===s).length;
          return <button key={s} onClick={()=>setFilterStatus(s)} style={{ background:isActive?sc.bg:"#fff", color:isActive?sc.text:"#64748b", border:`1px solid ${isActive?(sc.dot||"#cbd5e1")+"66":"#e2e8f0"}`, borderRadius:6, padding:"3px 10px", fontSize:11, cursor:"pointer", fontWeight:isActive?600:400 }}>{s} <span style={{ fontSize:10 }}>({count})</span></button>;
        })}
      </div>
      {consolidated.length===0 ? (
        <div style={{ color:"#94a3b8", fontSize:13, padding:"24px 0", textAlign:"center" }}>No invoices yet. Use "⬆ Upload Invoice" in the Budget tab to add them.</div>
      ) : filtered.length===0 ? (
        <div style={{ color:"#94a3b8", fontSize:13, padding:"16px 0", textAlign:"center" }}>No invoices with status "{filterStatus}".</div>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {filtered.map(inv=>{
            const sc = INV_STATUS_C[inv.status]||INV_STATUS_C["Pending"];
            return (
              <div key={inv.ref} style={{ background:"#fff", border:"1px solid #e2e8f0", borderRadius:8, overflow:"hidden" }}>
                <div style={{ display:"flex", alignItems:"center" }}>
                  <div style={{ width:4, alignSelf:"stretch", background:sc.dot, flexShrink:0 }} />
                  <div style={{ padding:"10px 10px", flexShrink:0 }}>
                    <select value={inv.status} onChange={e=>updStatus(inv.ref||"no-ref",e.target.value)}
                      style={{ background:sc.bg, color:sc.text, border:`1px solid ${sc.dot}55`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 6px", cursor:"pointer", outline:"none" }}>
                      {["Pending","Submitted","Approved","Paid","Rejected"].map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}{PAID_STATUSES_TRACKER.includes(s)?" ✓":""}</option>)}
                    </select>
                  </div>
                  <div style={{ flex:1, padding:"10px 10px", fontFamily:"monospace", fontSize:12, fontWeight:700, color:"#3b82f6" }}>{inv.ref||"—"}</div>
                  <div style={{ padding:"10px 10px", fontFamily:"monospace", fontSize:11, color:"#64748b", whiteSpace:"nowrap" }}>{inv.date||"—"}</div>
                  <div style={{ padding:"10px 14px", fontFamily:"monospace", fontSize:14, fontWeight:700, color:PAID_STATUSES_TRACKER.includes(inv.status)?"#166534":"#1e293b", whiteSpace:"nowrap" }}>${Math.round(inv.totalAmount).toLocaleString()}</div>
                  <div style={{ padding:"10px 8px" }}><span style={{ background:"#f1f5f9", color:"#64748b", borderRadius:4, padding:"2px 8px", fontSize:10 }}>{inv.lines.length} line{inv.lines.length!==1?"s":""}</span></div>
                  <div style={{ padding:"10px 8px" }}><button onClick={()=>delInvoice(inv.ref||`no-ref`)} style={{ background:"transparent", border:"none", color:"#fca5a5", cursor:"pointer", fontSize:13 }}>✕</button></div>
                </div>
                {inv.lines.length>0 && (
                  <div style={{ background:"#fafafa", padding:"6px 14px 8px 14px", borderTop:"1px solid #f1f5f9" }}>
                    <div style={{ fontSize:9, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:5 }}>Applied to budget lines</div>
                    <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                      {inv.lines.map((line,i)=>(
                        <div key={i} style={{ display:"flex", alignItems:"center", gap:6, background:"#fff", border:"1px solid #e2e8f0", borderRadius:6, padding:"3px 10px" }}>
                          <span style={{ fontSize:11, color:"#475569" }}>{line.category}</span>
                          <span style={{ fontFamily:"monospace", fontSize:11, fontWeight:600, color:"#1e293b" }}>${Math.round(line.amount).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Payment & Attrition Schedule ────────────────────────────────────────────

const PAY_STATUS_COLORS = {
  "Paid":     { bg:"#f0fdf4", text:"#166534", dot:"#22c55e" },
  "Submitted":{ bg:"#eff6ff", text:"#1e40af", dot:"#3b82f6" },
  "Due":      { bg:"#fef2f2", text:"#991b1b", dot:"#ef4444" },
  "Not due":  { bg:"#f8fafc", text:"#475569", dot:"#cbd5e1" },
};

const PAY_CAT_COLORS = {
  "Venue":        { bg:"#eff6ff", text:"#1e40af" },
  "F&B":          { bg:"#fdf4ff", text:"#7e22ce" },
  "Transport":    { bg:"#fff7ed", text:"#9a3412" },
  "AV":           { bg:"#f0fdf4", text:"#166534" },
  "Flights":      { bg:"#fffbeb", text:"#92400e" },
  "Fees":         { bg:"#f1f5f9", text:"#334155" },
  "Insurance":    { bg:"#fef2f2", text:"#991b1b" },
  "Other":        { bg:"#f8fafc", text:"#475569" },
};

const PAYMENT_SCHEDULE = [
  // ── Payment 1: Deposit upon signing — Feb 2026 ──
  // Per quote C-P123-QUOTE: 15% of third-party services (€76,935) + service fees in full (€35,903) + TVA (€112.50) = €112,950.50
  { id:1,  date:"2026-02-23", description:"Naboo deposit upon signing – 15% of services + full service fees (C-P123-CL-260223-3177)", category:"Venue", eur:112950, usd:Math.round(112950*1.1629), status:"Paid", ref:"C-P123-CL-260223-3177", notes:"Paid Feb 2026. Includes: 15% of third-party services (€76,935) + Naboo service fees in full (€35,903) + TVA (€112.50). Service fees non-refundable on cancellation." },

  // ── May invoice — contractual basis UNCONFIRMED ──
  { id:2,  date:"2026-05-21", description:"Naboo invoice C-P123-CL-2105-455939", category:"Venue", eur:102730, usd:Math.round(102730*1.1629), status:"Paid", ref:"C-P123-CL-2105-455939", notes:"Paid May 2026. Contractual basis for mid-term instalment to be confirmed with Naboo in writing. Includes €35,903 service fees — confirm with Naboo these are not double-billed vs Feb deposit." },

  // ── Payment 2: Balance — due before event (by ~Jan 2027) ──
  { id:3,  date:"2027-01-02", description:"Naboo balance payment – remaining amount due before event (pre-stay invoice)", category:"Venue", eur:333873, usd:Math.round(333873*1.1629), status:"Not due", ref:"", notes:"Per quote (section 2) and convention (Article 11.1): full balance due no later than 30 days before event. Total contract €549,553 less Feb deposit (€112,950.50) less May invoice (€102,730) = €333,872.50." },

  // ── Flights ──
  { id:4,  date:"2026-07-01", description:"Flights – economy bookings (Naboo)", category:"Flights", eur:0, usd:396139, status:"Not due", ref:"", notes:"Managed via Naboo. ~300 pax. Over budget vs allocation." },

  // ── Event insurance ──
  { id:5,  date:"2026-04-30", description:"Event insurance premium", category:"Insurance", eur:0, usd:7619, status:"Not due", ref:"", notes:"Over budget. Checking with Shiv." },

  // ── Carbon offsets ──
  { id:6,  date:"2026-07-01", description:"Carbon offset provider – estimated", category:"Other", eur:0, usd:30000, status:"Not due", ref:"", notes:"Provider TBC." },

  // ── Visas ──
  { id:7,  date:"2026-10-01", description:"Visa processing – estimated 19 visas", category:"Other", eur:0, usd:11047, status:"Not due", ref:"", notes:"~$500 per visa." },
];

const CANCELLATION_SCHEDULE = [
  { trigger:"More than 12 months before event (before Feb 2026)",  penaltyEur:0,      penaltyUsd:0,                      notes:"No penalty. Deposit refundable." },
  { trigger:"9–12 months before event (Feb–May 2026)",             penaltyEur:54955,  penaltyUsd:Math.round(54955*1.1629),  notes:"10% of total contract value." },
  { trigger:"6–9 months before event (May–Aug 2026)",              penaltyEur:109910, penaltyUsd:Math.round(109910*1.1629), notes:"20% of total contract value." },
  { trigger:"3–6 months before event (Aug–Nov 2026)",              penaltyEur:274775, penaltyUsd:Math.round(274775*1.1629), notes:"50% of total contract value." },
  { trigger:"Less than 3 months before event (after Nov 2026)",    penaltyEur:549550, penaltyUsd:Math.round(549550*1.1629), notes:"100% of total contract value." },
];

// ─── BEO Section ─────────────────────────────────────────────────────────────
// Banquet Event Orders — all F&B and event services for Kenzi Rose Garden 2027
// Seeded from Naboo quote C-P123-QUOTE (signed 24 Feb 2026)

const BEO_EVENTS = [
  {
    id:1, name:"Welcome Dinner – Jad Mahal", day:"Day 0 (Mon 1 Feb)", time:"20:00",
    venue:"Jad Mahal Restaurant, Kenzi Rose Garden", covers:300, status:"Contracted",
    contactApproved:false, finalNumbersSent:false, menuApproved:false, beoSigned:false,
    notes:"3-course menu + wine package. Privatisation of Jad Mahal.",
    items:[
      {id:1, description:"3-course menu",              unit:"Per person", qty:300, unitPriceEUR:84.00,  notes:"As per Naboo quote"},
      {id:2, description:"Restaurant privatisation",   unit:"Flat fee",   qty:1,   unitPriceEUR:19040.00, notes:"Full Jad Mahal venue hire"},
      {id:3, description:"Wine package",               unit:"Per person", qty:300, unitPriceEUR:33.60,  notes:"Included in welcome dinner package"},
    ]
  },
  {
    id:2, name:"Day 1 – Full Day Delegate Rate", day:"Day 1 (Tue 2 Feb)", time:"07:00",
    venue:"Kenzi Rose Garden – Atlas rooms + restaurant", covers:300, status:"Contracted",
    contactApproved:false, finalNumbersSent:false, menuApproved:false, beoSigned:false,
    notes:"Includes breakfast, 2× coffee breaks, buffet lunch, beverage package and plenary room hire.",
    items:[
      {id:1, description:"Full Day Delegate Rate", unit:"Per person", qty:300, unitPriceEUR:85.00, notes:"2× coffee breaks + buffet lunch + beverages + plenary room"},
      {id:2, description:"Meeting rooms (plenary + breakout)", unit:"Per room", qty:8, unitPriceEUR:1000.00, notes:"Atlas 1/2/3/4 + 4 breakout rooms"},
    ]
  },
  {
    id:3, name:"Day 1 – Self-Organised Dinners", day:"Day 1 (Tue 2 Feb)", time:"19:00",
    venue:"Various (colleague-selected)", covers:300, status:"Planned",
    contactApproved:false, finalNumbersSent:false, menuApproved:false, beoSigned:false,
    notes:"Colleagues select own restaurant. Reimbursement per person — space & bar tab retainer held at venue TBC.",
    items:[
      {id:1, description:"Tuesday dinner retainer",  unit:"Per person", qty:300, unitPriceEUR:55.00,    notes:"[RETAINER] held with venue"},
      {id:2, description:"Space & bar tab retainer", unit:"Flat fee",   qty:1,   unitPriceEUR:10000.00, notes:"[RETAINER] evening bar tab"},
    ]
  },
  {
    id:4, name:"Day 2 – Full Day Delegate Rate", day:"Day 2 (Wed 3 Feb)", time:"07:00",
    venue:"Kenzi Rose Garden – Atlas rooms + restaurant", covers:300, status:"Contracted",
    contactApproved:false, finalNumbersSent:false, menuApproved:false, beoSigned:false,
    notes:"Includes breakfast, 2× coffee breaks, buffet lunch, beverage package and plenary room hire.",
    items:[
      {id:1, description:"Full Day Delegate Rate", unit:"Per person", qty:300, unitPriceEUR:85.00, notes:"2× coffee breaks + buffet lunch + beverages + plenary room"},
      {id:2, description:"Meeting rooms (plenary + breakout)", unit:"Per room", qty:8, unitPriceEUR:1000.00, notes:"Atlas 1/2/3/4 + 4 breakout rooms"},
    ]
  },
  {
    id:5, name:"Desert Party – Agafay Desert", day:"Day 2 (Wed 3 Feb)", time:"19:00",
    venue:"Agafay Desert (offsite — transfer from Kenzi)", covers:300, status:"Contracted",
    contactApproved:false, finalNumbersSent:false, menuApproved:false, beoSigned:false,
    notes:"Awards dinner and closing event. DJ, entertainment, fire-breather, giant DA fire letters. Transfer by 17-seat minibuses.",
    items:[
      {id:1, description:"Dinner menu – Agafay desert",  unit:"Per person", qty:300, unitPriceEUR:78.40,   notes:""},
      {id:2, description:"Venue privatisation",          unit:"Flat fee",   qty:1,   unitPriceEUR:16800.00, notes:"Agafay Desert site hire"},
      {id:3, description:"DJ, sound and lights",         unit:"Flat fee",   qty:1,   unitPriceEUR:6160.00,  notes:""},
      {id:4, description:"Entertainment package",        unit:"Flat fee",   qty:1,   unitPriceEUR:5720.00,  notes:"Folkloric troupes, oriental dancers, fire-breather"},
      {id:5, description:"Giant fire letters – DA",      unit:"Per letter", qty:15,  unitPriceEUR:56.00,   notes:"'Delivery Associates' in fire letters"},
      {id:6, description:"Wine package",                 unit:"Per person", qty:300, unitPriceEUR:22.40,   notes:"Agafay desert wine package"},
      {id:7, description:"Transfer – 17-seat minibuses", unit:"Per bus",    qty:20,  unitPriceEUR:336.00,  notes:"Return transfer Kenzi ↔ Agafay"},
    ]
  },
  {
    id:6, name:"Day 3 – Full Day Delegate Rate", day:"Day 3 (Thu 4 Feb)", time:"07:00",
    venue:"Kenzi Rose Garden – Atlas rooms + restaurant", covers:300, status:"Contracted",
    contactApproved:false, finalNumbersSent:false, menuApproved:false, beoSigned:false,
    notes:"Final day — includes breakfast, breaks, lunch. Majority of delegates depart.",
    items:[
      {id:1, description:"Full Day Delegate Rate", unit:"Per person", qty:300, unitPriceEUR:85.00, notes:"2× coffee breaks + buffet lunch + beverages + plenary room"},
      {id:2, description:"Meeting rooms (plenary + breakout)", unit:"Per room", qty:8, unitPriceEUR:1000.00, notes:"Atlas 1/2/3/4 + breakouts"},
    ]
  },
  {
    id:7, name:"GLS Day – Full Day Delegate Rate", day:"Day 0 (Mon 1 Feb)", time:"09:00",
    venue:"Kenzi Rose Garden – Atlas 1", covers:45, status:"Contracted",
    contactApproved:false, finalNumbersSent:false, menuApproved:false, beoSigned:false,
    notes:"Global Leadership Summit pre-event day. 45 delegates, 4 meeting rooms.",
    items:[
      {id:1, description:"Full Day Delegate Rate – GLS", unit:"Per person", qty:45,  unitPriceEUR:85.00,   notes:"Coffee breaks, buffet lunch, beverages, plenary room"},
      {id:2, description:"Meeting rooms – GLS",          unit:"Per room",   qty:4,   unitPriceEUR:1000.00, notes:"Atlas 1 + 3 breakouts"},
    ]
  },
  {
    id:8, name:"Shoulder Events – Delegate Rate", day:"Shoulder (1–2 Feb)", time:"All day",
    venue:"Kenzi Rose Garden", covers:100, status:"Contracted",
    contactApproved:false, finalNumbersSent:false, menuApproved:false, beoSigned:false,
    notes:"100 colleagues arriving for shoulder events before main retreat.",
    items:[
      {id:1, description:"Full Day Delegate Rate – Shoulder", unit:"Per person", qty:100, unitPriceEUR:85.00,   notes:""},
      {id:2, description:"Meeting rooms – Shoulder",          unit:"Per room",   qty:8,   unitPriceEUR:1000.00, notes:""},
    ]
  },
  {
    id:9, name:"Airport Transfers", day:"All days", time:"Various",
    venue:"Marrakesh Menara Airport ↔ Kenzi Rose Garden", covers:300, status:"Contracted",
    contactApproved:false, finalNumbersSent:false, menuApproved:false, beoSigned:false,
    notes:"50-seat coach transfers. 1 bottle of water per person.",
    items:[
      {id:1, description:"50-seat coach transfer", unit:"Per coach", qty:12, unitPriceEUR:450.00, notes:"Private transfer with water"},
    ]
  },
];

const BEO_STATUS_OPTIONS = ["Contracted","Planned","Pending","Confirmed","Cancelled"];
const BEO_STATUS_C = {
  "Contracted": { bg:"#dbeafe", text:"#1e40af", dot:"#3b82f6" },
  "Planned":    { bg:"#f1f5f9", text:"#475569", dot:"#cbd5e1" },
  "Pending":    { bg:"#fffbeb", text:"#92400e", dot:"#f59e0b" },
  "Confirmed":  { bg:"#f0fdf4", text:"#166534", dot:"#22c55e" },
  "Cancelled":  { bg:"#fef2f2", text:"#991b1b", dot:"#ef4444" },
};
const RATE_EUR_USD = 1.1629;

function BEOSection() {
  const [events, setEvents] = useSharedState("da_beo_v1", BEO_EVENTS);
  const [expanded, setExpanded] = useState(null);

  const updEvent = (id, f, v) => setEvents(events.map(e => e.id===id ? {...e,[f]:v} : e));
  const updItem  = (evId, itemId, f, v) => setEvents(events.map(e =>
    e.id===evId ? {...e, items: e.items.map(i => i.id===itemId ? {...i,[f]:v} : i)} : e
  ));
  const addItem  = (evId) => setEvents(events.map(e =>
    e.id===evId ? {...e, items:[...e.items,{id:Date.now(),description:"",unit:"Per person",qty:0,unitPriceEUR:0,notes:""}]} : e
  ));
  const delItem  = (evId, itemId) => setEvents(events.map(e =>
    e.id===evId ? {...e, items: e.items.filter(i=>i.id!==itemId)} : e
  ));
  const addEvent = () => setEvents([...events, {
    id:Date.now(), name:"New BEO Event", day:"Day 1 (Tue 2 Feb)", time:"", venue:"Kenzi Rose Garden",
    covers:0, status:"Planned", contactApproved:false, finalNumbersSent:false,
    menuApproved:false, beoSigned:false, notes:"", items:[]
  }]);

  const eventTotal = (ev) => (ev.items||[]).reduce((s,i) => s + ((parseFloat(i.qty)||0)*(parseFloat(i.unitPriceEUR)||0)), 0);
  const grandTotalEUR = events.reduce((s,e) => s + eventTotal(e), 0);
  const grandTotalUSD = grandTotalEUR * RATE_EUR_USD;

  const readyCount    = events.filter(e=>e.beoSigned).length;
  const pendingCount  = events.filter(e=>!e.beoSigned && e.status!=="Cancelled").length;

  const CHECK_COLS = [
    {key:"contactApproved",   label:"Contact confirmed"},
    {key:"finalNumbersSent",  label:"Final numbers sent"},
    {key:"menuApproved",      label:"Menu approved"},
    {key:"beoSigned",         label:"BEO signed"},
  ];

  return (
    <div>
      {/* Summary cards */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:12, marginBottom:16 }}>
        {[
          ["Total F&B Events",   `${events.length}`,                    "#3b82f6"],
          ["BEO Signed",         `${readyCount}/${events.length}`,      "#22c55e"],
          ["Pending Sign-off",   `${pendingCount}`,                     "#f59e0b"],
          ["Total Value (EUR)",  `€${Math.round(grandTotalEUR).toLocaleString()}`, "#a78bfa"],
        ].map(([l,v,c])=>(
          <div key={l} style={{ background:"#f8fafc", borderRadius:8, padding:"12px 16px", border:`1px solid ${c}22`, textAlign:"center" }}>
            <div style={{ fontSize:10, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:3 }}>{l}</div>
            <div style={{ fontSize:18, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</div>
          </div>
        ))}
      </div>

      {/* Progress bar — BEO completion */}
      <div style={{ marginBottom:16 }}>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:10, color:"#94a3b8", marginBottom:4 }}>
          <span>BEO sign-off progress</span>
          <span>{readyCount} of {events.length} signed</span>
        </div>
        <ProgressBar done={readyCount} total={events.length} color="#22c55e" />
      </div>

      {/* Event cards */}
      <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
        {events.map(ev => {
          const sc = BEO_STATUS_C[ev.status] || BEO_STATUS_C["Planned"];
          const isOpen = expanded === ev.id;
          const total  = eventTotal(ev);
          const checksDone = CHECK_COLS.filter(c=>ev[c.key]).length;
          const allChecks  = CHECK_COLS.length;

          return (
            <div key={ev.id} style={{ background:"#fff", border:"1px solid #e2e8f0", borderRadius:10, overflow:"hidden", boxShadow:"0 1px 2px #0000000a" }}>
              {/* Header row */}
              <div style={{ display:"flex", alignItems:"center", gap:0, padding:"0", cursor:"pointer" }}
                onClick={()=>setExpanded(isOpen ? null : ev.id)}>
                {/* Status stripe */}
                <div style={{ width:4, alignSelf:"stretch", background:sc.dot, flexShrink:0 }} />
                {/* Day badge */}
                <div style={{ width:130, flexShrink:0, padding:"12px 12px", borderRight:"1px solid #f1f5f9" }}>
                  <div style={{ fontSize:10, fontWeight:700, color:sc.text, background:sc.bg, borderRadius:4, padding:"2px 6px", display:"inline-block", marginBottom:3 }}>{ev.day}</div>
                  <div style={{ fontSize:11, color:"#64748b" }}>{ev.time}</div>
                </div>
                {/* Name + venue */}
                <div style={{ flex:1, padding:"12px 14px" }}>
                  <div style={{ fontSize:13, fontWeight:700, color:"#1e293b", marginBottom:2 }}>{ev.name}</div>
                  <div style={{ fontSize:11, color:"#64748b" }}>{ev.venue}</div>
                </div>
                {/* Covers */}
                <div style={{ padding:"12px 14px", textAlign:"center", flexShrink:0 }}>
                  <div style={{ fontSize:11, color:"#94a3b8" }}>Covers</div>
                  <div style={{ fontSize:14, fontWeight:700, color:"#1e293b", fontFamily:"monospace" }}>{ev.covers}</div>
                </div>
                {/* Checks progress */}
                <div style={{ padding:"12px 14px", flexShrink:0 }}>
                  <div style={{ display:"flex", gap:4, marginBottom:4 }}>
                    {CHECK_COLS.map(c=>(
                      <span key={c.key} style={{ width:8, height:8, borderRadius:"50%", display:"inline-block",
                        background:ev[c.key]?"#22c55e":"#e2e8f0", border:"1px solid "+(ev[c.key]?"#22c55e":"#cbd5e1") }} title={c.label} />
                    ))}
                  </div>
                  <div style={{ fontSize:10, color:"#64748b" }}>{checksDone}/{allChecks} steps</div>
                </div>
                {/* Total */}
                <div style={{ padding:"12px 14px", textAlign:"right", flexShrink:0 }}>
                  <div style={{ fontFamily:"monospace", fontSize:13, fontWeight:700, color:"#1e293b" }}>€{Math.round(total).toLocaleString()}</div>
                  <div style={{ fontFamily:"monospace", fontSize:10, color:"#94a3b8" }}>${Math.round(total*RATE_EUR_USD).toLocaleString()}</div>
                </div>
                {/* Chevron */}
                <div style={{ padding:"12px 14px", fontSize:16, color:"#94a3b8", flexShrink:0 }}>{isOpen?"▲":"▼"}</div>
              </div>

              {/* Expanded detail */}
              {isOpen && (
                <div style={{ borderTop:"1px solid #e2e8f0", padding:"16px 18px" }}
                  onClick={e=>e.stopPropagation()}>

                  {/* Editable fields row */}
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:12, marginBottom:16 }}>
                    <div>
                      <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", marginBottom:3 }}>Event Name</div>
                      <EC value={ev.name} onChange={v=>updEvent(ev.id,"name",v)} />
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", marginBottom:3 }}>Venue</div>
                      <EC value={ev.venue} onChange={v=>updEvent(ev.id,"venue",v)} />
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", marginBottom:3 }}>Status</div>
                      <select value={ev.status} onChange={e=>updEvent(ev.id,"status",e.target.value)}
                        style={{ background:sc.bg, color:sc.text, border:`1px solid ${sc.dot}55`, borderRadius:4, fontSize:11, fontWeight:600, padding:"3px 8px", cursor:"pointer", outline:"none" }}>
                        {BEO_STATUS_OPTIONS.map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}</option>)}
                      </select>
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", marginBottom:3 }}>Day</div>
                      <EC value={ev.day} onChange={v=>updEvent(ev.id,"day",v)} />
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", marginBottom:3 }}>Time</div>
                      <TimeInput value={ev.time} onChange={v=>updEvent(ev.id,"time",v)} />
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", marginBottom:3 }}>Expected Covers</div>
                      <EC value={String(ev.covers)} onChange={v=>updEvent(ev.id,"covers",v)} mono />
                    </div>
                  </div>

                  {/* BEO checklist */}
                  <div style={{ display:"flex", gap:16, marginBottom:16, flexWrap:"wrap", padding:"10px 14px", background:"#f8fafc", borderRadius:8 }}>
                    <div style={{ fontSize:10, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.08em", alignSelf:"center", marginRight:4 }}>BEO Checklist</div>
                    {CHECK_COLS.map(col=>(
                      <label key={col.key} style={{ display:"flex", alignItems:"center", gap:5, cursor:"pointer" }}>
                        <input type="checkbox" checked={ev[col.key]||false} onChange={e=>updEvent(ev.id,col.key,e.target.checked)}
                          style={{ accentColor:"#22c55e", cursor:"pointer", width:14, height:14 }} />
                        <span style={{ fontSize:11, color: ev[col.key]?"#166534":"#475569", fontWeight:ev[col.key]?600:400 }}>{col.label}</span>
                      </label>
                    ))}
                  </div>

                  {/* Notes */}
                  <div style={{ marginBottom:14 }}>
                    <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", marginBottom:3 }}>Notes</div>
                    <EC value={ev.notes} onChange={v=>updEvent(ev.id,"notes",v)} rows={2} />
                  </div>

                  {/* Line items table */}
                  <div style={{ fontSize:11, fontWeight:700, color:"#1e293b", marginBottom:8 }}>Menu & Service Items</div>
                  <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, border:"1px solid #e2e8f0", marginBottom:8 }}>
                    <THead cols={["Description","Unit","Qty","Unit Price (€)","Total (€)","Total (USD)","Notes",""]} />
                    <tbody>{(ev.items||[]).map(item=>{
                      const lineTotal = (parseFloat(item.qty)||0) * (parseFloat(item.unitPriceEUR)||0);
                      return (
                        <tr key={item.id} style={{ borderBottom:"1px solid #f1f5f9" }}>
                          <td style={{ padding:"6px 10px", minWidth:180 }}><EC value={item.description} onChange={v=>updItem(ev.id,item.id,"description",v)} /></td>
                          <td style={{ padding:"6px 8px" }}><EC value={item.unit} onChange={v=>updItem(ev.id,item.id,"unit",v)} /></td>
                          <td style={{ padding:"6px 8px" }}><EC value={String(item.qty)} onChange={v=>updItem(ev.id,item.id,"qty",v)} mono /></td>
                          <td style={{ padding:"6px 8px" }}><EC value={String(item.unitPriceEUR)} onChange={v=>updItem(ev.id,item.id,"unitPriceEUR",v)} mono /></td>
                          <td style={{ padding:"6px 8px", fontFamily:"monospace", fontSize:12, fontWeight:600, color:"#1e293b" }}>€{Math.round(lineTotal).toLocaleString()}</td>
                          <td style={{ padding:"6px 8px", fontFamily:"monospace", fontSize:11, color:"#64748b" }}>${Math.round(lineTotal*RATE_EUR_USD).toLocaleString()}</td>
                          <td style={{ padding:"6px 8px" }}><EC value={item.notes} onChange={v=>updItem(ev.id,item.id,"notes",v)} /></td>
                          <td style={{ padding:"6px 6px" }}>
                            <button onClick={()=>delItem(ev.id,item.id)} style={{ background:"transparent", border:"none", color:"#fca5a5", cursor:"pointer", fontSize:13 }}>✕</button>
                          </td>
                        </tr>
                      );
                    })}</tbody>
                    <tfoot>
                      <tr style={{ background:"#f8fafc", borderTop:"2px solid #e2e8f0" }}>
                        <td colSpan={4} style={{ padding:"8px 10px", fontSize:11, fontWeight:700, color:"#64748b", textAlign:"right" }}>Event Total</td>
                        <td style={{ padding:"8px 10px", fontFamily:"monospace", fontSize:13, fontWeight:700, color:"#1e293b" }}>€{Math.round(total).toLocaleString()}</td>
                        <td style={{ padding:"8px 10px", fontFamily:"monospace", fontSize:12, fontWeight:700, color:"#64748b" }}>${Math.round(total*RATE_EUR_USD).toLocaleString()}</td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  </table>
                  <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                    <AddBtn label="+ Add item" onClick={()=>addItem(ev.id)} />
                    <button onClick={()=>setEvents(events.filter(e=>e.id!==ev.id))}
                      style={{ background:"transparent", border:"1px solid #fca5a5", color:"#ef4444", borderRadius:6, padding:"5px 12px", fontSize:11, cursor:"pointer" }}>
                      Delete event
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add event */}
      <div style={{ marginTop:12 }}>
        <AddBtn label="+ Add BEO event" onClick={addEvent} />
      </div>

      {/* Grand total footer */}
      <div style={{ marginTop:20, background:"#f8fafc", border:"1px solid #e2e8f0", borderRadius:8, padding:"14px 18px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <div style={{ fontSize:12, color:"#64748b" }}>Grand total across all F&B events (excl. tax)</div>
        <div style={{ display:"flex", gap:20 }}>
          <div style={{ textAlign:"right" }}>
            <div style={{ fontSize:10, color:"#94a3b8" }}>EUR</div>
            <div style={{ fontFamily:"monospace", fontSize:16, fontWeight:700, color:"#1e293b" }}>€{Math.round(grandTotalEUR).toLocaleString()}</div>
          </div>
          <div style={{ textAlign:"right" }}>
            <div style={{ fontSize:10, color:"#94a3b8" }}>USD @ 1.1629</div>
            <div style={{ fontFamily:"monospace", fontSize:16, fontWeight:700, color:"#3b82f6" }}>${Math.round(grandTotalUSD).toLocaleString()}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Documents tab ───────────────────────────────────────────────────────────

const INITIAL_DOCS = [
  {id:1,  name:"Master Budget Tracker",         url:"", owner:"Becka Nordstrom", category:"Finance",   notes:"Main budget spreadsheet – Kenzi 2027"},
  {id:2,  name:"Rooming List",                  url:"", owner:"Becka Nordstrom", category:"Logistics", notes:"Full hotel rooming list for Kenzi Rose Garden"},
  {id:3,  name:"Flight Manifest",               url:"", owner:"Becka Nordstrom", category:"Logistics", notes:"All flight bookings via Naboo"},
  {id:4,  name:"Run of Show",                   url:"", owner:"Becka Nordstrom", category:"Programme", notes:"Full event run of show"},
  {id:5,  name:"Agenda",                        url:"", owner:"Becka Nordstrom", category:"Programme", notes:"Session schedule and descriptions"},
  {id:6,  name:"BEO – Food & Beverage (Kenzi)", url:"", owner:"Becka Nordstrom", category:"Venue",     notes:"Catering orders and menus from Kenzi"},
  {id:7,  name:"AV Spec Sheet",                 url:"", owner:"Becka Nordstrom", category:"Venue",     notes:"Room-by-room AV requirements – Atlas rooms"},
  {id:8,  name:"Visa Tracker",                  url:"", owner:"Becka Nordstrom", category:"Logistics", notes:"Visa requirements per nationality"},
  {id:9,  name:"Insurance Certificate",         url:"", owner:"Becka Nordstrom", category:"Legal",     notes:"Event insurance policy"},
  {id:10, name:"Vendor Contracts",              url:"", owner:"Becka Nordstrom", category:"Legal",     notes:"Naboo / Kenzi, AV, entertainment"},
  {id:11, name:"Awards Nominations",            url:"", owner:"Becka Nordstrom", category:"Programme", notes:"Full nominations spreadsheet"},
  {id:12, name:"Naboo Booking #C-P123",         url:"", owner:"Becka Nordstrom", category:"Legal",     notes:"PO-2026100. Total €549,553. Signed 23 Feb 2026."},
]
const DOC_CATEGORIES = ["All","Finance","Logistics","Programme","Venue","Legal"];

function DocumentsTab() {
  const [docs, setDocs] = useSharedState(KEYS.docs, INITIAL_DOCS);
  const [filter, setFilter] = useState("All");
  const upd = (id,f,v) => setDocs(docs.map(d => d.id===id?{...d,[f]:v}:d));
  const filtered = docs.filter(d => filter==="All" || d.category===filter);
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
          {DOC_CATEGORIES.map(c=>(
            <button key={c} onClick={()=>setFilter(c)}
              style={{ background:filter===c?"#3b82f6":"#fff", color:filter===c?"#fff":"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 12px", fontSize:11, cursor:"pointer", fontWeight:filter===c?600:400 }}>{c}</button>
          ))}
        </div>
        <AddBtn label="+ Add document" onClick={()=>setDocs([...docs,{id:Date.now(),name:"",url:"",owner:"",category:"Logistics",notes:""}])} />
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
        {filtered.map(doc=>(
          <div key={doc.id} style={{ background:"#fff", borderRadius:8, border:"1px solid #e2e8f0", padding:"14px 16px", boxShadow:"0 1px 2px #0000000a" }}>
            <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:8, marginBottom:8 }}>
              <div style={{ flex:1 }}>
                <EC value={doc.name} onChange={v=>upd(doc.id,"name",v)} />
              </div>
              <div style={{ display:"flex", gap:6, alignItems:"center", flexShrink:0 }}>
                <select value={doc.category} onChange={e=>upd(doc.id,"category",e.target.value)}
                  style={{ background:"#f1f5f9", border:"none", borderRadius:4, fontSize:10, fontWeight:600, color:"#475569", padding:"2px 6px", cursor:"pointer", outline:"none" }}>
                  {DOC_CATEGORIES.filter(c=>c!=="All").map(c=><option key={c} value={c}>{c}</option>)}
                </select>
                <button onClick={()=>setDocs(docs.filter(d=>d.id!==doc.id))} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button>
              </div>
            </div>
            {/* URL input + open */}
            <div style={{ display:"flex", gap:6, alignItems:"center", marginBottom:8 }}>
              <span style={{ fontSize:10, color:"#94a3b8", flexShrink:0 }}>SharePoint / URL</span>
              <input value={doc.url} onChange={e=>upd(doc.id,"url",e.target.value)} placeholder="Paste link here…"
                style={{ flex:1, border:"1px solid #e2e8f0", borderRadius:4, padding:"3px 8px", fontSize:11, color:"#1e293b", background:"#f8fafc", outline:"none" }} />
              {doc.url && (
                <a href={doc.url} target="_blank" rel="noreferrer"
                  style={{ background:"#3b82f6", color:"#fff", borderRadius:4, padding:"3px 10px", fontSize:10, fontWeight:600, textDecoration:"none", flexShrink:0 }}>Open ↗</a>
              )}
            </div>
            <div style={{ display:"flex", gap:12, alignItems:"center" }}>
              <span style={{ fontSize:10, color:"#94a3b8" }}>Owner:</span>
              <EC value={doc.owner} onChange={v=>upd(doc.id,"owner",v)} />
              <span style={{ fontSize:10, color:"#94a3b8" }}>Notes:</span>
              <EC value={doc.notes} onChange={v=>upd(doc.id,"notes",v)} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Vendors & Contacts tab ───────────────────────────────────────────────────

const INITIAL_VENDORS = [
  {id:1, name:"Naboo Group (Wome Stay)",         type:"Venue",          contact:"Maxime Eduardo",        email:"finance@naboo.app",              phone:"+33 1 00 00 00 00", contractValue:"€549,553 (~$639K)",  status:"Contracted", notes:"Event manager + venue broker. Booking #C-P123. PO-2026100. Kenzi Rose Garden Marrakesh. Signed 23 Feb 2026."},
  {id:2, name:"Kenzi Rose Garden",               type:"Venue",          contact:"",                      email:"info-rosegarden@kenzi-hotels.com",phone:"+212 524 44 74 00",  contractValue:"€512,900 (via Naboo)",status:"Contracted", notes:"5-star hotel, Hivernage district. All rooms + event space + F&B. Atlas 1/2/3/4 plenary."},
  {id:3, name:"AV Provider",                     type:"AV",             contact:"",                      email:"",                               phone:"",                   contractValue:"TBC",                 status:"Pending",    notes:"AV for Atlas 1/2/3/4 and all breakout rooms. To be confirmed."},
  {id:4, name:"Ground Transport",                type:"Transport / DMC",contact:"",                      email:"",                               phone:"",                   contractValue:"TBC",                 status:"Pending",    notes:"Airport transfers and local transport. DMC TBC."},
  {id:5, name:"Newland Chase",                   type:"Visa Services",  contact:"",                      email:"",                               phone:"",                   contractValue:"TBC",                 status:"Pending",    notes:"Visa applications. Morocco requirements vary by nationality."},
  {id:6, name:"Event Platform",                  type:"Event Platform", contact:"",                      email:"",                               phone:"",                   contractValue:"TBC",                 status:"Pending",    notes:"Event app / registration platform. TBC."},
  {id:7, name:"Photography",                     type:"Photography",    contact:"",                      email:"",                               phone:"",                   contractValue:"",                    status:"Pending",    notes:"Event photographer. TBC."},
  {id:8, name:"Videography",                     type:"Videography",    contact:"",                      email:"",                               phone:"",                   contractValue:"",                    status:"Pending",    notes:"Event videographer. TBC."},
  {id:9, name:"Entertainment – Desert Party",    type:"Entertainment",  contact:"",                      email:"",                               phone:"",                   contractValue:"€5,720 (via Naboo)",  status:"Contracted", notes:"Folkloric troupes, oriental dancers, fire-breather. Agafay Desert. From Naboo quote."},
  {id:10,name:"Insurance Provider",              type:"Other",          contact:"",                      email:"",                               phone:"",                   contractValue:"$7,619 planned",      status:"Pending",    notes:"Event insurance. Over budget vs $2,500 approved. Checking with Shiv."},
  {id:11,name:"Becka Nordstrom",                 type:"DA Contact",     contact:"Becka Nordstrom",       email:"becka.nordstrom@deliveryassociates.com",phone:"",             contractValue:"",                    status:"Confirmed",  notes:"PM – Global Retreat 2027"},
  {id:12,name:"Mia",                             type:"DA Contact",     contact:"Mia",                   email:"",                               phone:"",                   contractValue:"",                    status:"Confirmed",  notes:"Event logistics"},
  {id:13,name:"Sophie",                          type:"DA Contact",     contact:"Sophie",                email:"",                               phone:"",                   contractValue:"",                    status:"Confirmed",  notes:"Hotel / flights / visas"},
  {id:14,name:"Fiorella Ormeno Incio",           type:"DA Contact",     contact:"Fiorella Ormeno Incio", email:"",                               phone:"",                   contractValue:"",                    status:"Confirmed",  notes:"AD – Marrakesh lead"},
]
const VENDOR_TYPES = ["All","DA Contact","Venue","AV","Transport / DMC","Flights","Visa Services","Event Platform","Photography","Videography","Entertainment","Catering","Other"];
const VENDOR_STATUSES = ["Contracted","Confirmed","In progress","Pending","Paid","Cancelled"];
const VS_COLORS = {"Contracted":"#dbeafe","Confirmed":"#dcfce7","In progress":"#fffbeb","Pending":"#f1f5f9","Paid":"#f0fdf4","Cancelled":"#fef2f2"};
const DA_CONTACT_BG = "#fdf4ff"; // light purple tint for DA Contact rows
const VS_TEXT   = {"Contracted":"#1e40af","Confirmed":"#166534","In progress":"#92400e","Pending":"#475569","Paid":"#15803d","Cancelled":"#991b1b"};

function VendorsTab() {
  const [vendors, setVendors] = useSharedState(KEYS.vendors, INITIAL_VENDORS);
  const [filter, setFilter] = useState("All");
  const [editing, setEditing] = useState(null);
  const upd = (id,f,v) => setVendors(vendors.map(r => r.id===id?{...r,[f]:v}:r));
  const filtered = vendors.filter(v => filter==="All" || v.type===filter);
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, flexWrap:"wrap", gap:8 }}>
        <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
          {["All","DA Contact","Venue","AV","Transport / DMC","Flights","Entertainment","Other"].map(c=>(
            <button key={c} onClick={()=>setFilter(c)}
              style={{ background:filter===c?"#3b82f6":"#fff", color:filter===c?"#fff":"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 12px", fontSize:11, cursor:"pointer", fontWeight:filter===c?600:400 }}>{c}</button>
          ))}
        </div>
        <AddBtn label="+ Add vendor" onClick={()=>setVendors([...vendors,{id:Date.now(),name:"",type:"Other",contact:"",email:"",phone:"",contractValue:"",status:"Pending",notes:""}])} />
      </div>
      <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
        <THead cols={["Vendor / Contact","Type","Contract Value","Status","Email","Phone","Notes",""]} />
        <tbody>{filtered.map(row=>(
          <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background: row.type==="DA Contact"?DA_CONTACT_BG:"#fff" }}>
            <td style={{ padding:"8px 10px", fontWeight:600 }}>
              {row.type === "DA Contact" ? (
                <EC value={row.contact} onChange={v=>upd(row.id,"contact",v)} />
              ) : (
                <EC value={row.name} onChange={v=>upd(row.id,"name",v)} />
              )}
            </td>
            <td style={{ padding:"8px 10px" }}>
              <select value={row.type} onChange={e=>upd(row.id,"type",e.target.value)}
                style={{ background:"#f1f5f9", border:"none", borderRadius:4, fontSize:11, color:"#475569", padding:"2px 5px", cursor:"pointer", outline:"none" }}>
                {VENDOR_TYPES.filter(t=>t!=="All").map(t=><option key={t} value={t}>{t}</option>)}
              </select>
            </td>
            <td style={{ padding:"8px 10px" }}><EC value={row.contractValue} onChange={v=>upd(row.id,"contractValue",v)} mono /></td>
            <td style={{ padding:"8px 10px" }}>
              <select value={row.status} onChange={e=>upd(row.id,"status",e.target.value)}
                style={{ background:VS_COLORS[row.status]||"#f1f5f9", color:VS_TEXT[row.status]||"#475569", border:`1px solid ${VS_TEXT[row.status]||"#475569"}33`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 6px", cursor:"pointer", outline:"none" }}>
                {VENDOR_STATUSES.map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}</option>)}
              </select>
            </td>
            <td style={{ padding:"8px 10px" }}><EC value={row.email} onChange={v=>upd(row.id,"email",v)} /></td>
            <td style={{ padding:"8px 10px" }}><EC value={row.phone} onChange={v=>upd(row.id,"phone",v)} /></td>
            <td style={{ padding:"8px 10px" }}><EC value={row.notes} onChange={v=>upd(row.id,"notes",v)} /></td>
            <td style={{ padding:"8px 10px" }}><button onClick={()=>setVendors(vendors.filter(r=>r.id!==row.id))} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

// ─── Root ────────────────────────────────────────────────────────────────────

const TOP_TABS = [
  { k:"hub",  l:"Global Event",           i:"◈" },
  { k:"aht",  l:"Agenda Tracker",  i:"✦" },
  { k:"pp",   l:"Shoulder Events",        i:"⏱" },
  { k:"docs", l:"Documents",              i:"📄" },
  { k:"ven",  l:"Vendors & Contacts",     i:"☎" },
];

// Context so all components can read current vendor list (for owner dropdowns)
const VendorContext = createContext([]);



// ─── Invoice Tracker Panel ────────────────────────────────────────────────────

function PaymentScheduleSection() {
  const [payments, setPayments] = useSharedState("da_payments_v3", PAYMENT_SCHEDULE);
  const [filterCat, setFilterCat] = useState("All");
  const upd = (id,f,v) => setPayments(payments.map(r => r.id===id?{...r,[f]:v}:r));
  const filtered = payments.filter(r => filterCat==="All" || r.category===filterCat);
  const cats = ["All",...new Set(PAYMENT_SCHEDULE.map(r=>r.category))];
  const totalUsd = payments.reduce((s,r)=>s+r.usd,0);
  const paidUsd  = payments.filter(r=>["Paid","Submitted"].includes(r.status)).reduce((s,r)=>s+r.usd,0);
  const dueUsd   = payments.filter(r=>r.status==="Due").reduce((s,r)=>s+r.usd,0);
  const upcoming = payments.filter(r=>r.status==="Not due").reduce((s,r)=>s+r.usd,0);

  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:12, marginBottom:16 }}>
        {[["Total Scheduled","$"+totalUsd.toLocaleString(),"#3b82f6"],["Paid / Submitted","$"+paidUsd.toLocaleString(),"#22c55e"],["Due Now","$"+dueUsd.toLocaleString(),"#ef4444"],["Upcoming","$"+upcoming.toLocaleString(),"#f59e0b"]].map(([l,v,c])=>(
          <div key={l} style={{ background:"#f8fafc", borderRadius:8, padding:"12px 16px", border:`1px solid ${c}33`, textAlign:"center" }}>
            <div style={{ fontSize:10, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:2 }}>{l}</div>
            <div style={{ fontSize:18, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{ display:"flex", gap:6, marginBottom:14, flexWrap:"wrap" }}>
        {cats.map(c=>(
          <button key={c} onClick={()=>setFilterCat(c)}
            style={{ background:filterCat===c?(PAY_CAT_COLORS[c]?.bg||"#1e293b"):"#fff", color:filterCat===c?(PAY_CAT_COLORS[c]?.text||"#fff"):"#64748b", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer", fontWeight:filterCat===c?600:400 }}>{c}</button>
        ))}
      </div>
      <div style={{ overflowX:"auto", marginBottom:20 }}>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
          <THead cols={["Status","Date","Description","Category","EUR","USD","Ref","Notes",""]} />
          <tbody>{filtered.map(row=>{
            const sc = PAY_STATUS_COLORS[row.status]||PAY_STATUS_COLORS["Not due"];
            const cc = PAY_CAT_COLORS[row.category]||{ bg:"#f8fafc", text:"#475569" };
            return (
              <tr key={row.id} style={{ borderBottom:"1px solid #f1f5f9", background:row.status==="Due"?"#fff9f9":row.status==="Paid"?"#f9fffe":"#fff" }}>
                <td style={{ padding:"7px 8px" }}>
                  <select value={row.status} onChange={e=>upd(row.id,"status",e.target.value)}
                    style={{ background:sc.bg, color:sc.text, border:`1px solid ${sc.dot}55`, borderRadius:4, fontSize:11, fontWeight:600, padding:"2px 6px", cursor:"pointer", outline:"none" }}>
                    {["Paid","Submitted","Due","Not due"].map(s=><option key={s} value={s} style={{background:"#fff",color:"#1e293b"}}>{s}</option>)}
                  </select>
                </td>
                <td style={{ padding:"7px 10px", fontFamily:"monospace", fontSize:11, color:"#475569", whiteSpace:"nowrap" }}><EC value={row.date} onChange={v=>upd(row.id,"date",v)} type="date" /></td>
                <td style={{ padding:"7px 10px", minWidth:200, fontWeight:500 }}><EC value={row.description} onChange={v=>upd(row.id,"description",v)} /></td>
                <td style={{ padding:"7px 8px" }}><span style={{ background:cc.bg, color:cc.text, borderRadius:4, padding:"2px 8px", fontSize:10, fontWeight:600 }}>{row.category}</span></td>
                <td style={{ padding:"7px 10px", fontFamily:"monospace", fontSize:11, color:"#475569" }}>{row.eur ? `€${row.eur.toLocaleString()}` : "—"}</td>
                <td style={{ padding:"7px 10px", fontFamily:"monospace", fontSize:12, fontWeight:600, color:row.status==="Due"?"#ef4444":row.status==="Paid"?"#22c55e":"#1e293b" }}>{row.usd ? `$${row.usd.toLocaleString()}` : "—"}</td>
                <td style={{ padding:"7px 10px" }}><EC value={row.ref} onChange={v=>upd(row.id,"ref",v)} /></td>
                <td style={{ padding:"7px 10px" }}><EC value={row.notes} onChange={v=>upd(row.id,"notes",v)} /></td>
                <td style={{ padding:"7px 6px" }}><button onClick={()=>setPayments(payments.filter(r=>r.id!==row.id))} style={{ background:"transparent", border:"none", color:"#cbd5e1", cursor:"pointer", fontSize:13 }}>✕</button></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <AddBtn label="+ Add payment" onClick={()=>setPayments([...payments,{id:Date.now(),date:"",description:"",category:"Other",eur:0,usd:0,status:"Not due",ref:"",notes:""}])} />

      {/* Invoice Tracker */}
      <div style={{ marginTop:28, paddingTop:20, borderTop:"1px solid #e2e8f0" }}>
        <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:14 }}>
          <div style={{ fontSize:13, fontWeight:700, color:"#1e293b" }}>Invoice Tracker</div>
          <div style={{ flex:1, height:1, background:"#e2e8f0" }} />
          <span style={{ fontSize:11, color:"#64748b" }}>All invoices across budget lines — edit status to update Paid Against Planned</span>
        </div>
        <InvoiceTrackerPanel />
      </div>

      {/* Cancellation schedule */}
      <div style={{ marginTop:28, paddingTop:20, borderTop:"1px solid #e2e8f0" }}>
        <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:14 }}>
          <div style={{ fontSize:13, fontWeight:700, color:"#1e293b" }}>Attrition & Cancellation Schedule</div>
          <div style={{ flex:1, height:1, background:"#e2e8f0" }} />
          <span style={{ fontSize:11, color:"#64748b" }}>Naboo / Kenzi contract · Feb 2027</span>
        </div>
        <div style={{ background:"#fff9f9", border:"1px solid #fecaca", borderRadius:8, padding:"12px 16px", marginBottom:12 }}>
          <div style={{ fontSize:11, color:"#991b1b", fontWeight:600, marginBottom:4 }}>⚠ Cancellation policy</div>
          <div style={{ fontSize:12, color:"#7f1d1d", lineHeight:1.6 }}>Naboo service fees (€35,903) are fully earned and non-refundable regardless of timing. Penalties below apply to the Kenzi venue contract.</div>
        </div>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12, background:"#fff", borderRadius:8, boxShadow:"0 1px 3px #0000000f" }}>
          <THead cols={["If cancelled by…","Penalty (EUR)","Penalty (USD)","Notes"]} />
          <tbody>{CANCELLATION_SCHEDULE.map((row,i)=>(
            <tr key={i} style={{ borderBottom:"1px solid #f1f5f9", background:i>=2?"#fff9f9":i>=1?"#fffbeb":"#fff" }}>
              <td style={{ padding:"8px 12px", fontWeight:600 }}>{row.trigger}</td>
              <td style={{ padding:"8px 12px", fontFamily:"monospace", color:row.penaltyEur>0?"#dc2626":"#22c55e" }}>{row.penaltyEur>0?`€${row.penaltyEur.toLocaleString()}`:"None"}</td>
              <td style={{ padding:"8px 12px", fontFamily:"monospace", fontWeight:600, color:row.penaltyUsd>300000?"#dc2626":row.penaltyUsd>100000?"#d97706":"#22c55e" }}>{row.penaltyUsd>0?`$${row.penaltyUsd.toLocaleString()}`:"None"}</td>
              <td style={{ padding:"8px 12px", color:"#64748b", fontSize:11 }}>{row.notes}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Cross-sync helpers ───────────────────────────────────────────────────────
// When a milestone changes deadline/owner/status, propagate to linked comms rows.
function syncCommsFromMilestone(comms, milestoneId, field, value) {
  return comms.map(c => {
    if (c.linkedMilestoneId !== milestoneId) return c;
    if (field === "deadline") return { ...c, sendDate: value };
    if (field === "owner")    return { ...c, owner: value };
    if (field === "status")   return { ...c, status: value };
    return c;
  });
}

function PlanningHub() {
  const [innerTab, setInnerTab] = useState("overview");
  const [hub, setHub] = useSharedState(KEYS.hub, HUB_DATA);
  const set = s => v => setHub(d=>({...d,[s]:v}));
  const [people, setPeople, { loading: atLoading, error: atError, lastSync: atLastSync }] = useAirtableAttendees();
  const [ahtSessions] = useSharedState(KEYS.ahtSess, AHT_SESSIONS);

  // Milestone update: propagate linked fields to comms
  const setMilestones = newMilestones => {
    setHub(d => {
      const prev = d.milestones;
      const next = typeof newMilestones === "function" ? newMilestones(prev) : newMilestones;
      // Find what changed
      let comms = d.comms;
      next.forEach(m => {
        const old = prev.find(p => p.id === m.id);
        if (!old) return;
        if (old.deadline !== m.deadline) comms = syncCommsFromMilestone(comms, m.id, "deadline", m.deadline);
        if (old.owner    !== m.owner)    comms = syncCommsFromMilestone(comms, m.id, "owner",    m.owner);
        if (old.status   !== m.status)   comms = syncCommsFromMilestone(comms, m.id, "status",   m.status);
      });
      return { ...d, milestones: next, comms };
    });
  };

  // Comms update: propagate sendDate back to linked milestone deadline
  const setComms = newComms => {
    setHub(d => {
      const prev = d.comms;
      const next = typeof newComms === "function" ? newComms(prev) : newComms;
      let milestones = d.milestones;
      next.forEach(c => {
        if (!c.linkedMilestoneId) return;
        const old = prev.find(p => p.id === c.id);
        if (!old) return;
        if (old.sendDate !== c.sendDate) {
          milestones = milestones.map(m =>
            m.id === c.linkedMilestoneId ? { ...m, deadline: c.sendDate } : m
          );
        }
        if (old.owner !== c.owner) {
          milestones = milestones.map(m =>
            m.id === c.linkedMilestoneId ? { ...m, owner: c.owner } : m
          );
        }
        if (old.status !== c.status) {
          milestones = milestones.map(m =>
            m.id === c.linkedMilestoneId ? { ...m, status: c.status } : m
          );
        }
      });
      return { ...d, comms: next, milestones };
    });
  };

  const miDone  = hub.milestones.filter(m=>m.status==="Complete").length;
  const budget  = hub.budget.reduce((s,r)=>s+(parseFloat(r.allocated)||0),0);
  const paid    = hub.budget.reduce((s,r)=>s+((r.invoices||[]).filter(i=>["Paid","Approved","Submitted"].includes(i.status)).reduce((a,i)=>a+(parseFloat(i.amount)||0),0)),0);
  const ovFields = [["eventName","Event Name"],["dates","Dates"],["location","Location"],["theme","Theme"],["capacity","Capacity"],["status","Status"]];

  return (
    <div>
      <div style={{ display:"flex", gap:24, padding:"12px 0 16px", borderBottom:"1px solid #e2e8f0", marginBottom:16, flexWrap:"wrap" }}>
        {[[`${people.length}`,"Tracked attendees","#3b82f6"],[`${miDone}/${hub.milestones.length}`,"Milestones done","#22c55e"],[`$${(budget/1000000).toFixed(2)}M`,"Total budget","#f59e0b"],[`$${(paid/1000).toFixed(0)}K`,"Paid to date","#64748b"]].map(([v,l,c])=>(
          <div key={l} style={{ display:"flex", alignItems:"center", gap:6 }}>
            <span style={{ fontSize:16, fontWeight:700, color:c, fontFamily:"monospace" }}>{v}</span>
            <span style={{ fontSize:11, color:"#64748b" }}>{l}</span>
          </div>
        ))}
        {/* Airtable sync status */}
        <div style={{ display:"flex", alignItems:"center", gap:5, fontSize:10, color: atError ? "#ef4444" : atLoading ? "#f59e0b" : "#22c55e", background: atError ? "#fff1f2" : atLoading ? "#fffbeb" : "#f0fdf4", border:`1px solid ${atError?"#fca5a5":atLoading?"#fde68a":"#bbf7d0"}`, borderRadius:6, padding:"3px 8px" }}>
          <span style={{ width:6, height:6, borderRadius:"50%", background: atError?"#ef4444":atLoading?"#f59e0b":"#22c55e", display:"inline-block" }} />
          {atLoading ? "Syncing Airtable…" : atError ? `Airtable error` : `Airtable · ${atLastSync ? atLastSync.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}) : "—"} · refreshes every 5 min`}
        </div>
        <div style={{ flex:1 }}><ProgressBar done={miDone} total={hub.milestones.length} /></div>
      </div>
      <SidebarLayout tabs={HUB_TABS} active={innerTab} setActive={setInnerTab}>
        {innerTab==="overview"   && <><OverviewSection data={hub.overview} setData={set("overview")} fields={ovFields} /><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:12, marginTop:14 }}>{[["Venue","Kenzi Rose Garden","#3b82f6"],["Booking","Naboo Group","#f59e0b"],["AV","TBC","#22c55e"],["Flights","TBC (via Naboo)","#a78bfa"],["Platform","TBC","#f97316"],["Insurance","TBC","#94a3b8"]].map(([l,v,c])=><div key={l} style={{ background:"#f8fafc", borderRadius:8, padding:"10px 14px", border:`1px solid ${c}33` }}><div style={{ fontSize:10, color:"#64748b", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:3 }}>{l}</div><div style={{ fontSize:12, color:c, fontWeight:600 }}>{v}</div></div>)}</div><div style={{ marginTop:20, paddingTop:16, borderTop:"1px solid #f1f5f9" }}><div style={{ fontSize:11, fontWeight:700, color:"#475569", letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:12 }}>Timeline — Milestones & Tasks</div><GanttSection milestones={hub.milestones} tasks={hub.tasks} /></div></>}
        {innerTab==="budget"     && <BudgetSection data={hub.budget} setData={set("budget")} />}
        {innerTab==="milestones" && <MilestonesSection data={hub.milestones} setData={setMilestones} linkedComms={hub.comms} />}
        {innerTab==="tasks"      && <TasksSection data={hub.tasks} setData={set("tasks")} />}
        {innerTab==="comms"      && <CommsSection data={hub.comms} setData={setComms} linkedMilestones={hub.milestones} />}
        {innerTab==="attendees"  && <>
          {atError && <div style={{ background:"#fff1f2", border:"1px solid #fca5a5", borderRadius:6, padding:"8px 12px", marginBottom:10, fontSize:12, color:"#9f1239" }}>
            ⚠ Airtable sync error: {atError}
          </div>}
          {atLoading && people.length === 0 && <div style={{ textAlign:"center", padding:40, color:"#94a3b8", fontSize:13 }}>Loading attendees from Airtable…</div>}
          {(!atLoading || people.length > 0) && <AttendeesSection data={people} setData={setPeople} linked />}
        </>}
        {innerTab==="runofshow"  && <RunOfShowSection sessions={ahtSessions} />}
        {innerTab==="rooming"    && <>
          {atError && <div style={{ background:"#fff1f2", border:"1px solid #fca5a5", borderRadius:6, padding:"8px 12px", marginBottom:10, fontSize:12, color:"#9f1239" }}>⚠ Airtable sync error: {atError}</div>}
          <RoomingListSection people={people} setPeople={setPeople} />
        </>}
        {innerTab==="flights"    && <>
          {atError && <div style={{ background:"#fff1f2", border:"1px solid #fca5a5", borderRadius:6, padding:"8px 12px", marginBottom:10, fontSize:12, color:"#9f1239" }}>⚠ Airtable sync error: {atError}</div>}
          <FlightsSection people={people} setPeople={setPeople} />
        </>}
        {innerTab==="payment"    && <PaymentScheduleSection />}
        {innerTab==="beo"        && <BEOSection />}
      </SidebarLayout>
    </div>
  );
}

export default function App() {
  const [topTab, setTopTab] = useState("hub");
  const [globalVendors] = useSharedState(KEYS.vendors, INITIAL_VENDORS);
  return (
    <VendorContext.Provider value={globalVendors}>
    <div style={{ minHeight:"100vh", background:"#f8fafc", color:"#1e293b", fontFamily:"'DM Sans','Segoe UI',sans-serif" }}>
      {/* Global header */}
      <div style={{ background:"#fff", borderBottom:"1px solid #e2e8f0", padding:"16px 32px", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
        <div>
          <div style={{ fontSize:10, letterSpacing:"0.2em", color:"#3b82f6", textTransform:"uppercase", marginBottom:3 }}>Delivery Associates</div>
          <div style={{ fontSize:22, fontWeight:700, letterSpacing:"-0.02em" }}>LIVE: DA Global Retreat 2027 Dashboard <span style={{fontSize:11,color:"#94a3b8",fontWeight:400}}>v8-attendee-card</span></div>
          <div style={{ fontSize:12, color:"#64748b", marginTop:2 }}>Kenzi Rose Garden, Marrakesh · Feb 1–5, 2027 · Booking #C-P123</div>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:6, background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:8, padding:"6px 12px" }}>
          <span style={{ width:7, height:7, borderRadius:"50%", background:"#22c55e", display:"inline-block" }} />
          <span style={{ fontSize:11, color:"#166534", fontWeight:600 }}>Live · edits shared with all users</span>
        </div>
      </div>

      {/* Top-level tab bar */}
      <div style={{ background:"#fff", borderBottom:"2px solid #e2e8f0", padding:"0 32px", display:"flex" }}>
        {TOP_TABS.map(({k,l,i})=>(
          <button key={k} onClick={()=>setTopTab(k)}
            style={{ background:"transparent", border:"none", borderBottom:topTab===k?"2px solid #3b82f6":"2px solid transparent", marginBottom:"-2px", color:topTab===k?"#1e293b":"#64748b", padding:"12px 20px", cursor:"pointer", fontSize:13, fontWeight:topTab===k?700:400, display:"flex", alignItems:"center", gap:6, transition:"all 0.15s" }}>
            <span style={{ fontSize:11 }}>{i}</span>{l}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ padding:"24px 32px", maxWidth:1300, margin:"0 auto" }}>
        {topTab==="hub"  && <PlanningHub />}
        {topTab==="aht"  && <AgendaHealthTracker />}
        {topTab==="pp"   && <PrePostTracker />}
        {topTab==="docs" && <DocumentsTab />}
        {topTab==="ven"  && <VendorsTab />}
      </div>

      <div style={{ textAlign:"center", padding:"16px", color:"#e2e8f0", fontSize:11 }}>
        DA Global Retreat 2027 Hub · Kenzi Rose Garden, Marrakesh · Edits shared across all users
      </div>
    </div>
    </VendorContext.Provider>
  );
}
