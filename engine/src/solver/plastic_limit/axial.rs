use crate::certify::exact::{q, qi, Q};
use crate::certify::plastic::{ElemLoad, PElem, PlasticModel, EXACT_MAX_ABS, EXACT_MIN_ABS};
use crate::types::{SolverInput, SolverLoad};
use num_traits::{One, Signed, Zero};
use std::collections::{BTreeMap, HashMap};

#[derive(Clone, Default)]
struct Change {
    intensity: Q,
    slope: Q,
    point: Q,
}

#[derive(Clone, Default)]
pub(super) struct AxialField {
    tails: BTreeMap<Q, (Q, Q)>,
    total: Q,
    start_share: Q,
    correction_low: Q,
    correction_high: Q,
    resultant_radius: Q,
    changes: BTreeMap<Q, Change>,
}

pub(super) fn assemble(input: &SolverInput, model: &mut PlasticModel) -> Result<HashMap<usize, AxialField>, String> {
    let mut partial = HashMap::<usize, AxialField>::new();
    let mut fields = HashMap::<usize, AxialField>::new();
    let members: HashMap<_, _> = model.elems.iter().map(|e| (e.id, e)).collect();
    let physical = physical_support(input).is_some();
    let geometric_length = |e: &PElem| (crate::certify::exact::to_f64(&e.dx).powi(2) + crate::certify::exact::to_f64(&e.dz).powi(2)).sqrt();
    let mut loads = Vec::new();
    for load in input.loads.iter().filter_map(active_span) {
        crate::certify::finite::check_magnitudes(load, EXACT_MIN_ABS, EXACT_MAX_ABS)?;
        let e = *members.get(&load.element_id).ok_or("axial span load on unknown element")?;
        let length = geometric_length(e);
        loads.push((e, length, load.a.unwrap_or(0.0), load.b.unwrap_or(length), load));
    }
    let measured: std::collections::HashSet<usize> = loads.iter()
        .filter(|(e, length, start, end, _)| e.l.is_none() && !(*start == 0.0 && end == length))
        .map(|(e, ..)| e.id).collect();
    for (e, geometric_length, start, end, load) in loads {
        crate::element::validate_member_load_interval(format_args!("Element {}", e.id), geometric_length, start, end)?;
        if (start != geometric_length && q(start).unwrap().pow(2) > e.l2)
            || (end != geometric_length && q(end).unwrap().pow(2) > e.l2)
        {
            return Err(format!("element {}: axial span load outside the member", e.id));
        }
        let qa = q(load.q_i).ok_or("non-finite axial load")?;
        let qb = q(load.q_j).ok_or("non-finite axial load")?;
        if physical {
            let field = fields.entry(e.id).or_default();
            if end != geometric_length {
                field.add_span(q(start).unwrap(), q(end).unwrap(), qa, qb);
            } else if let Some(length) = &e.l {
                field.add_span(q(start).unwrap(), length.clone(), qa, qb);
            } else {
                field.add_tail(q(start).unwrap(), qa, qb);
            }
            continue;
        }
        let (a, b) = if measured.contains(&e.id) {
            let field = partial.entry(e.id).or_default();
            if end == geometric_length {
                field.add_tail(q(start).unwrap(), qa, qb);
            } else {
                field.add_span(q(start).unwrap(), q(end).unwrap(), qa, qb);
            }
            continue;
        } else if start == 0.0 && end == geometric_length {
            (Q::zero(), Q::one())
        } else {
            let length = e.l.as_ref().ok_or("axial span load on a member of irrational length")?;
            let fraction = |x| if x == geometric_length { Q::one() } else { q(x).unwrap() / length };
            (fraction(start), fraction(end))
        };
        let width = &b - &a;
        let total = &width * (&qa + &qb) / qi(2);
        let share_j = &a * &total + &width * &width * (&qa + qi(2) * &qb) / qi(6);
        let share_i = total - &share_j;
        for (node, share) in [(e.ni, &share_i), (e.nj, &share_j)] {
            model.nodal[node][0] += share * &e.dx;
            model.nodal[node][1] += share * &e.dz;
        }
        let field = fields.entry(e.id).or_default();
        field.start_share += share_i * &e.l2;
        field.add_span(a, b, qa * &e.l2, qb * &e.l2);
    }
    for (id, physical_field) in partial {
        let e = members[&id];
        let (lo, hi) = crate::certify::exact::sqrt_f64_bounds(&e.l2)?;
        let (lo, hi) = (q(lo).unwrap(), q(hi).unwrap());
        let [low, high] = physical_field.intensity_envelopes(&lo, &hi);
        let resultant = products(&low.total, &high.total, &hi.recip(), &lo.recip());
        let centre = (&resultant.0 + &resultant.1) / qi(2);
        model.nodal[e.ni][0] += &centre * &e.dx;
        model.nodal[e.ni][1] += &centre * &e.dz;
        let field = fields.entry(id).or_default();
        if !model.restrained[e.ni][0] || !model.restrained[e.ni][1] {
            field.resultant_radius = resultant.1 - centre;
        }
        let (low_start, high_start) = (-&low.total, -&high.total);
        let high_force = extrema(low, e, &Q::one(), low_start)?.1;
        let low_force = extrema(high, e, &Q::one(), high_start)?.0;
        (field.correction_low, field.correction_high) = products(&low_force, &high_force, &lo, &hi);
    }
    Ok(fields)
}

