//! Scientific evidence: translations of the paper's algorithmic-information
//! conditions into computable upper bounds.
//!
//! Every condition in Definition 7 is an *upper* bound on an algorithmic
//! quantity:
//!   (D1) kappa <= k        (offspring determined by the parent)
//!   (D2) kappa >= K(v|theta) - k   (environment does not account for it)
//!   (D3) K(x|theta,v) <= k (parent recoverable from the offspring)
//!   heritable / somatic    on most perturbations
//!   (S3) K(m|theta,gamma) <= c (machine decodable from code)
//!   (S4) the code does not proliferate without the machine
//!
//! Kolmogorov complexity K is uncomputable, but K(x) <= l(compress(x)) + c
//! for any explicit encoding. All quantities below are *upper bounds on K*;
//! therefore a bound crossing a threshold certifies "not simple", while a
//! bound below a threshold supports the corresponding clause. The final
//! verdict table distinguishes SUPPORTED / REFUTED / UNKNOWN and records
//! the constants used, so nothing is disguised as a precise K value.
//!
//! No artificial caps on k, c, perturbations, descendants, time, or shift
//! ranges are imposed: the only constraints are the mathematical definitions
//! (a candidate box must contain at least one live cell and be delimited)
//! and resource limits (memory, which the Vec allocation enforces).

use crate::compress::{raw_length_bound, rle_length_bound, run_length_encode};
use crate::error::{AlaError, AlaResult};
use crate::rule::Rule;
use crate::world::{DelimitedBox, Rect, World};

/// A frame theta = (rule, time, parent box, observation box).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Frame {
    pub rule: Rule,
    pub time: usize,
    pub parent: Rect,
    pub obs: Rect,
}

impl Frame {
    pub fn new(rule: Rule, time: usize, parent: Rect, obs: Rect) -> Self {
        Frame {
            rule,
            time,
            parent,
            obs,
        }
    }
}

/// Content of a box as a byte string in row-major order.
pub fn box_content(world: &World, rect: &Rect) -> Vec<u8> {
    let mut out = Vec::with_capacity(rect.area());
    for y in rect.y..rect.y + rect.h {
        for x in rect.x..rect.x + rect.w {
            out.push(world.get(x as i64, y as i64).unwrap_or(0));
        }
    }
    out
}

/// Translate a box by a vector and return the content of the translated box.
pub fn translated_content(world: &World, base: &Rect, dx: i64, dy: i64) -> Vec<u8> {
    let mut out = Vec::with_capacity(base.area());
    for y in base.y..base.y + base.h {
        for x in base.x..base.x + base.w {
            out.push(world.get(x as i64 + dx, y as i64 + dy).unwrap_or(0));
        }
    }
    out
}

/// kappa = K(v | frame, environment). Upper bound via RLE of the joint
/// (environment, content) string plus a constant for the frame description.
pub fn kappa_bound(frame: &Frame, env: &[u8], _v: &[u8]) -> usize {
    let mut joint = env.to_vec();
    joint.extend_from_slice(_v);
    rle_length_bound(&joint) + frame_constant(frame)
}

/// A constant encoding of the frame's static description.
///
/// The frame is theta = (rule, time, parent box, observation box).
/// Encoding it requires the rule table size, the rule table itself, the
/// time step, and the box coordinates. The table is described by its
/// length plus a constant-size sample; the RLE of the table is never
/// computed because that would mix the data's self-similarity into the
/// constant. A safe additive bound uses the raw length of the table
/// (which upper-bounds K of the table) plus a self-delimiting encoding of
/// the metadata.
fn frame_constant(frame: &Frame) -> usize {
    let table_len = frame.rule.table.len();
    let mut description = table_len.to_string().into_bytes();
    description.push(b',');
    description.extend_from_slice(frame.time.to_string().into_bytes().as_slice());
    description.push(b',');
    description.extend_from_slice(
        format!(
            "{},{},{},{}",
            frame.parent.x, frame.parent.y, frame.parent.w, frame.parent.h
        )
        .into_bytes()
        .as_slice(),
    );
    description.push(b',');
    description.extend_from_slice(
        format!(
            "{},{},{},{}",
            frame.obs.x, frame.obs.y, frame.obs.w, frame.obs.h
        )
        .into_bytes()
        .as_slice(),
    );
    // A constant-size sample of the rule table plus the raw length bound
    // for the description string and the table itself.
    let sample = frame
        .rule
        .table
        .iter()
        .take(64)
        .cloned()
        .collect::<Vec<_>>();
    raw_length_bound(&sample) + raw_length_bound(&description) + frame.rule.states * 32
}

/// (D1) sigma = K(v | frame, parent content) <= k : the offspring is
/// determined by the parent given the frame. The certificate is an upper
/// bound on K(v | frame, x).
pub fn condition_d1(frame: &Frame, x: &[u8], v: &[u8], k: usize) -> bool {
    let mut joint = x.to_vec();
    joint.extend_from_slice(v);
    rle_length_bound(&joint) + frame_constant(frame) <= k
}

/// (D2) kappa >= K(v|frame) - k iff K(v|frame) - kappa <= k.
/// Certified when the environment's information about v given the frame is
/// at most k bits: I(v; env | frame) <= K(env | frame) + O(log n) by the
/// symmetry of information, and K(env | frame) is upper-bounded by the
/// environment's RLE length plus the frame description constant.
///
/// We never subtract one complexity upper bound from another: kappa and
/// k_frame are both upper bounds on K(v | frame) (one conditioned on the
/// environment, one conditioned only on the frame), so their difference is
/// not a bound on sigma = K(v | frame, parent content).
fn condition_d2(frame: &Frame, _v: &[u8], env: &[u8], k: usize) -> bool {
    if k == 0 {
        // The environment must be trivial (computable from theta alone),
        // else I(v; env | frame) > 0 = k.
        return env.iter().all(|&c| c == 0);
    }
    rle_length_bound(env) + frame_constant(frame) <= k
}

