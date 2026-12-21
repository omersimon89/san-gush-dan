// @ts-check
/**
 * Player-facing Hebrew for the newer regions (Ramon Crater, Jerusalem, the Sea of Galilee), the highways (stops,
 * speed cameras, checkpoints), the airport's gate and terminal, the flood and the pastry queue. Merged into HE.
 */

export const STREETS3 = {
  route40: 'כביש 40 — דרך המכתש',
  route12: 'כביש 12 — לאילת',
  jaffaRoad: 'רחוב יפו',
  airportService: 'כביש שירות — נתב"ג',
};

export const AREAS3 = {
  kinneret: 'הכנרת',
  kinneretShore: 'חוף הכנרת',
  kinneretPier: 'המזח בכנרת',
  ramonCrater: 'מכתש רמון',
  ramonFloor: 'קרקעית המכתש',
  ramonOverlook: 'תצפית המכתש',
  ramonDistrict: 'מכתש רמון',
  jerusalem: 'ירושלים',
  jerusalemHills: 'הרי ירושלים',
  jerusalemWall: 'החומה ושער יפו',
  aravaStop: 'תחנת דלק — הערבה',
  ramonStop: 'תחנת דלק — כביש 40',
  hermonStop: 'תחנת דלק — הדרך לחרמון',
  airportGate: 'שער השירות — נתב"ג',
};

export const WORLD3 = {
  ramonKiosk: 'קפה המכתש',
  fishKiosk: 'דג אמנון — טרי מאתמול',
  stopKiosk: 'קפה דרכים',
  ramonSign: ['מכתש רמון ↓', 'כביש 40 · אילת'],
  jerusalemSign: ['ירושלים ↑', 'עלייה — שימו לב לאוזניים'],
  jerusalemSign2: ['תל אביב ←', 'כביש 1 · ירידה'],
  deadSeaDown: ['ים המלח ↓', 'ירידה תלולה · 400 מ׳ מתחת לכולם'],
  gasSign: 'דלק בדרך',
  gasPrice: 'דלק 98 · ₪ יותר מדי',
  checkpointSign: 'מחסום משטרה — האט',
  wallGate: 'שער יפו',
  airportGateSign: 'שער שירות — אנשי צוות בלבד',
  overlookSign: 'תצפית — לא להישען על המעקה',
};

/** Mini-map labels and teleport names. */
export const REGIONS3 = {
  galilee: 'הכנרת', jerusalem: 'ירושלים', ramon: 'מכתש רמון',
};

export const TOASTS3 = {
  speedCamera: '📸 מצלמת מהירות! <bdi>{speed}</bdi> קמ״ש באזור של <bdi>{limit}</bdi>. קנס: <bdi>{fine}</bdi> ₪',
  checkpointAhead: '🚧 מחסום משטרה לפניך. האט ל־<bdi>{limit}</bdi> קמ״ש.',
  checkpointRun: '🚧 עברת את המחסום כמו טיל. השוטר רשם את המספר.',
  checkpointSpotted: '🚧 השוטר במחסום זיהה אותך! הקשר כבר עובד.',
  checkpointWave: '🚧 השוטר נופף: "סע, סע." היום יצאת בזול.',
  pumpPrompt: 'F — תדלוק (<bdi>{n}</bdi> ₪): דלק 98, שטיפה וניפוח',
  pumpNoCar: 'אין רכב ליד המשאבה. תביא רכב, אחי.',
  pumpShort: 'אין מספיק כסף לדלק. המשאבה מסתכלת עליך בבוז.',
  pumpDone: '⛽ דלק 98 ושטיפה: הרכב קליל ומהיר יותר לדקה. (התיקון חלקי, כמו תמיד)',
  pumpFull: 'הרכב כבר מלא ונוצץ. מה עוד אתה רוצה?',
  craterEnter: '🏜️ מכתש רמון. ירידה של 16 מטר. הקפיצות למטה — על אחריותך.',
  craterJump: '🏜️ קפיצה! <bdi>{m}</bdi> מ׳ באוויר.',
  jerusalemEnter: '⛰️ ירושלים: עלייה. הכנו את האוזניים.',
  jerusalemLeave: '⬇️ ירידה לים המלח. מחזיקים את ההגה.',
  galileeEnter: '🚤 הכנרת! המפלס? אל תשאלו.',
  airportGate: '🚧 שער השירות: "אישור כניסה? אין? ...טוב, סע." המחסום עולה.',
  boardingGate: 'F — לעלות למטוס (יציאה לרחבה: ★★★★★)',
  backToTerminal: 'F — חזרה לטרמינל',
  boarded: '✈️ יצאת מהשער לרחבת המטוסים. אזעקה. כרגיל.',
  planeWanted: '✈️ ממריאים עם ★★★★★. המשטרה תחכה בנחיתה.',
  queueHit: 'פגעת במישהו בתור! כל התור מסתכל עליך.',
  queuePushed: 'דחפת מישהו בתור. ממש לא יפה.',
};

/** The pastry queue's people. */
export const QUEUE_HE = {
  impatient: ['כמה עוד?!', 'אני פה מ־6 בבוקר', 'שמעתי שנגמר הפיסטוק', 'זה התור לקרואסון?', 'אמא שלי שומרת מקום', 'עוד שעה וזה שלי'],
  pushed: ['אל תדחוף!', 'יש פה תור, אחי!', 'מה אתה חותך?!', 'סליחה?!'],
  hit: ['אאוץ׳! וגם איבדתי את המקום!', 'אני מתקשר לחדשות!', 'זה בגלל הפיסטוק?!'],
  served: ['יש! קרואסון פיסטוק!', '45 ₪ על בורקס. שווה.', 'צילמתי לסטורי, עכשיו אפשר לאכול'],
  join: ['ראיתי בטיקטוק', 'זה התור?', 'מי אחרון?'],
};

/** The malls' sale banners and the boards in front of the shops. */
export const MALL_HE = {
  banners: ['מבצע!', '1+1', 'סוף עונה', '‎-50%', 'חדש!', 'רק היום', 'הכל ב־10', 'מחיר מטורף'],
  carts: { coffeeShop: 'עגלת קפה', food: 'בורקס חם', foodNoVat: 'שייק בלי מע״מ', gear: 'כיסויים לטלפון', clothesNoVat: 'כובעים' },
};

/** Terminal 3: boards, signs, the new shops. */
export const TERMINAL_HE = {
  fidsTitle: 'המראות · DEPARTURES',
  fids: [
    ['LY 001', 'אילת', 'מתעכב'],
    ['IZ 214', 'אנטליה', 'בזמן (בערך)'],
    ['6H 77', 'לרנקה', 'מבוטל'],
    ['LY 323', 'פריז', 'עלייה למטוס'],
    ['LY 081', 'בנגקוק', 'שער B4'],
    ['LY 007', 'ניו יורק', '13 שעות'],
    ['IZ 455', 'אתונה', 'מתעכב'],
    ['LY 552', 'בודפשט', 'סגירת שער'],
  ],
  arrivalsTitle: 'נחיתות · ARRIVALS',
  arrivals: [['LY 002', 'אילת', 'נחת'], ['IZ 215', 'אנטליה', 'נחת (מחיאות כפיים)'], ['LY 324', 'פריז', 'מתעכב'], ['LY 082', 'בנגקוק', 'בדרך']],
  security: 'בידוק ביטחוני',
  checkin: 'צ׳ק־אין',
  baggage: 'מסוע 3 — אף מזוודה לא שלך',
  gates: 'שערים B1–B8 · עלייה למטוס',
  gate: 'שער B4',
};
