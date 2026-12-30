/** CIRSOC 102-2025, Figura 1.5-1D: basic wind speed V, m/s, for Risk Categories I, II, and III and IV. */
export const CIRSOC102_CITY_SPEED: Readonly<Record<string, readonly [number, number, number]>> = {
  'Bahía Blanca': [62.8, 67.4, 72.2], Bariloche: [52.5, 56.3, 60.4], 'Buenos Aires': [51.4, 55.1, 59.1], Catamarca: [49.1, 52.7, 56.5],
  'Comodoro Rivadavia': [77.1, 82.7, 88.7], Córdoba: [51.4, 55.1, 59.1], Corrientes: [52.5, 56.3, 60.4], Formosa: [51.4, 55.1, 59.1],
  'La Plata': [52.5, 56.3, 60.4], 'La Rioja': [50.3, 53.9, 57.8], 'Mar del Plata': [58.3, 62.5, 67], Mendoza: [44.6, 47.8, 51.2],
  Neuquén: [54.8, 58.8, 63], Paraná: [59.4, 63.7, 68.3], Posadas: [51.4, 55.1, 59.1], Rawson: [68.5, 73.5, 78.8],
  Resistencia: [51.4, 55.1, 59.1], 'Río Gallegos': [68.5, 73.5, 78.8], Rosario: [57.1, 61.2, 65.7], Salta: [40, 42.9, 46],
  'San Juan': [45.7, 49, 52.5], 'San Luis': [51.4, 55.1, 59.1], 'San Miguel de Tucumán': [45.7, 49, 52.5], 'San Salvador de Jujuy': [38.8, 41.6, 44.7],
  'Santa Fe': [58.3, 62.5, 67], 'Santa Rosa': [57.1, 61.2, 65.7], 'Santiago del Estero': [49.1, 52.7, 56.5], Ushuaia: [68.5, 73.5, 78.8], Viedma: [68.5, 73.5, 78.8],
};

/** Other names those cities go by. */
export const CIRSOC102_CITY_ALIASES: Readonly<Record<string, string>> = {
  'Ciudad Autónoma de Buenos Aires': 'Buenos Aires', 'Ciudad de Buenos Aires': 'Buenos Aires', CABA: 'Buenos Aires', 'Capital Federal': 'Buenos Aires',
  'San Carlos de Bariloche': 'Bariloche', Tucumán: 'San Miguel de Tucumán', Jujuy: 'San Salvador de Jujuy',
};

/** Expression (C 1.5-6.1): a Category II speed is √1,5 times the one of CIRSOC 102-2005. */
export const SPEED_OVER_2005 = Math.sqrt(1.5);