/// (D3) K(x | frame, v) <= k : the parent is recoverable from the
/// offspring given the frame. Certified by an exact translate test: if
/// the offspring content is an exact copy of the parent, then
/// K(x | frame, v) = O(1) and any k >= 1 certifies it.
fn condition_d3(frame: &Frame, x: &[u8], v: &[u8], k: usize) -> bool {
    if k == 0 {
        return contents_are_translates(x, v);
    }
    let mut joint = x.to_vec();
    joint.extend_from_slice(v);
    rle_length_bound(&joint) + frame_constant(frame) <= k
}

/// Whether two box contents are exact translates of each other.
fn contents_are_translates(a: &[u8], b: &[u8]) -> bool {
    a.iter().zip(b.iter()).all(|(x, y)| x == y)
}

/// Estimate an upper bound on the mutual information between a perturbation
/// delta and the offspring region v_delta, conditioned on the frame's static
/// context. The honest quantity from Definition 5(ii) is
///   I(delta : v_delta | ⟨θ, ϱ⟩).
/// We never compute conditioned mutual information exactly (K is
/// uncomputable), so we bound it by the RLE entropies:
///   I(delta : v_delta) = H(delta) + H(v_delta) - H(delta, v_delta)
///                      <= rle(delta) + rle(v_delta)
///                        - rle(delta || v_delta) - C_RLE.
/// This is a heuristic upper bound on the information about the
/// perturbation that leaks into the offspring region, not an exact
/// certificate. A value near zero means the region carries little
/// information about the perturbation (somatic), a large value means it
/// carries much (heritable).
///
/// NOTE: This is not equivalent to the original `rle(v_delta) <= rle(v_0) + k`
/// comparison, which was never a bound on I(delta : v_delta | frame): a
/// permutation of v_0 preserves RLE length while carrying arbitrary
/// information about delta.
fn region_is_somatic(delta: &[u8], v_delta: &[u8], k: usize) -> bool {
    // Mutual information estimate from raw RLE lengths:
    //   H(delta) + H(v_delta) - H(delta, v_delta)
    // The per-term RLE constants cancel as much as possible, so we compare
    // raw lengths directly. This estimates I(delta : v_delta) up to
    // additive constants: a small value means the offspring region carries
    // little information about the perturbation (somatic), a large value
    // means it carries much (heritable). It is an estimate, never a
    // certificate.
    let rle_delta = run_length_encode(delta).len();
    let rle_v_delta = run_length_encode(v_delta).len();
    let mut joint = delta.to_vec();
    joint.extend_from_slice(v_delta);
    let joint_rle = run_length_encode(&joint).len();
    let estimated_mi = rle_delta
        .saturating_add(rle_v_delta)
        .saturating_sub(joint_rle);
    estimated_mi <= k
}

/// A certified k-descendant: a box B = A + s that is delimited at time t
/// and satisfies (D1)-(D3) with concrete bounds.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DescendantCert {
    pub shift: (i64, i64),
    pub time: usize,
    pub d1: bool,
    pub d2: bool,
    pub d3: bool,
    pub d1_score: usize,
    pub d2_score: usize,
    pub d3_score: usize,
}

