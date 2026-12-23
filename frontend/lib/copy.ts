import type { Assessment, Verdict } from "@/lib/assess";
import type { CareId, ItemId, UncoveredId } from "@/lib/care";

export type Lang = "en" | "hi";
type Pair = readonly [en: string, hi: string];

/**
 * Every word on the public screens, English beside Hindi.
 * The Hindi is a draft. A fluent speaker must check it before launch.
 */
export const COPY = {
  brand: ["Maarg", "मार्ग"],
  skip: ["Skip to content", "सीधे मुख्य जानकारी पर जाएँ"],
  sample: [
    "Sample data. These are not real hospitals.",
    "नमूना डेटा। ये असली अस्पताल नहीं हैं।",
  ],
  navCoverage: ["Where care is missing", "कहाँ इलाज नहीं है"],
  navPortal: ["For hospitals", "अस्पतालों के लिए"],
  navAbout: ["How we check", "हम कैसे जाँचते हैं"],
  sosAsk: ["Life in danger?", "जान ख़तरे में है?"],
  sosHelp: ["What to say", "क्या कहना है"],
  call112: ["Call 112", "112 पर कॉल करें"],

  appAbout: [
    "Find the nearest hospital in India whose own record supports the care you need.",
    "भारत में सबसे नज़दीकी अस्पताल खोजें, जिसके रिकॉर्ड से आपके इलाज की पुष्टि होती है।",
  ],
  install: ["Install Maarg", "मार्ग इंस्टॉल करें"],
  installWhy: ["One tap away, even without internet.", "एक टैप में खुले, इंटरनेट न हो तब भी।"],
  installDo: ["Install", "इंस्टॉल करें"],
  installHow: ["Show me how", "तरीका देखें"],
  installDone: ["Installed. Look for the blue pin.", "इंस्टॉल हो गया। नीला पिन खोजें।"],
  ios1: ["Tap Share", "शेयर दबाएँ"],
  ios1b: ["If you don't see it, tap ⋯ first.", "न दिखे तो पहले ⋯ दबाएँ।"],
  ios2: ["Choose “Add to Home Screen”, then “Add”.", "“होम स्क्रीन में जोड़ें” चुनें, फिर “जोड़ें” दबाएँ।"],
  menu1: ["Open your browser's menu, usually ⋮", "ब्राउज़र का मेन्यू खोलें, अक्सर ⋮"],
  menu2: ["Choose “Install app” or “Add to Home screen”.", "“ऐप इंस्टॉल करें” या “होम स्क्रीन में जोड़ें” चुनें।"],
  installLost: ["Not there? Open this page in Chrome or Safari.", "नहीं दिखा? यह पेज Chrome या Safari में खोलें।"],

  askTitle: ["What do you need help with?", "किस इलाज की ज़रूरत है?"],
  care: ["Care", "इलाज"],
  careType: ["Type it, like “dialysis in Mumbai”", "लिखें, जैसे “मुंबई में डायलिसिस”"],
  place: ["Place or PIN code", "जगह या पिन कोड"],
  placePick: ["Where are you?", "आप कहाँ हैं?"],
  placeType: ["Town, district or PIN code", "शहर, ज़िला या पिन कोड"],
  close: ["Close", "बंद करें"],
  useHere: ["Use my location", "मेरी लोकेशन लें"],
  finding: ["Finding you…", "लोकेशन मिल रही है…"],
  here: ["My location", "मेरी लोकेशन"],
  hereNote: ["Stays on this phone", "इसी फ़ोन में रहती है"],
  hereFail: [
    "We couldn't get your location. Type your town or PIN code instead.",
    "लोकेशन नहीं मिली। अपना शहर या पिन कोड लिखें।",
  ],
  noPlace: ["No place found for “{x}”. Check the spelling, or use a PIN code.", "“{x}” नाम की जगह नहीं मिली। वर्तनी जाँचें या पिन कोड लिखें।"],
  noPin: ["We don't know PIN code {x}. Try a nearby town.", "पिन कोड {x} नहीं मिला। पास का शहर लिखें।"],
  placeOffline: ["We couldn't load places. Check your connection and try again.", "जगहों की सूची नहीं खुली। इंटरनेट जाँचकर फिर कोशिश करें।"],
  matches: ["{n} found", "{n} मिले"],
  noCare: ["Maarg has no records for “{x}”.", "मार्ग के पास “{x}” के रिकॉर्ड नहीं हैं।"],
  noCareHelp: [
    "If someone is in danger, call 112 now. They can send help.",
    "किसी की जान ख़तरे में हो तो अभी 112 पर कॉल करें। वे मदद भेज सकते हैं।",
  ],

  further: ["Further away", "और दूर"],
  noneGood: [
    "No hospital within {k} km has a record that supports this care.",
    "{k} किमी के अंदर किसी अस्पताल के रिकॉर्ड से इस इलाज की पुष्टि नहीं होती।",
  ],
  noneGoodUrgent: [
    "If this is an emergency, don't search further. Call 112.",
    "आपात स्थिति हो तो और न खोजें। 112 पर कॉल करें।",
  ],
  nearestGood: ["The nearest is {name}, {d} km away.", "सबसे नज़दीकी {name} है, {d} किमी दूर।"],
  noneAtAll: ["We have no hospital on record for this care.", "इस इलाज के लिए हमारे पास किसी अस्पताल का रिकॉर्ड नहीं है।"],
  straight: ["Distances are straight lines. The road is longer.", "दूरी सीधी रेखा में है। सड़क से ज़्यादा होगी।"],
  showFar: ["Show {n} further away", "और दूर के {n} दिखाएँ"],
  loading: ["Finding hospitals…", "अस्पताल खोज रहे हैं…"],
  loadFail: ["The hospital list didn't load.", "अस्पतालों की सूची नहीं खुली।"],
  retry: ["Try again", "फिर कोशिश करें"],
  km: ["km", "किमी"],

  claims: ["What the record says", "रिकॉर्ड में क्या लिखा है"],
  english: ["Record is in English", "रिकॉर्ड अंग्रेज़ी में है"],
  fromNotes: ["From the hospital's notes", "अस्पताल के नोट्स से"],
  fromDesc: ["From the hospital's description", "अस्पताल के विवरण से"],
  notNamed: ["The record doesn't name {x}.", "रिकॉर्ड में {x} का ज़िक्र नहीं है।"],
  backResults: ["Back to results", "नतीजों पर वापस"],
  otherCare: ["Other care on this record", "इस रिकॉर्ड में दूसरे इलाज"],
  allCare: ["What this hospital can treat", "यहाँ कौन से इलाज हैं"],
  scores: ["Scores and how we checked", "अंक और हमने कैसे जाँचा"],
  scoreNote: [
    "Computer-made scores out of 100. They judge the record, not the doctors.",
    "कंप्यूटर से बने अंक, 100 में से। ये रिकॉर्ड को परखते हैं, डॉक्टरों को नहीं।",
  ],
  sOverall: ["Overall", "कुल"],
  sRange: ["Likely range", "संभावित सीमा"],
  sSelf: ["The record agrees with itself", "रिकॉर्ड आपस में मेल खाता है"],
  sCoh: ["The claim fits the rest of the record", "दावा बाकी रिकॉर्ड से मेल खाता है"],
  sPeer: ["Compared with similar hospitals", "वैसे ही अस्पतालों से तुलना"],
  sInf: ["Equipment and staff fit the claim", "उपकरण और स्टाफ़ दावे से मेल खाते हैं"],
  notDone: ["Not worked out yet", "अभी नहीं निकाला गया"],
  rough: ["rough", "अनुमानित"],
  recordDate: ["Record dated {d}", "रिकॉर्ड की तारीख {d}"],
  noPhone: [
    "We have no confirmed phone number for this hospital, so we don't show one.",
    "इस अस्पताल का पक्का फ़ोन नंबर हमारे पास नहीं है, इसलिए नहीं दिखाते।",
  ],
  directions: ["Get directions", "रास्ता देखें"],
  noDirections: [
    "Directions are off because this is sample data.",
    "यह नमूना डेटा है, इसलिए रास्ता नहीं दिखाते।",
  ],
  fix: ["Work here? Correct this record", "यहाँ काम करते हैं? रिकॉर्ड ठीक करें"],
  noFacility: ["We don't have that hospital", "यह अस्पताल हमारे पास नहीं है"],

  emTitle: ["Emergency", "आपातकाल"],
  callWord: ["Call", "कॉल करें"],
  emNote: [
    "India's emergency number. Maarg can't send an ambulance.",
    "भारत का आपातकालीन नंबर। मार्ग एम्बुलेंस नहीं भेज सकता।",
  ],
  readOut: ["Read this out", "फ़ोन पर यह पढ़ें"],
  l1: ["I need an ambulance.", "मुझे एम्बुलेंस चाहिए।"],
  l2: ["The patient needs: {x}.", "मरीज़ को चाहिए: {x}।"],
  l3: ["I am near {x}.", "मैं {x} के पास हूँ।"],
  l3km: ["I am about {n} km from {x}.", "मैं {x} से लगभग {n} किमी दूर हूँ।"],
  l4: ["My location is {x}.", "मेरी लोकेशन {x} है।"],
  l5: ["Then say the nearest landmark, and stay on the line.", "फिर पास की कोई पहचान बताएँ, और फ़ोन न काटें।"],
  getExact: ["Add my exact location", "मेरी सही लोकेशन जोड़ें"],
  accurate: ["Accurate to about {n} m", "लगभग {n} मीटर तक सही"],
  copy: ["Copy my location", "मेरी लोकेशन कॉपी करें"],
  share: ["Send my location", "मेरी लोकेशन भेजें"],
  copied: ["Copied", "कॉपी हो गया"],
  copyFail: ["Couldn't copy. Read the numbers out.", "कॉपी नहीं हुआ। अंक पढ़कर बताएँ।"],

  covTitle: ["Where care is missing", "कहाँ इलाज नहीं है"],
  covIntro: [
    "How far people live from a hospital whose record supports each kind of care.",
    "लोग ऐसे अस्पताल से कितनी दूर रहते हैं जिसके रिकॉर्ड से इलाज की पुष्टि होती है।",
  ],
  covPeopleBig: ["{p} people", "{p} लोग"],
  covHead: [
    "in {n} PIN codes have no supported hospital within {k} km.",
    "{n} पिन कोड में, जहाँ {k} किमी के अंदर कोई पुष्ट अस्पताल नहीं है।",
  ],
  covAll: ["Every PIN code here has a supported hospital within {k} km.", "यहाँ हर पिन कोड से {k} किमी के अंदर पुष्ट अस्पताल है।"],
  covScope: ["{n} PIN codes in this sample, not all of India.", "इस नमूने में {n} पिन कोड हैं, पूरा भारत नहीं।"],
  covPeople: ["About {n} people", "लगभग {n} लोग"],
  covNear: ["Nearest supported: {x}", "सबसे नज़दीकी पुष्ट अस्पताल: {x}"],
  covNone: ["No supported hospital on record", "रिकॉर्ड में कोई पुष्ट अस्पताल नहीं"],
  covBlack: ["Too far", "बहुत दूर"],
  covYellow: ["Far", "दूर"],
  covGreen: ["Within reach", "पहुँच में"],

  aboutTitle: ["How Maarg checks a hospital", "मार्ग अस्पताल कैसे जाँचता है"],
  about1: [
    "A record saying “C-section available” proves little. Maarg looks for what the treatment needs.",
    "रिकॉर्ड में सिर्फ़ “सिज़ेरियन उपलब्ध” लिखा होना काफ़ी नहीं। मार्ग देखता है कि इलाज के लिए ज़रूरी चीज़ें हैं या नहीं।",
  ],
  aboutGood: ["The record names what the care needs, and nothing contradicts it.", "रिकॉर्ड में इलाज के लिए ज़रूरी चीज़ें लिखी हैं और कोई विरोध नहीं है।"],
  aboutCheck: ["The hospital says it does this, but the proof is thin.", "अस्पताल दावा करता है, पर सबूत कम है।"],
  aboutAvoid: ["Something essential is missing, or the record says no.", "कोई ज़रूरी चीज़ नहीं है, या रिकॉर्ड में मना लिखा है।"],
  aboutLimits: ["What Maarg can't tell you", "मार्ग क्या नहीं बता सकता"],
  limit1: ["Whether a bed or doctor is free right now.", "अभी बेड या डॉक्टर खाली है या नहीं।"],
  limit2: ["Whether a record is still true. Records go out of date.", "रिकॉर्ड अब भी सही है या नहीं। रिकॉर्ड पुराने हो जाते हैं।"],
  limit3: ["What is medically right for you. Ask a doctor, or call 112.", "आपके लिए सही इलाज क्या है। डॉक्टर से पूछें या 112 पर कॉल करें।"],
  aboutData: ["Where the data comes from", "डेटा कहाँ से आता है"],
  dataSample: [
    "Today Maarg shows {n} sample hospital records made to test it. They are not real.",
    "अभी मार्ग {n} नमूना रिकॉर्ड दिखाता है, जो जाँच के लिए बनाए गए हैं। ये असली नहीं हैं।",
  ],
  dataReal: ["{n} hospital records. Source: {s}.", "{n} अस्पतालों के रिकॉर्ड। स्रोत: {s}।"],
  dataPins: [
    "PIN codes: Department of Posts, Government of India, under the Government Open Data License – India. Adapted.",
    "पिन कोड: डाक विभाग, भारत सरकार, Government Open Data License – India के तहत। बदलाव के साथ।",
  ],
  dataTowns: ["Towns: GeoNames, CC BY 4.0. Adapted.", "शहर: GeoNames, CC BY 4.0। बदलाव के साथ।"],
  dataMap: [
    "Street map: OpenFreeMap, © OpenMapTiles, © OpenStreetMap contributors.",
    "सड़क का नक्शा: OpenFreeMap, © OpenMapTiles, © OpenStreetMap contributors।",
  ],
  aboutPrivacy: ["Your privacy", "आपकी निजता"],
  privacy: [
    "Your exact location stays on your phone. Maarg doesn't send it anywhere.",
    "आपकी सही लोकेशन आपके फ़ोन में रहती है। मार्ग इसे कहीं नहीं भेजता।",
  ],
  privacyMap: [
    "The street map comes from OpenFreeMap, which can see roughly which area you are looking at.",
    "सड़क का नक्शा OpenFreeMap से आता है। उसे मोटे तौर पर पता चलता है कि आप कौन सा इलाका देख रहे हैं।",
  ],
  madeBy: ["Made by", "बनाने वाले"],
  lostTitle: ["This page doesn't exist", "यह पेज नहीं है"],
  errTitle: ["Something went wrong", "कुछ गड़बड़ हो गई"],
  startOver: ["Start a new search", "नई खोज करें"],

  mapLabel: ["Map. Every hospital on it is also in the list.", "नक्शा। इस पर दिखे सभी अस्पताल सूची में भी हैं।"],
  zoomIn: ["Zoom in", "नक्शा बड़ा करें"],
  zoomOut: ["Zoom out", "नक्शा छोटा करें"],
  recenter: ["Show everything again", "फिर से पूरा दिखाएँ"],
  loadStreets: ["Load street map", "सड़क का नक्शा खोलें"],
  streetsFailed: ["Street map didn't load. Try again", "सड़क का नक्शा नहीं खुला। फिर कोशिश करें"],
  peek: ["Show more map", "नक्शा ज़्यादा दिखाएँ"],
  unpeek: ["Show the list", "सूची दिखाएँ"],
  offline: ["You're offline. Search still works from saved records.", "इंटरनेट नहीं है। सहेजे हुए रिकॉर्ड से खोज चलेगी।"],

  nearWord: ["near", "के पास"],
  forCare: ["For {c}", "{c} के लिए"],
  changeCare: ["Change care", "इलाज बदलें"],
  changePlace: ["Change place", "जगह बदलें"],
  samplePlaces: ["Places in the sample", "नमूने में शामिल जगहें"],
  bestGood: ["Nearest with a record that supports it", "सबसे नज़दीकी, जिसके रिकॉर्ड से पुष्टि होती है"],
  bestCheck: ["Nearest that might", "सबसे नज़दीकी, जहाँ शायद हो सके"],
  others: ["Others within {k} km", "{k} किमी के अंदर दूसरे अस्पताल"],
  avoidThese: ["Near you, but don't rely on these", "पास हैं, पर इन पर भरोसा न करें"],
  seeWhy: ["See the evidence", "सबूत देखें"],
  underOne: ["Under 1 km", "1 किमी से कम"],

  needs: ["What this care needs", "इस इलाज के लिए क्या चाहिए"],
  itemYes: ["In the record", "रिकॉर्ड में है"],
  itemNo: ["Missing", "नहीं है"],
  itemAsk: ["Not mentioned. Ask.", "ज़िक्र नहीं है। पूछें।"],
  proof: ["In the hospital's own words", "अस्पताल के अपने शब्दों में"],
  goHere: ["Closer match for you", "आपके लिए बेहतर अस्पताल"],

  realTitle: ["Real hospitals near you", "आपके पास असली अस्पताल"],
  realIntro: [
    "From OpenStreetMap. Maarg hasn't checked what they can treat.",
    "OpenStreetMap से। वहाँ कौन सा इलाज होता है, यह मार्ग ने नहीं जाँचा।",
  ],
  realShow: ["Show real hospitals nearby", "पास के असली अस्पताल दिखाएँ"],
  realBusy: ["Looking on the street map…", "नक्शे पर देख रहे हैं…"],
  realNone: ["OpenStreetMap lists no hospital within about 3 km.", "OpenStreetMap पर लगभग 3 किमी के अंदर कोई अस्पताल नहीं है।"],
  realFail: ["The street map didn't answer. Try again.", "नक्शे से जवाब नहीं मिला। फिर कोशिश करें।"],

  covNearKey: ["Under 25 km", "25 किमी से कम"],
  covFarKey: ["25 to 100 km", "25 से 100 किमी"],
  covNoneKey: ["Over 100 km", "100 किमी से ज़्यादा"],
  covKey: ["Distance to the nearest supported hospital", "सबसे नज़दीकी पुष्ट अस्पताल की दूरी"],
  covSample: [
    "Most of India looks empty only because the sample covers {n} districts.",
    "भारत का ज़्यादातर हिस्सा खाली इसलिए दिखता है क्योंकि नमूने में सिर्फ़ {n} ज़िले हैं।",
  ],
} satisfies Record<string, Pair>;