fn products(a: &Q, b: &Q, c: &Q, d: &Q) -> (Q, Q) {
    let corners = [a * c, a * d, b * c, b * d];
    (corners.iter().min().unwrap().clone(), corners.into_iter().max().unwrap())
}

impl AxialField {
    fn add_tail(&mut self, start: Q, a: Q, b: Q) {
        let entry = self.tails.entry(start).or_default();
        entry.0 += a;
        entry.1 += b;
    }

    fn intensity_envelopes(&self, lo: &Q, hi: &Q) -> [Self; 2] {
        let mut lower = self.clone();
        let mut upper = self.clone();
        let (mut end_low, mut end_high) = (Q::zero(), Q::zero());
        for (start, (a, b)) in &self.tails {
            let at_lo = a + (b - a) * (lo - start) / (hi - start);
            let left = at_lo.clone().min(b.clone());
            let right = at_lo.max(b.clone());
            lower.add_span(start.clone(), lo.clone(), a.clone(), left.clone());
            upper.add_span(start.clone(), lo.clone(), a.clone(), right.clone());
            end_low += left;
            end_high += right;
        }
        let low = end_low.min(Q::zero());
        let high = end_high.max(Q::zero());
        lower.add_span(lo.clone(), hi.clone(), low.clone(), low);
        upper.add_span(lo.clone(), hi.clone(), high.clone(), high);
        [lower, upper]
    }

    fn add_span(&mut self, a: Q, b: Q, qa: Q, qb: Q) {
        if a == b { return; }
        self.total += (&b - &a) * (&qa + &qb) / qi(2);
        let slope = (&qb - &qa) / (&b - &a);
        let start = self.changes.entry(a).or_default();
        start.intensity += qa;
        start.slope += &slope;
        let end = self.changes.entry(b).or_default();
        end.intensity -= qb;
        end.slope -= slope;
    }
}

pub(super) fn resultant_perturbations(model: &PlasticModel, fields: &HashMap<usize, AxialField>) -> Vec<(usize, Q, Q)> {
    let mut out: Vec<_> = model.elems.iter().filter_map(|e| {
        let radius = &fields.get(&e.id)?.resultant_radius;
        (!radius.is_zero()).then(|| (e.ni, radius * &e.dx, radius * &e.dz))
    }).collect();
    let dimension = qi(out.len() as i64);
    for (_, x, z) in &mut out {
        *x *= &dimension;
        *z *= &dimension;
    }
    out
}