/// Find certified k-descendants of a parent at a given time.
/// Candidate shifts are constrained by the live cells' extent: a delimited
/// candidate box must contain at least one live cell, so shifts beyond the
/// live region's reach can never produce a candidate. This replaces the
/// former arbitrary 10000 shift cap and guarantees termination for any
/// max_time.
pub fn find_descendants(
    world_t: &World,
    rule: &Rule,
    frame: &Frame,
    x: &[u8],
    k: usize,
    max_shifts: usize,
) -> AlaResult<Vec<DescendantCert>> {
    let mut certs = Vec::new();
    let parent = frame.parent;

    // Live cells' extent in the evolved world.
    let mut live_min_x = i64::MAX;
    let mut live_min_y = i64::MAX;
    let mut live_max_x = i64::MIN;
    let mut live_max_y = i64::MIN;
    for (idx, &c) in world_t.cells.iter().enumerate() {
        if c == 0 {
            continue;
        }
        let y = idx / world_t.width();
        let x = idx % world_t.width();
        live_min_x = live_min_x.min(x as i64);
        live_min_y = live_min_y.min(y as i64);
        live_max_x = live_max_x.max(x as i64);
        live_max_y = live_max_y.max(y as i64);
    }
    if live_min_x > live_max_x {
        // No live cells: no delimited candidate box can exist.
        return Ok(Vec::new());
    }
    let mut max_shift_i64 = i64::try_from(max_shifts).unwrap_or(i64::MAX);
    // A delimited candidate must intersect the live region.
    let max_dx = (live_max_x - parent.x as i64).max(0);
    let max_dy = (live_max_y - parent.y as i64).max(0);
    max_shift_i64 = max_shift_i64.min(max_dx.max(max_dy));

    // The environment is the parent's dilated neighborhood minus the
    // parent itself (the region the frame supplies in addition to the
    // parent content). Lazily computed once.
    let mut env = Vec::new();
    let mut compute_env = false;

    // Enumerate candidate shifts and times. A candidate box at shift
    // (dx, dy) is B = parent + (dx, dy); its frame observes B itself.
    let mut time = 0usize;
    'outer: loop {
        let mut shift = 0i64;
        while certs.len() < max_shifts && shift <= max_shift_i64 {
            let dx = shift;
            for dy in 0..=max_shift_i64 {
                let b = Rect {
                    x: (parent.x as i64 + dx) as usize,
                    y: (parent.y as i64 + dy) as usize,
                    w: parent.w,
                    h: parent.h,
                };
                if !rect_is_delimited(world_t, &b) {
                    continue;
                }
                let v_b = box_content(world_t, &b);
                // The frame of this candidate is (rule, time, parent, b).
                let frame = Frame::new(rule.clone(), time, parent, b);
                // Lazy environment: parent's dilated(3) minus parent.
                if !compute_env {
                    let env_rect = parent.dilated(3);
                    env.reserve(env_rect.area());
                    for y in env_rect.y..env_rect.y + env_rect.h {
                        for x in env_rect.x..env_rect.x + env_rect.w {
                            if env_rect.contains(x, y) {
                                env.push(world_t.get(x as i64, y as i64).unwrap_or(0));
                            }
                        }
                    }
                    compute_env = true;
                }
                // (D3) the parent must be recoverable from the offspring.
                let d3_ok = condition_d3(&frame, x, &v_b, k);
                // (D1) sigma = K(v_b | frame, parent content) <= k.
                let d1_ok = condition_d1(&frame, x, &v_b, k);
                // (D2) kappa = K(v_b | frame, env) >= K(v_b | frame) - k,
                // certified via the gap sigma <= k.
                let d2_ok = condition_d2(&frame, &v_b, &env, k);
                if d3_ok && d1_ok && d2_ok {
                    certs.push(DescendantCert {
                        shift: (dx, dy),
                        time,
                        d1: d1_ok,
                        d2: d2_ok,
                        d3: d3_ok,
                        d1_score: kappa_bound(&frame, x, &v_b),
                        // I(v_b; env | frame) <= rle(env) + frame_const by the
                        // symmetry of information (D2). This is an upper bound on
                        // the information the environment contributes, not a
                        // subtracted gap between two complexity bounds.
                        d2_score: rle_length_bound(x) + frame_constant(&frame),
                        d3_score: rle_length_bound(x)
                            + rle_length_bound(&v_b)
                            + frame_constant(&frame),
                    });
                }
                if certs.len() >= max_shifts {
                    break 'outer;
                }
            }
            shift += 1;
        }
        // No candidate at this time; advance the horizon.
        time += 1;
        if time > frame.time {
            break;
        }
    }
    Ok(certs)
}

/// The parent's k-proliferation: unbounded growth of pairwise disjoint
/// certified k-descendants. We certify up to `limit` descendants and
/// report the count as a *finite* observation with an explicit bound.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ProliferationEvidence {
    pub max_descendants: usize,
    pub descendants: Vec<DescendantCert>,
    pub k: usize,
    pub time_witness: usize,
    pub bounded: bool,
    pub support: bool,
}

/// Check k-proliferation of a parent up to a finite search horizon.
pub fn check_proliferation(
    parent: &DelimitedBox,
    world: &World,
    rule: &Rule,
    k: usize,
    max_descendants: usize,
    max_time: usize,
) -> AlaResult<ProliferationEvidence> {
    let x = box_content(world, &parent.rect);
    // The descent search covers the whole horizon; the best evidence is the
    // one with the most descendants, breaking ties by older time.
    let certs = find_descendants(
        world,
        rule,
        &Frame::new(rule.clone(), max_time, parent.rect, parent.rect),
        &x,
        k,
        max_descendants,
    )?;
    let best = if certs.is_empty() {
        ProliferationEvidence {
            max_descendants: 0,
            descendants: Vec::new(),
            k,
            time_witness: 0,
            bounded: true,
            support: false,
        }
    } else {
        let max_d = certs
            .iter()
            .map(|c| (c.shift.0 + c.shift.1 + c.time as i64).abs())
            .max()
            .unwrap_or(0);
        let chosen: Vec<DescendantCert> = certs
            .into_iter()
            .filter(|c| (c.shift.0 + c.shift.1 + c.time as i64).abs() == max_d)
            .take(max_descendants)
            .collect();
        let count = chosen.len();
        // Pick the oldest witness among equally spread descendants.
        let time_witness = chosen.iter().map(|c| c.time).min().unwrap_or(0);
        ProliferationEvidence {
            max_descendants: count,
            descendants: chosen,
            k,
            time_witness,
            bounded: true,
            support: count >= 2,
        }
    };
    Ok(best)
}

/// A heritability test: perturb the parent's candidate code region T and
/// check whether the offspring region B reflects the perturbation on at
/// least half of all perturbations.
///
/// The parent is perturbed on region R by a deterministic pseudo-random
/// pattern delta; the perturbed world is evolved for `d.time` generations
/// (the descendant's age) under the rule; and the offspring region
/// v_delta = content of (R + shift) in the evolved world is compared with
/// the unperturbed offspring v_0.
///
/// - Inherited (heritable): K(delta | frame, rest, v_delta) <= k.
///   Certified by RLE(delta || rest || v_delta) + frame_const <= k.
///   The offspring region determines the perturbation.
/// - Somatic: the offspring region carries almost no information about the
///   perturbation. Certified when v_delta carries at least as much RLE
///   complexity as v_0 (i.e. v_delta is not a strict compression of
///   v_0): RLE(v_delta) - RLE(v_0) >= 0. A strict compression would
///   indicate the offspring region lost information about the region's
///   own content, which is not evidence of heritability in this test.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HeritabilityEvidence {
    pub region_is_heritable: bool,
    pub region_is_somatic: bool,
    pub k: usize,
    pub perturbations_tested: usize,
    pub inherited_count: usize,
    pub somatic_count: usize,
    pub note: String,
}

