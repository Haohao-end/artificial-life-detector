//! WebAssembly API for the artificial life detector browser lab.
//!
//! This module exposes the scientific core to JavaScript via wasm-bindgen:
//! worlds, rules, and the experiment evidence pipeline. It is the boundary
//! between the Rust simulation and the Canvas frontend.

use crate::compress::{lz77_length_bound, raw_length_bound, rle_length_bound};
use crate::error::{AlaError, AlaResult};
use crate::experiment::{
    check_proliferation, test_heritability_decomposition, test_region_heritability,
    verify_self_reproduction, DescendantCert, Frame,
};
use crate::rule::Rule as RustRule;
use crate::world::{Boundary, Rect, World};
use wasm_bindgen::prelude::*;

/// A JSON error response for the WASM API.
#[wasm_bindgen]
pub fn api_error(error: &str) -> JsValue {
    JsValue::from_str(&format!("ALAD_ERROR: {}", error))
}

/// Convenience wrapper: runs a computation and returns Ok(JsValue) or Err(JsValue).
fn run_wasm<F>(f: F) -> Result<JsValue, JsValue>
where
    F: FnOnce() -> AlaResult<JsValue>,
{
    match f() {
        Ok(v) => Ok(v),
        Err(e) => Err(api_error(&e.to_string())),
    }
}

/// Build the majority rule for a given number of states. The returned table
/// has `states^9` entries and is a flat JS array of u8.
#[wasm_bindgen]
pub fn build_majority_rule(states: usize) -> Result<Vec<u8>, JsValue> {
    match crate::rule::majority_rule(states) {
        Ok(rule) => Ok(rule.table),
        Err(e) => Err(JsValue::from_str(&e.to_string())),
    }
}

/// Build the parity rule over F_2. The returned table has `2^9` entries.
#[wasm_bindgen]
pub fn build_parity_rule() -> Result<Vec<u8>, JsValue> {
    match crate::rule::parity_rule() {
        Ok(rule) => Ok(rule.table),
        Err(e) => Err(JsValue::from_str(&e.to_string())),
    }
}

/// Create a new world and return its metadata.
#[wasm_bindgen]
pub fn create_world(width: usize, height: usize, boundary: u8) -> Result<JsValue, JsValue> {
    run_wasm(|| {
        let boundary = match boundary {
            0 => Boundary::Quiescent,
            1 => Boundary::Wrap,
            other => {
                return Err(AlaError::InvalidParameter {
                    field: "boundary",
                    reason: format!("unknown boundary code {other}"),
                })
            }
        };
        let world = World::new(width, height, boundary)?;
        Ok(JsValue::from_str(&format!(
            "{{\"width\":{},\"height\":{},\"len\":{}}}",
            world.width(),
            world.height(),
            world.len()
        )))
    })
}

/// Simulate k-proliferation and return the evidence as JSON.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn check_proliferation_wasm(
    world_bytes: &[u8],
    px: usize,
    py: usize,
    pw: usize,
    ph: usize,
    rule_table: &[u8],
    rule_states: usize,
    k: usize,
    max_descendants: usize,
    max_time: usize,
) -> Result<JsValue, JsValue> {
    run_wasm(|| {
        let world = World::from_bytes(world_bytes)?;
        let rule = RustRule::from_table(rule_states, rule_table.to_vec())?;
        let parent_rect = Rect {
            x: px,
            y: py,
            w: pw,
            h: ph,
        };
        let evidence = check_proliferation(
            &crate::world::DelimitedBox { rect: parent_rect },
            &world,
            &rule,
            k,
            max_descendants,
            max_time,
        )?;
        let descendants: Vec<String> = evidence
            .descendants
            .iter()
            .map(|d| {
                format!(
                    "{{\"dx\":{},\"dy\":{},\"time\":{},\"d1_score\":{},\"d2_score\":{},\"d3_score\":{}}}",
                    d.shift.0, d.shift.1, d.time, d.d1_score, d.d2_score, d.d3_score
                )
            })
            .collect();
        Ok(JsValue::from_str(&format!(
            "{{\"max_descendants\":{},\"support\":{},\"bounded\":{},\"time_witness\":{},\"descendants\":[{}]}}",
            evidence.max_descendants, evidence.support, evidence.bounded, evidence.time_witness, descendants.join(",")
        )))
    })
}

