// @ts-check
/** Player-facing Hebrew for the Hermon cable car (systems/CableCar.js). Merged into HE (cableCar, areas, world, regions, vehicles). */

export const CABLE_HE = {
  promptUp: 'F — לעלות לרכבל לפסגת החרמון',
  promptDown: 'F — לרדת ברכבל לאתר הסקי',
  // Prompts and toasts are plain text (textContent, no markup): the numbers stand alone between words.
  promptWait: 'הקרונית בדרך — עוד {n} שניות',
  promptRide: 'רכבל החרמון · גובה {h} מ׳ · עוד {n} שניות',
  boardUp: ['עולים לפסגה! נא לא להוציא ידיים מהחלון.', 'הרכבל יוצא. המפעיל מבטיח שזה "כמעט לא מתנדנד".', 'עולים. מי שמפחד גבהים — מומלץ להסתכל על הרצפה.'],
  boardDown: ['יורדים חזרה לשלג ולתור לקקאו.', 'הרכבל יורד. האוזניים יסתדרו בעוד רגע.'],
  arriveTop: 'פסגת החרמון — 285 מ׳. רואים מכאן את כל הצפון (וגם את הפקק בכביש 99).',
  arriveBottom: 'חזרה לאתר הסקי. הקקאו עדיין מחכה.',
  noExit: ['אין לרדת מהקרונית באוויר. גם לא בשביל סלפי.', 'הדלתות נפתחות רק בתחנה. מצטערים.'],
  wanted: 'המפעיל לא מעלה אף אחד עם ניידות על הזנב.',
  inVehicle: 'קודם לרדת מהרכב — אין חניה בקרונית.',
};

export const CABLE_WORLD = {
  cableCarSign: 'רכבל החרמון',
  summitSign: ['פסגת החרמון', 'הנקודה הגבוהה במדינה (אצלנו)'],
};

export const CABLE_AREAS = { cableCarBase: 'רכבל החרמון — תחנה תחתונה', cableCarTop: 'רכבל החרמון — תחנת הפסגה' };
export const CABLE_REGIONS = { hermonCableCar: 'רכבל החרמון', hermonPeak: 'פסגת החרמון' };
export const CABLE_VEHICLE = { cableCar: 'הרכבל' };