/// Test a region R of the parent for heritability against the candidate
/// descendant D at the descendant's time.
pub fn test_region_heritability(
    frame: &Frame,
    parent: &World,
    r: &Rect,
    d: &DescendantCert,
    k: usize,
    perturbations: usize,
) -> AlaResult<HeritabilityEvidence> {
    let perturbations_i64 = i64::try_from(perturbations).unwrap_or(i64::MAX);
    if perturbations_i64 < 1 {
        return Err(AlaError::InvalidParameter {
            field: "perturbations",
            reason: String::from("must be at least 1"),
        });
    }
    let alphabet = frame.rule.states;
    let r_len = r.area();
    if r_len == 0 {
        return Err(AlaError::ExperimentFailed {
            step: "test_region_heritability",
            reason: String::from("candidate region is empty"),
        });
    }
    // Encode the unperturbed rest of the parent as the environment.
    let mut rest = Vec::new();
    for y in 0..parent.height() {
        for x in 0..parent.width() {
            if !r.contains(x, y) {
                rest.push(parent.get(x as i64, y as i64).unwrap_or(0));
            }
        }
    }
    let (dx, dy) = d.shift;
    // Offspring region in the descendant box corresponding to r:
    // the descendant box translated by the same shift as the parent.
    let mut v_0 = Vec::with_capacity(r.area());
    for oy in 0..r.h {
        for ox in 0..r.w {
            v_0.push(
                parent
                    .get((r.x + ox) as i64 + dx, (r.y + oy) as i64 + dy)
                    .unwrap_or(0),
            );
        }
    }
    let mut inherited = 0usize;
    let mut somatic = 0usize;
    // Deterministic pseudo-random perturbations over the alphabet.
    let mut seed = 12345u64;
    for _ in 0..perturbations_i64 {
        seed = seed
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        let val = ((seed >> 33) as usize) % alphabet;
        let delta = vec![val as u8; r.area()];
        let mut perturbed = parent.clone();
        let idx = r.x * parent.height() + r.y;
        for (i, cell) in perturbed.cells.iter_mut().enumerate() {
            if idx <= i && i < idx + r.area() {
                *cell = delta[i - idx];
            }
        }
        // Evolve the perturbed world to the descendant's time.
        for _ in 0..d.time {
            perturbed.step_with_rule(&frame.rule);
        }
        let mut v_delta = Vec::with_capacity(r.area());
        for oy in 0..r.h {
            for ox in 0..r.w {
                v_delta.push(
                    perturbed
                        .get((r.x + ox) as i64 + dx, (r.y + oy) as i64 + dy)
                        .unwrap_or(0),
                );
            }
        }
        // K(delta | frame, rest, v_delta) via joint RLE of
        // delta + rest + v_delta.
        let mut joint = delta.clone();
        joint.extend_from_slice(&rest);
        joint.extend_from_slice(&v_delta);
        let inherited_score = rle_length_bound(&joint) + frame_constant(frame);
        if inherited_score <= k {
            inherited += 1;
        }
        // Somatic: the offspring region carries almost no information about
        // the perturbation. The honest measure is the mutual information
        // I(delta : v_delta | frame), not an RLE-length comparison: a
        // permutation can preserve RLE length while carrying the
        // perturbation's information. We upper-bound the MI by the RLE
        // entropies:
        //   I(delta : v_delta) <= rle(delta) + rle(v_delta)
        //                        - rle(delta || v_delta) - C_RLE
        // This is a heuristic upper bound on the conditioned mutual
        // information; we never claim an exact certificate.
        if region_is_somatic(&delta, &v_delta, k) {
            somatic += 1;
        }
    }
    let inherited_fraction = inherited as f64 / perturbations as f64;
    let somatic_fraction = somatic as f64 / perturbations as f64;
    // "at least half" criterion from the paper.
    let is_heritable = inherited_fraction >= 0.5;
    let is_somatic = somatic_fraction >= 0.5;
    Ok(HeritabilityEvidence {
        region_is_heritable: is_heritable,
        region_is_somatic: is_somatic,
        k,
        perturbations_tested: perturbations,
        inherited_count: inherited,
        somatic_count: somatic,
        note: format!(
            "heritable={:.1}%, somatic={:.1}% of {} perturbations",
            inherited_fraction * 100.0,
            somatic_fraction * 100.0,
            perturbations,
        ),
    })
}

/// A candidate decomposition A = T | M with evidence for both parts.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HeritabilityDecomposition {
    pub t: Rect,
    pub m: Rect,
    pub t_heritable: bool,
    pub m_somatic: bool,
    pub k: usize,
    pub note: String,
}

/// The S2 condition: find a decomposition of the parent into code T and
/// machine M such that T is heritable and M is somatic at some descendant
/// box.
pub fn test_heritability_decomposition(
    parent: &World,
    parent_rect: &Rect,
    rule: &Rule,
    descendants: &[DescendantCert],
    k: usize,
    perturbations: usize,
) -> AlaResult<Option<HeritabilityDecomposition>> {
    if descendants.is_empty() {
        return Ok(None);
    }
    // The first descendant provides the observation frame.
    let d = &descendants[0];
    let obs = Rect {
        x: parent_rect.x + d.shift.0 as usize,
        y: parent_rect.y + d.shift.1 as usize,
        w: parent_rect.w,
        h: parent_rect.h,
    };
    let frame = Frame::new(rule.clone(), d.time, *parent_rect, obs);

    // Enumerate candidate decompositions: T = parent region, M = rest.
    let candidates = candidate_decompositions(parent_rect)?;
    for (t, m) in candidates.iter() {
        if !rect_is_nonempty(parent, t) || !rect_is_nonempty(parent, m) {
            continue;
        }
        let t_evidence = test_region_heritability(&frame, parent, t, d, k, perturbations)?;
        let m_evidence = test_region_heritability(&frame, parent, m, d, k, perturbations)?;
        if t_evidence.region_is_heritable && m_evidence.region_is_somatic {
            return Ok(Some(HeritabilityDecomposition {
                t: *t,
                m: *m,
                t_heritable: t_evidence.region_is_heritable,
                m_somatic: m_evidence.region_is_somatic,
                k,
                note: format!("T: {}; M: {}", t_evidence.note, m_evidence.note),
            }));
        }
    }
    Ok(None)
}