export type CopyKey = keyof typeof COPY;

export const CARE: Record<CareId, { name: Pair; hint: Pair }> = {
  c_section: { name: ["C-section", "सिज़ेरियन डिलीवरी"], hint: ["Birth by operation", "ऑपरेशन से जन्म"] },
  birth: { name: ["Emergency birth care", "प्रसव की आपात देखभाल"], hint: ["Trouble in pregnancy or labour", "गर्भ या प्रसव में परेशानी"] },
  newborn: { name: ["Newborn intensive care", "नवजात का गहन इलाज"], hint: ["NICU, for a very sick or early baby", "NICU, बहुत बीमार या समय से पहले जन्मे बच्चे के लिए"] },
  trauma: { name: ["Accident or serious injury", "दुर्घटना या गंभीर चोट"], hint: ["Trauma care", "ट्रॉमा केयर"] },
  icu: { name: ["Intensive care", "गहन चिकित्सा"], hint: ["ICU, for someone critically ill", "ICU, बहुत गंभीर मरीज़ के लिए"] },
  dialysis: { name: ["Dialysis", "डायलिसिस"], hint: ["When kidneys aren't working", "जब किडनी काम न करे"] },
  surgery: { name: ["Major surgery", "बड़ा ऑपरेशन"], hint: ["An operation under anaesthesia", "बेहोश करके ऑपरेशन"] },
};

