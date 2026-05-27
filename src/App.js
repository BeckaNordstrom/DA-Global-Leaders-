import { useState, useEffect } from "react";

const _poppinsLink = (() => {
  if (typeof document !== "undefined" && !document.getElementById("poppins-font")) {
    const link = document.createElement("link");
    link.id = "poppins-font";
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap";
    document.head.appendChild(link);
  }
})();

const STORAGE_KEYS = { rooms:"da_rooms_v4", events:"da_shoulder_events_v2", beo:"da_beo_v1" };

const ATTENDEE_SEED = [
  {id:1,name:"Amy Zhou",region:"North America",attendanceStatus:"Invited"},
  {id:2,name:"Anna Sakiqi",region:"Europe",attendanceStatus:"Invited"},
  {id:3,name:"Anum Bashir",region:"North America",attendanceStatus:"Invited"},
  {id:4,name:"Basheer Salaytah",region:"Middle East",attendanceStatus:"Invited"},
  {id:5,name:"Carolina Araujo",region:"LAC",attendanceStatus:"Invited"},
  {id:6,name:"Daniel Bristow",region:"Middle East",attendanceStatus:"Invited"},
  {id:7,name:"Fiorella Ormeno Incio",region:"LAC",attendanceStatus:"Invited"},
  {id:8,name:"Gui Trivellato",region:"LAC",attendanceStatus:"Invited"},
  {id:9,name:"Hafsa Iqbal",region:"Middle East",attendanceStatus:"Invited"},
  {id:10,name:"Juan Riesco",region:"North America",attendanceStatus:"Invited"},
  {id:11,name:"Jussara Negromonte",region:"LAC",attendanceStatus:"Invited"},
  {id:12,name:"Kirsche Vincent",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:13,name:"Lauren Ampat",region:"Knowledge",attendanceStatus:"Invited"},
  {id:14,name:"Melon Adamou",region:"Africa",attendanceStatus:"Invited"},
  {id:15,name:"Muqueet Shahzad",region:"Middle East",attendanceStatus:"Invited"},
  {id:16,name:"Nick Rodriguez",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:17,name:"Raahema Siddiqui",region:"Middle East",attendanceStatus:"Invited"},
  {id:18,name:"Emily Akers",region:"Africa",attendanceStatus:"Invited"},
  {id:19,name:"Sonya Suter",region:"North America",attendanceStatus:"Invited"},
  {id:20,name:"Alexandra Clement-Jones",region:"North America",attendanceStatus:"Invited"},
  {id:21,name:"Thiago Lamelo",region:"North America",attendanceStatus:"Invited"},
  {id:22,name:"Greta Serna",region:"People",attendanceStatus:"Invited"},
  {id:23,name:"Alvaro Sanchez",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:24,name:"Luciana Petrone",region:"LAC",attendanceStatus:"Invited"},
  {id:25,name:"Isabella Carnauba",region:"LAC",attendanceStatus:"Invited"},
  {id:26,name:"Josh Wiseman",region:"APAC",attendanceStatus:"Invited"},
  {id:27,name:"Pablo Marzocca",region:"Europe",attendanceStatus:"Invited"},
  {id:28,name:"Palesa Thinta",region:"Africa",attendanceStatus:"Invited"},
  {id:29,name:"Kyore Beun",region:"Knowledge",attendanceStatus:"Invited"},
  {id:30,name:"Jennifer Kishinevsky",region:"North America",attendanceStatus:"Invited"},
  {id:31,name:"Rodrigo de Assis Pereira",region:"LAC",attendanceStatus:"Invited"},
  {id:32,name:"Lakshman Nirthanakumaran",region:"APAC",attendanceStatus:"Invited"},
  {id:33,name:"Luciana Debenedetti",region:"North America",attendanceStatus:"Invited"},
  {id:34,name:"Amarilis Altagracia Aquino",region:"LAC",attendanceStatus:"Invited"},
  {id:35,name:"Colin Taylor",region:"North America",attendanceStatus:"Invited"},
  {id:36,name:"Hayat Ebrahim Yesuf",region:"Africa",attendanceStatus:"Invited"},
  {id:37,name:"Uchechukwu Nwokediuko",region:"Africa",attendanceStatus:"Invited"},
  {id:38,name:"Clara Schettino",region:"North America",attendanceStatus:"Invited"},
  {id:39,name:"Khadija Faisal",region:"Middle East",attendanceStatus:"Invited"},
  {id:40,name:"Uzair Akram",region:"Middle East",attendanceStatus:"Invited"},
  {id:41,name:"Caio Sato",region:"LAC",attendanceStatus:"Invited"},
  {id:42,name:"Andrea Franco Gracia",region:"People",attendanceStatus:"Invited"},
  {id:43,name:"Ashleigh O'Mahony",region:"North America",attendanceStatus:"Invited"},
  {id:44,name:"Arqam Lodhi",region:"Middle East",attendanceStatus:"Invited"},
  {id:45,name:"Anna Needs",region:"People",attendanceStatus:"Invited"},
  {id:46,name:"Fay Terrett",region:"North America",attendanceStatus:"Invited"},
  {id:47,name:"Andrew Bromley",region:"North America",attendanceStatus:"Invited"},
  {id:48,name:"Becka Nordstrom",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:49,name:"Romina Genovesi",region:"Europe",attendanceStatus:"Invited"},
  {id:50,name:"Clay McCoy",region:"North America",attendanceStatus:"Invited"},
  {id:51,name:"Amanda Dawes Ibañez",region:"LAC",attendanceStatus:"Invited"},
  {id:52,name:"Carla Fuente",region:"People",attendanceStatus:"Invited"},
  {id:53,name:"Alek Suni",region:"North America",attendanceStatus:"Invited"},
  {id:54,name:"Emma Hayward",region:"North America",attendanceStatus:"Invited"},
  {id:55,name:"Monica Hidalgo Reynolds",region:"Europe",attendanceStatus:"Invited"},
  {id:56,name:"Clara Lyle",region:"North America",attendanceStatus:"Invited"},
  {id:57,name:"Victor Jimenez",region:"North America",attendanceStatus:"Invited"},
  {id:58,name:"Alexandra Webster",region:"North America",attendanceStatus:"Invited"},
  {id:59,name:"Katerina Austerhuber",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:60,name:"Megan Reichert",region:"North America",attendanceStatus:"Invited"},
  {id:61,name:"Marc Anthony Branch",region:"North America",attendanceStatus:"Invited"},
  {id:62,name:"Leonardo Furtado Melo",region:"LAC",attendanceStatus:"Invited"},
  {id:63,name:"Silvana Pozo Fortunic",region:"LAC",attendanceStatus:"Invited"},
  {id:64,name:"Jeremías Bravo",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:65,name:"Tushar Vohra",region:"Middle East",attendanceStatus:"Invited"},
  {id:66,name:"Josh Wright",region:"APAC",attendanceStatus:"Invited"},
  {id:67,name:"Isabella Rozzino",region:"LAC",attendanceStatus:"Invited"},
  {id:68,name:"Matheus Guerra",region:"People",attendanceStatus:"Invited"},
  {id:69,name:"Neha Kulsh",region:"North America",attendanceStatus:"Invited"},
  {id:70,name:"Khady Marieme Dieye",region:"Africa",attendanceStatus:"Invited"},
  {id:71,name:"Ryan Nakazaki",region:"North America",attendanceStatus:"Invited"},
  {id:72,name:"Christopher Tingley",region:"North America",attendanceStatus:"Invited"},
  {id:73,name:"Charlie Davis",region:"Europe",attendanceStatus:"Invited"},
  {id:74,name:"Paul Kiekhaefer",region:"North America",attendanceStatus:"Invited"},
  {id:75,name:"Maruxa Deza",region:"LAC",attendanceStatus:"Invited"},
  {id:76,name:"Sani Muhammad",region:"Africa",attendanceStatus:"Invited"},
  {id:77,name:"Wilsona Jalloh",region:"Africa",attendanceStatus:"Invited"},
  {id:78,name:"Daniella Choi",region:"North America",attendanceStatus:"Invited"},
  {id:79,name:"Lucia Brizio",region:"LAC",attendanceStatus:"Invited"},
  {id:80,name:"Natalia Coelho",region:"LAC",attendanceStatus:"Invited"},
  {id:81,name:"Alden Toiv",region:"People",attendanceStatus:"Invited"},
  {id:82,name:"Marion Browne",region:"People",attendanceStatus:"Invited"},
  {id:83,name:"Ahmed Al Ashhab",region:"Middle East",attendanceStatus:"Invited"},
  {id:84,name:"Melissa Abdallah",region:"Middle East",attendanceStatus:"Invited"},
  {id:85,name:"Andrea Ocando",region:"North America",attendanceStatus:"Invited"},
  {id:86,name:"Beth Ann Saracco-Manuel",region:"North America",attendanceStatus:"Invited"},
  {id:87,name:"Mara Eala",region:"North America",attendanceStatus:"Invited"},
  {id:88,name:"Derek Rodriguez",region:"North America",attendanceStatus:"Invited"},
  {id:89,name:"Izzuddin Alghifari",region:"APAC",attendanceStatus:"Invited"},
  {id:90,name:"Matthew Rowett",region:"Europe",attendanceStatus:"Invited"},
  {id:91,name:"Catherine Schult",region:"North America",attendanceStatus:"Invited"},
  {id:92,name:"Yakama Manty Jones",region:"Africa",attendanceStatus:"Invited"},
  {id:93,name:"Cristian Velazco",region:"LAC",attendanceStatus:"Invited"},
  {id:94,name:"Miguel Fernandez-Reyes",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:95,name:"Didier Faure",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:96,name:"Ilham Bibi Asim Shah",region:"Middle East",attendanceStatus:"Invited"},
  {id:97,name:"Myra Koelle",region:"North America",attendanceStatus:"Invited"},
  {id:98,name:"Amélie Bouckenooghe",region:"People",attendanceStatus:"Invited"},
  {id:99,name:"Deepthi Anilkumar",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:100,name:"Kendal Ann Stewart",region:"North America",attendanceStatus:"Invited"},
  {id:101,name:"Howlader Nashara",region:"North America",attendanceStatus:"Invited"},
  {id:102,name:"Hugues Boulnois",region:"Middle East",attendanceStatus:"Invited"},
  {id:103,name:"Biniyam Yigletu Weldekirkos",region:"Africa",attendanceStatus:"Invited"},
  {id:104,name:"Katie Barnum",region:"North America",attendanceStatus:"Invited"},
  {id:105,name:"Sarah Rinehart",region:"North America",attendanceStatus:"Invited"},
  {id:106,name:"Dayo Awolaja",region:"People",attendanceStatus:"Invited"},
  {id:107,name:"Deidra Dilworth",region:"North America",attendanceStatus:"Invited"},
  {id:108,name:"Erin Dennis",region:"North America",attendanceStatus:"Invited"},
  {id:109,name:"Maria Rodrigues",region:"North America",attendanceStatus:"Invited"},
  {id:110,name:"Yekaterina Cherednichenko",region:"Middle East",attendanceStatus:"Invited"},
  {id:111,name:"Kelly Salerno",region:"People",attendanceStatus:"Invited"},
  {id:112,name:"Adarsh Shah",region:"North America",attendanceStatus:"Invited"},
  {id:113,name:"Matthew Salguero",region:"North America",attendanceStatus:"Invited"},
  {id:114,name:"Aditi Bawa",region:"North America",attendanceStatus:"Invited"},
  {id:115,name:"Aroosa Khan",region:"Middle East",attendanceStatus:"Invited"},
  {id:116,name:"Katherine Highstrete",region:"North America",attendanceStatus:"Invited"},
  {id:117,name:"Leilani Dashner",region:"DEIB",attendanceStatus:"Invited"},
  {id:118,name:"Alvin Huff",region:"North America",attendanceStatus:"Invited"},
  {id:119,name:"Juliana Barbosa",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:120,name:"Madison Mack",region:"North America",attendanceStatus:"Invited"},
  {id:121,name:"Lara El Feghaly",region:"Middle East",attendanceStatus:"Invited"},
  {id:122,name:"Sophie Smalls",region:"North America",attendanceStatus:"Invited"},
  {id:123,name:"Fatima Khan",region:"Middle East",attendanceStatus:"Invited"},
  {id:124,name:"Abigail Smock",region:"Growth",attendanceStatus:"Invited"},
  {id:125,name:"Alex Hoffberg",region:"North America",attendanceStatus:"Invited"},
  {id:126,name:"Matthew Ramirez",region:"North America",attendanceStatus:"Invited"},
  {id:127,name:"Emily Mangan",region:"North America",attendanceStatus:"Invited"},
  {id:128,name:"Marie Loeb",region:"Knowledge",attendanceStatus:"Invited"},
  {id:129,name:"Martin Wachs",region:"North America",attendanceStatus:"Invited"},
  {id:130,name:"Aissatou Gaye",region:"Africa",attendanceStatus:"Invited"},
  {id:131,name:"Olia Gladkova-Burgess",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:132,name:"Dharmesh Chauhan",region:"People",attendanceStatus:"Invited"},
  {id:133,name:"Stephanie Hagspihl",region:"Europe",attendanceStatus:"Invited"},
  {id:134,name:"Elizabeth Saunders",region:"North America",attendanceStatus:"Invited"},
  {id:135,name:"Shiv Kumar Veerd",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:136,name:"Christine Kidd",region:"North America",attendanceStatus:"Invited"},
  {id:137,name:"Semere Mulugeta",region:"Africa",attendanceStatus:"Invited"},
  {id:138,name:"Sayaf Iqbal",region:"Middle East",attendanceStatus:"Invited"},
  {id:139,name:"Diana Caceres",region:"Knowledge",attendanceStatus:"Invited"},
  {id:140,name:"Pooja Patel",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:141,name:"Lucero Vargas",region:"North America",attendanceStatus:"Invited"},
  {id:142,name:"Kelly Crowley",region:"North America",attendanceStatus:"Invited"},
  {id:143,name:"Laura Urdapilleta",region:"North America",attendanceStatus:"Invited"},
  {id:144,name:"Jacob Masina",region:"Europe",attendanceStatus:"Invited"},
  {id:145,name:"Shahan Farid Rao",region:"Middle East",attendanceStatus:"Invited"},
  {id:146,name:"Carla Cachis Gonzales",region:"People",attendanceStatus:"Invited"},
  {id:147,name:"Aislyn Uzochukwu Orji",region:"North America",attendanceStatus:"Invited"},
  {id:148,name:"Gary Reville",region:"People",attendanceStatus:"Invited"},
  {id:149,name:"Evalynn Rosado",region:"North America",attendanceStatus:"Invited"},
  {id:150,name:"Alexandra Bracken",region:"North America",attendanceStatus:"Invited"},
  {id:151,name:"Harry Crimi",region:"North America",attendanceStatus:"Invited"},
  {id:152,name:"Gina Karsten",region:"North America",attendanceStatus:"Invited"},
  {id:153,name:"James Echterhoff",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:154,name:"Deepika Ramachandran",region:"North America",attendanceStatus:"Invited"},
  {id:155,name:"Erick Sanchez",region:"North America",attendanceStatus:"Invited"},
  {id:156,name:"Christina Auguste",region:"North America",attendanceStatus:"Invited"},
  {id:157,name:"Edem Dzodzomenyo",region:"North America",attendanceStatus:"Invited"},
  {id:158,name:"Oyinkansola Oshodi",region:"North America",attendanceStatus:"Invited"},
  {id:159,name:"Narjes Jafarian",region:"Middle East",attendanceStatus:"Invited"},
  {id:160,name:"Mohamed Fizman Bin Mohamed Jamal",region:"Middle East",attendanceStatus:"Invited"},
  {id:161,name:"Aminta Claudette Gueye",region:"Africa",attendanceStatus:"Invited"},
  {id:162,name:"Fabiola Alfaro",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:163,name:"Gedeon Ndakmissou",region:"Africa",attendanceStatus:"Invited"},
  {id:164,name:"Luisa Souza",region:"LAC",attendanceStatus:"Invited"},
  {id:165,name:"Ifeanyichukwu Okaro",region:"Africa",attendanceStatus:"Invited"},
  {id:166,name:"Tabitha Ngugi",region:"Africa",attendanceStatus:"Invited"},
  {id:167,name:"Guetwendé Romaric Compaore",region:"Africa",attendanceStatus:"Invited"},
  {id:168,name:"Iani Zeigerman",region:"LAC",attendanceStatus:"Invited"},
  {id:169,name:"Tayla Murphy",region:"APAC",attendanceStatus:"Invited"},
  {id:170,name:"Veronica Dickson La Rotta",region:"North America",attendanceStatus:"Invited"},
  {id:171,name:"Julius Houehou",region:"Africa",attendanceStatus:"Invited"},
  {id:172,name:"Destini Hornbuckle",region:"North America",attendanceStatus:"Invited"},
  {id:173,name:"Charity Whitehead",region:"North America",attendanceStatus:"Invited"},
  {id:174,name:"Sophia Salazar",region:"North America",attendanceStatus:"Invited"},
  {id:175,name:"Jerusalem Tamire",region:"North America",attendanceStatus:"Invited"},
  {id:176,name:"Celeste Carano",region:"North America",attendanceStatus:"Invited"},
  {id:177,name:"Sadegh Eghdami",region:"North America",attendanceStatus:"Invited"},
  {id:178,name:"Ruth Thomas",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:179,name:"Paula Davila Ma",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:180,name:"Anna Walters",region:"North America",attendanceStatus:"Invited"},
  {id:181,name:"Diana Paredes",region:"North America",attendanceStatus:"Invited"},
  {id:182,name:"Lindsay Kate Van Landeghem",region:"North America",attendanceStatus:"Invited"},
  {id:183,name:"Tatenda Shoko",region:"Africa",attendanceStatus:"Invited"},
  {id:184,name:"Marc Janoff",region:"North America",attendanceStatus:"Invited"},
  {id:185,name:"Erica Williams",region:"North America",attendanceStatus:"Invited"},
  {id:186,name:"Emilio Hungria",region:"North America",attendanceStatus:"Invited"},
  {id:187,name:"Michael Greenblatt",region:"North America",attendanceStatus:"Invited"},
  {id:188,name:"Juliette Clara Ndao",region:"Africa",attendanceStatus:"Invited"},
  {id:189,name:"Eva Kanyagia",region:"Africa",attendanceStatus:"Invited"},
  {id:190,name:"Gustavo Castillo",region:"North America",attendanceStatus:"Invited"},
  {id:191,name:"Shira DeCovnick",region:"North America",attendanceStatus:"Invited"},
  {id:192,name:"Maricielo de los Angeles Blascano La Hoz",region:"Knowledge",attendanceStatus:"Invited"},
  {id:193,name:"Holly Liu",region:"North America",attendanceStatus:"Invited"},
  {id:194,name:"Aneesa Andrabi",region:"North America",attendanceStatus:"Invited"},
  {id:195,name:"Katharina Davies",region:"LAC",attendanceStatus:"Invited"},
  {id:196,name:"Laura de la Rosa",region:"LAC",attendanceStatus:"Invited"},
  {id:197,name:"Colleen Narlock",region:"North America",attendanceStatus:"Invited"},
  {id:198,name:"Camielle Headlam",region:"North America",attendanceStatus:"Invited"},
  {id:199,name:"Julie Awiti",region:"Africa",attendanceStatus:"Invited"},
  {id:200,name:"Chinwenwo Weli",region:"Africa",attendanceStatus:"Invited"},
  {id:201,name:"Bruno Kunzler",region:"LAC",attendanceStatus:"Invited"},
  {id:202,name:"Pamela Flores",region:"LAC",attendanceStatus:"Invited"},
  {id:203,name:"Fiona Maher",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:204,name:"Jess Lumsdaine",region:"LAC",attendanceStatus:"Invited"},
  {id:205,name:"David Kiragu Maina",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:206,name:"Louisa Chinedu-Okeke",region:"Africa",attendanceStatus:"Invited"},
  {id:207,name:"Luisa Cardenas",region:"North America",attendanceStatus:"Invited"},
  {id:208,name:"Awele Ajufo",region:"North America",attendanceStatus:"Invited"},
  {id:209,name:"Talitha Dias",region:"LAC",attendanceStatus:"Invited"},
  {id:210,name:"Evelyn Chavez",region:"North America",attendanceStatus:"Invited"},
  {id:211,name:"Ana Lucia Dellien Iturri",region:"Growth",attendanceStatus:"Invited"},
  {id:212,name:"Kathryn Cour",region:"North America",attendanceStatus:"Invited"},
  {id:213,name:"Kate Frades",region:"North America",attendanceStatus:"Invited"},
  {id:214,name:"Vitoria Lima",region:"LAC",attendanceStatus:"Invited"},
  {id:215,name:"Diana Engel Gerbase",region:"LAC",attendanceStatus:"Invited"},
  {id:216,name:"Philip Hahn",region:"North America",attendanceStatus:"Invited"},
  {id:217,name:"Tania Mathurin",region:"North America",attendanceStatus:"Invited"},
  {id:218,name:"Yvette-Teresa Pribitkin",region:"North America",attendanceStatus:"Invited"},
  {id:219,name:"Chrissy Raymond",region:"North America",attendanceStatus:"Invited"},
  {id:220,name:"Meghan Fischback",region:"People",attendanceStatus:"Invited"},
  {id:221,name:"Renee Sturcq",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:222,name:"Lauren Smith",region:"North America",attendanceStatus:"Invited"},
  {id:223,name:"Joaquín Miramont",region:"LAC",attendanceStatus:"Invited"},
  {id:224,name:"Francisca Villalobos",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:225,name:"Kyle Hurst",region:"North America",attendanceStatus:"Invited"},
  {id:226,name:"Shweta Tatkar",region:"North America",attendanceStatus:"Invited"},
  {id:227,name:"Camila Garcia",region:"North America",attendanceStatus:"Invited"},
  {id:228,name:"Natalia Gulick",region:"North America",attendanceStatus:"Invited"},
  {id:229,name:"Hannah LaPalombara",region:"North America",attendanceStatus:"Invited"},
  {id:230,name:"Aline Ventura",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:231,name:"Paul Simon Yiu",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:232,name:"Katherine Hosey",region:"North America",attendanceStatus:"Invited"},
  {id:233,name:"Kenny Fennell",region:"North America",attendanceStatus:"Invited"},
  {id:234,name:"Alexander Cox",region:"North America",attendanceStatus:"Invited"},
  {id:235,name:"Connor Reardon",region:"North America",attendanceStatus:"Invited"},
  {id:236,name:"Kalkidan Seifu Chena",region:"Africa",attendanceStatus:"Invited"},
  {id:237,name:"Amanuel Hadush Abay",region:"Africa",attendanceStatus:"Invited"},
  {id:238,name:"Livia Thompson",region:"People",attendanceStatus:"Invited"},
  {id:239,name:"Danya Kachkou",region:"North America",attendanceStatus:"Invited"},
  {id:240,name:"Marcela Delgado",region:"Europe",attendanceStatus:"Invited"},
  {id:241,name:"Michael Atta-Mensah",region:"Africa",attendanceStatus:"Invited"},
  {id:242,name:"Josep Casas",region:"Europe",attendanceStatus:"Invited"},
  {id:243,name:"Grace Pynnonen",region:"North America",attendanceStatus:"Invited"},
  {id:244,name:"Erica Hummel",region:"North America",attendanceStatus:"Invited"},
  {id:245,name:"Ivan Markovic",region:"North America",attendanceStatus:"Invited"},
  {id:246,name:"Kate Epstein",region:"APAC",attendanceStatus:"Invited"},
  {id:247,name:"Mariam Aamir",region:"Middle East",attendanceStatus:"Invited"},
  {id:248,name:"Amanda Lui Beck",region:"LAC",attendanceStatus:"Invited"},
  {id:249,name:"Miguel Jaramillo",region:"North America",attendanceStatus:"Invited"},
  {id:250,name:"Timothy Ponciano",region:"North America",attendanceStatus:"Invited"},
  {id:251,name:"Denise Todd",region:"Central Finance Ops",attendanceStatus:"Invited"},
  {id:252,name:"Leigh Sandals",region:"Central Finance Ops",attendanceStatus:"Invited"}
];