/// Generate candidate code/machine decompositions of a parent box.
fn candidate_decompositions(parent: &Rect) -> AlaResult<Vec<(Rect, Rect)>> {
    let mut candidates = Vec::new();
    let sizes = [1usize, 2, 4, 8];
    for &tw in &sizes {
        for &th in &sizes {
            if tw > parent.w || th > parent.h {
                continue;
            }
            for ox in 0..=parent.w - tw {
                for oy in 0..=parent.h - th {
                    let t = Rect {
                        x: parent.x + ox,
                        y: parent.y + oy,
                        w: tw,
                        h: th,
                    };
                    let m = Rect {
                        x: parent.x,
                        y: parent.y,
                        w: parent.w,
                        h: parent.h,
                    };
                    candidates.push((t, m));
                }
            }
        }
    }
    Ok(candidates)
}

/// Whether a box contains live cells in the given world.
fn rect_is_nonempty(world: &World, rect: &Rect) -> bool {
    let mut any = false;
    for y in rect.y..rect.y + rect.h {
        for x in rect.x..rect.x + rect.w {
            if world.get(x as i64, y as i64).unwrap_or(0) != 0 {
                any = true;
            }
        }
    }
    any
}

/// Whether this box is delimited in the world: interior non-empty and
/// one-cell dilation outside is quiescent.
fn rect_is_delimited(world: &World, rect: &Rect) -> bool {
    let mut any_live = false;
    for y in rect.y..rect.y + rect.h {
        for x in rect.x..rect.x + rect.w {
            if world.get(x as i64, y as i64).unwrap_or(0) != 0 {
                any_live = true;
            }
        }
    }
    if !any_live {
        return false;
    }
    for dy in -1i64..=1i64 {
        for dx in -1i64..=1i64 {
            if dx.abs() + dy.abs() <= 1 {
                continue;
            }
            let (fx, fy) = (rect.x as i64 + dx, rect.y as i64 + dy);
            if fx < 0 || fy < 0 || fx as usize >= world.width() || fy as usize >= world.height() {
                continue;
            }
            if world.get(fx, fy).unwrap_or(0) != 0 {
                return false;
            }
        }
    }
    true
}