fn extrema(mut field: AxialField, e: &PElem, lambda: &Q, start: Q) -> Result<(Q, Q), String> {
    for load in &e.loads {
        if let ElemLoad::Point { ta, px, .. } = load {
            field.changes.entry(ta.clone()).or_default().point += px * e.l.as_ref().ok_or("point load on a member of irrational length")?;
        }
    }
    let mut n = start - lambda * field.start_share;
    let (mut min, mut max) = (n.clone(), n.clone());
    let mut record = |value: &Q| {
        if value < &min { min = value.clone(); }
        if value > &max { max = value.clone(); }
    };
    let (mut last, mut intensity, mut slope) = (Q::zero(), Q::zero(), Q::zero());
    for (t, change) in field.changes {
        let width = &t - &last;
        let integral = |d: &Q| lambda * d * (&intensity + &slope * d / qi(2));
        if !slope.is_zero() {
            let root = -&intensity / &slope;
            if root.is_positive() && root < width { record(&(&n + integral(&root))); }
        }
        n += integral(&width);
        record(&n);
        n += lambda * change.point;
        record(&n);
        intensity += &slope * width + change.intensity;
        slope += change.slope;
        last = t;
    }
    Ok((min, max))
}

pub(super) fn peak(field: AxialField, e: &PElem, lambda: &Q, start: Q) -> Result<Q, String> {
    let (a, b) = (lambda * &field.correction_low, lambda * &field.correction_high);
    let (min, max) = extrema(field, e, lambda, start)?;
    let (lo, hi) = if a <= b { (a, b) } else { (b, a) };
    Ok((min + lo).abs().max((max + hi).abs()))
}

#[derive(Clone, Copy)]
pub(super) enum AxialSupport { Both, FreeI, FreeJ }

fn active_span(load: &SolverLoad) -> Option<&crate::types::SolverAxialDistributedLoad> {
    match load {
        SolverLoad::AxialDistributed(l) if l.q_i != 0.0 || l.q_j != 0.0 => Some(l),
        _ => None,
    }
}

pub(super) fn physical_support(input: &SolverInput) -> Option<AxialSupport> {
    if !input.loads.iter().any(|l| active_span(l).is_some())
        || !input.supports.values().all(|s| [s.kx, s.ky, s.kz, s.dx, s.dz, s.dry, s.angle].iter().all(|v| v.unwrap_or(0.0) == 0.0))
    { return None; }
    if input.elements.values().all(|e| e.elem_type == "truss")
        && input.loads.iter().all(|l| matches!(l, SolverLoad::AxialDistributed(_)) || matches!(l, SolverLoad::Nodal(p) if p.my == 0.0))
    {
        let fixed: std::collections::HashSet<_> = input.supports.values().filter(|s| matches!(s.support_type.as_str(), "fixed" | "pinned")).map(|s| s.node_id).collect();
        if input.nodes.values().all(|n| fixed.contains(&n.id)) { return Some(AxialSupport::Both); }
    }
    if input.elements.len() != 1 || input.nodes.len() != 2 || input.supports.len() != 1
        || !input.loads.iter().all(|l| matches!(l, SolverLoad::AxialDistributed(_)) || matches!(l, SolverLoad::Nodal(p) if p.fx == 0.0 && p.fz == 0.0 && p.my == 0.0)) { return None; }
    let e = input.elements.values().next()?;
    let s = input.supports.values().next()?;
    if e.elem_type != "frame" || e.hinge_start || e.hinge_end || s.support_type != "fixed" { return None; }
    if s.node_id == e.node_i { Some(AxialSupport::FreeJ) }
    else if s.node_id == e.node_j { Some(AxialSupport::FreeI) }
    else { None }
}

pub(super) fn physical_limit(model: &PlasticModel, fields: &HashMap<usize, AxialField>, np: &HashMap<usize, f64>, support: AxialSupport) -> Result<(f64, f64), String> {
    let (mut lower, mut upper) = (f64::INFINITY, f64::INFINITY);
    for e in &model.elems {
        let (Some(field), Some(capacity)) = (fields.get(&e.id), np.get(&e.id)) else { continue };
        let capacity = q(*capacity).filter(|v| v.is_positive()).ok_or("invalid axial yield force")?;
        let bounds = physical_member_limit(e, field, support, &capacity)?;
        lower = lower.min(bounds.0);
        upper = upper.min(bounds.1);
    }
    if !upper.is_finite() { return Err("the bars have no finite axial yield limit under these loads".into()); }
    Ok((lower, upper))
}

