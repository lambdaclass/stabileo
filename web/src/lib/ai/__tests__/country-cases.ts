import type { Jurisdiction } from '../../codes/jurisdictions';

/** A real place of each jurisdiction with the values its codes read there, chosen so that every action its codes know is loaded. */
export const COUNTRY_SITES: Record<Jurisdiction['id'], Record<string, unknown>> = {
  AR: { place: 'Neuquén, Neuquén', wind_speed_m_s: 55, exposure: 'C', altitude_m: 270, ground_snow_kn_m2: 0.3, seismic_zone: 2, soil: 'SD' },
  US: { place: 'Salt Lake City, Utah', wind_speed_m_s: 46, exposure: 'C', altitude_m: 1288, ground_snow_kn_m2: 1.9, sds_g: 1, sd1_g: 0.6, s1_g: 0.55, tl_s: 8, soil: 'D' },
  EU: { place: "L'Aquila, Italia", wind_speed_m_s: 27, terrain: 'II', altitude_m: 714, ground_snow_kn_m2: 2.2, ground_acceleration_g: 0.26, soil: 'B' },
  ES: { place: 'Granada', wind_speed_m_s: 26, terrain: 'II', altitude_m: 680, ground_snow_kn_m2: 0.6, ground_acceleration_g: 0.23, soil: 'C' },
  IT: { place: 'Messina', wind_speed_m_s: 29, terrain: 'II', altitude_m: 10, ground_snow_kn_m2: 0.6, ground_acceleration_g: 0.25, soil: 'B' },
  GB: { place: 'Aberdeen', wind_speed_m_s: 25, altitude_m: 60, terrain: 'II', snow_zone: 4 },
  TR: { place: 'Erzurum', snow_zone: 'IV', altitude_m: 1890, ss_g: 0.75, s1_g: 0.22, soil: 'ZC' },
  BR: { place: 'Fortaleza, Ceará', wind_speed_m_s: 30, terrain: 'II', ground_acceleration_g: 0.05, soil: 'D' },
  MX: { place: 'Ciudad de México', wind_speed_m_s: 33, terrain: 'R3', seismic_zone: 'C', a0_g: 0.2, c_g: 0.6, ta_s: 0.9, tb_s: 1.6, k_spectrum: 0.4, altitude_m: 2240 },
  IN: { place: 'Delhi', wind_speed_m_s: 47, seismic_zone: 'IV', terrain: 2, soil: 'II' },
  CO: { place: 'Manizales, Caldas', wind_region: 2, exposure: 'C', altitude_m: 2160, aa_g: 0.25, av_g: 0.25, soil: 'D' },
  PE: { place: 'Cusco, Cusco', wind_speed_m_s: 21, ground_snow_kn_m2: 0.4, seismic_zone: 2, soil: 'S2', altitude_m: 3399 },
  EC: { place: 'Quito', wind_speed_m_s: 21, terrain: 'A', altitude_m: 2850, seismic_zone: 'V', region: 'sierra', soil: 'D' },
  BD: { place: 'Sylhet', wind_speed_m_s: 61.1, exposure: 'B', seismic_zone: 4, soil: 'SD' },
  PK: { place: 'Quetta, Balochistan', wind_region: 'interior', exposure: 'C', altitude_m: 1680, ss_g: 1.5, s1_g: 0.6, soil: 'C' },
  CL: { place: 'Los Andes, Valparaíso', latitude_s_deg: 32.83, altitude_m: 820, exposure: 'C', seismic_zone: 2, soil: 'C' },
  BO: { place: 'Cochabamba', wind_speed_m_s: 44.3, exposure: 'C', s0_g: 0.224, soil: 'S3' },
  VN: { place: 'Hải Phòng', wind_pressure_kn_m2: 1.55, terrain: 'B', ground_acceleration_g: 0.12, soil: 'C' },
  ID: { place: 'Yogyakarta', wind_speed_m_s: 38, exposure: 'C', altitude_m: 110, ss_g: 1.2, s1_g: 0.5, tl_s: 20, soil: 'D' },
};

/** The actions of the site each code writes a load case for at the place above, on a roof under 15 %. */
export const COUNTRY_ACTIONS: Record<Jurisdiction['id'], string[]> = {
  AR: ['S', 'W', 'E'], US: ['S', 'W', 'E'], EU: ['S', 'W', 'E'], ES: ['S', 'W', 'E'], IT: ['S', 'W', 'E'], GB: ['S', 'W'], TR: ['S', 'W', 'E'], BR: ['W', 'E'],
  MX: ['S', 'W', 'E'], IN: ['W', 'E'], CO: ['S', 'W', 'E'], PE: ['S', 'W', 'E'], EC: ['S', 'W', 'E'], BD: ['W', 'E'], PK: ['W', 'E'], CL: ['S', 'W', 'E'], BO: ['W', 'E'], VN: ['W', 'E'], ID: ['W', 'E'],
};

const SHED = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 5, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 0.8 } };
const grid = { columns: [[0, 0], [1, 0], [0, 1], [1, 1]], beams: [{ from: [0, 0], to: [1, 0] }, { from: [0, 1], to: [1, 1] }, { from: [0, 0], to: [0, 1] }, { from: [1, 0], to: [1, 1] }], slabs: [[0, 0]] };
const corners = [[0, 0], [5, 0], [5, 4], [0, 4]] as const;

/** One call of every tool that puts a structure on the canvas, small enough to solve in a blink. */
export const TOOL_CALLS: Record<string, Record<string, unknown>> = {
  create_shed: SHED,
  create_roof_truss: { span_m: 12 },
  create_structure: { kind: 'planeFrame', params: { bays: [5, 5], storeys: [3, 3] } },
  create_footbridge: { span_m: 15 },
  create_building: { axes_x: [0, 5], axes_y: [0, 4], levels: [{ name: 'F', elevation: 0 }, { name: '1', elevation: 3, ...grid }, { name: '2', elevation: 6, ...grid }], predimension: true },
  create_building_on_plan: {
    levels: [{ name: 'F', elevation: 0 }, { name: '1', elevation: 3 }],
    columns: corners.map((at) => ({ at, b: 0.25, h: 0.25, from: 'F', to: '1' })),
    beams: corners.map((from, k) => ({ level: '1', from, to: corners[(k + 1) % 4], b: 0.2, h: 0.4 })),
    slabs: [{ level: '1', at: [2.5, 2], thickness: 0.12 }], dead_load: 1.5, live_load: 2, predimension: true,
  },
  create_portal_frame_3d: { width: 6, depth: 5, height: 4, q_beam: -10 },
  create_multi_story_frame_3d: { n_bays_x: 1, n_bays_z: 1, n_floors: 2, bay_width: 5, floor_height: 3, q_beam: -10 },
};
