// @ts-check
/**
 * Player-facing Hebrew for the map expansion: the Sharon and Shfela towns, Route 90 to the Hermon, the western Negev,
 * and the countryside. Merged into HE (streets, areas, world, regions).
 */

export const STREETS4 = {
  route90Link: 'כביש 90',
  route90Conn: 'כביש 90 — עוקף נתב"ג',
  route90N: 'כביש 90 — בקעת הירדן',
  route99: 'כביש 99 — לחרמון',
  route4: 'כביש 4',
  sokolov: 'רחוב סוקולוב',
  weizmannKs: 'שדרות ויצמן',
  ahuza: 'רחוב אחוזה',
  netanyaHerzl: 'רחוב הרצל, נתניה',
  netanyaBeach: 'עלייה לטיילת',
  haderaRd: 'רחוב הנשיא, חדרה',
  caesareaRd: 'דרך הנמל העתיק',
  highway2S: 'כביש 2 — דרומה',
  route40N: 'כביש 40 — לבאר שבע',
  shfelaAve: "דרך ז'בוטינסקי",
  rishonHerzl: 'רחוב הרצל, ראשון',
  rehovotHerzl: 'רחוב הרצל, רחובות',
  route35: 'כביש 35',
  ashdodRd: 'דרך הנמל',
  kfarSabaLink: 'דרך השרון',
  bsRingN: 'שדרות רגר צפון',
  bsRingS: 'דרך הטבעת',
  hebronRoad: 'דרך חברון',
};

export const AREAS4 = {
  herzliya: 'הרצליה', herzliyaMarina: 'מרינה הרצליה',
  kfarSaba: 'כפר סבא', kfarSabaBlvd: 'השדרה הירוקה',
  raanana: 'רעננה', raananaPark: 'פארק רעננה',
  netanya: 'נתניה', netanyaPromenade: 'הטיילת על המצוק', independenceSquare: 'כיכר העצמאות',
  hadera: 'חדרה', haderaPlant: 'תחנת הכוח — ארובות חדרה', eucalyptusGrove: 'חורשת האקליפטוסים',
  caesarea: 'קיסריה', caesareaAqueduct: 'קשתות קיסריה', caesareaTheater: 'התיאטרון הרומי', caesareaHarbor: 'הנמל העתיק', caesareaGolf: 'מגרש הגולף (חברים בלבד)',
  jordanValley: 'בקעת הירדן',
  shfela: 'השפלה', rishon: 'ראשון לציון', cinemaCity: 'סינמה סיטי',
  rehovot: 'רחובות', weizmannCampus: 'קריית המדע', citrusGrove: 'פרדס תפוזים',
  ashdod: 'אשדוד', ashdodPort: 'נמל אשדוד', ashdodPromenade: 'הטיילת של אשדוד',
  pundakStop: 'תחנת דלק — הפונדק', pundak: 'הפונדק', truckStop: 'חניון משאיות',
  desertCamp: 'חאן במדבר', wadi: 'ואדי', observatory: 'מצפה הכוכבים', dunesJump: 'קפיצות דיונות',
  oliveGrove: 'כרם זיתים',
  // The mountains and the new landmarks (layout/elevation.js, haifaGardens.js, jerusalemSouth.js).
  bahaiGardens: 'הגנים הבהאיים', bahaiShrine: 'הגנים הבהאיים — המקדש',
  carmelCrest: 'רכס הכרמל',
  skiSlopes: 'מדרונות הסקי',
  westernWall: 'הכותל המערבי', westernWallPlaza: 'רחבת הכותל',
  mountZion: 'ירושלים — העיר החדשה',
};

export const WORLD4 = {
  marinaKiosk: 'גלידה במרינה',
  netanyaKiosk: 'קפה הכיכר',
  popcornKiosk: 'פופקורן ב־₪45',
  ashdodKiosk: 'מלוואח על החוף',
  marinaSign: 'מרינה הרצליה',
  deadEnd: 'אין מוצא',
  taxiSign: 'מונית',
  busRoute: '5 · תחנה מרכזית',
  vanDecal: 'משלוחים · מגיע מחר (בערך)',
  raananaParkSign: 'פארק רעננה',
  independenceSign: 'כיכר העצמאות',
  haderaSign: 'תחנת הכוח — אין כניסה',
  caesareaSign: 'קיסריה העתיקה',
  cinemaSign: 'סינמה סיטי',
  scienceSign: 'קריית המדע',
  pundakSign: 'הפונדק',
  campSign: 'חאן במדבר ←',
  observatorySign: 'מצפה הכוכבים ←',
  route90NorthSign: ['כביש 90 צפונה ↑', 'בקעת הירדן · החרמון'],
  hermon99Sign: ['החרמון ←', 'כביש 99 · שלג (אולי)'],
  sharonSign: ['הרצליה · נתניה · חדרה ↑', 'כביש 2 צפונה'],
  shfelaSign: ['ראשון · רחובות · אשדוד ↓', 'כביש 2 דרומה'],
  route40Sign: ['באר שבע ↓', 'כביש 40 · הפונדק בעוד רגע'],
  gardensSign: 'הגנים הבהאיים',
  westernWallSign: ['הכותל המערבי', 'נא לשמור על קדושת המקום'],
};

/** Big-map labels and teleport names. */
export const REGIONS4 = {
  herzliya: 'הרצליה', kfarSaba: 'כפר סבא', raanana: 'רעננה', netanya: 'נתניה', hadera: 'חדרה', caesarea: 'קיסריה',
  route90North: 'כביש 90', rishon: 'ראשון לציון', rehovot: 'רחובות', ashdod: 'אשדוד', pundak: 'הפונדק',
  desertCamp: 'חאן במדבר', dunes: 'דיונות', observatory: 'מצפה כוכבים',
  bahaiGardens: 'הגנים הבהאיים', westernWall: 'הכותל המערבי',
};
