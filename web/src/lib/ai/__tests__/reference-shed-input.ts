/** The reference shed's parameters, shared by the measures that solve it. */
export const REFERENCE_SHED = {
  span_m: 30, spans: 2, bay_m: 5, frames: 11, columns: { kind: 'lattice' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 2 },
  dead_load: 0.25, live_load: 0.96, interpretation: 'reference shed', crane: { rail_height_m: 8, capacity_t: 15 },
  site: { place: 'Buenos Aires', wind_speed_m_s: 45, exposure: 'C', enclosure: 'enclosed', seismic_zone: 0 },
} as const;