export const UNCOVERED: Record<UncoveredId, Pair> = {
  heart: ["Heart attack or chest pain", "दिल का दौरा या सीने में दर्द"],
  stroke: ["Stroke", "स्ट्रोक या लकवा"],
  snakebite: ["Snake bite", "साँप का काटना"],
  burns: ["Burns", "जलना"],
  poisoning: ["Poisoning", "ज़हर"],
  breathing: ["Trouble breathing", "साँस की तकलीफ़"],
  blood: ["Blood bank", "ब्लड बैंक"],
  cancer: ["Cancer care", "कैंसर का इलाज"],
};

const ITEM: Record<ItemId, Pair> = {
  operating_theatre: ["an operating theatre", "ऑपरेशन थिएटर"],
  anaesthetist: ["an anaesthetist", "बेहोशी के डॉक्टर"],
  obstetrician: ["an obstetrician", "प्रसूति डॉक्टर"],
  dialysis_machine: ["a dialysis machine", "डायलिसिस मशीन"],
  dialysis_staff: ["dialysis staff", "डायलिसिस स्टाफ़"],
  newborn_warmer: ["a newborn warmer or incubator", "नवजात वार्मर या इनक्यूबेटर"],
  newborn_doctor: ["a children's doctor", "बच्चों के डॉक्टर"],
  trauma_room: ["a trauma room", "ट्रॉमा रूम"],
  trauma_doctor: ["an emergency doctor", "इमरजेंसी डॉक्टर"],
  ventilator: ["a ventilator", "वेंटिलेटर"],
};

