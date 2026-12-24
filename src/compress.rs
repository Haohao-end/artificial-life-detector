//! Compression-based upper bounds on algorithmic (Kolmogorov) complexity.
//!
//! Kolmogorov complexity K(x) is uncomputable, but it is upper-bounded by
//! the size of any explicit description of x. A compressed byte string is
//! such a description: K(x) <= K(compress(x)) + O(1). The O(1) term is the
//! fixed cost of the decompressor, which is charged to the universal
//! machine and absorbed into per-module constants.
//!
//! This module provides two encodings:
//! - Raw byte length: K(x) <= l(x) + 2*log(l(x)) (self-delimiting code).
//! - LZ77-style compressed length: K(x) <= l(compress(x)) + c_lz.
//!
//! Only upper bounds are ever reported. A large value simply means "not
//! simple"; we never claim a lower bound on K.

/// Small constant absorbing the fixed decompressor cost for the byte-RLE
/// encoding.
pub(crate) const C_RLE: usize = 32;

/// Small constant absorbing the fixed decompressor cost for the LZ77
/// encoding.
const C_LZ: usize = 64;

/// Upper bound on the Kolmogorov complexity of a string given its raw
/// byte length. This is a provable upper bound: `K(x) <= l(x) + 2*log(l(x))
/// + O(1)` via a self-delimiting encoding.
pub fn raw_length_bound(data: &[u8]) -> usize {
    let l = data.len();
    l + 2 * (l.ilog2() as usize) + C_RLE
}

/// Upper bound on K(x) via run-length encoding of the byte string.
///
/// For highly repetitive data (e.g. translated copies) the RLE length is
/// much smaller than the raw length, so this bound is strictly better for
/// the copy-recognition tests in the experiments.
pub fn rle_length_bound(data: &[u8]) -> usize {
    let compressed = run_length_encode(data);
    compressed.len() + C_RLE
}

/// Upper bound on K(x) via a simple LZ77-style dictionary encoding.
///
/// This captures substring repetitions across arbitrary distances and is
/// the bound used for the heritability test, where perturbation strings
/// may reappear in the offspring region.
pub fn lz77_length_bound(data: &[u8]) -> usize {
    let compressed = lz77_compress(data);
    compressed.len() + C_LZ
}

/// Run-length encode a byte string as `(value, count)` pairs.
pub(crate) fn run_length_encode(data: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(data.len().div_ceil(2));
    let mut i = 0;
    while i < data.len() {
        let v = data[i];
        let mut count = 1usize;
        while i + count < data.len() && data[i + count] == v && count < 255 {
            count += 1;
        }
        out.push(v);
        out.push(count as u8);
        i += count;
    }
    out
}

/// LZ77-style compress with a fixed-size window and max back-references.
fn lz77_compress(data: &[u8]) -> Vec<u8> {
    const WINDOW: usize = 4096;
    let mut out = Vec::with_capacity(data.len());
    let mut i = 0;
    while i < data.len() {
        let mut best_len = 0usize;
        let mut best_back = 0usize;
        let end = (i + WINDOW).min(data.len());
        for j in i.saturating_sub(WINDOW)..i {
            let mut len = 0usize;
            while i + len < end && data[j + len] == data[i + len] && len < 255 {
                len += 1;
            }
            if len > best_len {
                best_len = len;
                best_back = i - j;
            }
        }
        if best_len >= 3 {
            out.push(best_back as u8);
            out.push(best_len as u8);
            i += best_len;
        } else {
            out.push(data[i]);
            i += 1;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn raw_bound_grows_with_length() {
        let a = vec![0u8; 100];
        let b = vec![0u8; 200];
        assert!(raw_length_bound(&b) > raw_length_bound(&a));
    }

    #[test]
    fn rle_captures_repetition() {
        // Long runs compress strongly under RLE.
        let repeated = vec![7u8; 300];
        let raw = raw_length_bound(&repeated);
        let rle = rle_length_bound(&repeated);
        assert!(rle < raw);
        // The RLE bound stays far below the raw bound.
        assert!(rle <= 100);
    }

    #[test]
    fn lz77_captures_long_repetitions() {
        let pattern = b"the quick brown fox jumps over the lazy dog. ";
        let mut repeated = Vec::new();
        for _ in 0..20 {
            repeated.extend_from_slice(pattern);
        }
        let lz = lz77_length_bound(&repeated);
        assert!(lz < repeated.len() + C_LZ);
    }

    #[test]
    fn random_data_is_not_compressed() {
        let data: Vec<u8> = (0..200).map(|i| (i * 37 + 13) as u8).collect();
        // No long runs, so RLE makes the string longer than raw.
        let rle = rle_length_bound(&data);
        let raw = raw_length_bound(&data);
        assert!(rle > raw);
    }

    #[test]
    fn rle_runs_are_encoded_correctly() {
        // Runs longer than 255 are split into capped chunks.
        let out = run_length_encode(&[7u8; 300]);
        assert_eq!(out.len(), 4);
        assert_eq!(out, vec![7u8, 255, 7, 45]);
    }
}