/// Test region heritability and return the evidence as JSON.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn test_heritability_wasm(
    world_bytes: &[u8],
    parent_x: usize,
    parent_y: usize,
    parent_w: usize,
    parent_h: usize,
    rule_table: &[u8],
    rule_states: usize,
    region_x: usize,
    region_y: usize,
    region_w: usize,
    region_h: usize,
    shift_dx: i32,
    shift_dy: i32,
    desc_time: usize,
    k: usize,
    perturbations: usize,
) -> Result<JsValue, JsValue> {
    run_wasm(|| {
        let world = World::from_bytes(world_bytes)?;
        let rule = RustRule::from_table(rule_states, rule_table.to_vec())?;
        let parent_rect = Rect {
            x: parent_x,
            y: parent_y,
            w: parent_w,
            h: parent_h,
        };
        let region_rect = Rect {
            x: region_x,
            y: region_y,
            w: region_w,
            h: region_h,
        };
        let obs_rect = Rect {
            x: parent_rect.x + shift_dx as usize,
            y: parent_rect.y + shift_dy as usize,
            w: parent_rect.w,
            h: parent_rect.h,
        };
        let frame = Frame::new(rule.clone(), desc_time, parent_rect, obs_rect);
        let cert = DescendantCert {
            shift: (shift_dx as i64, shift_dy as i64),
            time: desc_time,
            d1: true,
            d2: true,
            d3: true,
            d1_score: 0,
            d2_score: 0,
            d3_score: 0,
        };
        let evidence =
            test_region_heritability(&frame, &world, &region_rect, &cert, k, perturbations)?;
        Ok(JsValue::from_str(&format!(
            "{{\"heritable\":{},\"somatic\":{},\"perturbations_tested\":{},\"inherited_count\":{},\"somatic_count\":{},\"note\":\"{}\"}}",
            evidence.region_is_heritable, evidence.region_is_somatic, evidence.perturbations_tested, evidence.inherited_count, evidence.somatic_count, evidence.note.replace('\\', "\\\\").replace('"', "\\\"")
        )))
    })
}

/// Test heritability decomposition and return the evidence as JSON.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn test_decomposition_wasm(
    world_bytes: &[u8],
    parent_x: usize,
    parent_y: usize,
    parent_w: usize,
    parent_h: usize,
    rule_table: &[u8],
    rule_states: usize,
    k: usize,
    perturbations: usize,
) -> Result<JsValue, JsValue> {
    run_wasm(|| {
        let world = World::from_bytes(world_bytes)?;
        let rule = RustRule::from_table(rule_states, rule_table.to_vec())?;
        let parent_rect = Rect {
            x: parent_x,
            y: parent_y,
            w: parent_w,
            h: parent_h,
        };
        let box_b = crate::world::DelimitedBox { rect: parent_rect };
        let prolif = check_proliferation(&box_b, &world, &rule, k, 16, 5)?;
        let descendants: Vec<DescendantCert> = prolif.descendants;
        let dec = test_heritability_decomposition(
            &world,
            &parent_rect,
            &rule,
            &descendants,
            k,
            perturbations,
        )?;
        match dec {
            Some(d) => Ok(JsValue::from_str(&format!(
                "{{\"found\":true,\"t_x\":{},\"t_y\":{},\"t_w\":{},\"t_h\":{},\"m_x\":{},\"m_y\":{},\"m_w\":{},\"m_h\":{},\"t_note\":\"{}\",\"m_note\":\"{}\"}}",
                d.t.x, d.t.y, d.t.w, d.t.h, d.m.x, d.m.y, d.m.w, d.m.h,
                d.note.replace('\\', "\\\\").replace('"', "\\\""),
                ""
            ))),
            None => Ok(JsValue::from_str("{\"found\":false}")),
        }
    })
}