export const VERDICT: Record<Verdict, Pair> = {
  supported: ["Record supports it", "रिकॉर्ड से पुष्टि होती है"],
  check: ["Check first", "पहले पता करें"],
  avoid: ["Don't rely on it", "इस पर भरोसा न करें"],
};
export const SURE: Record<Verdict, Pair> = {
  supported: ["Fairly sure. Not confirmed by phone.", "काफ़ी हद तक पक्का। फ़ोन पर पुष्टि नहीं हुई।"],
  check: ["Not sure. Ask before you travel.", "पक्का नहीं। जाने से पहले पूछ लें।"],
  avoid: ["Go somewhere else if you can.", "हो सके तो कहीं और जाएँ।"],
};
const TAG: Record<Verdict, Pair> = {
  supported: ["Record supports {c}", "रिकॉर्ड से {c} की पुष्टि"],
  check: ["Check first for {c}", "{c} के लिए पहले पूछें"],
  avoid: ["Don't rely on it for {c}", "{c} के लिए भरोसा न करें"],
};
/** Why a missing thing matters, in one sentence. */
const NEEDS: Partial<Record<CareId, Pair>> = {
  c_section: ["A C-section can't be done safely without one.", "इनके बिना सिज़ेरियन सुरक्षित नहीं है।"],
  birth: ["An emergency birth can suddenly need an operation.", "आपात प्रसव में अचानक ऑपरेशन की ज़रूरत पड़ सकती है।"],
  surgery: ["Major surgery can't be done safely without one.", "इनके बिना बड़ा ऑपरेशन सुरक्षित नहीं है।"],
};