fn physical_member_limit(e: &PElem, field: &AxialField, support: AxialSupport, capacity: &Q) -> Result<(f64, f64), String> {
    use crate::certify::exact::{sqrt_f64_bounds, to_f64_down, to_f64_up};
    let (lo, hi) = sqrt_f64_bounds(&e.l2)?;
    let (mut lo, mut hi) = (q(lo).unwrap(), q(hi).unwrap());
    for _ in 0..128 {
        let bounds = |f: AxialField| {
            let start = match support { AxialSupport::FreeJ => -&f.total, _ => Q::zero() };
            extrema(f, e, &Q::one(), start)
        };
        let [low_field, high_field] = field.intensity_envelopes(&lo, &hi);
        let (mut low, mut high) = (bounds(low_field)?, bounds(high_field)?);
        if matches!(support, AxialSupport::FreeJ) { std::mem::swap(&mut low, &mut high); }
        let (narrow, wide) = match support {
            AxialSupport::Both => ((low.1 - high.0) / qi(2), (high.1 - low.0) / qi(2)),
            _ => ((-high.0).max(low.1), (-low.0).max(high.1)),
        };
        if wide.is_zero() { return Ok((f64::INFINITY, f64::INFINITY)); }
        if narrow.is_positive() {
            let lower = to_f64_down(&(capacity / wide)).ok_or("axial limit outside floating-point range")?;
            let upper = to_f64_up(&(capacity / narrow)).ok_or("axial limit outside floating-point range")?;
            if upper <= lower.next_up() { return Ok((lower, upper)); }
        }
        let mid = (&lo + &hi) / qi(2);
        if &mid * &mid < e.l2 { lo = mid; } else { hi = mid; }
    }
    Err("unable to enclose the axial load range at the member end".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(id: usize, ni: usize, dx: i64, dz: i64) -> PElem {
        PElem {
            id, ni, nj: ni + 1, dx: qi(dx), dz: qi(dz), l2: qi(dx * dx + dz * dz), l: None,
            rel_i: false, rel_j: false, mp: None, loads: Vec::new(), pieces: Vec::new(),
        }
    }

    fn radius(r: Q) -> AxialField {
        AxialField { resultant_radius: r, ..AxialField::default() }
    }

    fn model(elems: Vec<PElem>) -> PlasticModel {
        PlasticModel { node_ids: vec![1, 2, 3, 4], restrained: vec![[false; 3]; 4], nodal: vec![[qi(0), qi(0), qi(0)]; 4], elems }
    }

    #[test]
    fn each_of_k_uncertain_resultants_is_sampled_at_k_times_its_radius() {
        let m = model(vec![member(1, 0, 3, 4), member(2, 1, 1, 0), member(3, 2, 2, 0)]);
        let fields = HashMap::from([(1, radius(Q::new(1.into(), 3.into()))), (2, radius(qi(5))), (3, radius(Q::zero()))]);
        let mut out = resultant_perturbations(&m, &fields);
        out.sort_by_key(|p| p.0);
        assert_eq!(out, vec![(0, Q::new(2.into(), 1.into()), Q::new(8.into(), 3.into())), (1, qi(10), qi(0))]);
    }

    #[test]
    fn a_single_uncertain_resultant_is_sampled_at_its_own_radius() {
        let m = model(vec![member(1, 0, 3, 4), member(2, 1, 1, 0)]);
        let fields = HashMap::from([(1, radius(qi(2))), (2, radius(Q::zero()))]);
        assert_eq!(resultant_perturbations(&m, &fields), vec![(0, qi(6), qi(8))]);
        assert!(resultant_perturbations(&m, &HashMap::new()).is_empty());
    }
}