/// Run the full S1-S4 self-reproduction verification.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn verify_self_reproduction_wasm(
    world_bytes: &[u8],
    parent_x: usize,
    parent_y: usize,
    parent_w: usize,
    parent_h: usize,
    t_x: usize,
    t_y: usize,
    t_w: usize,
    t_h: usize,
    m_x: usize,
    m_y: usize,
    m_w: usize,
    m_h: usize,
    rule_table: &[u8],
    rule_states: usize,
    k: usize,
    c: usize,
    perturbations: usize,
    max_descendants: usize,
    max_time: usize,
) -> Result<JsValue, JsValue> {
    run_wasm(|| {
        let world = World::from_bytes(world_bytes)?;
        let rule = RustRule::from_table(rule_states, rule_table.to_vec())?;
        let parent_rect = Rect {
            x: parent_x,
            y: parent_y,
            w: parent_w,
            h: parent_h,
        };
        let t_rect = Rect {
            x: t_x,
            y: t_y,
            w: t_w,
            h: t_h,
        };
        let m_rect = Rect {
            x: m_x,
            y: m_y,
            w: m_w,
            h: m_h,
        };
        let verdict = verify_self_reproduction(
            &world,
            &parent_rect,
            &t_rect,
            &m_rect,
            &rule,
            k,
            c,
            perturbations,
            max_descendants,
            max_time,
        )?;
        let note_escape = |s: &str| s.replace('\\', "\\\\").replace('"', "\\\"");
        let s1_note = note_escape(&verdict.s1_note);
        let s2_note = note_escape(&verdict.s2_note);
        let s3_note = note_escape(&verdict.s3_note);
        let s4_note = note_escape(&verdict.s4_note);
        Ok(JsValue::from_str(&format!(
            "{{\"k\":{},\"c\":{},\"s1_support\":{},\"s1_refuted\":{},\"s1_unknown\":{},\"s1_note\":\"{}\",\"s2_support\":{},\"s2_refuted\":{},\"s2_unknown\":{},\"s2_note\":\"{}\",\"s3_support\":{},\"s3_refuted\":{},\"s3_unknown\":{},\"s3_note\":\"{}\",\"s4_support\":{},\"s4_refuted\":{},\"s4_unknown\":{},\"s4_note\":\"{}\"}}",
            verdict.k, verdict.c, verdict.s1_support, verdict.s1_refuted, verdict.s1_unknown, s1_note, verdict.s2_support, verdict.s2_refuted, verdict.s2_unknown, s2_note, verdict.s3_support, verdict.s3_refuted, verdict.s3_unknown, s3_note, verdict.s4_support, verdict.s4_refuted, verdict.s4_unknown, s4_note
        )))
    })
}

/// Compression upper bounds for arbitrary byte data.
#[wasm_bindgen]
pub fn compression_bounds(data: &[u8]) -> Result<JsValue, JsValue> {
    let raw = raw_length_bound(data);
    let rle = rle_length_bound(data);
    let lz = lz77_length_bound(data);
    Ok(JsValue::from_str(&format!(
        "{{\"raw_length_bound\":{},\"rle_bound\":{},\"lz77_bound\":{}}}",
        raw, rle, lz
    )))
}

/// Step the world by one generation and return the serialized bytes.
#[wasm_bindgen]
pub fn step_world(
    world_bytes: &[u8],
    rule_table: &[u8],
    rule_states: usize,
) -> Result<JsValue, JsValue> {
    run_wasm(|| {
        let mut world = World::from_bytes(world_bytes)?;
        let rule = RustRule::from_table(rule_states, rule_table.to_vec())?;
        world.step_with_rule(&rule);
        Ok(JsValue::from(world.to_bytes()))
    })
}

/// Find all delimited boxes in a serialized world, returned as JSON rects.
#[wasm_bindgen]
pub fn find_delimited_boxes(world_bytes: &[u8]) -> Result<JsValue, JsValue> {
    run_wasm(|| {
        let world = World::from_bytes(world_bytes)?;
        let boxes = crate::world::DelimitedBox::find_all(&world);
        let out: Vec<String> = boxes
            .iter()
            .map(|b| {
                format!(
                    "{{\"x\":{},\"y\":{},\"w\":{},\"h\":{}}}",
                    b.rect.x, b.rect.y, b.rect.w, b.rect.h
                )
            })
            .collect();
        Ok(JsValue::from_str(&format!("[{}]", out.join(","))))
    })
}