async function storageGet(key) {
  try {
    if (typeof window === "undefined" || !window.storage) return null;
    const r = await window.storage.get(key, true); return r ? JSON.parse(r.value) : null;
  }
  catch { return null; }
}
async function storageSet(key, value) {
  try {
    if (typeof window === "undefined" || !window.storage) return;
    await window.storage.set(key, JSON.stringify(value), true);
  }
  catch(e) { console.error("storage write failed", e); }
}


function eventDateRange(ev) {
  try {
    const dates = (ev.pre?.agenda||[]).map(s=>s.date).filter(Boolean).sort();
    if (!dates.length) return ev.pre?.overview?.dates || "";
    const fmt = iso => {
      const [,m,d] = iso.split("-");
      const months = ["","Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      return `${parseInt(d,10)} ${months[parseInt(m,10)]}`;
    };
    return dates.length === 1 ? fmt(dates[0]) : `${fmt(dates[0])} – ${fmt(dates[dates.length-1])}`;
  } catch { return ev.pre?.overview?.dates || ""; }
}

const C = {
  sand:"#F5EFE0", clay:"#C4A882", terracotta:"#B86B4A", night:"#1A1410",
  ink:"#2C2418", sage:"#7A8C6A", gold:"#D4A843", muted:"#8C7B6A",
  white:"#FDFAF5", border:"#E8DDD0",
};

const TAG = ({ color="#64748b", bg="#f1f5f9", children }) => (
  <span style={{ background:bg, color, borderRadius:4, padding:"2px 10px", fontSize:11, fontWeight:600, letterSpacing:"0.04em" }}>{children}</span>
);

const FLIGHT_STATUS_C = {
  "Booked":     { bg:"#f0fdf4", text:"#166534" },
  "Not booked": { bg:"#f1f5f9", text:"#475569" },
  "Pending":    { bg:"#fffbeb", text:"#92400e" },
  "Cancelled":  { bg:"#fef2f2", text:"#991b1b" },
};

const SHOULDER_ROLES = ["Not attending","Attending","Organising"];

// Match by name (case-insensitive trim) — robust across different seed id assignments
const matchByName = (list, name) =>
  (list||[]).find(p => p.name.trim().toLowerCase() === name.trim().toLowerCase());

export default function App() {
  const [people,      setPeople]      = useState([]);
  const [beoEvents,   setBeoEvents]   = useState([]);
  const [shoulderEvs, setShoulderEvs] = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [selected,    setSelected]    = useState(null);

  const [copied,      setCopied]      = useState(false);
  const [view,        setView]        = useState("form");
  const [form,        setForm]        = useState({});
  const [saving,      setSaving]      = useState(false);
  const [saved,       setSaved]       = useState(false);
  const [notOnList,   setNotOnList]   = useState(false);
  const [shoulderSelections, setShoulderSelections] = useState({});

  const loadFromAirtable = async () => {
    try {
      // Load attendees from Airtable
      const atRes = await fetch("/api/airtable-sync?action=attendees");
      if (atRes.ok) {
        const atData = await atRes.json();
        if (atData.records?.length) {
          const atPeople = atData.records.map(r => ({
            id:               r.id,
            name:             r.fields["Name"]                || "",
            region:           r.fields["Region"]              || "",
            attendanceStatus: r.fields["Attendance Status"]   || "Invited",
            rsvp:             r.fields["RSVP"]                || "",
            notAttendingReason: r.fields["Not Attending Reason"] || "",
            arrivalDate:      r.fields["Arrival Date"]        || "",
            departureDate:    r.fields["Departure Date"]      || "",
            departingAirport: r.fields["Departing Airport"]   || "",
            arrivalAirport:   r.fields["Arrival Airport"]     || "",
            checkIn:          r.fields["Check In"]            || "",
            checkOut:         r.fields["Check Out"]           || "",
            earlyStayPlan:    r.fields["Early Stay Plan"]     || "",
            lateStayPlan:     r.fields["Late Stay Plan"]      || "",
            extendedStayPlan: r.fields["Extended Stay Plan"]  || "",
            guestCount:       r.fields["Guest Count"] != null ? String(r.fields["Guest Count"]) : "1",
            sharing:          r.fields["Sharing"]             || "Solo",
            sharingPartner:   r.fields["Sharing Partner"]     || "",
            roomNotes:        r.fields["Room Notes"]          || "",
            roomType:         r.fields["Room Type"]           || "",
            roomNumber:       r.fields["Room Number"]         || "",
            flightStatus:     r.fields["Flight Status"]       || "",
            dietaryReqs:      r.fields["Dietary Reqs"]        || "",
            dietaryDetail:    r.fields["Dietary Detail"]      || "",
            foodNotes:        r.fields["Food Notes"]          || "",
            passportCountry:  r.fields["Passport Country"]    || "",
            visaStatus:       r.fields["Visa Status"]         || "",
            visaNotes:        r.fields["Visa Notes"]          || "",
            emergencyName:    r.fields["Emergency Name"]      || "",
            emergencyPhone:   r.fields["Emergency Phone"]     || "",
            accessibility:    r.fields["Accessibility"]       || "",
            cityTour:         !!r.fields["City Tour"],
            camel:            !!r.fields["Camel"],
            atv:              !!r.fields["ATV"],
            cookingClass:     !!r.fields["Cooking Class"],
            dancingClass:     !!r.fields["Dancing Class"],
            activityOther:    !!r.fields["Activity Other"],
            activityOtherDetail: r.fields["Activity Other Detail"] || "",
            notes:            r.fields["Notes"]               || "",
            registered:       !!r.fields["Registered"],
            vip:              !!r.fields["VIP"],
            guestType:        r.fields["Guest Type"]          || "",
            status:           r.fields["Status"]              || "",
          }));
          // Merge with seed to catch anyone not yet in Airtable
          const atNames = new Set(atPeople.map(p => p.name.trim().toLowerCase()));
          const missing = ATTENDEE_SEED.filter(p => !atNames.has(p.name.trim().toLowerCase()));
          setPeople(missing.length > 0 ? [...atPeople, ...missing] : atPeople);
        } else {
          setPeople(ATTENDEE_SEED);
        }
      } else {
        setPeople(ATTENDEE_SEED);
      }
    } catch {
      setPeople(ATTENDEE_SEED);
    }

    try {
      // Load shoulder events — try shared storage (Hub) first, then Airtable
      let evs = null;

      try {
        const stored = await storageGet(STORAGE_KEYS.events);
        if (stored && stored.length > 0) evs = stored;
      } catch {}

      if (!evs) {
        const seRes = await fetch("/api/airtable-sync?action=shoulder-events");
        if (seRes.ok) {
          const seData = await seRes.json();
          evs = (seData.records || []).map(r => ({
            id:        r.id,
            name:      r.fields["Event Name"] || "",
            createdBy: r.fields["Created By"] || r.fields["Host"] || "",
            pre: {
              overview: {
                eventName:   r.fields["Event Name"]         || "",
                dates:       r.fields["Dates"]              || "",
                location:    r.fields["Location"]           || "",
                capacity:    r.fields["Expected Headcount"] ? String(r.fields["Expected Headcount"]) : "",
                status:      r.fields["Status"]             || "Planning",
                contact:     r.fields["Host Contact"]       || "",
                host:        r.fields["Host"]               || "",
                duration:    r.fields["Duration"]           || "",
                dinner:      r.fields["Team Dinner"]        || "",
              },
              attendees: (r.fields["Confirmed Attendees"] || "")
                .split("\n").filter(Boolean)
                .map(n => ({ name: n.trim(), attendanceStatus: "Attending", isOrganiser: false })),
            },
          }));
        }
      }

      if (evs) setShoulderEvs(evs);
    } catch {
      // fall through — shoulder events stay empty
    }
  };

  const loadFromStorage = async () => {
    // Try Airtable first (Vercel), fall back to shared storage (artifact)
    await loadFromAirtable();
  };

  // Load fresh from storage on every mount
  useEffect(() => {
    (async () => {
      await loadFromStorage();
      setLoading(false);
    })();

    // Poll every 60 seconds
    const interval = setInterval(loadFromStorage, 60000);
    return () => clearInterval(interval);
  }, []);

  const person = selected;

  const buildShoulderSelections = (p, evs) => {
    const sel = {};
    (evs||[]).forEach(ev => {
      const inAttendees = (ev.pre?.attendees||[]).find(a => a.name?.toLowerCase() === p.name?.toLowerCase());
      const isHost = (ev.pre?.overview?.host || ev.createdBy || "").toLowerCase() === p.name?.toLowerCase()
        || (ev.fields?.["Host"] || "").toLowerCase() === p.name?.toLowerCase()
        || (ev.fields?.["Created By"] || "").toLowerCase() === p.name?.toLowerCase();
      if (inAttendees?.isOrganiser || isHost) {
        sel[ev.id] = "Organising";
      } else if (inAttendees) {
        sel[ev.id] = "Attending";
      } else {
        sel[ev.id] = "Not attending";
      }
    });
    return sel;
  };

  const pickPerson = (p) => {
    setSelected(p);
    setNotOnList(false);
    setView("form");
    setSaved(false);
    setShoulderSelections(buildShoulderSelections(p, shoulderEvs));
    setForm({
      rsvp:                 p.rsvp                 || "",
      notAttendingReason:   p.notAttendingReason   || "",
      arrivalDate:          p.arrivalDate           || "2027-02-02",
      departureDate:        p.departureDate         || getEffectiveCheckOut(shoulderEvs, p.name),
      departingAirport:     p.departingAirport      || "",
      arrivalAirport:       p.arrivalAirport        || ARRIVAL_BY_DEPARTURE[p.departingAirport||""] || "",
      checkIn:              p.checkIn               || getEffectiveCheckIn(p.departingAirport || "", shoulderEvs, p.name),
      checkOut:             p.checkOut              || "2027-02-06",
      earlyStayPlan:        p.earlyStayPlan         || "",
      lateStayPlan:         p.lateStayPlan          || "",
      extendedStayPlan:     p.extendedStayPlan       || "",
      personalCostAck:      p.personalCostAck        || false,
      guestCount:           String(p.guestCount          || "1"),
      sharing:              p.sharing               || "Solo",
      sharingPartner:       p.sharingPartner        || "",
      roomNotes:            p.roomNotes             || "",
      dietaryReqs:          p.dietaryReqs           || "",
      dietaryDetail:        p.dietaryDetail         || "",
      foodNotes:            p.foodNotes             || "",
      passportCountry:      p.passportCountry       || "",
      visaStatus:           p.visaStatus            || "",
      visaNotes:            p.visaNotes             || "",
      emergencyName:        p.emergencyName         || "",
      emergencyPhone:       p.emergencyPhone        || "",
      essentialGuest:       p.essentialGuest        || "",
      essentialReason:      p.essentialReason       || "",
      essentialCount:       p.essentialCount        || "",
      essentialGuest_type:  p.essentialGuest_type   || "",
      guestDetails:         p.guestDetails          || "",
      cityTour:             p.cityTour              || false,
      camel:                p.camel                 || false,
      atv:                  p.atv                   || false,
      cookingClass:         p.cookingClass          || false,
      dancingClass:         p.dancingClass          || false,
      activityOther:        p.activityOther         || false,
      activityOtherDetail:  p.activityOtherDetail   || "",
      notes:                p.notes                 || "",
      hostingShoulderEvent: p.hostingShoulderEvent  || false,
      newEventName:         p.newEventName           || "",
      newEventContact:      p.newEventContact        || "",
      newEventCapacity:     p.newEventCapacity       || "",
      newEventAttendees:    p.newEventAttendees      || "",
      newEventDuration:     p.newEventDuration       || "",
      newEventDinner:       p.newEventDinner         || "",
      newEventNotes:        p.newEventNotes          || "",
    });
  };

  const OCCUPANCY_MAP = { "1":"Solo", "2":"Double", "3":"Triple", "4":"Quad" };

  const upd = (f, v) => {
    setForm(prev => {
      const next = { ...prev, [f]: v };
      if (f === "guestCount") next.sharing = OCCUPANCY_MAP[v] || prev.sharing;
      if (f === "departingAirport" && (!prev.checkIn || prev.checkIn === getEffectiveCheckIn(prev.departingAirport, [], ""))) {
        next.checkIn = getDACheckIn(v);
      }
      return next;
    });
    setSaved(false);
  };
  const updShoulder = (evId, role) => {
    setShoulderSelections(prev => ({...prev, [evId]: role}));
    setSaved(false);
  };

  const syncToAirtable = async (updated) => {
    const fields = {
      "Name":                  updated.name                || "",
      "Region":                updated.region              || "",
      "Attendance Status":     updated.attendanceStatus    || "",
      "RSVP":                  updated.rsvp                || "",
      "Not Attending Reason":  updated.notAttendingReason  || "",
      "Arrival Date":          updated.arrivalDate         || null,
      "Departure Date":        updated.departureDate       || null,
      "Departing Airport":     updated.departingAirport    || "",
      "Arrival Airport":       updated.arrivalAirport      || "",
      "Check In":              updated.checkIn             || null,
      "Check Out":             updated.checkOut            || null,
      "Early Stay Plan":       updated.earlyStayPlan       || "",
      "Late Stay Plan":        updated.lateStayPlan        || "",
      "Extended Stay Plan":    updated.extendedStayPlan    || "",
      "Guest Count":           updated.guestCount ? Number(updated.guestCount) : null,
      "Sharing":               updated.sharing             || "",
      "Sharing Partner":       updated.sharingPartner      || "",
      "Room Notes":            updated.roomNotes           || "",
      "Dietary Reqs":          updated.dietaryReqs         || "",
      "Dietary Detail":        updated.dietaryDetail       || "",
      "Food Notes":            updated.foodNotes           || "",
      "Passport Country":      updated.passportCountry     || "",
      "Visa Status":           updated.visaStatus          || "",
      "Visa Notes":            updated.visaNotes           || "",
      "Emergency Name":        updated.emergencyName       || "",
      "Emergency Phone":       updated.emergencyPhone      || "",
      "City Tour":             !!updated.cityTour,
      "Camel":                 !!updated.camel,
      "ATV":                   !!updated.atv,
      "Cooking Class":         !!updated.cookingClass,
      "Dancing Class":         !!updated.dancingClass,
      "Activity Other":        !!updated.activityOther,
      "Activity Other Detail": updated.activityOtherDetail || "",
      "Notes":                 updated.notes               || "",
      "Registered":            !!updated.registered,
    };

    // Do NOT strip empty strings — they need to reach the proxy to clear existing values

    try {
      const res = await fetch("/api/airtable-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data?.error || `HTTP ${res.status}` };
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  };

  const [syncError, setSyncError] = useState(null);

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    setSyncError(null);

    // Sanitise date fields — replace empty strings with null so the hub does not choke on parse
    const DATE_FIELDS = ["arrivalDate","departureDate","checkIn","checkOut"];
    const cleanForm = { ...form };
    DATE_FIELDS.forEach(f => { if (!cleanForm[f]) cleanForm[f] = null; });

    // Match by name — robust across different seed id assignments between hub and attendee view
    const updated = { ...selected, ...cleanForm, registered: form.rsvp === "attending",
      attendanceStatus: form.rsvp === "attending" ? "Attending" : form.rsvp === "not_attending" ? "Not Attending" : selected.attendanceStatus };

    const newPeople = people.map(p =>
      p.name.trim().toLowerCase() === selected.name.trim().toLowerCase()
        ? { ...p, ...updated }
        : p
    );

    await storageSet(STORAGE_KEYS.rooms, newPeople);
    setPeople(newPeople);
    setSelected(updated);

    // Update shoulder event attendees lists
    const newEvs = (shoulderEvs||[]).map(ev => {
      const role = shoulderSelections[ev.id] || "Not attending";
      const prevAttendees = (ev.pre?.attendees||[]).filter(
        a => a.name?.toLowerCase() !== selected.name?.toLowerCase()
      );
      let newAttendees = prevAttendees;
      if (role === "Attending" || role === "Organising") {
        newAttendees = [...prevAttendees, {
          id: selected.id,
          name: selected.name,
          region: selected.region || "",
          attendanceStatus: "Attending",
          isOrganiser: role === "Organising",
          dietaryReqs: form.dietaryReqs || selected.dietaryReqs || "",
        }];
      }
      return { ...ev, pre: { ...ev.pre, attendees: newAttendees } };
    });
    await storageSet(STORAGE_KEYS.events, newEvs);
    setShoulderEvs(newEvs);

    // If hosting a new shoulder event, write to Airtable
    if (cleanForm.hostingShoulderEvent && cleanForm.newEventName) {
      await fetch("/api/airtable-sync?action=shoulder-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          "Event Name":         cleanForm.newEventName,
          "Host":               selected.name,
          "Host Contact":       cleanForm.newEventContact    || "",
          "Expected Headcount": cleanForm.newEventCapacity   || "",
          "Expected Attendees": cleanForm.newEventAttendees  || "",
          "Duration":           cleanForm.newEventDuration   || "",
          "Team Dinner":        cleanForm.newEventDinner     || "",
          "Notes":              cleanForm.newEventNotes      || "",
          "Status":             "Planning",
          "Created By":         selected.name,
        }),
      });
    }

    // Sync to Airtable
    const atResult = await syncToAirtable(updated);
    if (!atResult.ok) setSyncError(atResult.error);

    setSaving(false);
    setSaved(true);
  };

  const fmtDate = d => d ? new Date(d).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}) : "—";
  const checkIn  = person?.checkIn  ? new Date(person.checkIn)  : null;
  const checkOut = person?.checkOut ? new Date(person.checkOut) : null;

  const myShoulderEvents = (shoulderEvs||[]).filter(ev => {
    const role = shoulderSelections[ev.id];
    return role === "Attending" || role === "Organising";
  });

  return (
    <div style={{ minHeight:"100vh", background:C.sand, fontFamily:"'Poppins','Georgia',sans-serif", color:C.ink }}>

      {/* Header */}
      <div style={{ background:C.night, padding:"32px 20px 28px" }}>
        <div style={{ maxWidth:760, margin:"0 auto" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:20 }}>
            <div>
              <div style={{ fontSize:11, letterSpacing:"0.2em", textTransform:"uppercase", color:C.clay, marginBottom:6 }}>Delivery Associates</div>
              <div style={{ fontSize:24, color:C.white, fontWeight:400, lineHeight:1.2 }}>Global Retreat 2027</div>
              <div style={{ fontSize:13, color:C.clay, marginTop:4 }}>Kenzi Rose Garden, Marrakesh · 2–6 February 2027</div>
            </div>
            <div style={{ width:48, height:48, borderRadius:"50%", background:C.terracotta, display:"flex", alignItems:"center", justifyContent:"center", fontSize:20 }}>🇲🇦</div>
          </div>
          <NameSearch
            people={people}
            selected={selected}
            onSelect={p => pickPerson(p)}
            onClear={() => { setSelected(null); setNotOnList(false); setShoulderSelections({}); }}
            onNotOnList={() => { setSelected(null); setNotOnList(true); setView("form"); setSaved(false); setForm({}); setShoulderSelections({}); }}
          />
        </div>
      </div>

      {notOnList && (
        <div style={{ maxWidth:760, margin:"32px auto", padding:"0 20px" }}>
          <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:12, padding:"28px 24px", textAlign:"center" }}>
            <div style={{ fontSize:28, marginBottom:12 }}>🇲🇦</div>
            <div style={{ fontSize:17, fontWeight:600, color:C.ink, marginBottom:8 }}>Your name isn't on the list yet</div>
            <div style={{ fontSize:13, color:C.muted, lineHeight:1.7, marginBottom:16 }}>
              If you believe you should be attending, please contact the events team and we'll get you added.
            </div>
            <a href="mailto:GlobalRetreat@Deliveryassociates.com"
              style={{ display:"inline-block", background:C.terracotta, color:C.white, borderRadius:8,
                padding:"10px 20px", fontSize:13, fontWeight:600, textDecoration:"none" }}>
              Contact events team
            </a>
          </div>
        </div>
      )}

      {person && (
        <div style={{ maxWidth:760, margin:"32px auto", padding:"0 20px 60px" }}>
          <div style={{ marginBottom:16 }}>
            <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:4, flexWrap:"wrap" }}>
              <div style={{ fontSize:26, fontWeight:400 }}>{person.name}</div>
              {person.vip && <TAG color="#6b21a8" bg="#f3e8ff">VIP</TAG>}
              {person.guestType && person.guestType !== "DA Colleague" && <TAG color="#92400e" bg="#fffbeb">{person.guestType}</TAG>}
              {saved && <TAG color="#166534" bg="#f0fdf4">✓ Saved</TAG>}
              {person.registered && !saved && <TAG color="#166534" bg="#f0fdf4">✓ Registered</TAG>}
            </div>
            <div style={{ fontSize:13, color:C.muted }}>{person.region}</div>
          </div>

          <div style={{ display:"flex", gap:0, marginBottom:24, border:`1px solid ${C.border}`, borderRadius:8, overflow:"hidden" }}>
            {[["form","✏️ Registration Form"],["details","📋 My Details"],["shoulder","⏱ Shoulder Events"]].map(([k,l])=>(
              <button key={k} onClick={()=>setView(k)}
                style={{ flex:1, background:view===k?C.terracotta:"#faf7f2", color:view===k?C.white:C.muted,
                  border:"none", padding:"10px 16px", fontSize:12, fontWeight:view===k?700:400,
                  cursor:"pointer", transition:"all 0.15s" }}>{l}</button>
            ))}
          </div>

          {view === "form" && (
            <div>
              <Section title="RSVP" icon="🌿">
                <div style={{ fontSize:13, color:C.muted, marginBottom:12, lineHeight:1.6 }}>
                  Let us know if you'll be joining us in Marrakesh for the DA Global Retreat 2027.
                </div>
                <div style={{ display:"flex", gap:10, marginBottom:form.rsvp==="not_attending"?14:0 }}>
                  {[["attending","✓  I'm attending"],["not_attending","✗  I'm not attending"]].map(([v,l])=>(
                    <button key={v} onClick={()=>upd("rsvp",v)}
                      style={{ flex:1, background:form.rsvp===v?(v==="attending"?"#f0fdf4":"#fef2f2"):"#faf7f2",
                        color:form.rsvp===v?(v==="attending"?"#166534":"#991b1b"):C.muted,
                        border:`1px solid ${form.rsvp===v?(v==="attending"?"#bbf7d0":"#fecaca"):C.border}`,
                        borderRadius:8, padding:"12px 14px", fontSize:13, fontWeight:form.rsvp===v?700:400,
                        cursor:"pointer", transition:"all 0.15s", fontFamily:"inherit" }}>{l}</button>
                  ))}
                </div>
                {form.rsvp === "not_attending" && (
                  <div style={{ marginTop:14 }}>
                    <FLabel>Reason (optional)</FLabel>
                    <FTextarea value={form.notAttendingReason} onChange={v=>upd("notAttendingReason",v)}
                      placeholder="Share any context with the events team if you'd like to…" rows={3} />
                  </div>
                )}
              </Section>

              {form.rsvp === "attending" && (<>

                <Section title="Shoulder Events" icon="⏱">
                  <div style={{ fontSize:13, color:C.muted, marginBottom:16, lineHeight:1.6 }}>
                    Some teams are organising pre- or post-retreat events. Let us know which you're attending, helping to organise, or if you're planning to host one.
                  </div>

                  {/* Attending / organising existing events */}
                  {(shoulderEvs||[]).length === 0 ? (
                    <div style={{ background:"#faf7f2", border:`1px solid ${C.border}`, borderRadius:10,
                      padding:"18px", fontSize:13, color:C.muted, textAlign:"center", marginBottom:16 }}>
                      No shoulder events set up yet. Check back soon.
                    </div>
                  ) : (
                    <div style={{ display:"flex", flexDirection:"column", gap:10, marginBottom:16 }}>
                      {(shoulderEvs||[]).filter(ev => ev.pre?.overview?.eventName || ev.name).map(ev => {
                        const role = shoulderSelections[ev.id] || "Not attending";
                        const evOverview = ev.pre?.overview || {};
                        const dateStr = eventDateRange(ev);
                        return (
                          <div key={ev.id} style={{
                            border:`1px solid ${role==="Not attending" ? C.border : role==="Organising" ? "#bfdbfe" : "#bbf7d0"}`,
                            borderRadius:10, overflow:"hidden",
                            background: role==="Not attending" ? C.white : role==="Organising" ? "#eff6ff" : "#f0fdf4",
                          }}>
                            <div style={{ padding:"14px 18px" }}>
                              <div style={{ fontSize:14, fontWeight:600, color:C.ink, marginBottom:4 }}>
                                {evOverview.eventName || ev.name}
                              </div>
                              <div style={{ display:"flex", gap:12, flexWrap:"wrap", marginBottom:8 }}>
                                {evOverview.dates && (
                                  <span style={{ fontSize:11, color:C.muted }}>📅 {evOverview.dates}</span>
                                )}
                                {evOverview.duration && (
                                  <span style={{ fontSize:11, color:C.muted }}>⏱ {evOverview.duration}</span>
                                )}
                              </div>
                              <div style={{ display:"flex", gap:8 }}>
                                {SHOULDER_ROLES.map(r => (
                                  <button key={r} onClick={()=>updShoulder(ev.id, r)}
                                    style={{ flex:1, padding:"8px 10px", fontSize:12, borderRadius:6, cursor:"pointer",
                                      fontFamily:"inherit", fontWeight:role===r?700:400, transition:"all 0.15s",
                                      border:`1px solid ${role===r ? (r==="Not attending"?C.clay:r==="Organising"?"#bfdbfe":"#bbf7d0") : C.border}`,
                                      background: role===r ? (r==="Not attending"?"#faf7f2":r==="Organising"?"#eff6ff":"#f0fdf4") : C.white,
                                      color: role===r ? (r==="Not attending"?C.muted:r==="Organising"?"#1e40af":"#166534") : C.muted,
                                    }}>{r}</button>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Hosting a new shoulder event */}
                  <div style={{ borderTop:`1px solid ${C.border}`, paddingTop:16 }}>
                    <label style={{ display:"flex", alignItems:"center", gap:10, cursor:"pointer", marginBottom:form.hostingShoulderEvent ? 16 : 0 }}>
                      <input type="checkbox" checked={form.hostingShoulderEvent||false}
                        onChange={e=>upd("hostingShoulderEvent", e.target.checked)}
                        style={{ accentColor:C.terracotta, width:16, height:16, flexShrink:0 }} />
                      <span style={{ fontSize:13, fontWeight:600, color:C.ink }}>I am hosting a shoulder event that is not already listed</span>
                    </label>

                    {form.hostingShoulderEvent && (
                      <div style={{ background:"#eff6ff", border:"1px solid #bfdbfe", borderRadius:10, padding:"18px", display:"flex", flexDirection:"column", gap:14 }}>
                        <div style={{ fontSize:12, color:"#1e40af", fontWeight:600, marginBottom:2 }}>
                          📋 Tell us about your event — it will be added to the Hub for the events team to track.
                        </div>
                        <div style={{ fontSize:12, color:"#1e40af", lineHeight:1.6, background:"#dbeafe", borderRadius:8, padding:"10px 12px" }}>
                          Just the basics for now. Shoulder events will be scheduled on either <strong>Monday 1 Feb</strong> or <strong>Friday 6 Feb</strong> — we'll follow up to confirm your date. We'll also collect agendas, supplies, final headcount, and other logistics closer to the event.
                        </div>

                        <div>
                          <FLabel>Event name / type <span style={{color:C.terracotta}}>*</span></FLabel>
                          <FInput value={form.newEventName||""} onChange={v=>upd("newEventName",v)} placeholder="e.g. Africa Team Day, Practice Leadership Workshop" />
                        </div>

                        <div>
                          <FLabel>Shoulder event contact(s) <span style={{color:C.terracotta}}>*</span></FLabel>
                          <ContactSearch
                            people={people}
                            value={form.newEventContact||""}
                            onChange={v=>upd("newEventContact",v)}
                          />
                        </div>

                        <div>
                          <FLabel>Expected headcount <span style={{color:C.terracotta}}>*</span></FLabel>
                          <FInput value={form.newEventCapacity||""} onChange={v=>upd("newEventCapacity",v)} placeholder="e.g. 25" />
                        </div>

                        <div>
                          <FLabel>Expected attendee names (if known)</FLabel>
                          <ContactSearch
                            people={people}
                            value={form.newEventAttendees||""}
                            onChange={v=>upd("newEventAttendees",v)}
                          />
                        </div>

                        <div>
                          <FLabel>Full day or half day? <span style={{color:C.terracotta}}>*</span></FLabel>
                          <FSelect value={form.newEventDuration||""} onChange={v=>upd("newEventDuration",v)}
                            options={["","Half day (no overnight required)","Full day (overnight required)"]} />
                          <div style={{ fontSize:11, color:"#1e40af", marginTop:6, lineHeight:1.5 }}>
                            We encourage half-day formats where possible to avoid additional hotel nights.
                          </div>
                        </div>

                        {form.newEventDuration === "Full day (overnight required)" && (
                          <div>
                            <FLabel>Would you like to include a team dinner?</FLabel>
                            <div style={{ display:"flex", gap:10 }}>
                              {[["yes","Yes please"],["no","No thanks"],["unsure","Not sure yet"]].map(([v,l]) => (
                                <button key={v} onClick={()=>upd("newEventDinner",v)}
                                  style={{ flex:1, padding:"10px 8px", borderRadius:8, fontSize:12,
                                    border:`1px solid ${form.newEventDinner===v?C.terracotta:C.border}`,
                                    background:form.newEventDinner===v?C.terracotta:"#faf7f2",
                                    color:form.newEventDinner===v?C.white:C.muted,
                                    fontWeight:form.newEventDinner===v?700:400,
                                    cursor:"pointer", fontFamily:"inherit", transition:"all 0.15s" }}>{l}</button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div>
                          <FLabel>Anything else the events team should know?</FLabel>
                          <FTextarea value={form.newEventNotes||""} onChange={v=>upd("newEventNotes",v)}
                            placeholder="Any special requirements or context…" rows={2} />
                        </div>
                      </div>
                    )}
                  </div>
                </Section>

                <Section title="Travel Dates" icon="✈️">
                  <div style={{ background:"#faf7f2", border:`1px solid ${C.border}`, borderRadius:8,
                    padding:"10px 14px", marginBottom:14, fontSize:12, color:C.muted }}>
                    Main event: <strong style={{color:C.ink}}>Mon 2 Feb (check-in) to Fri 6 Feb (check-out)</strong>.
                  </div>

                  {/* 1. Airport first */}
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14, marginBottom:14 }}>
                    <div>
                      <FLabel>Departing airport <span style={{color:C.terracotta}}>*</span></FLabel>
                      <AirportSearch
                        value={form.departingAirport}
                        onChange={v=>upd("departingAirport",v)}
                        onArrivalSet={v=>{ if (v) upd("arrivalAirport", v); }}
                      />
                      <div style={{ fontSize:10, color:C.muted, marginTop:4 }}>Your home airport — used for transfer planning.</div>
                    </div>
                    <div>
                      <FLabel>Arrival airport</FLabel>
                      <div style={{
                        background: form.arrivalAirport ? "#f0fdf4" : "#f8fafc",
                        borderRadius:6, padding:"9px 12px", fontSize:13,
                        border:`1px solid ${form.arrivalAirport ? "#bbf7d0" : C.border}`,
                        color: form.arrivalAirport ? "#166534" : "#94a3b8",
                        fontWeight: form.arrivalAirport ? 600 : 400,
                      }}>
                        {form.arrivalAirport || "Auto-filled when you select your departure airport above"}
                      </div>
                    </div>
                  </div>

                  {(() => {
                    const hours = getFlightHours(form.departingAirport);
                    const daCheckIn = getEffectiveCheckIn(form.departingAirport, shoulderEvs, selected?.name);
                    const extraNights = daCheckIn === "2027-01-30" ? 3 : daCheckIn === "2027-01-31" ? 2 : daCheckIn === "2027-02-01" ? 1 : 0;
                    if (!hours || extraNights === 0) return null;
                    const nightDates = daCheckIn === "2027-01-30" ? "30 Jan, 31 Jan & 1 Feb" : daCheckIn === "2027-01-31" ? "31 Jan & 1 Feb" : "1 Feb";
                    return (
                      <div style={{ background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:8, padding:"10px 14px", marginBottom:14, fontSize:12, color:"#166534", lineHeight:1.6 }}>
                        ✈️ Based on your departure airport, your estimated travel time to Marrakesh is ~{hours} hours. DA is covering <strong>{extraNights} additional night{extraNights > 1 ? "s" : ""}</strong> ({nightDates}) to account for travel time.
                      </div>
                    );
                  })()}

                  {/* 3. Arrival and departure dates */}
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
                    <div>
                      <FLabel>Arriving into Marrakesh</FLabel>
                      <FInput type="date" value={form.arrivalDate} onChange={v=>upd("arrivalDate",v)} />
                    </div>
                    <div>
                      <FLabel>Departing Marrakesh</FLabel>
                      <FInput type="date" value={form.departureDate} onChange={v=>upd("departureDate",v)} />
                    </div>
                  </div>
                  {(() => {
                    const daCheckIn = getEffectiveCheckIn(form.departingAirport, shoulderEvs, selected?.name);
                    const hasEarlyArrival = form.arrivalDate && form.arrivalDate < daCheckIn;
                    const hasLateDeparture = form.departureDate && form.departureDate > "2027-02-06";
                    const hasEarlyCheckIn = form.checkIn && form.checkIn < daCheckIn;
                    const hasLateCheckOut = form.checkOut && form.checkOut > "2027-02-06";
                    return (hasEarlyArrival || hasLateDeparture || hasEarlyCheckIn || hasLateCheckOut) && (
                      <div style={{ marginTop:14 }}>
                        <FLabel>For nights outside the DA-covered dates, will you… <span style={{color:C.terracotta}}>*</span></FLabel>
                        <FSelect value={form.extendedStayPlan||""} onChange={v=>upd("extendedStayPlan",v)}
                          options={["","Book additional nights at the Kenzi at personal cost","Stay elsewhere in Marrakesh","Not sure yet"]} />
                      </div>
                    );
                  })()}
                </Section>

                <Section title="Hotel Dates" icon="🛏">
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
                    <div>
                      <FLabel>First night at Kenzi</FLabel>
                      <DatePicker value={form.checkIn} onChange={v=>upd("checkIn",v)} />
                    </div>
                    <div>
                      <FLabel>Last night at Kenzi (check-out next morning)</FLabel>
                      <DatePicker value={form.checkOut} onChange={v=>upd("checkOut",v)} />
                    </div>
                    {form.checkIn < "2027-02-02" && form.checkIn < getEffectiveCheckIn(form.departingAirport, shoulderEvs, selected?.name) && (
                      <div style={{ gridColumn:"1/-1" }}>
                        <FLabel>Early arrival plan</FLabel>
                        <FTextarea value={form.earlyStayPlan} onChange={v=>upd("earlyStayPlan",v)} rows={2} />
                      </div>
                    )}
                    {form.checkOut > "2027-02-06" && (
                      <div style={{ gridColumn:"1/-1" }}>
                        <FLabel>Late departure plan</FLabel>
                        <FTextarea value={form.lateStayPlan} onChange={v=>upd("lateStayPlan",v)} rows={2} />
                      </div>
                    )}
                    {(form.checkIn < getEffectiveCheckIn(form.departingAirport, shoulderEvs, selected?.name) || form.checkOut > "2027-02-06") && (
                      <div style={{ gridColumn:"1/-1" }}>
                        <label style={{ display:"flex", alignItems:"flex-start", gap:10, cursor:"pointer",
                          background:"#fef2f2", border:`1px solid ${form.personalCostAck ? "#bbf7d0" : "#fecaca"}`,
                          borderRadius:8, padding:"12px 14px", transition:"all 0.15s" }}>
                          <input type="checkbox" checked={form.personalCostAck||false}
                            onChange={e=>upd("personalCostAck", e.target.checked)}
                            style={{ accentColor:C.terracotta, width:16, height:16, flexShrink:0, marginTop:1 }} />
                          <span style={{ fontSize:12, color: form.personalCostAck ? "#166534" : "#991b1b", lineHeight:1.6 }}>
                            I understand that any nights at the Kenzi Rose Garden outside of the DA event dates (2–6 February 2027) are at my own personal cost and will need to be booked and settled directly with the hotel.
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                </Section>

                <Section title="Room Preferences" icon="🏨">
                  <div style={{ background:"#faf7f2", border:`1px solid ${C.border}`, borderRadius:8,
                    padding:"10px 14px", marginBottom:14, fontSize:12, color:C.muted }}>
                    All rooms are single occupancy by default.
                  </div>
                  <div style={{ marginBottom:14 }}>
                    <FLabel>Number of guests in your room (including yourself)</FLabel>
                    <div style={{ display:"flex", gap:8 }}>
                      {["1","2","3","4"].map(n => (
                        <button key={n} onClick={()=>upd("guestCount",n)}
                          style={{ flex:1, padding:"10px 0", borderRadius:8, border:`1px solid ${form.guestCount===n?C.terracotta:C.border}`,
                            background:form.guestCount===n?C.terracotta:"#faf7f2", color:form.guestCount===n?C.white:C.muted,
                            fontSize:16, fontWeight:700, cursor:"pointer", fontFamily:"inherit", transition:"all 0.15s" }}>
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  {Number(form.guestCount) > 1 && (
                    <div style={{ background:"#fffbeb", border:"1px solid #fde68a", borderRadius:8, padding:"16px 18px", marginBottom:14 }}>
                      <div style={{ fontSize:12, fontWeight:600, color:"#92400e", marginBottom:12 }}>
                        🧑‍🤝‍🧑 Additional guest details
                      </div>

                      {/* Essential question first */}
                      <div style={{ marginBottom:12 }}>
                        <FLabel>Is this guest essential or non-essential? <span style={{color:C.terracotta}}>*</span></FLabel>
                        <div style={{ display:"flex", gap:10, marginBottom:8 }}>
                          {[["essential","Essential"],["non-essential","Non-essential"]].map(([v,l]) => (
                            <button key={v} onClick={()=>upd("essentialGuest_type",v)}
                              style={{ flex:1, padding:"10px 12px", borderRadius:8, border:`1px solid ${form.essentialGuest_type===v?C.terracotta:C.border}`,
                                background:form.essentialGuest_type===v?C.terracotta:"#faf7f2",
                                color:form.essentialGuest_type===v?C.white:C.muted,
                                fontSize:13, fontWeight:form.essentialGuest_type===v?700:400,
                                cursor:"pointer", fontFamily:"inherit", transition:"all 0.15s" }}>{l}</button>
                          ))}
                        </div>
                        <div style={{ fontSize:11, color:"#92400e", lineHeight:1.5 }}>
                          <strong>Essential</strong> — a carer, medical support, or someone whose presence is required for your participation.<br/>
                          <strong>Non-essential</strong> — a spouse, partner, family member, or personal guest.
                        </div>
                      </div>

                      {form.essentialGuest_type === "essential" && (
                        <div style={{ marginBottom:12 }}>
                          <FLabel>Why is this guest essential? <span style={{color:C.terracotta}}>*</span></FLabel>
                          <FTextarea value={form.essentialReason||""} onChange={v=>upd("essentialReason",v)}
                            placeholder="Please describe why their presence is required for your participation…" rows={3} />
                        </div>
                      )}

                      {/* Dynamic name + age per additional guest */}
                      {form.essentialGuest_type && (
                        <div style={{ marginBottom:12 }}>
                          <FLabel>Guest details <span style={{color:C.terracotta}}>*</span></FLabel>
                          {Array.from({ length: Number(form.guestCount) - 1 }).map((_, i) => {
                            const guests = form.guestDetails ? JSON.parse(form.guestDetails) : [];
                            const guest = guests[i] || { name: "", age: "" };
                            const updateGuest = (field, val) => {
                              const updated = Array.from({ length: Number(form.guestCount) - 1 }).map((_, j) => {
                                const g = (form.guestDetails ? JSON.parse(form.guestDetails) : [])[j] || { name: "", age: "" };
                                return j === i ? { ...g, [field]: val } : g;
                              });
                              upd("guestDetails", JSON.stringify(updated));
                            };
                            return (
                              <div key={i} style={{ display:"grid", gridTemplateColumns:"2fr 1fr", gap:10, marginBottom:10 }}>
                                <div>
                                  <FLabel>Guest {i + 1} — Full name</FLabel>
                                  <FInput value={guest.name} onChange={v=>updateGuest("name",v)} placeholder="Full name" />
                                </div>
                                <div>
                                  <FLabel>Age</FLabel>
                                  <FInput value={guest.age} onChange={v=>updateGuest("age",v)} placeholder="e.g. 34" />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div style={{ background:"#fff8e1", border:"1px solid #f6c90e", borderRadius:8, padding:"12px 14px", fontSize:12, color:"#7a5c00", lineHeight:1.6 }}>
                        📋 <strong>Please note:</strong> All guests — essential and non-essential — must submit their own registration form so we can capture their details for hotel records. Share this link with them: <strong>da-retreat-form.vercel.app</strong>
                      </div>
                    </div>
                  )}
                  <div>
                    <FLabel>Room notes (optional)</FLabel>
                    <FTextarea value={form.roomNotes} onChange={v=>upd("roomNotes",v)} rows={3} />
                  </div>
                </Section>

                <Section title="Passport & Visa" icon="🛂">
                  <div style={{ marginBottom:14 }}>
                    <FLabel>Passport country <span style={{color:C.terracotta}}>*</span></FLabel>
                    <FSelect value={form.passportCountry||""} onChange={v=>upd("passportCountry",v)}
                      options={["", ...COUNTRIES]} />
                  </div>
                  {form.passportCountry && (
                    VISA_REQUIRED_FOR_MOROCCO.has(form.passportCountry.trim())
                      ? <div style={{ background:"#fef2f2", border:"1px solid #fecaca", borderRadius:8, padding:"16px 18px" }}>
                          <div style={{ fontSize:13, fontWeight:700, color:"#991b1b", marginBottom:8 }}>🔴 Visa required for Morocco</div>
                          <div style={{ marginBottom:12 }}>
                            <FLabel>Visa status</FLabel>
                            <FSelect value={form.visaStatus||""} onChange={v=>upd("visaStatus",v)}
                              options={["","Not yet started","Waiting for events team to contact me","Application in progress","Visa approved","Visa received"]} />
                          </div>
                          <FLabel>Additional visa notes (optional)</FLabel>
                          <FTextarea value={form.visaNotes||""} onChange={v=>upd("visaNotes",v)} rows={2} />
                        </div>
                      : <div style={{ background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:8, padding:"14px 16px" }}>
                          <div style={{ fontSize:13, color:"#166534", fontWeight:600, marginBottom:8 }}>🟢 No visa required for Morocco</div>
                          <FLabel>Additional notes (optional)</FLabel>
                          <FTextarea value={form.visaNotes||""} onChange={v=>upd("visaNotes",v)} rows={2} />
                        </div>
                  )}
                </Section>

                <Section title="Dietary Requirements" icon="🍽">
                  <div style={{ marginBottom:12 }}>
                    <FLabel>Dietary requirements</FLabel>
                    <FSelect value={form.dietaryReqs} onChange={v=>upd("dietaryReqs",v)}
                      options={["None","Vegetarian","Vegan","Halal","Kosher","Gluten-free","Dairy-free","Other"]} />
                  </div>
                  {form.dietaryReqs && form.dietaryReqs !== "None" && (
                    <div style={{ marginBottom:12 }}>
                      <FLabel>Allergies or additional detail</FLabel>
                      <FTextarea value={form.dietaryDetail} onChange={v=>upd("dietaryDetail",v)} rows={2} />
                    </div>
                  )}
                  <FLabel>Additional food notes</FLabel>
                  <FTextarea value={form.foodNotes} onChange={v=>upd("foodNotes",v)} rows={2} />
                </Section>

                <Section title="Team Building" icon="🌍">
                  <div style={{ fontSize:13, color:C.muted, marginBottom:12, lineHeight:1.6 }}>
                    What team building activities would you have interest in, should we offer them?
                  </div>
                  {[
                    ["cityTour","🏙️  A guided city tour"],
                    ["camel","🐪  Exploring the desert on camel"],
                    ["atv","🏍️  Exploring the desert on ATV"],
                    ["cookingClass","👨‍🍳  A cooking class"],
                    ["dancingClass","💃  A dancing class"],
                    ["activityOther","✨  Other"],
                  ].map(([key,label]) => (
                    <label key={key} style={{ display:"flex", alignItems:"center", gap:10,
                      padding:"10px 14px", marginBottom:8, background:"#faf7f2",
                      border:`1px solid ${form[key] ? C.terracotta : C.border}`,
                      borderRadius:8, cursor:"pointer" }}>
                      <input type="checkbox" checked={form[key]||false} onChange={e=>upd(key,e.target.checked)}
                        style={{ accentColor:C.terracotta, width:16, height:16, cursor:"pointer", flexShrink:0 }} />
                      <span style={{ fontSize:13, color:C.ink, fontWeight:form[key]?600:400 }}>{label}</span>
                    </label>
                  ))}
                  {form.activityOther && (
                    <div style={{ marginTop:4 }}>
                      <FLabel>Tell us more</FLabel>
                      <FInput value={form.activityOtherDetail||""} onChange={v=>upd("activityOtherDetail",v)} placeholder="What activity?" />
                    </div>
                  )}
                </Section>

                <Section title="Accessibility & Wellbeing" icon="♿">
                  <FTextarea value={form.accessibility} onChange={v=>upd("accessibility",v)}
                    placeholder="Any accessibility needs, mobility requirements, or wellbeing considerations…" rows={3} />
                </Section>

                <Section title="Emergency Contact" icon="🆘">
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
                    <div>
                      <FLabel>Name</FLabel>
                      <FInput value={form.emergencyName} onChange={v=>upd("emergencyName",v)} placeholder="Full name" />
                    </div>
                    <div>
                      <FLabel>Phone (with country code)</FLabel>
                      <FInput value={form.emergencyPhone} onChange={v=>upd("emergencyPhone",v)} placeholder="+1 555 000 0000" />
                    </div>
                  </div>
                </Section>

                <Section title="Anything else?" icon="📝">
                  <FTextarea value={form.notes} onChange={v=>upd("notes",v)}
                    placeholder="Any questions, special requests, or things the events team should know…" rows={4} />
                </Section>

              </>)}

              {form.rsvp && (
                <button onClick={save} disabled={saving}
                  style={{ width:"100%", background:saved?"#7A8C6A":saving?"#ccc":C.terracotta,
                    color:C.white, border:"none", borderRadius:8, padding:"14px", fontSize:15,
                    fontWeight:700, cursor:saving?"not-allowed":"pointer", fontFamily:"inherit",
                    transition:"background 0.2s", marginTop:8 }}>
                  {saving ? "Saving…" : saved ? "✓ Saved — thank you!" : form.rsvp==="attending" ? "Save my registration" : "Submit RSVP"}
                </button>
              )}
              {saved && (
                <div style={{ marginTop:10, textAlign:"center", fontSize:12, color:C.sage, lineHeight:1.6 }}>
                  Your responses have been saved and are visible to the events team.
                </div>
              )}
              {syncError && (
                <div style={{ marginTop:8, background:"#fef2f2", border:"1px solid #fecaca", borderRadius:8,
                  padding:"10px 14px", fontSize:12, color:"#991b1b" }}>
                  ⚠ Airtable sync failed: {syncError}. Your data is saved locally — the events team can still see it.
                </div>
              )}

              <div style={{ marginTop:24, padding:"14px 16px", background:C.night, borderRadius:10,
                display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <div>
                  <div style={{ fontSize:12, fontWeight:600, color:C.white, marginBottom:2 }}>Questions?</div>
                  <div style={{ fontSize:11, color:C.clay }}>GlobalRetreat@Deliveryassociates.com</div>
                </div>
                <div style={{ fontSize:18 }}>🇲🇦</div>
              </div>
            </div>
          )}

          {view === "details" && (
            <div>
              {person.attendanceStatus === "Not Attending" && (
                <div style={{ background:"#fef2f2", border:"1px solid #fecaca", borderRadius:10, padding:"18px 20px", marginBottom:24, display:"flex", alignItems:"flex-start", gap:14 }}>
                  <div style={{ fontSize:22 }}>❌</div>
                  <div>
                    <div style={{ fontSize:14, fontWeight:600, color:"#991b1b", marginBottom:4 }}>Not attending</div>
                    <div style={{ fontSize:13, color:"#b91c1c", lineHeight:1.6 }}>
                      You've indicated you won't be at the retreat. If this has changed, update your RSVP in the Registration Form tab.
                    </div>
                    {person.notAttendingReason && (
                      <div style={{ marginTop:8, fontSize:12, color:"#991b1b", fontStyle:"italic" }}>"{person.notAttendingReason}"</div>
                    )}
                  </div>
                </div>
              )}
              <Section title="Your Room" icon="🛏">
                {(() => {
                  // Use live form values so My Details reflects current selections without saving
                  const liveAirport = form.departingAirport || person.departingAirport || "";
                  const DA_CHECKIN = getEffectiveCheckIn(liveAirport, shoulderEvs, person.name);
                  const DA_CHECKOUT = getEffectiveCheckOut(shoulderEvs, person.name);
                  const ci = form.checkIn || person.checkIn || DA_CHECKIN;
                  const co = form.checkOut || person.checkOut || DA_CHECKOUT;
                  const nights = [];
                  let d = new Date(ci + "T12:00:00Z"); const end = new Date(co + "T12:00:00Z");
                  while (d < end) {
                    const iso = d.toISOString().slice(0,10);
                    nights.push({ iso, label: d.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"}), isDA: iso >= DA_CHECKIN && iso < DA_CHECKOUT });
                    d = new Date(d.getTime() + 86400000);
                  }
                  const daNights = nights.filter(n=>n.isDA).length;
                  const selfNights = nights.filter(n=>!n.isDA).length;
                  const flightHours = getFlightHours(liveAirport);
                  const extraNights = DA_CHECKIN === "2027-01-30" ? 3 : DA_CHECKIN === "2027-01-31" ? 2 : DA_CHECKIN === "2027-02-01" ? 1 : 0;
                  return (
                    <div>
                      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:0, border:`1px solid ${C.border}`, borderRadius:10, overflow:"hidden", marginBottom:16 }}>
                        {[
                          ["Room",      person.roomNumber  || "To be assigned"],
                          ["Room Type", person.roomType    || "To be confirmed"],
                          ["Bedding",   person.bedding     || "To be confirmed"],
                          ["Occupancy", person.guestCount  || "1"],
                          ["Sharing",   person.sharing     || "Solo"],
                          ["Status",    person.status      || "Not confirmed"],
                        ].map(([label,value],i,arr)=>(
                          <div key={label} style={{ padding:"14px 18px", background:i%2===0?C.white:"#faf7f2", borderBottom:i<arr.length-2?`1px solid ${C.border}`:"none", borderRight:i%2===0?`1px solid ${C.border}`:"none" }}>
                            <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:4 }}>{label}</div>
                            <div style={{ fontSize:14, color:C.ink }}>{value}</div>
                          </div>
                        ))}
                      </div>
                      <div style={{ display:"flex", gap:10, marginBottom:16 }}>
                        <div style={{ flex:1, background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:8, padding:"10px 14px" }}>
                          <div style={{ fontSize:10, color:"#166534", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:2 }}>DA pay</div>
                          <div style={{ fontSize:18, fontWeight:700, color:"#166534", fontFamily:"monospace" }}>{daNights}</div>
                          <div style={{ fontSize:11, color:"#166534" }}>night{daNights!==1?"s":""}</div>
                        </div>
                        {selfNights > 0 && (
                          <div style={{ flex:1, background:"#fef9ec", border:"1px solid #fde68a", borderRadius:8, padding:"10px 14px" }}>
                            <div style={{ fontSize:10, color:"#92400e", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:2 }}>Self-pay</div>
                            <div style={{ fontSize:18, fontWeight:700, color:"#92400e", fontFamily:"monospace" }}>{selfNights}</div>
                            <div style={{ fontSize:11, color:"#92400e" }}>night{selfNights!==1?"s":""}</div>
                          </div>
                        )}
                      </div>
                      {extraNights > 0 && (
                        <div style={{ fontSize:12, color:"#166534", background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:8, padding:"10px 14px", marginBottom:16, lineHeight:1.6 }}>
                          ✈️ Includes <strong>{extraNights} travel night{extraNights > 1 ? "s" : ""}</strong> ({
                            DA_CHECKIN === "2027-01-30" ? "30 & 31 Jan & 1 Feb" :
                            DA_CHECKIN === "2027-01-31" ? "31 Jan & 1 Feb" : "1 Feb"
                          }) covered by DA — estimated ~{flightHours}h travel from your departure airport.
                        </div>
                      )}

                      {/* Night-by-night schedule */}
                      {nights.length > 0 && (
                        <div style={{ border:`1px solid ${C.border}`, borderRadius:10, overflow:"hidden", marginBottom:16 }}>
                          <div style={{ padding:"10px 16px", background:"#faf7f2", borderBottom:`1px solid ${C.border}`, fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.1em", color:C.muted }}>
                            Night-by-night breakdown
                          </div>
                          {nights.map((night, i) => (
                            <div key={night.iso} style={{
                              display:"flex", alignItems:"center", justifyContent:"space-between",
                              padding:"10px 16px",
                              background: i % 2 === 0 ? C.white : "#faf7f2",
                              borderBottom: i < nights.length - 1 ? `1px solid ${C.border}` : "none",
                            }}>
                              <div style={{ fontSize:13, color:C.ink }}>{night.label}</div>
                              <span style={{
                                fontSize:11, fontWeight:700, borderRadius:4, padding:"2px 10px",
                                background: night.isDA ? "#f0fdf4" : "#fef9ec",
                                color: night.isDA ? "#166534" : "#92400e",
                                border: `1px solid ${night.isDA ? "#bbf7d0" : "#fde68a"}`,
                              }}>
                                {night.isDA ? "DA pay" : "Self-pay"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {person.checkIn && person.checkIn !== DA_CHECKIN && (
                        <div style={{ fontSize:12, color:C.muted }}>Check-in: {fmtDate(person.checkIn)} · Check-out: {fmtDate(person.checkOut)}</div>
                      )}
                    </div>
                  );
                })()}
              </Section>

              <Section title="Your Flights" icon="✈️">
                {(!person.flightStatus || person.flightStatus === "Not booked") && !person.departingAirport ? (
                  <div style={{ background:"#faf7f2", border:`1px solid ${C.border}`, borderRadius:10, padding:"20px", fontSize:13, color:C.muted, textAlign:"center" }}>Flight details not yet added.</div>
                ) : (
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:0, border:`1px solid ${C.border}`, borderRadius:10, overflow:"hidden" }}>
                    {[
                      ["Booking status",  form.flightStatus    || person.flightStatus    || "Not booked"],
                      ["Departing from",  form.departingAirport|| person.departingAirport|| "—"],
                      ["Arriving into",   form.arrivalAirport  || person.arrivalAirport  || "—"],
                      ["Arrival date",    (form.arrivalDate    || person.arrivalDate)    ? fmtDate(form.arrivalDate    || person.arrivalDate)    : "—"],
                      ["Departure date",  (form.departureDate  || person.departureDate)  ? fmtDate(form.departureDate  || person.departureDate)  : "—"],
                    ].map(([label,value],i,arr)=>{
                      const flightStatus = form.flightStatus || person.flightStatus || "Not booked";
                      const fsc = label==="Booking status"?(FLIGHT_STATUS_C[flightStatus]||{}):{};
                      return (
                        <div key={label} style={{ padding:"14px 18px", background:i%2===0?C.white:"#faf7f2", borderBottom:i<arr.length-2?`1px solid ${C.border}`:"none", borderRight:i%2===0?`1px solid ${C.border}`:"none" }}>
                          <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:4 }}>{label}</div>
                          {label==="Booking status"
                            ? <span style={{ background:fsc.bg, color:fsc.text, borderRadius:4, padding:"2px 8px", fontSize:12, fontWeight:600 }}>{value}</span>
                            : <div style={{ fontSize:14, color:C.ink }}>{value}</div>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Section>

              {(form.dietaryReqs || form.dietaryDetail || form.foodNotes || person.dietaryReqs || person.dietaryDetail || person.foodNotes) && (
                <Section title="Dietary" icon="🍽">
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:0, border:`1px solid ${C.border}`, borderRadius:10, overflow:"hidden" }}>
                    {[
                      ["Requirements", form.dietaryReqs   || person.dietaryReqs   || "None"],
                      ["Detail",       form.dietaryDetail || person.dietaryDetail || "—"],
                    ].map(([label,value],i)=>(
                      <div key={label} style={{ padding:"14px 18px", background:i%2===0?C.white:"#faf7f2", borderRight:i%2===0?`1px solid ${C.border}`:"none" }}>
                        <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:4 }}>{label}</div>
                        <div style={{ fontSize:14, color:C.ink }}>{value}</div>
                      </div>
                    ))}
                  </div>
                  {(form.foodNotes || person.foodNotes) && <div style={{ fontSize:12, color:C.muted, marginTop:10 }}>{form.foodNotes || person.foodNotes}</div>}
                </Section>
              )}

              {(person.passportCountry || person.visaStatus) && (
                <Section title="Passport & Visa" icon="🛂">
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:0, border:`1px solid ${C.border}`, borderRadius:10, overflow:"hidden" }}>
                    {[
                      ["Passport country", person.passportCountry || "—"],
                      ["Visa status",      person.visaStatus      || "Not required"],
                    ].map(([label,value],i,arr)=>(
                      <div key={label} style={{ padding:"14px 18px", background:i%2===0?C.white:"#faf7f2", borderRight:i%2===0?`1px solid ${C.border}`:"none" }}>
                        <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:4 }}>{label}</div>
                        <div style={{ fontSize:14, color:C.ink }}>{value}</div>
                      </div>
                    ))}
                  </div>
                  {person.visaNotes && <div style={{ fontSize:12, color:C.muted, marginTop:10 }}>{person.visaNotes}</div>}
                </Section>
              )}

              {(person.emergencyName || person.emergencyPhone) && (
                <Section title="Emergency Contact" icon="🆘">
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:0, border:`1px solid ${C.border}`, borderRadius:10, overflow:"hidden" }}>
                    {[
                      ["Name",  person.emergencyName  || "—"],
                      ["Phone", person.emergencyPhone || "—"],
                    ].map(([label,value],i)=>(
                      <div key={label} style={{ padding:"14px 18px", background:i%2===0?C.white:"#faf7f2", borderRight:i%2===0?`1px solid ${C.border}`:"none" }}>
                        <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:4 }}>{label}</div>
                        <div style={{ fontSize:14, color:C.ink }}>{value}</div>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {person.accessibility && (
                <Section title="Accessibility" icon="♿">
                  <div style={{ fontSize:13, color:C.ink, lineHeight:1.7, background:"#faf7f2", borderRadius:8, padding:"12px 14px", border:`1px solid ${C.border}` }}>
                    {person.accessibility}
                  </div>
                </Section>
              )}

              {(person.cityTour || person.camel || person.atv || person.cookingClass || person.dancingClass || person.activityOther) && (
                <Section title="Team Building Interests" icon="🌍">
                  <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
                    {[
                      [person.cityTour,     "🏙️ City tour"],
                      [person.camel,        "🐪 Camel"],
                      [person.atv,          "🏍️ ATV"],
                      [person.cookingClass, "👨‍🍳 Cooking class"],
                      [person.dancingClass, "💃 Dancing class"],
                      [person.activityOther,"✨ Other"],
                    ].filter(([v])=>v).map(([,l])=>(
                      <span key={l} style={{ background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:6, padding:"6px 12px", fontSize:12, color:"#166534", fontWeight:600 }}>{l}</span>
                    ))}
                  </div>
                  {person.activityOtherDetail && <div style={{ fontSize:12, color:C.muted, marginTop:8 }}>{person.activityOtherDetail}</div>}
                </Section>
              )}

              <div style={{ marginTop:32, padding:"18px 20px", background:C.night, borderRadius:10, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <div>
                  <div style={{ fontSize:13, fontWeight:600, color:C.white, marginBottom:2 }}>Questions?</div>
                  <div style={{ fontSize:12, color:C.clay }}>GlobalRetreat@Deliveryassociates.com</div>
                </div>
                <div style={{ fontSize:20 }}>🇲🇦</div>
              </div>
            </div>
          )}

          {view === "shoulder" && (
            <div>
              {(shoulderEvs||[]).length === 0 ? (
                <div style={{ background:"#faf7f2", border:`1px solid ${C.border}`, borderRadius:10,
                  padding:"28px", fontSize:13, color:C.muted, textAlign:"center" }}>
                  No shoulder events have been set up yet. Check back soon.
                </div>
              ) : (
                <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
                  {(shoulderEvs||[]).filter(ev => ev.pre?.overview?.eventName || ev.name).map(ev => {
                    const overview = ev.pre?.overview || {};
                    const role = shoulderSelections[ev.id] || "Not attending";
                    const isOrganiser = role === "Organising";
                    const roleColor = isOrganiser ? "#1e40af" : role === "Attending" ? "#166534" : C.muted;
                    const roleBg    = isOrganiser ? "#eff6ff"  : role === "Attending" ? "#f0fdf4"  : C.white;
                    const roleBorder = isOrganiser ? "#bfdbfe" : role === "Attending" ? "#bbf7d0" : C.border;
                    return (
                      <div key={ev.id} style={{ border:`1px solid ${roleBorder}`, borderRadius:12, overflow:"hidden", background:roleBg }}>
                        <div style={{ padding:"16px 20px", borderBottom:`1px solid ${roleBorder}`, display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                          <div>
                            <div style={{ fontSize:15, fontWeight:600, color:C.ink, marginBottom:4 }}>
                              {overview.eventName || ev.name}
                            </div>
                            {overview.dates && <div style={{ fontSize:12, color:C.muted }}>📅 {overview.dates}</div>}
                          </div>
                          <span style={{ background:roleBg, color:roleColor, border:`1px solid ${roleBorder}`,
                            borderRadius:6, padding:"3px 10px", fontSize:11, fontWeight:700, whiteSpace:"nowrap", marginLeft:12 }}>
                            {role}
                          </span>
                        </div>
                        <div style={{ padding:"14px 20px", display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
                          {[
                            ["Location",    overview.location  || "TBC"],
                            ["Headcount",   overview.capacity  || "TBC"],
                            ["Duration",    overview.duration  || "TBC"],
                            ["Team Dinner", overview.dinner    || "TBC"],
                            ["Host",        ev.createdBy || overview.host || "TBC"],
                            ["Contact",     overview.contact   || "TBC"],
                            ["Status",      overview.status    || "Planning"],
                          ].filter(([,v])=>v && v !== "TBC").map(([label,value])=>(
                            <div key={label}>
                              <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:3 }}>{label}</div>
                              <div style={{ fontSize:13, color:C.ink }}>{value}</div>
                            </div>
                          ))}
                        </div>
                        {overview.notes && (
                          <div style={{ padding:"0 20px 14px", fontSize:12, color:C.muted, lineHeight:1.6 }}>{overview.notes}</div>
                        )}

                        {/* Organiser-only sections */}
                        {isOrganiser && (
                          <div style={{ borderTop:`1px solid ${roleBorder}`, padding:"16px 20px", display:"flex", flexDirection:"column", gap:16 }}>

                            {/* Attendee list — filterable multi-select */}
                            <div>
                              <div style={{ fontSize:11, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", color:"#1e40af", marginBottom:8 }}>
                                👥 Confirmed Attendees
                              </div>
                              <ContactSearch
                                people={people}
                                value={form[`shoulder_${ev.id}_attendees`] !== undefined
                                  ? form[`shoulder_${ev.id}_attendees`]
                                  : (ev.pre?.attendees||[]).map(a=>a.name).filter(Boolean).join(", ")}
                                onChange={v => upd(`shoulder_${ev.id}_attendees`, v)}
                              />
                            </div>

                            {/* Budget — read-only from Hub */}
                            {(overview.budgetEstimate || overview.budgetPerPerson || overview.budgetOwner || overview.budgetNotes) && (
                              <div>
                                <div style={{ fontSize:11, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", color:"#1e40af", marginBottom:8 }}>
                                  💰 Budget
                                </div>
                                <div style={{ background:"#faf7f2", border:`1px solid ${C.border}`, borderRadius:8, padding:"12px 14px", fontSize:12, color:C.muted, lineHeight:1.8 }}>
                                  <div style={{ fontSize:11, color:C.clay, marginBottom:6 }}>Managed in the Hub — contact the events team to update.</div>
                                  {overview.budgetEstimate   && <div><strong>Estimated total:</strong> {overview.budgetEstimate}</div>}
                                  {overview.budgetPerPerson  && <div><strong>Per person:</strong> {overview.budgetPerPerson}</div>}
                                  {overview.budgetOwner      && <div><strong>Covering costs:</strong> {overview.budgetOwner}</div>}
                                  {overview.budgetNotes      && <div style={{ marginTop:6 }}>{overview.budgetNotes}</div>}
                                </div>
                              </div>
                            )}

                            <button onClick={async () => {
                              await fetch("/api/airtable-sync?action=shoulder-event", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  "Event Name":         overview.eventName || ev.name,
                                  "Host":               ev.createdBy || overview.host || "",
                                  "Confirmed Attendees": form[`shoulder_${ev.id}_attendees`] || "",
                                }),
                              });
                            }}
                              style={{ background:"#1e40af", color:"#fff", border:"none", borderRadius:8,
                                padding:"10px 16px", fontSize:13, fontWeight:600, cursor:"pointer",
                                fontFamily:"inherit", alignSelf:"flex-start" }}>
                              Save attendee list
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div style={{ marginTop:32, padding:"18px 20px", background:C.night, borderRadius:10, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <div>
                  <div style={{ fontSize:13, fontWeight:600, color:C.white, marginBottom:2 }}>Questions?</div>
                  <div style={{ fontSize:12, color:C.clay }}>GlobalRetreat@Deliveryassociates.com</div>
                </div>
                <div style={{ fontSize:20 }}>🇲🇦</div>
              </div>
            </div>
          )}
        </div>
      )}

      {!person && !notOnList && !loading && (
        <div style={{ maxWidth:760, margin:"60px auto", padding:"0 20px", textAlign:"center" }}>
          <div style={{ fontSize:40, marginBottom:16 }}>🇲🇦</div>
          <div style={{ fontSize:18, color:C.muted, marginBottom:8 }}>Find your retreat details</div>
          <div style={{ fontSize:13, color:C.clay }}>Select your name from the dropdown above</div>
        </div>
      )}
    </div>
  );
}

// Flight hours to Marrakesh by country — sourced from Global Retreat 2027 Flight Studies
// Countries without direct data use nearest proxy noted in comments
const FLIGHT_HOURS_BY_COUNTRY = {
  // Direct from flight study
  "Argentina":22,"Australia":30,"Benin":14,"Brazil":20,"Cameroon":16,
  "Central African Republic":18,"Chile":24,"Costa Rica":18,"Côte d'Ivoire":14,
  "Dominican Republic":17,"Ecuador":20,"Ethiopia":14,"Gambia":9,"Ghana":13,
  "Greece":6,"Indonesia":26,"Ireland":4,"Japan":26,"Jordan":8,"Lebanon":8,
  "Mexico":18,"Netherlands":4,"Nigeria":14,"Pakistan":14,"Peru":22,"Qatar":10,
  "Rwanda":16,"Senegal":8,"Sierra Leone":16,"Spain":3,"The Bahamas":19,
  "UAE":10,"Uganda":16,"United Kingdom":4,"United States":12,
  // Proxies — nearest country with data
  "Albania":6,"Algeria":4,"Angola":16,"Armenia":8,"Austria":5,"Azerbaijan":9,
  "Bahrain":10,"Bangladesh":14,"Barbados":18,"Belarus":6,"Belgium":4,
  "Bolivia":22,"Bosnia and Herzegovina":6,"Botswana":18,"Brunei":26,
  "Bulgaria":6,"Burundi":16,"Cabo Verde":6,"Cambodia":26,"Canada":12,
  "Chad":12,"China":22,"Colombia":18,"Comoros":18,"Congo":16,
  "Croatia":6,"Cuba":18,"Cyprus":7,"Czech Republic":5,"Denmark":5,
  "Djibouti":14,"DR Congo":16,"Egypt":6,"El Salvador":18,
  "Equatorial Guinea":14,"Eritrea":14,"Estonia":6,"Eswatini":18,
  "Finland":5,"France":4,"Gabon":14,"Georgia":8,"Germany":5,
  "Grenada":19,"Guatemala":18,"Guinea":10,"Guinea-Bissau":9,"Guyana":20,
  "Haiti":18,"Honduras":18,"Hungary":6,"Iceland":5,"India":14,
  "Iran":9,"Iraq":9,"Israel":7,"Italy":5,"Jamaica":18,
  "Kazakhstan":10,"Kenya":14,"Kuwait":10,"Kyrgyzstan":11,"Laos":26,
  "Latvia":5,"Lesotho":20,"Liberia":10,"Libya":5,"Liechtenstein":5,
  "Lithuania":5,"Luxembourg":4,"Madagascar":18,"Malawi":18,"Malaysia":24,
  "Maldives":16,"Mali":10,"Malta":4,"Mauritania":7,"Mauritius":14,
  "Moldova":6,"Monaco":4,"Mongolia":22,"Montenegro":6,"Morocco":1,
  "Mozambique":18,"Myanmar":22,"Namibia":16,"Nepal":14,
  "New Zealand":32,"Nicaragua":18,"Niger":10,"North Korea":26,
  "North Macedonia":6,"Norway":5,"Oman":10,"Palestine":7,"Panama":18,
  "Papua New Guinea":28,"Paraguay":22,"Philippines":26,"Poland":5,
  "Portugal":3,"Romania":6,"Russia":8,"Saudi Arabia":10,
  "Serbia":6,"Singapore":22,"Slovakia":6,"Slovenia":6,
  "Solomon Islands":30,"Somalia":14,"South Africa":18,"South Korea":22,
  "South Sudan":14,"Sri Lanka":14,"Sudan":12,"Suriname":20,
  "Sweden":5,"Switzerland":5,"Syria":8,"Taiwan":22,"Tajikistan":11,
  "Tanzania":14,"Thailand":22,"Timor-Leste":28,"Togo":13,"Tunisia":4,
  "Turkey":7,"Turkmenistan":10,"Ukraine":7,"Uruguay":22,
  "Uzbekistan":10,"Venezuela":18,"Vietnam":22,"Yemen":12,
  "Zambia":16,"Zimbabwe":16,
};

// Airport code to country mapping
const AIRPORT_COUNTRY = {"AAL":"Denmark","ABJ":"Côte d'Ivoire","ABV":"Nigeria","ACC":"Ghana","ADD":"Ethiopia","ADB":"Turkey","ADL":"Australia","AKL":"New Zealand","ALG":"Algeria","AMM":"Jordan","AMS":"Netherlands","ANR":"Belgium","ARN":"Sweden","ASB":"Turkmenistan","ASU":"Paraguay","ATH":"Greece","ATL":"United States","AUH":"UAE","BAH":"Bahrain","BCN":"Spain","BEG":"Serbia","BEY":"Lebanon","BFS":"United Kingdom","BGF":"Central African Republic","BGW":"Iraq","BHX":"United Kingdom","BJL":"Gambia","BKK":"Thailand","BKI":"Malaysia","BLQ":"Italy","BLR":"India","BNE":"Australia","BOG":"Colombia","BOM":"India","BOS":"United States","BRU":"Belgium","BSB":"Brazil","BSL":"Switzerland","BUD":"Hungary","BUE":"Argentina","CAI":"Egypt","CBR":"Australia","CCJ":"India","CCU":"India","CDG":"France","CGK":"Indonesia","CGO":"China","CKY":"Guinea","CLT":"United States","CMN":"Morocco","CNX":"Thailand","COO":"Benin","CPH":"Denmark","CPT":"South Africa","CRK":"Philippines","CTG":"Colombia","CUN":"Mexico","DAC":"Bangladesh","DAL":"United States","DAR":"Tanzania","DEL":"India","DEN":"United States","DFW":"United States","DKR":"Senegal","DLA":"Cameroon","DME":"Russia","DOH":"Qatar","DPS":"Indonesia","DSS":"Senegal","DUB":"Ireland","DUR":"South Africa","DXB":"UAE","EBB":"Uganda","EBL":"Iraq","EDI":"United Kingdom","EVN":"Armenia","EWR":"United States","EZE":"Argentina","FAO":"Portugal","FCO":"Italy","FIH":"DR Congo","FNA":"Sierra Leone","FRA":"Germany","GBE":"Botswana","GIG":"Brazil","GLA":"United Kingdom","GRU":"Brazil","GUA":"Guatemala","GVA":"Switzerland","GYE":"Ecuador","HAM":"Germany","HAN":"Vietnam","HAV":"Cuba","HEL":"Finland","HKG":"China","HND":"Japan","HOU":"United States","HRE":"Zimbabwe","IAD":"United States","IAH":"United States","ICN":"South Korea","IEV":"Ukraine","IKA":"Iran","ISB":"Pakistan","IST":"Turkey","JED":"Saudi Arabia","JFK":"United States","JNB":"South Africa","JRO":"Tanzania","KBL":"Afghanistan","KGL":"Rwanda","KHI":"Pakistan","KIN":"Jamaica","KIV":"Moldova","KLA":"Uganda","KLU":"Austria","KRT":"Sudan","KUL":"Malaysia","LAD":"Angola","LAX":"United States","LCY":"United Kingdom","LFW":"Togo","LGW":"United Kingdom","LHE":"Pakistan","LHR":"United Kingdom","LIM":"Peru","LIS":"Portugal","LJU":"Slovenia","LLW":"Malawi","LOS":"Nigeria","LPB":"Bolivia","LUN":"Zambia","LUX":"Luxembourg","MAD":"Spain","MAN":"United Kingdom","MBA":"Kenya","MBS":"United States","MCO":"United States","MED":"Saudi Arabia","MEL":"Australia","MEX":"Mexico","MIA":"United States","MLA":"Malta","MNL":"Philippines","MPM":"Mozambique","MSP":"United States","MSQ":"Belarus","MUC":"Germany","MXP":"Italy","NAP":"Italy","NAS":"The Bahamas","NBO":"Kenya","NDJ":"Chad","NOU":"France","NRT":"Japan","OPO":"Portugal","ORD":"United States","OSL":"Norway","OUA":"Burkina Faso","PEK":"China","PHL":"United States","PHX":"United States","PKX":"China","PNH":"Cambodia","POS":"Trinidad and Tobago","PRG":"Czech Republic","PTY":"Panama","PVG":"China","RAK":"Morocco","RIO":"Brazil","RIX":"Latvia","ROB":"Liberia","RUH":"Saudi Arabia","SAL":"El Salvador","SAP":"Honduras","SCL":"Chile","SDQ":"Dominican Republic","SEA":"United States","SFO":"United States","SGN":"Vietnam","SIN":"Singapore","SJO":"Costa Rica","SJU":"United States","SKP":"North Macedonia","SOF":"Bulgaria","SSG":"Equatorial Guinea","STO":"Sweden","SYD":"Australia","SZX":"China","TAS":"Uzbekistan","TIP":"Libya","TLV":"Israel","TNR":"Madagascar","TPE":"Taiwan","TRN":"Italy","TUN":"Tunisia","UIO":"Ecuador","VCE":"Italy","VIE":"Austria","VLC":"Spain","VTE":"Laos","WAW":"Poland","WDH":"Namibia","XIY":"China","YAO":"Cameroon","YEG":"Canada","YOW":"Canada","YUL":"Canada","YVR":"Canada","YYC":"Canada","YYZ":"Canada","ZAG":"Croatia","ZRH":"Switzerland"};

function getFlightHours(departingAirport) {
  if (!departingAirport) return null;
  const code = departingAirport.split(" – ")[0];
  const country = AIRPORT_COUNTRY[code];
  if (!country) return null;
  return FLIGHT_HOURS_BY_COUNTRY[country] || null;
}

function isMonday1Feb(dates) {
  if (!dates) return false;
  const d = dates.toLowerCase();
  return d.includes("1 feb") || d.includes("feb 1") || d.includes("mon 1") || d.includes("monday 1") || d.includes("2027-02-01");
}

function isFriday6Feb(dates) {
  if (!dates) return false;
  const d = dates.toLowerCase();
  return d.includes("6 feb") || d.includes("feb 6") || d.includes("fri 6") || d.includes("friday 6") || d.includes("2027-02-06");
}

function isOnEvent(ev, personName) {
  return (ev.pre?.attendees||[]).some(a => a.name?.toLowerCase() === personName?.toLowerCase())
    || (ev.createdBy||"").toLowerCase() === personName?.toLowerCase()
    || (ev.pre?.overview?.host||"").toLowerCase() === personName?.toLowerCase();
}

// Base check-in from flight hours only
function getDACheckIn(departingAirport) {
  const hours = getFlightHours(departingAirport);
  if (!hours) return "2027-02-02";
  if (hours > 20) return "2027-01-31";
  if (hours > 10) return "2027-02-01";
  return "2027-02-02";
}

// Effective check-in accounting for Monday shoulder events
function getEffectiveCheckIn(departingAirport, shoulderEvs, personName) {
  try {
    const baseCheckIn = getDACheckIn(departingAirport);
    const hours = getFlightHours(departingAirport) || 0;
    if (hours <= 0 || !personName) return baseCheckIn;

    const onMondayEvent = (shoulderEvs||[]).some(ev => {
      try {
        const dates = ev.pre?.overview?.dates || "";
        return isMonday1Feb(dates) && isOnEvent(ev, personName);
      } catch { return false; }
    });

    if (!onMondayEvent) return baseCheckIn;

    const base = new Date(baseCheckIn + "T12:00:00Z");
    base.setUTCDate(base.getUTCDate() - 1);
    return base.toISOString().slice(0, 10);
  } catch { return "2027-02-02"; }
}

// Effective check-out accounting for Friday shoulder events (full day)
function getEffectiveCheckOut(shoulderEvs, personName) {
  try {
    if (!personName) return "2027-02-06";
    const onFridayFullDay = (shoulderEvs||[]).some(ev => {
      try {
        const dates = ev.pre?.overview?.dates || "";
        const duration = (ev.pre?.overview?.duration || "").toLowerCase();
        return isFriday6Feb(dates) && duration.includes("full") && isOnEvent(ev, personName);
      } catch { return false; }
    });
    return onFridayFullDay ? "2027-02-07" : "2027-02-06";
  } catch { return "2027-02-06"; }
}

const ARRIVAL_BY_DEPARTURE = {
  "AAL – Aalborg":"RAK – Marrakech, MA",
  "ABJ – Abidjan, CI":"CMN – Casablanca, MA",
  "ABV – Abuja, NG":"CMN – Casablanca, MA",
  "ACC – Accra, GH":"CMN – Casablanca, MA",
  "ADD – Addis Ababa, ET":"CMN – Casablanca, MA",
  "ADB – Izmir, TR":"CMN – Casablanca, MA",
  "ADL – Adelaide, AU":"CMN – Casablanca, MA",
  "AKL – Auckland, NZ":"CMN – Casablanca, MA",
  "ALG – Algiers, DZ":"CMN – Casablanca, MA",
  "AMM – Amman, JO":"CMN – Casablanca, MA",
  "AMS – Amsterdam":"RAK – Marrakech, MA",
  "ANR – Antwerp, BE":"CMN – Casablanca, MA",
  "ARN – Stockholm":"RAK – Marrakech, MA",
  "ASB – Ashgabat, TM":"CMN – Casablanca, MA",
  "ASU – Asuncion, PY":"CMN – Casablanca, MA",
  "ATH – Athens":"RAK – Marrakech, MA",
  "ATL – Atlanta, US":"CMN – Casablanca, MA",
  "AUH – Abu Dhabi":"RAK – Marrakech, MA",
  "BAH – Bahrain":"RAK – Marrakech, MA",
  "BCN – Barcelona":"RAK – Marrakech, MA",
  "BEG – Belgrade":"RAK – Marrakech, MA",
  "BEY – Beirut":"RAK – Marrakech, MA",
  "BFS – Belfast, GB":"CMN – Casablanca, MA",
  "BGF – Bangui, CF":"CMN – Casablanca, MA",
  "BGW – Baghdad, IQ":"CMN – Casablanca, MA",
  "BHX – Birmingham, GB":"CMN – Casablanca, MA",
  "BJL – Banjul, GM":"CMN – Casablanca, MA",
  "BKI – Kota Kinabalu, MY":"CMN – Casablanca, MA",
  "BKK – Bangkok":"RAK – Marrakech, MA",
  "BLQ – Bologna, IT":"CMN – Casablanca, MA",
  "BLR – Bengaluru, IN":"CMN – Casablanca, MA",
  "BNE – Brisbane, AU":"CMN – Casablanca, MA",
  "BOG – Bogota, CO":"CMN – Casablanca, MA",
  "BOM – Mumbai, IN":"CMN – Casablanca, MA",
  "BOS – Boston, US":"CMN – Casablanca, MA",
  "BRU – Brussels":"RAK – Marrakech, MA",
  "BSB – Brasilia, BR":"CMN – Casablanca, MA",
  "BSL – Basel":"RAK – Marrakech, MA",
  "BUD – Budapest":"RAK – Marrakech, MA",
  "BUE – Buenos Aires, AR":"CMN – Casablanca, MA",
  "CAI – Cairo, EG":"CMN – Casablanca, MA",
  "CBR – Canberra, AU":"CMN – Casablanca, MA",
  "CCJ – Kozhikode, IN":"CMN – Casablanca, MA",
  "CCU – Kolkata, IN":"CMN – Casablanca, MA",
  "CDG – Paris":"RAK – Marrakech, MA",
  "CGK – Jakarta":"RAK – Marrakech, MA",
  "CGO – Zhengzhou, CN":"CMN – Casablanca, MA",
  "CKY – Conakry, GN":"CMN – Casablanca, MA",
  "CLT – Charlotte, US":"CMN – Casablanca, MA",
  "CMN – Casablanca":"RAK – Marrakech, MA",
  "CNX – Chiang Mai, TH":"CMN – Casablanca, MA",
  "COO – Cotonou":"RAK – Marrakech, MA",
  "CPH – Copenhagen":"RAK – Marrakech, MA",
  "CPT – Cape Town, ZA":"CMN – Casablanca, MA",
  "CRK – Clark, PH":"CMN – Casablanca, MA",
  "CTG – Cartagena, CO":"CMN – Casablanca, MA",
  "CUN – Cancun, MX":"CMN – Casablanca, MA",
  "DAC – Dhaka, BD":"CMN – Casablanca, MA",
  "DAL – Dallas Love, US":"CMN – Casablanca, MA",
  "DAR – Dar es Salaam, TZ":"CMN – Casablanca, MA",
  "DEL – New Delhi, IN":"CMN – Casablanca, MA",
  "DEN – Denver, US":"CMN – Casablanca, MA",
  "DFW – Dallas, US":"CMN – Casablanca, MA",
  "DKR – Dakar, SN":"CMN – Casablanca, MA",
  "DLA – Douala, CM":"CMN – Casablanca, MA",
  "DME – Moscow, RU":"CMN – Casablanca, MA",
  "DOH – Doha":"RAK – Marrakech, MA",
  "DPS – Bali":"RAK – Marrakech, MA",
  "DSS – Dakar, SN":"CMN – Casablanca, MA",
  "DUB – Dublin":"RAK – Marrakech, MA",
  "DUR – Durban, ZA":"CMN – Casablanca, MA",
  "DXB – Dubai":"RAK – Marrakech, MA",
  "EBB – Entebbe":"RAK – Marrakech, MA",
  "EBL – Erbil, IQ":"CMN – Casablanca, MA",
  "EDI – Edinburgh":"RAK – Marrakech, MA",
  "EVN – Yerevan":"RAK – Marrakech, MA",
  "EWR – Newark, US":"CMN – Casablanca, MA",
  "EZE – Buenos Aires, AR":"CMN – Casablanca, MA",
  "FAO – Faro, PT":"CMN – Casablanca, MA",
  "FCO – Rome":"RAK – Marrakech, MA",
  "FIH – Kinshasa, CD":"CMN – Casablanca, MA",
  "FNA – Freetown, SL":"CMN – Casablanca, MA",
  "FRA – Frankfurt":"RAK – Marrakech, MA",
  "GBE – Gaborone, BW":"CMN – Casablanca, MA",
  "GIG – Rio de Janeiro, BR":"CMN – Casablanca, MA",
  "GLA – Glasgow":"RAK – Marrakech, MA",
  "GRU – Sao Paulo, BR":"CMN – Casablanca, MA",
  "GUA – Guatemala City, GT":"CMN – Casablanca, MA",
  "GVA – Geneva":"RAK – Marrakech, MA",
  "GYE – Guayaquil, EC":"CMN – Casablanca, MA",
  "HAM – Hamburg":"RAK – Marrakech, MA",
  "HAN – Hanoi":"RAK – Marrakech, MA",
  "HAV – Havana, CU":"CMN – Casablanca, MA",
  "HEL – Helsinki":"RAK – Marrakech, MA",
  "HKG – Hong Kong":"RAK – Marrakech, MA",
  "HND – Tokyo Haneda":"RAK – Marrakech, MA",
  "HOU – Houston Hobby, US":"CMN – Casablanca, MA",
  "HRE – Harare, ZW":"CMN – Casablanca, MA",
  "IAD – Washington Dulles, US":"CMN – Casablanca, MA",
  "IAH – Houston, US":"CMN – Casablanca, MA",
  "ICN – Seoul":"RAK – Marrakech, MA",
  "IEV – Kyiv, UA":"CMN – Casablanca, MA",
  "IKA – Tehran, IR":"CMN – Casablanca, MA",
  "ISB – Islamabad":"RAK – Marrakech, MA",
  "IST – Istanbul":"RAK – Marrakech, MA",
  "JED – Jeddah, SA":"CMN – Casablanca, MA",
  "JFK – New York, US":"CMN – Casablanca, MA",
  "JNB – Johannesburg, ZA":"CMN – Casablanca, MA",
  "JRO – Kilimanjaro, TZ":"CMN – Casablanca, MA",
  "KBL – Kabul, AF":"CMN – Casablanca, MA",
  "KGL – Kigali":"RAK – Marrakech, MA",
  "KHI – Karachi, PK":"CMN – Casablanca, MA",
  "KIN – Kingston, JM":"CMN – Casablanca, MA",
  "KIV – Chisinau, MD":"CMN – Casablanca, MA",
  "KLA – Kampala, UG":"CMN – Casablanca, MA",
  "KRT – Khartoum, SD":"CMN – Casablanca, MA",
  "KUL – Kuala Lumpur":"RAK – Marrakech, MA",
  "LAD – Luanda, AO":"CMN – Casablanca, MA",
  "LAX – Los Angeles, US":"CMN – Casablanca, MA",
  "LCY – London City":"RAK – Marrakech, MA",
  "LFW – Lome":"RAK – Marrakech, MA",
  "LGW – London Gatwick":"RAK – Marrakech, MA",
  "LHE – Lahore, PK":"CMN – Casablanca, MA",
  "LHR – London Heathrow":"RAK – Marrakech, MA",
  "LIM – Lima, PE":"CMN – Casablanca, MA",
  "LIS – Lisbon":"RAK – Marrakech, MA",
  "LJU – Ljubljana":"RAK – Marrakech, MA",
  "LLW – Lilongwe, MW":"CMN – Casablanca, MA",
  "LOS – Lagos, NG":"CMN – Casablanca, MA",
  "LPB – La Paz, BO":"CMN – Casablanca, MA",
  "LUN – Lusaka, ZM":"CMN – Casablanca, MA",
  "LUX – Luxembourg":"RAK – Marrakech, MA",
  "MAD – Madrid":"RAK – Marrakech, MA",
  "MAN – Manchester":"RAK – Marrakech, MA",
  "MBA – Mombasa, KE":"CMN – Casablanca, MA",
  "MCO – Orlando, US":"CMN – Casablanca, MA",
  "MED – Medina, SA":"CMN – Casablanca, MA",
  "MEL – Melbourne":"RAK – Marrakech, MA",
  "MEX – Mexico City, MX":"CMN – Casablanca, MA",
  "MIA – Miami, US":"CMN – Casablanca, MA",
  "MLA – Malta":"RAK – Marrakech, MA",
  "MNL – Manila":"RAK – Marrakech, MA",
  "MPM – Maputo, MZ":"CMN – Casablanca, MA",
  "MSP – Minneapolis, US":"CMN – Casablanca, MA",
  "MSQ – Minsk, BY":"CMN – Casablanca, MA",
  "MUC – Munich":"RAK – Marrakech, MA",
  "MXP – Milan":"RAK – Marrakech, MA",
  "NAP – Naples":"RAK – Marrakech, MA",
  "NAS – Nassau, BS":"CMN – Casablanca, MA",
  "NBO – Nairobi, KE":"CMN – Casablanca, MA",
  "NDJ – N'Djamena, TD":"CMN – Casablanca, MA",
  "NRT – Tokyo Narita":"RAK – Marrakech, MA",
  "OPO – Porto":"RAK – Marrakech, MA",
  "ORD – Chicago, US":"CMN – Casablanca, MA",
  "OSL – Oslo":"RAK – Marrakech, MA",
  "OUA – Ouagadougou, BF":"CMN – Casablanca, MA",
  "PEK – Beijing Capital, CN":"CMN – Casablanca, MA",
  "PHL – Philadelphia, US":"CMN – Casablanca, MA",
  "PHX – Phoenix, US":"CMN – Casablanca, MA",
  "PKX – Beijing Daxing, CN":"CMN – Casablanca, MA",
  "PNH – Phnom Penh, KH":"CMN – Casablanca, MA",
  "POS – Port of Spain, TT":"CMN – Casablanca, MA",
  "PRG – Prague":"RAK – Marrakech, MA",
  "PTY – Panama City, PA":"CMN – Casablanca, MA",
  "PVG – Shanghai, CN":"CMN – Casablanca, MA",
  "RAK – Marrakech":"RAK – Marrakech, MA",
  "RIX – Riga, LV":"CMN – Casablanca, MA",
  "ROB – Monrovia, LR":"CMN – Casablanca, MA",
  "RUH – Riyadh, SA":"CMN – Casablanca, MA",
  "SAL – San Salvador, SV":"CMN – Casablanca, MA",
  "SAP – San Pedro Sula, HN":"CMN – Casablanca, MA",
  "SCL – Santiago, CL":"CMN – Casablanca, MA",
  "SDQ – Santo Domingo, DO":"CMN – Casablanca, MA",
  "SEA – Seattle, US":"CMN – Casablanca, MA",
  "SFO – San Francisco, US":"CMN – Casablanca, MA",
  "SGN – Ho Chi Minh City":"RAK – Marrakech, MA",
  "SIN – Singapore":"RAK – Marrakech, MA",
  "SJO – San Jose, CR":"CMN – Casablanca, MA",
  "SJU – San Juan, PR":"CMN – Casablanca, MA",
  "SKP – Skopje":"RAK – Marrakech, MA",
  "SOF – Sofia":"RAK – Marrakech, MA",
  "SSG – Malabo, GQ":"CMN – Casablanca, MA",
  "STO – Stockholm Arlanda":"RAK – Marrakech, MA",
  "SYD – Sydney":"RAK – Marrakech, MA",
  "SZX – Shenzhen, CN":"CMN – Casablanca, MA",
  "TAS – Tashkent, UZ":"CMN – Casablanca, MA",
  "TIP – Tripoli":"RAK – Marrakech, MA",
  "TLV – Tel Aviv":"RAK – Marrakech, MA",
  "TNR – Antananarivo, MG":"CMN – Casablanca, MA",
  "TPE – Taipei":"RAK – Marrakech, MA",
  "TRN – Turin":"RAK – Marrakech, MA",
  "TUN – Tunis":"RAK – Marrakech, MA",
  "UIO – Quito, EC":"CMN – Casablanca, MA",
  "VCE – Venice":"RAK – Marrakech, MA",
  "VIE – Vienna":"RAK – Marrakech, MA",
  "VLC – Valencia":"RAK – Marrakech, MA",
  "VTE – Vientiane, LA":"CMN – Casablanca, MA",
  "WAW – Warsaw":"RAK – Marrakech, MA",
  "WDH – Windhoek, NA":"CMN – Casablanca, MA",
  "XIY – Xian, CN":"CMN – Casablanca, MA",
  "YAO – Yaounde, CM":"CMN – Casablanca, MA",
  "YEG – Edmonton, CA":"CMN – Casablanca, MA",
  "YOW – Ottawa, CA":"CMN – Casablanca, MA",
  "YUL – Montreal, CA":"CMN – Casablanca, MA",
  "YVR – Vancouver, CA":"CMN – Casablanca, MA",
  "YYC – Calgary, CA":"CMN – Casablanca, MA",
  "YYZ – Toronto, CA":"CMN – Casablanca, MA",
  "ZAG – Zagreb":"RAK – Marrakech, MA",
  "ZRH – Zurich":"RAK – Marrakech, MA",
};

const VISA_REQUIRED_FOR_MOROCCO = new Set(["Afghanistan","Bangladesh","Benin","Bhutan","Botswana","Burkina Faso","Burundi","Cambodia","Cameroon","Central African Republic","Chad","China","Congo","Côte d'Ivoire","DR Congo","Djibouti","Equatorial Guinea","Eritrea","Eswatini","Gabon","Haiti","India","Iran","Iraq","Jordan","Laos","Lebanon","Lesotho","Liberia","Madagascar","Malawi","Mauritius","Myanmar","Nepal","Nigeria","North Korea","Pakistan","Palestine","Papua New Guinea","Russia","Rwanda","Solomon Islands","Somalia","South Sudan","Sri Lanka","Sudan","Syria","Togo","Uganda","Vietnam","Yemen"]);

const COUNTRIES = ["Afghanistan","Albania","Algeria","Andorra","Angola","Antigua and Barbuda","Argentina","Armenia","Australia","Austria","Azerbaijan","Bahamas","Bahrain","Bangladesh","Barbados","Belarus","Belgium","Belize","Benin","Bhutan","Bolivia","Bosnia and Herzegovina","Botswana","Brazil","Brunei","Bulgaria","Burkina Faso","Burundi","Cabo Verde","Cambodia","Cameroon","Canada","Central African Republic","Chad","Chile","China","Colombia","Comoros","Congo","Costa Rica","Côte d'Ivoire","Croatia","Cuba","Cyprus","Czech Republic","Denmark","Djibouti","Dominican Republic","DR Congo","Ecuador","Egypt","El Salvador","Equatorial Guinea","Eritrea","Estonia","Eswatini","Ethiopia","Fiji","Finland","France","Gabon","Gambia","Georgia","Germany","Ghana","Greece","Grenada","Guatemala","Guinea","Guinea-Bissau","Guyana","Haiti","Honduras","Hungary","Iceland","India","Indonesia","Iran","Iraq","Ireland","Israel","Italy","Jamaica","Japan","Jordan","Kazakhstan","Kenya","Kuwait","Kyrgyzstan","Laos","Latvia","Lebanon","Lesotho","Liberia","Libya","Liechtenstein","Lithuania","Luxembourg","Madagascar","Malawi","Malaysia","Maldives","Mali","Malta","Mauritania","Mauritius","Mexico","Moldova","Monaco","Mongolia","Montenegro","Morocco","Mozambique","Myanmar","Namibia","Nepal","Netherlands","New Zealand","Nicaragua","Niger","Nigeria","North Korea","North Macedonia","Norway","Oman","Pakistan","Palestine","Panama","Papua New Guinea","Paraguay","Peru","Philippines","Poland","Portugal","Qatar","Romania","Russia","Rwanda","Saint Kitts and Nevis","Saint Lucia","Saudi Arabia","Senegal","Serbia","Sierra Leone","Singapore","Slovakia","Slovenia","Solomon Islands","Somalia","South Africa","South Korea","South Sudan","Spain","Sri Lanka","Sudan","Suriname","Sweden","Switzerland","Syria","Taiwan","Tajikistan","Tanzania","Thailand","The Bahamas","Timor-Leste","Togo","Trinidad and Tobago","Tunisia","Turkey","Turkmenistan","Uganda","Ukraine","United Arab Emirates","United Kingdom","United States","Uruguay","Uzbekistan","Venezuela","Vietnam","Yemen","Zambia","Zimbabwe"];

const AIRPORTS = [
  "AAL – Aalborg, DK","ABJ – Abidjan, CI","ABV – Abuja, NG","ACC – Accra, GH","ADD – Addis Ababa, ET",
  "ADB – Izmir, TR","ADL – Adelaide, AU","AKL – Auckland, NZ","ALG – Algiers, DZ","AMM – Amman, JO",
  "AMS – Amsterdam, NL","ANR – Antwerp, BE","ARN – Stockholm, SE","ASB – Ashgabat, TM","ASU – Asuncion, PY",
  "ATH – Athens, GR","ATL – Atlanta, US","AUH – Abu Dhabi, AE","BAH – Bahrain, BH","BCN – Barcelona, ES",
  "BEG – Belgrade, RS","BEY – Beirut, LB","BFS – Belfast, GB","BGF – Bangui, CF","BGW – Baghdad, IQ",
  "BHX – Birmingham, GB","BJL – Banjul, GM","BKI – Kota Kinabalu, MY","BKK – Bangkok, TH",
  "BLQ – Bologna, IT","BLR – Bengaluru, IN","BNE – Brisbane, AU","BOG – Bogota, CO","BOM – Mumbai, IN",
  "BOS – Boston, US","BRU – Brussels, BE","BSB – Brasilia, BR","BSL – Basel, CH","BUD – Budapest, HU",
  "BUE – Buenos Aires, AR","CAI – Cairo, EG","CBR – Canberra, AU","CCJ – Kozhikode, IN","CCU – Kolkata, IN",
  "CDG – Paris, FR","CGK – Jakarta, ID","CGO – Zhengzhou, CN","CKY – Conakry, GN","CLT – Charlotte, US",
  "CMN – Casablanca, MA","CNX – Chiang Mai, TH","COO – Cotonou, BJ","CPH – Copenhagen, DK","CPT – Cape Town, ZA",
  "CRK – Clark, PH","CTG – Cartagena, CO","CUN – Cancun, MX","DAC – Dhaka, BD","DAL – Dallas Love, US",
  "DAR – Dar es Salaam, TZ","DEL – New Delhi, IN","DEN – Denver, US","DFW – Dallas, US","DKR – Dakar, SN",
  "DLA – Douala, CM","DME – Moscow, RU","DOH – Doha, QA","DPS – Bali, ID","DSS – Dakar, SN",
  "DUB – Dublin, IE","DUR – Durban, ZA","DXB – Dubai, AE","EBB – Entebbe, UG","EBL – Erbil, IQ",
  "EDI – Edinburgh, GB","EVN – Yerevan, AM","EWR – Newark, US","EZE – Buenos Aires, AR",
  "FAO – Faro, PT","FCO – Rome, IT","FIH – Kinshasa, CD","FNA – Freetown, SL","FRA – Frankfurt, DE",
  "GBE – Gaborone, BW","GIG – Rio de Janeiro, BR","GLA – Glasgow, GB","GRU – Sao Paulo, BR",
  "GUA – Guatemala City, GT","GVA – Geneva, CH","GYE – Guayaquil, EC","HAM – Hamburg, DE",
  "HAN – Hanoi, VN","HAV – Havana, CU","HEL – Helsinki, FI","HKG – Hong Kong, HK","HND – Tokyo Haneda, JP",
  "HOU – Houston Hobby, US","HRE – Harare, ZW","IAD – Washington Dulles, US","IAH – Houston, US",
  "ICN – Seoul, KR","IEV – Kyiv, UA","IKA – Tehran, IR","ISB – Islamabad, PK","IST – Istanbul, TR",
  "JED – Jeddah, SA","JFK – New York, US","JNB – Johannesburg, ZA","JRO – Kilimanjaro, TZ",
  "KBL – Kabul, AF","KGL – Kigali, RW","KHI – Karachi, PK","KIN – Kingston, JM","KIV – Chisinau, MD",
  "KLA – Kampala, UG","KRT – Khartoum, SD","KUL – Kuala Lumpur, MY","LAD – Luanda, AO",
  "LAX – Los Angeles, US","LCY – London City, GB","LFW – Lome, TG","LGW – London Gatwick, GB",
  "LHE – Lahore, PK","LHR – London Heathrow, GB","LIM – Lima, PE","LIS – Lisbon, PT",
  "LJU – Ljubljana, SI","LLW – Lilongwe, MW","LOS – Lagos, NG","LPB – La Paz, BO",
  "LUN – Lusaka, ZM","LUX – Luxembourg, LU","MAD – Madrid, ES","MAN – Manchester, GB",
  "MBA – Mombasa, KE","MCO – Orlando, US","MED – Medina, SA","MEL – Melbourne, AU",
  "MEX – Mexico City, MX","MIA – Miami, US","MLA – Malta, MT","MNL – Manila, PH","MPM – Maputo, MZ",
  "MSP – Minneapolis, US","MSQ – Minsk, BY","MUC – Munich, DE","MXP – Milan, IT","NAP – Naples, IT",
  "NAS – Nassau, BS","NBO – Nairobi, KE","NDJ – N'Djamena, TD","NRT – Tokyo Narita, JP",
  "OPO – Porto, PT","ORD – Chicago, US","OSL – Oslo, NO","OUA – Ouagadougou, BF",
  "PEK – Beijing Capital, CN","PHL – Philadelphia, US","PHX – Phoenix, US","PKX – Beijing Daxing, CN",
  "PNH – Phnom Penh, KH","POS – Port of Spain, TT","PRG – Prague, CZ","PTY – Panama City, PA",
  "PVG – Shanghai, CN","RAK – Marrakech, MA","RIX – Riga, LV","ROB – Monrovia, LR",
  "RUH – Riyadh, SA","SAL – San Salvador, SV","SAP – San Pedro Sula, HN","SCL – Santiago, CL",
  "SDQ – Santo Domingo, DO","SEA – Seattle, US","SFO – San Francisco, US","SGN – Ho Chi Minh City, VN",
  "SIN – Singapore, SG","SJO – San Jose, CR","SJU – San Juan, PR","SKP – Skopje, MK","SOF – Sofia, BG",
  "SSG – Malabo, GQ","STO – Stockholm Arlanda, SE","SYD – Sydney, AU","SZX – Shenzhen, CN",
  "TAS – Tashkent, UZ","TIP – Tripoli, LY","TLV – Tel Aviv, IL","TNR – Antananarivo, MG",
  "TPE – Taipei, TW","TRN – Turin, IT","TUN – Tunis, TN","UIO – Quito, EC","VCE – Venice, IT",
  "VIE – Vienna, AT","VLC – Valencia, ES","VTE – Vientiane, LA","WAW – Warsaw, PL","WDH – Windhoek, NA",
  "XIY – Xian, CN","YAO – Yaounde, CM","YEG – Edmonton, CA","YOW – Ottawa, CA","YUL – Montreal, CA",
  "YVR – Vancouver, CA","YYC – Calgary, CA","YYZ – Toronto, CA","ZAG – Zagreb, HR","ZRH – Zurich, CH",
];
function AirportSearch({ value, onChange, onArrivalSet }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const results = open && query.trim().length > 1 ? AIRPORTS.filter(a=>a.toLowerCase().includes(query.toLowerCase())).slice(0,12) : [];
  const select = (airport) => { onChange(airport); setQuery(airport); setOpen(false); if (onArrivalSet) onArrivalSet(ARRIVAL_BY_DEPARTURE[airport]||"CMN – Casablanca, MA"); };
  return (
    <div style={{ position:"relative" }}>
      <input value={value||query} onChange={e=>{setQuery(e.target.value);onChange("");setOpen(true);}} onFocus={()=>setOpen(true)} onBlur={()=>setTimeout(()=>setOpen(false),150)} placeholder="Search airport or code…"
        style={{ width:"100%", border:`1px solid ${C.border}`, borderRadius:6, padding:"9px 12px", fontSize:13, color:C.ink, background:C.white, outline:"none", boxSizing:"border-box", fontFamily:"inherit" }} />
      {open && results.length > 0 && (
        <div style={{ position:"absolute", top:"calc(100% + 4px)", left:0, right:0, background:C.white, borderRadius:8, boxShadow:"0 8px 24px rgba(0,0,0,0.14)", zIndex:200, maxHeight:220, overflowY:"auto", border:`1px solid ${C.border}` }}>
          {results.map(a=>(
            <button key={a} onMouseDown={e=>{e.preventDefault();select(a);}}
              style={{ display:"block", width:"100%", padding:"10px 14px", background:"transparent", border:"none", borderBottom:`1px solid ${C.border}`, fontSize:13, color:C.ink, cursor:"pointer", textAlign:"left", fontFamily:"inherit" }}>
              {a}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function NameSearch({ people, selected, onSelect, onClear, onNotOnList }) {
  const [query, setQuery] = useState("");
  const eligible = [...(people||[])].filter(p=>!["Not Invited"].includes(p.attendanceStatus||"Invited")).sort((a,b)=>a.name.localeCompare(b.name));
  const results = query.trim().length > 0 ? eligible.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())) : [];
  const showResults = query.trim().length > 0 && !selected;
  return (
    <div style={{ position:"relative" }}>
      <input value={selected?selected.name:query} onChange={e=>{setQuery(e.target.value);if(selected)onClear();}} onFocus={()=>{if(selected)setQuery("");}} placeholder="Search your name…"
        style={{ width:"100%", background:"rgba(255,255,255,0.08)", border:"1px solid rgba(255,255,255,0.15)", borderRadius:8, padding:"14px 18px", fontSize:15, color:selected?C.white:"rgba(255,255,255,0.85)", outline:"none", fontFamily:"inherit", boxSizing:"border-box" }} />
      {selected && <button onClick={()=>{onClear();setQuery("");}} style={{ position:"absolute", right:14, top:"50%", transform:"translateY(-50%)", background:"transparent", border:"none", color:C.clay, fontSize:18, cursor:"pointer", lineHeight:1, padding:0 }}>✕</button>}
      {showResults && (
        <div style={{ position:"absolute", top:"calc(100% + 6px)", left:0, right:0, background:C.white, borderRadius:10, boxShadow:"0 8px 32px rgba(0,0,0,0.18)", zIndex:100, maxHeight:280, overflowY:"auto", border:`1px solid ${C.border}` }}>
          {results.length === 0 ? (
            <><div style={{ padding:"14px 18px", fontSize:13, color:C.muted, textAlign:"center" }}>No match found</div>
            <div style={{ borderTop:`1px solid ${C.border}` }}><button onClick={()=>{onNotOnList();setQuery("");}} style={{ width:"100%", padding:"12px 18px", background:"transparent", border:"none", fontSize:13, color:C.terracotta, cursor:"pointer", textAlign:"left", fontFamily:"inherit" }}>— I am not on the list</button></div></>
          ) : (
            <>{results.map(p=>(
              <button key={p.id} onClick={()=>{onSelect(p);setQuery("");}} style={{ display:"block", width:"100%", padding:"12px 18px", background:"transparent", border:"none", borderBottom:`1px solid ${C.border}`, fontSize:14, color:C.ink, cursor:"pointer", textAlign:"left", fontFamily:"inherit" }}>
                <span style={{ fontWeight:500 }}>{p.name}</span>{p.region&&<span style={{ fontSize:12, color:C.muted, marginLeft:8 }}>{p.region}</span>}
              </button>
            ))}
            <button onClick={()=>{onNotOnList();setQuery("");}} style={{ display:"block", width:"100%", padding:"12px 18px", background:"transparent", border:"none", borderTop:`1px solid ${C.border}`, fontSize:13, color:C.terracotta, cursor:"pointer", textAlign:"left", fontFamily:"inherit" }}>— I am not on the list</button></>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, icon, children }) {
  return (
    <div style={{ marginBottom:24 }}>
      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12 }}>
        <span style={{ fontSize:14 }}>{icon}</span>
        <div style={{ fontSize:11, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", color:C.muted }}>{title}</div>
        <div style={{ flex:1, height:1, background:C.border }} />
      </div>
      {children}
    </div>
  );
}

function ContactSearch({ people, value, onChange }) {
  const [query, setQuery] = useState("");
  const allPeople = [...(people||[])].filter(p=>!["Not Invited"].includes(p.attendanceStatus||"Invited")).sort((a,b)=>a.name.localeCompare(b.name));
  const filtered = query.trim() ? allPeople.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())) : allPeople;
  const selected = (value||"").split(",").map(s=>s.trim()).filter(Boolean);
  return (
    <>
      <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name…"
        style={{ width:"100%", border:"1px solid #E8DDD0", borderRadius:6, padding:"8px 12px", fontSize:13,
          color:"#2C2418", background:"#FDFAF5", outline:"none", boxSizing:"border-box", fontFamily:"inherit", marginBottom:6 }} />
      <div style={{ maxHeight:220, overflowY:"auto", border:"1px solid #E8DDD0", borderRadius:6, background:"#FDFAF5" }}>
        {filtered.map(p => {
          const isSelected = selected.includes(p.name);
          return (
            <label key={p.name} style={{ display:"flex", alignItems:"center", gap:8, padding:"7px 10px",
              cursor:"pointer", fontSize:13, borderBottom:"1px solid #F0E8DC",
              background: isSelected ? "#eff6ff" : "transparent" }}>
              <input type="checkbox" checked={isSelected}
                onChange={e => {
                  const updated = e.target.checked ? [...selected, p.name] : selected.filter(n=>n!==p.name);
                  onChange(updated.join(", "));
                }}
                style={{ accentColor:"#B86B4A", width:14, height:14, flexShrink:0 }} />
              <span style={{ color: isSelected ? "#1e40af" : "#2C2418", fontWeight: isSelected ? 600 : 400 }}>{p.name}</span>
              {p.region && <span style={{ fontSize:11, color:"#8C7B6A", marginLeft:4 }}>{p.region}</span>}
            </label>
          );
        })}
        {filtered.length === 0 && <div style={{ padding:"12px", fontSize:13, color:"#8C7B6A", textAlign:"center" }}>No results</div>}
      </div>
      {value && (
        <div style={{ marginTop:8, fontSize:12, color:"#1e40af", background:"#dbeafe", borderRadius:6, padding:"6px 10px" }}>
          Selected: {value}
        </div>
      )}
    </>
  );
}

function FLabel({ children }) {
  return <div style={{ fontSize:11, fontWeight:600, color:"#8C7B6A", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:5 }}>{children}</div>;
}
function FInput({ value, onChange, placeholder, type="text" }) {
  return <input type={type} value={value||""} onChange={e=>onChange(e.target.value)} placeholder={placeholder||""} style={{ width:"100%", border:"1px solid #E8DDD0", borderRadius:6, padding:"9px 12px", fontSize:13, color:"#2C2418", background:"#FDFAF5", outline:"none", boxSizing:"border-box", fontFamily:"inherit" }} />;
}

function DatePicker({ value, onChange }) {
  // value is "YYYY-MM-DD" string or ""
  const DEFAULT_YEAR = 2027;
  const DEFAULT_MONTH = 1; // February (0-indexed)

  const parseValue = (v) => {
    if (!v) return null;
    const [y, m, d] = v.split("-").map(Number);
    return { year: y, month: m - 1, day: d };
  };

  const parsed = parseValue(value);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear]   = useState(parsed?.year  ?? DEFAULT_YEAR);
  const [viewMonth, setViewMonth] = useState(parsed?.month ?? DEFAULT_MONTH);

  const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const DAYS   = ["Su","Mo","Tu","We","Th","Fr","Sa"];

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const select = (day) => {
    if (!day) return;
    const mm = String(viewMonth + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    onChange(`${viewYear}-${mm}-${dd}`);
    setOpen(false);
  };

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  const displayValue = parsed
    ? new Date(parsed.year, parsed.month, parsed.day).toLocaleDateString("en-GB", { day:"numeric", month:"short", year:"numeric" })
    : "";

  const isSelected = (day) => parsed && parsed.year === viewYear && parsed.month === viewMonth && parsed.day === day;
  const isToday    = (day) => viewYear === DEFAULT_YEAR && viewMonth === DEFAULT_MONTH && day >= 2 && day <= 6; // highlight event window

  return (
    <div style={{ position:"relative", fontFamily:"inherit" }}>
      <div onClick={() => setOpen(o => !o)}
        style={{ width:"100%", border:"1px solid #E8DDD0", borderRadius:6, padding:"9px 12px", fontSize:13,
          color: displayValue ? "#2C2418" : "#B0A090", background:"#FDFAF5", cursor:"pointer",
          boxSizing:"border-box", display:"flex", justifyContent:"space-between", alignItems:"center", userSelect:"none" }}>
        <span>{displayValue || "Select date…"}</span>
        <span style={{ fontSize:11, color:"#B0A090" }}>📅</span>
      </div>

      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position:"fixed", inset:0, zIndex:299 }} />
          <div style={{ position:"absolute", top:"calc(100% + 6px)", left:0, zIndex:300, background:"#FDFAF5",
            border:"1px solid #E8DDD0", borderRadius:10, boxShadow:"0 8px 28px rgba(0,0,0,0.13)", padding:"14px", width:260 }}>

            {/* Month nav */}
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:10 }}>
              <button onClick={prevMonth} style={{ background:"none", border:"none", cursor:"pointer", fontSize:16, color:"#8C7B6A", padding:"2px 6px" }}>‹</button>
              <span style={{ fontSize:13, fontWeight:600, color:"#2C2418" }}>{MONTHS[viewMonth]} {viewYear}</span>
              <button onClick={nextMonth} style={{ background:"none", border:"none", cursor:"pointer", fontSize:16, color:"#8C7B6A", padding:"2px 6px" }}>›</button>
            </div>

            {/* Day headers */}
            <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:2, marginBottom:4 }}>
              {DAYS.map(d => (
                <div key={d} style={{ textAlign:"center", fontSize:10, fontWeight:600, color:"#B0A090", padding:"2px 0" }}>{d}</div>
              ))}
            </div>

            {/* Day cells */}
            <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:2 }}>
              {cells.map((day, i) => {
                const sel  = day && isSelected(day);
                const evtWin = day && isToday(day);
                return (
                  <button key={i} onClick={() => day && select(day)}
                    style={{
                      padding:"6px 0", border:"none", borderRadius:6, cursor: day ? "pointer" : "default",
                      fontSize:12, fontFamily:"inherit", fontWeight: sel ? 700 : 400,
                      background: sel ? "#B86B4A" : evtWin ? "#F5EFE0" : "transparent",
                      color: sel ? "#FDFAF5" : day ? "#2C2418" : "transparent",
                      outline: evtWin && !sel ? "1px solid #C4A882" : "none",
                    }}>
                    {day || ""}
                  </button>
                );
              })}
            </div>

            {/* Event window legend */}
            <div style={{ marginTop:10, paddingTop:8, borderTop:"1px solid #E8DDD0", fontSize:10, color:"#8C7B6A", display:"flex", alignItems:"center", gap:6 }}>
              <span style={{ display:"inline-block", width:10, height:10, borderRadius:3, background:"#F5EFE0", border:"1px solid #C4A882" }} />
              Event dates: 2–6 Feb
            </div>
          </div>
        </>
      )}
    </div>
  );
}
function FSelect({ value, onChange, options }) {
  return <select value={value||""} onChange={e=>onChange(e.target.value)} style={{ width:"100%", border:"1px solid #E8DDD0", borderRadius:6, padding:"9px 12px", fontSize:13, color:"#2C2418", background:"#FDFAF5", outline:"none", cursor:"pointer", fontFamily:"inherit" }}>{options.map(o=><option key={o} value={o}>{o||"— Select —"}</option>)}</select>;
}
function FTextarea({ value, onChange, placeholder, rows=3 }) {
  return <textarea value={value||""} onChange={e=>onChange(e.target.value)} placeholder={placeholder||""} rows={rows} style={{ width:"100%", border:"1px solid #E8DDD0", borderRadius:6, padding:"9px 12px", fontSize:13, color:"#2C2418", background:"#FDFAF5", outline:"none", resize:"vertical", boxSizing:"border-box", fontFamily:"inherit", lineHeight:1.5 }} />;
}