const at = (pair: Pair, lang: Lang) => pair[lang === "hi" ? 1 : 0];
export function fill(text: string, values: Record<string, string | number> = {}) {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole));
}
export const say = (lang: Lang, key: CopyKey, values?: Record<string, string | number>) =>
  fill(at(COPY[key], lang), values);
export const careName = (lang: Lang, id: CareId) => at(CARE[id].name, lang);
export const careHint = (lang: Lang, id: CareId) => at(CARE[id].hint, lang);
export const uncoveredName = (lang: Lang, id: UncoveredId) => at(UNCOVERED[id], lang);
export const verdictText = (lang: Lang, v: Verdict) => at(VERDICT[v], lang);
export const sureText = (lang: Lang, v: Verdict) => at(SURE[v], lang);
export const needText = (lang: Lang, id: CareId) => (NEEDS[id] ? at(NEEDS[id], lang) : null);

/** Lower-case the name mid-sentence, but keep "C-section" and "ICU" as they are. */
const midSentence = (name: string) => (/^[A-Z][a-z]/.test(name) ? name[0]!.toLowerCase() + name.slice(1) : name);
/** The answer in one line, above the hospital's name. */
export const tag = (lang: Lang, v: Verdict, id: CareId) => fill(at(TAG[v], lang), { c: careInline(lang, id) });