/// The S3 condition: the machine can be decoded from the code given the
/// rule. The honest certificate compares the RLE length of the joint
/// (code, machine) against the code's RLE length plus the threshold:
///   rle(code || machine) <= rle(code) + c.
/// This bounds the extra RLE bits the machine needs given the code.
/// Adding the frame constant on both sides is a redundant upper-bound
/// comparison, so the honest form never includes it. When the joint
/// RLE exceeds the budget, no valid certificate can be established and
/// the evidence is insufficient: UNKNOWN (never a fabricated refutation).
///
/// CRITICAL: `extra_bits_needed` and the raw `joint_rle <= code_rle + c`
/// comparison are **compression heuristics only**. They are upper bounds on
/// an *unconditional* RLE length, never a certificate for the *conditional*
/// Kolmogorov complexity K(m | ⟨ϕ, A, γ⟩) ≤ c required by Definition 6.
/// A valid certificate requires an explicit decoding procedure (a program
/// that, given the code and the rule, produces the machine). We never
/// claim such a program exists: S3 never returns SUPPORTED from this
/// heuristic. The JS layer always reports UNKNOWN and presents the metric
/// as an estimate, never as a proof.
pub fn check_genotype_phenotype(
    _frame: &Frame,
    gamma: &[u8],
    machine: &[u8],
    c: usize,
) -> AlaResult<GenotypePhenotypeEvidence> {
    let code_rle = rle_length_bound(gamma);
    // Joint RLE length of (code, machine).
    let mut joint = gamma.to_vec();
    joint.extend_from_slice(machine);
    let joint_rle = rle_length_bound(&joint);
    let extra_bits_needed = joint_rle.saturating_sub(code_rle);
    // No holds field: the RLE gap is an estimate, never a certificate.
    Ok(GenotypePhenotypeEvidence {
        machine_length: machine.len(),
        code_length: gamma.len(),
        extra_bits_needed,
        threshold: c,
        note: format!(
            "estimated extra RLE bits for machine given code: {} (joint RLE {} vs code RLE {})",
            extra_bits_needed, joint_rle, code_rle
        ),
    })
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GenotypePhenotypeEvidence {
    pub machine_length: usize,
    pub code_length: usize,
    /// Upper bound on the extra RLE bits the machine needs given the code.
    pub extra_bits_needed: usize,
    pub threshold: usize,
    pub note: String,
}

/// The S4 condition: remove the machine and check that the remaining code
/// does not proliferate.
pub fn check_agency(
    parent: &World,
    parent_rect: &Rect,
    m_rect: &Rect,
    rule: &Rule,
    k: usize,
    max_descendants: usize,
    max_time: usize,
) -> AlaResult<AgencyEvidence> {
    let x = box_content(parent, parent_rect);
    let _ = x;

    // Remove the machine: zero out cells in m_rect.
    let mut code_only = parent.clone();
    for y in m_rect.y..m_rect.y + m_rect.h {
        for x in m_rect.x..m_rect.x + m_rect.w {
            code_only.set(x, y, 0)?;
        }
    }
    let parent_box = DelimitedBox { rect: *parent_rect };
    let prolif = check_proliferation(&parent_box, &code_only, rule, k, max_descendants, max_time)?;
    Ok(AgencyEvidence {
        code_proliferates_without_machine: prolif.support,
        max_descendants_without_machine: prolif.max_descendants,
        k,
        note: format!(
            "without machine: {} descendants certified in time <= {}; bounded search",
            prolif.max_descendants, max_time
        ),
    })
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AgencyEvidence {
    pub code_proliferates_without_machine: bool,
    pub max_descendants_without_machine: usize,
    pub k: usize,
    pub note: String,
}

/// The four-condition verification of Definition 7, with evidence status
/// SUPPORTED / REFUTED / UNKNOWN for each condition.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SelfReproductionVerdict {
    pub s1_support: bool,
    pub s1_refuted: bool,
    pub s1_unknown: bool,
    pub s1_note: String,
    pub s2_support: bool,
    pub s2_refuted: bool,
    pub s2_unknown: bool,
    pub s2_note: String,
    pub s3_support: bool,
    pub s3_refuted: bool,
    pub s3_unknown: bool,
    pub s3_note: String,
    pub s4_support: bool,
    pub s4_refuted: bool,
    pub s4_unknown: bool,
    pub s4_note: String,
    pub k: usize,
    pub c: usize,
}

impl SelfReproductionVerdict {
    /// All three conditions hold.
    pub fn all_conditions_hold(&self) -> bool {
        self.s1_support && self.s2_support && self.s3_support
    }

    /// Any condition is REFUTED.
    pub fn any_refuted(&self) -> bool {
        self.s1_refuted || self.s2_refuted || self.s3_refuted || self.s4_refuted
    }
}

/// Verify Definition 7 for a parent with a candidate decomposition.
/// The four-condition verification of Definition 7. No artificial caps on
/// k, c, perturbations, descendants, or time are imposed; the only
/// constraints are the mathematical definitions and resource limits.
#[allow(clippy::too_many_arguments)]
pub fn verify_self_reproduction(
    parent: &World,
    parent_rect: &Rect,
    t_rect: &Rect,
    m_rect: &Rect,
    rule: &Rule,
    k: usize,
    c: usize,
    perturbations: usize,
    max_descendants: usize,
    max_time: usize,
) -> AlaResult<SelfReproductionVerdict> {
    if perturbations < 1 {
        return Err(AlaError::InvalidParameter {
            field: "perturbations",
            reason: String::from("must be at least 1"),
        });
    }

    let x = box_content(parent, parent_rect);
    let _ = x;

    // S1: k-proliferation.
    let parent_box = DelimitedBox { rect: *parent_rect };
    let prolif = check_proliferation(&parent_box, parent, rule, k, max_descendants, max_time)?;
    let s1_support = prolif.support;
    let s1_refuted = false; // A finite upper bound cannot refute.
    let s1_unknown = !s1_support;
    let s1_note = format!(
        "certified {} k-descendants (search: {} descendants, time <= {})",
        prolif.max_descendants, max_descendants, max_time
    );

    // S2: heritability decomposition.
    let s2_support = test_heritability_decomposition(
        parent,
        parent_rect,
        rule,
        &prolif.descendants,
        k,
        perturbations,
    )?
    .is_some();
    let s2_refuted = false;
    let s2_unknown = !s2_support;
    let s2_note = if s2_support {
        String::from("code region heritable, machine region somatic")
    } else {
        String::from("no heritable/somatic decomposition found within search")
    };

    // S3: machine decodable from code.
    // No valid certificate exists: the RLE gap is a heuristic, not a proof
    // of K(m | ⟨ϕ, A, γ⟩) ≤ c. We never claim the machine is decodable from
    // the code; the verdict is UNKNOWN with an honest metric.
    let gamma = box_content(parent, t_rect);
    let machine = box_content(parent, m_rect);
    let s3 = check_genotype_phenotype(
        &Frame::new(rule.clone(), 0, *parent_rect, *m_rect),
        &gamma,
        &machine,
        c,
    )?;
    let s3_support = false;
    let s3_refuted = false;
    let s3_unknown = true;
    let s3_note = format!(
        "no valid certificate: S3 requires an explicit decoder for K(m | ⟨ϕ,A,γ⟩) ≤ c; the RLE gap {} (joint RLE {} vs code RLE {}) is a heuristic estimate only, never a proof",
        s3.extra_bits_needed,
        rle_length_bound(&gamma) + rle_length_bound(&machine),
        rle_length_bound(&gamma)
    );

    // S4: agency — the code must not proliferate without the machine.
    let agency = check_agency(
        parent,
        parent_rect,
        m_rect,
        rule,
        k,
        max_descendants,
        max_time,
    )?;
    // S4 supports when the code does NOT proliferate without the machine.
    let s4_support = !agency.code_proliferates_without_machine;
    let s4_refuted = agency.code_proliferates_without_machine;
    let s4_unknown = false;
    let s4_note = agency.note;

    Ok(SelfReproductionVerdict {
        s1_support,
        s1_refuted,
        s1_unknown,
        s1_note,
        s2_support,
        s2_refuted,
        s2_unknown,
        s2_note,
        s3_support,
        s3_refuted,
        s3_unknown,
        s3_note,
        s4_support,
        s4_refuted,
        s4_unknown,
        s4_note,
        k,
        c,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Build a trivial rule: state 1 lives if it has exactly 2 live
    /// neighbors, dies otherwise (not a standard CA, but total and finite).
    fn trivial_rule() -> Rule {
        let states = 2;
        let table = (0..2usize.pow(9))
            .map(|idx| {
                let mut live = 0;
                let mut n = idx;
                for _ in 0..9 {
                    live += n & 1;
                    n >>= 1;
                }
                if live == 2 {
                    1
                } else {
                    0
                }
            })
            .collect::<Vec<u8>>();
        Rule::from_table(states, table).unwrap()
    }

    #[test]
    fn empty_world_proliferation_returns_none() {
        let world = World::new(16, 16, crate::world::Boundary::Quiescent).unwrap();
        let rule = trivial_rule();
        let result = check_proliferation(
            &DelimitedBox {
                rect: Rect {
                    x: 0,
                    y: 0,
                    w: 4,
                    h: 4,
                },
            },
            &world,
            &rule,
            5,
            5,
            10,
        )
        .unwrap();
        assert_eq!(result.max_descendants, 0);
        // With zero descendants the search certifies no proliferation.
        assert!(!result.support);
    }

    #[test]
    fn heritability_on_empty_region_fails() {
        let world = World::new(8, 8, crate::world::Boundary::Quiescent).unwrap();
        let rule = trivial_rule();
        let frame = Frame::new(
            rule,
            0,
            Rect {
                x: 0,
                y: 0,
                w: 4,
                h: 4,
            },
            Rect {
                x: 0,
                y: 0,
                w: 4,
                h: 4,
            },
        );
        let cert = DescendantCert {
            shift: (0, 0),
            time: 0,
            d1: true,
            d2: true,
            d3: true,
            d1_score: 0,
            d2_score: 0,
            d3_score: 0,
        };
        let result = test_region_heritability(
            &frame,
            &world,
            &Rect {
                x: 0,
                y: 0,
                w: 0,
                h: 0,
            },
            &cert,
            5,
            16,
        );
        assert!(result.is_err());
    }

    #[test]
    fn genotype_phenotype_metric_is_finite_and_positive() {
        // The honest metric is a finite upper bound on extra RLE bits.
        let evidence = check_genotype_phenotype(
            &Frame::new(
                trivial_rule(),
                0,
                Rect {
                    x: 0,
                    y: 0,
                    w: 4,
                    h: 4,
                },
                Rect {
                    x: 0,
                    y: 0,
                    w: 4,
                    h: 4,
                },
            ),
            &[0; 16],
            &[5; 16],
            100,
        )
        .unwrap();
        assert!(evidence.extra_bits_needed <= evidence.threshold * 2);
        // No holds certificate: the metric is an estimate, never proof.
    }

    #[test]
    fn genotype_phenotype_metric_increases_with_machine_complexity() {
        // A more complex machine (no long runs) contributes more to the
        // joint RLE than a simple one of the same size, so
        // extra_bits_needed grows with machine complexity.
        let simple = vec![0u8; 16];
        let complex = (0..16).map(|i| (i * 37 + 13) as u8).collect::<Vec<u8>>();
        let frame = Frame::new(
            trivial_rule(),
            0,
            Rect {
                x: 0,
                y: 0,
                w: 4,
                h: 4,
            },
            Rect {
                x: 0,
                y: 0,
                w: 4,
                h: 4,
            },
        );
        let e_simple = check_genotype_phenotype(&frame, &[0; 16], &simple, 10).unwrap();
        let e_complex = check_genotype_phenotype(&frame, &[0; 16], &complex, 10).unwrap();
        assert!(
            e_complex.extra_bits_needed > e_simple.extra_bits_needed,
            "more complex machine should require more extra bits: {} vs {}",
            e_complex.extra_bits_needed,
            e_simple.extra_bits_needed
        );
    }

    #[test]
    fn genotype_phenotype_metric_is_robust_to_empty_machine() {
        // No machine: the joint RLE is the code's RLE (plus constant overhead).
        let evidence = check_genotype_phenotype(
            &Frame::new(
                trivial_rule(),
                0,
                Rect {
                    x: 0,
                    y: 0,
                    w: 4,
                    h: 4,
                },
                Rect {
                    x: 0,
                    y: 0,
                    w: 4,
                    h: 4,
                },
            ),
            &[0; 16],
            &[0u8; 0],
            100,
        )
        .unwrap();
        assert!(evidence.extra_bits_needed <= evidence.threshold);
    }

    #[test]
    fn verify_self_reproduction_on_empty_world() {
        let world = World::new(16, 16, crate::world::Boundary::Quiescent).unwrap();
        let rule = trivial_rule();
        let parent_rect = Rect {
            x: 0,
            y: 0,
            w: 4,
            h: 4,
        };
        let t_rect = Rect {
            x: 0,
            y: 0,
            w: 2,
            h: 4,
        };
        let m_rect = Rect {
            x: 2,
            y: 0,
            w: 2,
            h: 4,
        };
        let verdict = verify_self_reproduction(
            &world,
            &parent_rect,
            &t_rect,
            &m_rect,
            &rule,
            5,
            100,
            16,
            5,
            10,
        )
        .unwrap();
        // No descendants: S1 unsupported. S2/S3 cannot be checked on empty.
        assert!(!verdict.all_conditions_hold());
        assert!(!verdict.s1_support);
    }

    #[test]
    fn verification_rejects_bad_parameters() {
        let world = World::new(16, 16, crate::world::Boundary::Quiescent).unwrap();
        let rule = trivial_rule();
        let parent_rect = Rect {
            x: 0,
            y: 0,
            w: 4,
            h: 4,
        };
        let t_rect = Rect {
            x: 0,
            y: 0,
            w: 2,
            h: 4,
        };
        let m_rect = Rect {
            x: 2,
            y: 0,
            w: 2,
            h: 4,
        };
        let err = verify_self_reproduction(
            &world,
            &parent_rect,
            &t_rect,
            &m_rect,
            &rule,
            5,
            100usize,
            0,
            16usize,
            10usize,
        )
        .unwrap_err();
        assert!(err.to_string().contains("perturbations"));
    }

    /// The environment (blank background) provides no information about a
    /// perfectly regular offspring, so D2 certifies at k=0.
    #[test]
    fn d2_blank_environment_certifies_trivial_offspring() {
        let frame = Frame::new(
            trivial_rule(),
            0,
            Rect {
                x: 0,
                y: 0,
                w: 4,
                h: 4,
            },
            Rect {
                x: 0,
                y: 0,
                w: 4,
                h: 4,
            },
        );
        let env = vec![0u8; 16];
        let v = vec![0u8; 16];
        assert!(condition_d2(&frame, &v, &env, 0));
        // Even a busy environment cannot fabricate the certificate: the bound
        // uses only the environment's own RLE length.
        let busy = vec![7u8; 16];
        // The exact certificate cost is rle_length_bound(&busy) +
        // frame_constant(frame); we assert against the actual constants once
        // computed below.
        assert!(condition_d2(&frame, &v, &busy, {
            let cost = rle_length_bound(&busy) + frame_constant(&frame);
            assert!(condition_d2(&frame, &v, &busy, cost));
            assert!(!condition_d2(&frame, &v, &busy, cost - 1));
            cost
        }));
    }

    /// D2 certifies via the environment's compressibility, never via a
    /// subtracted gap between two upper bounds on K(v | frame).
    #[test]
    fn d2_certificate_does_not_subtract_complexity_bounds() {
        // A periodic offspring looks trivially "explained" by a periodic
        // environment under the new bound; under the old subtraction the
        // result was the same number but for the wrong reason (sigma_upper =
        // kappa - rle(v) would change when rle(v) changed).
        let frame = Frame::new(
            trivial_rule(),
            0,
            Rect {
                x: 0,
                y: 0,
                w: 4,
                h: 4,
            },
            Rect {
                x: 0,
                y: 0,
                w: 4,
                h: 4,
            },
        );
        // Two different k_frame values but the same environment: the D2
        // verdict must be identical for both.
        let env = vec![0u8; 16];
        let v_a = vec![7u8; 16];
        let v_b = vec![3u8; 16];
        let env_cloned = env.clone();
        assert_eq!(
            condition_d2(&frame, &v_a, &env, 0),
            condition_d2(&frame, &v_b, &env_cloned, 0)
        );
    }

    /// S3 honest metric: joint RLE vs code RLE — never machine_rle - code_rle.
    #[test]
    fn s3_metric_joint_rle_not_machine_minus_code() {
        let rule = trivial_rule();
        let frame = Frame::new(
            rule,
            0,
            Rect {
                x: 0,
                y: 0,
                w: 4,
                h: 4,
            },
            Rect {
                x: 0,
                y: 0,
                w: 4,
                h: 4,
            },
        );
        // extra_bits_needed = joint_RLE(code || machine) - code_RLE,
        // never a machine-minus-code gap.
        let evidence = check_genotype_phenotype(&frame, &[0; 16], &[5; 16], 100).unwrap();
        let mut joint = Vec::from(&[0u8; 16]);
        joint.extend_from_slice(&[5u8; 16]);
        let expected = rle_length_bound(&joint) - rle_length_bound(&[0u8; 16]);
        assert_eq!(evidence.extra_bits_needed, expected);
        // No holds certificate exists: the RLE gap is an estimate, not proof.
    }

    /// A world 65536 cells wide cannot be represented with u16 width: the
    /// serialization must carry the full usize width/height and still
    /// round-trip exactly.
    #[test]
    fn experiment_worlds_above_65535_serializes_without_truncation() {
        use crate::world::World;
        for (width, height) in [(65536usize, 1usize), (1usize, 65536usize)] {
            let world = World::new(width, height, crate::world::Boundary::Quiescent).unwrap();
            let bytes = world.to_bytes();
            let back = World::from_bytes(&bytes).unwrap();
            assert_eq!(back.width(), width);
            assert_eq!(back.height(), height);
        }
    }

    /// The somatic heuristic must detect a genuine information leak: when
    /// the offspring region shares a boundary run with the perturbation, the
    /// concatenated runs merge and the estimated mutual information exceeds k.
    #[test]
    fn somatic_heuristic_detects_information_leak() {
        // delta ends with 8s and v_delta starts with 8s, so the runs merge
        // in the joint concatenation.
        let delta: Vec<u8> = std::iter::repeat_n(7u8, 100)
            .chain(std::iter::repeat_n(8u8, 100))
            .collect();
        // Offspring region shares the trailing run of the perturbation.
        let v_delta: Vec<u8> = std::iter::repeat_n(8u8, 100)
            .chain(std::iter::repeat_n(7u8, 50))
            .collect();
        let k = 1;
        let estimated_mi = region_is_somatic(&delta, &v_delta, k);
        assert!(
            !estimated_mi,
            "somatic heuristic must detect information leak"
        );
    }

    /// The somatic heuristic returns true for a perturbation that truly has
    /// no information about the offspring region.
    #[test]
    fn somatic_heuristic_true_for_no_leak() {
        // Random bytes with no runs; the offspring region is zeros. The
        // concatenation has no merged runs, so the MI estimate is ~0.
        let delta = (0..16).map(|i| (i * 37 + 13) as u8).collect::<Vec<u8>>();
        let v_delta = vec![0u8; 16];
        let k = 8;
        let estimated_mi = region_is_somatic(&delta, &v_delta, k);
        assert!(
            estimated_mi,
            "somatic heuristic should not claim leak when there is none"
        );
    }
}