export function listItems(lang: Lang, items: ItemId[], joiner: "and" | "or" = "and") {
  return new Intl.ListFormat(lang === "hi" ? "hi-IN" : "en-IN", {
    type: joiner === "and" ? "conjunction" : "disjunction",
  }).format(items.map((item) => at(ITEM[item], lang)));
}

/** "Operating theatre", for a checklist. */
export const itemName = (lang: Lang, item: ItemId) => {
  const name = at(ITEM[item], lang).replace(/^an? /, "");
  return name[0]!.toUpperCase() + name.slice(1);
};
/** "a C-section", "major surgery": the care as it reads inside a sentence. */
export const careInline = (lang: Lang, id: CareId) =>
  lang === "hi" ? careName(lang, id) : id === "c_section" ? "a C-section" : midSentence(careName(lang, id));

export function reasonText(lang: Lang, a: Assessment): string {
  const pairs: Record<Assessment["reason"], Pair> = {
    named: ["The record names {named}.", "रिकॉर्ड में {named} दर्ज है।"],
    missing: ["It claims this, but the record shows no {missing}.", "दावा है, पर रिकॉर्ड में {missing} नहीं है।"],
    says_no: ["Its own record says it doesn't give this care.", "इसके अपने रिकॉर्ड में लिखा है कि यह इलाज यहाँ नहीं होता।"],
    contradicted: ["The record contradicts its own claim.", "रिकॉर्ड अपने ही दावे से मेल नहीं खाता।"],
    related_only: ["The record lists related care, but not this.", "रिकॉर्ड में मिलता-जुलता इलाज है, पर यह नहीं।"],
    thin: ["It says yes, but the evidence is thin.", "दावा है, पर सबूत कम है।"],
    partial_detail: ["It says yes, but doesn't name {notNamed}.", "दावा है, पर {notNamed} का ज़िक्र नहीं है।"],
    no_detail: ["It says yes, but gives no detail.", "दावा है, पर कोई जानकारी नहीं दी।"],
  };
  const bare = listItems(lang, a.missing, "or").replace(/\b(?:an|a) /g, "");
  return fill(at(pairs[a.reason], lang), {
    named: listItems(lang, a.named),
    missing: bare,
    notNamed: listItems(lang, a.notNamed, "or"),
  });
}

export const number = (lang: Lang, n: number) =>
  new Intl.NumberFormat(lang === "hi" ? "hi-IN-u-nu-latn" : "en-IN").format(n);
export const distance = (km: number) => (km < 1 ? "<1" : Math.round(km).toLocaleString("en-IN"));
export const date = (lang: Lang, iso: string) =>
  new Intl.DateTimeFormat(lang === "hi" ? "hi-IN-u-nu-latn" : "en-IN", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
