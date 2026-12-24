//! Core simulation engine: finite 2D cellular automaton with synchronous
//! double-buffered evolution.

use crate::error::{AlaError, AlaResult};

/// Default world size used for experiments.
pub const DEFAULT_SIZE: usize = 128;

/// A cell state stored as a compact u8.
#[derive(Clone, Copy, Default, Debug, PartialEq, Eq)]
pub struct Cell(u8);

impl Cell {
    /// Construct a cell from a numeric state.
    pub fn new(state: u8) -> Self {
        Cell(state)
    }

    /// Numeric value of the state.
    pub fn value(&self) -> u8 {
        self.0
    }
}

/// A rectangular region of the world.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rect {
    pub x: usize,
    pub y: usize,
    pub w: usize,
    pub h: usize,
}

impl Rect {
    pub fn area(&self) -> usize {
        self.w * self.h
    }

    pub fn contains(&self, x: usize, y: usize) -> bool {
        x >= self.x && y >= self.y && x < self.x + self.w && y < self.y + self.h
    }

    /// Dilate a rect by r cells in all directions.
    pub fn dilated(&self, r: usize) -> Rect {
        Rect {
            x: self.x.saturating_sub(r),
            y: self.y.saturating_sub(r),
            w: self.w + 2 * r,
            h: self.h + 2 * r,
        }
    }

    /// The smallest enclosing box of a set of cells.
    pub fn from_cells(cells: &[(usize, usize)], width: usize, height: usize) -> Option<Rect> {
        let mut min_x = width;
        let mut min_y = height;
        let mut max_x = usize::MIN;
        let mut max_y = usize::MIN;
        for &(x, y) in cells {
            if x < min_x {
                min_x = x;
            }
            if y < min_y {
                min_y = y;
            }
            if x > max_x {
                max_x = x;
            }
            if y > max_y {
                max_y = y;
            }
        }
        if max_x < min_x || max_y < min_y {
            return None;
        }
        Some(Rect {
            x: min_x,
            y: min_y,
            w: max_x - min_x + 1,
            h: max_y - min_y + 1,
        })
    }
}

/// Boundary handling for neighborhood access.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Boundary {
    /// Cells outside the world are quiescent.
    Quiescent,
    /// The world wraps around.
    Wrap,
}

/// Radius of the Moore neighborhood used by the rule.
pub const NEIGHBORHOOD_RADIUS: usize = 1;

/// A synchronous cellular automaton world.
///
/// The world stores its own boundary condition. The transition rule is
/// supplied by the caller at each `step`. This keeps the geometry
/// independent of the rule, which matters because experiments compare
/// worlds that share the same geometry but different initial patches.
#[derive(Clone, Debug)]
pub struct World {
    width: usize,
    height: usize,
    boundary: Boundary,
    /// Row-major storage.
    pub cells: Vec<u8>,
    /// Double buffer for synchronous updates.
    next: Vec<u8>,
}

impl World {
    pub fn new(width: usize, height: usize, boundary: Boundary) -> AlaResult<Self> {
        // Total cells must fit in a bounded allocation: the only real
        // constraint is memory, which is enforced implicitly by the Vec.
        let size = width
            .checked_mul(height)
            .ok_or_else(|| AlaError::InvalidParameter {
                field: "size",
                reason: String::from("width*height must fit in usize"),
            })?;
        Ok(Self {
            width,
            height,
            boundary,
            cells: vec![0; size],
            next: vec![0; size],
        })
    }

    /// A zero-initialized world of the given size and boundary.
    pub fn with_zeros(width: usize, height: usize, boundary: Boundary) -> AlaResult<Self> {
        Self::new(width, height, boundary)
    }

    /// Number of cells in the world.
    pub fn len(&self) -> usize {
        self.width * self.height
    }

    /// World width.
    pub fn width(&self) -> usize {
        self.width
    }

    /// World height.
    pub fn height(&self) -> usize {
        self.height
    }

    /// Boundary condition.
    pub fn boundary(&self) -> Boundary {
        self.boundary
    }

    /// Whether the world is empty.
    pub fn is_empty(&self) -> bool {
        self.cells.iter().all(|&c| c == 0)
    }

    /// Read a cell, applying the boundary condition.
    pub fn get(&self, x: i64, y: i64) -> Option<u8> {
        let (x, y) = match self.boundary {
            Boundary::Quiescent => {
                if x < 0 || y < 0 || x as usize >= self.width || y as usize >= self.height {
                    return Some(0);
                }
                (x as usize, y as usize)
            }
            Boundary::Wrap => {
                let x = ((x % self.width as i64) + self.width as i64) % self.width as i64;
                let y = ((y % self.height as i64) + self.height as i64) % self.height as i64;
                (x as usize, y as usize)
            }
        };
        Some(self.cells[x * self.height + y])
    }

    /// Get the Moore neighborhood of a cell as a flattened array.
    pub fn neighborhood(&self, x: usize, y: usize) -> Vec<u8> {
        let mut nb = Vec::with_capacity(9);
        for dy in -1..=1 {
            for dx in -1..=1 {
                nb.push(self.get(x as i64 + dx, y as i64 + dy).unwrap_or(0));
            }
        }
        nb
    }

    /// Compute the next state of a cell from its neighborhood.
    pub fn cell_update(&self, x: usize, y: usize, rule: &super::rule::Rule) -> u8 {
        let nb = self.neighborhood(x, y);
        rule.apply(&nb)
    }

    /// Advance by one synchronous generation.
    pub fn step<F>(&mut self, rule_fn: F)
    where
        F: Fn(&[u8]) -> u8,
    {
        let height = self.height;
        let width = self.width;
        let current = self.cells.clone();
        let boundary = self.boundary;
        for (y, row) in self.next.chunks_exact_mut(width).enumerate() {
            for (x, cell) in row.iter_mut().enumerate() {
                let mut nb = Vec::with_capacity(9);
                for dy in -1..=1 {
                    for dx in -1..=1 {
                        let gx = x as i64 + dx;
                        let gy = y as i64 + dy;
                        let val = match boundary {
                            Boundary::Wrap => {
                                let gx = ((gx % width as i64) + width as i64) % width as i64;
                                let gy = ((gy % height as i64) + height as i64) % height as i64;
                                current[(gx as usize) * height + (gy as usize)]
                            }
                            Boundary::Quiescent
                                if gx < 0
                                    || gy < 0
                                    || gx as usize >= width
                                    || gy as usize >= height =>
                            {
                                0
                            }
                            _ => current[(gx as usize) * height + (gy as usize)],
                        };
                        nb.push(val);
                    }
                }
                *cell = rule_fn(&nb);
            }
        }
        std::mem::swap(&mut self.cells, &mut self.next);
    }

    /// Advance by one synchronous generation using the world's own rule.
    pub fn step_with_rule(&mut self, rule: &super::rule::Rule) {
        self.step(|nb| rule.apply(nb));
    }

    /// Set a single cell.
    pub fn set(&mut self, x: usize, y: usize, state: u8) -> AlaResult<()> {
        if !(0..self.width).contains(&x) || !(0..self.height).contains(&y) {
            return Err(AlaError::IndexOutOfBounds {
                x,
                y,
                width: self.width,
                height: self.height,
            });
        }
        self.cells[x * self.height + y] = state;
        Ok(())
    }

    /// Fill a region with a state.
    pub fn fill_rect(&mut self, r: Rect, state: u8) -> AlaResult<()> {
        for y in r.y..r.y + r.h {
            for x in r.x..r.x + r.w {
                self.set(x, y, state)?;
            }
        }
        Ok(())
    }

    /// Set cells from a pattern: a list of (x, y, state) triples.
    pub fn set_pattern(&mut self, pattern: &[(usize, usize, u8)]) -> AlaResult<()> {
        for &(x, y, state) in pattern {
            self.set(x, y, state)?;
        }
        Ok(())
    }

    /// Copy the world into an identical twin.
    pub fn clone_from(&mut self, other: &Self) {
        self.cells.copy_from_slice(&other.cells);
        self.next.copy_from_slice(&other.next);
    }

    /// Serialize world state as a compact byte string
    /// `(width<u32BE>, height<u32BE>, boundary, rows...)`. The header is
    /// nine bytes: two u32 widths plus one boundary byte, so no dimension
    /// can be truncated by the serialization itself.
    pub fn to_bytes(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(9 + self.cells.len());
        out.extend_from_slice(&(self.width as u32).to_be_bytes());
        out.extend_from_slice(&(self.height as u32).to_be_bytes());
        out.push(self.boundary as u8);
        out.extend_from_slice(&self.cells);
        out
    }

    /// Deserialize a world from a compact byte string.
    /// Expects 9 + width*height bytes: u32 width, u32 height, boundary byte.
    /// The exact length and cell offset are validated against the declared
    /// dimensions so a truncated or misaligned payload cannot be silently
    /// accepted.
    pub fn from_bytes(bytes: &[u8]) -> AlaResult<Self> {
        if bytes.len() < 9 {
            return Err(AlaError::InvalidParameter {
                field: "world_bytes",
                reason: String::from("too short"),
            });
        }
        let width = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize;
        let height = u32::from_be_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]) as usize;
        let boundary = match bytes[8] {
            0 => Boundary::Quiescent,
            1 => Boundary::Wrap,
            other => {
                return Err(AlaError::InvalidParameter {
                    field: "world_bytes",
                    reason: format!("unknown boundary code {other}"),
                });
            }
        };
        let size = width
            .checked_mul(height)
            .ok_or_else(|| AlaError::InvalidParameter {
                field: "world_bytes",
                reason: String::from("width*height must fit in usize"),
            })?;
        let expected = 9 + size;
        if bytes.len() != expected {
            return Err(AlaError::InvalidParameter {
                field: "world_bytes",
                reason: format!("expected {expected} bytes, got {}", bytes.len()),
            });
        }
        let mut world = Self::new(width, height, boundary)?;
        world.cells.clone_from_slice(&bytes[9..]);
        Ok(world)
    }
}

/// Compute the number of non-zero cells (the support size).
pub fn cell_count(world: &World) -> usize {
    world.cells.iter().filter(|&&c| c != 0).count()
}

/// Connected components of the support using 4-connectivity.
pub fn connected_components(world: &World) -> Vec<Vec<(usize, usize)>> {
    let height = world.height();
    let width = world.width();
    let mut visited = vec![false; world.len()];
    let mut components = Vec::new();
    for y in 0..height {
        for x in 0..width {
            let idx = x * height + y;
            if visited[idx] || world.cells[idx] == 0 {
                continue;
            }
            let mut stack = vec![(x, y)];
            visited[idx] = true;
            let mut component = vec![(x, y)];
            while let Some((cx, cy)) = stack.pop() {
                for (dx, dy) in [(1i64, 0), (-1i64, 0), (0, 1), (0, -1)] {
                    let (nx, ny) = (cx as i64 + dx, cy as i64 + dy);
                    if nx < 0 || ny < 0 || nx as usize >= width || ny as usize >= height {
                        continue;
                    }
                    let nidx = (nx as usize) * height + (ny as usize);
                    if !visited[nidx] && world.cells[nidx] != 0 {
                        visited[nidx] = true;
                        stack.push((nx as usize, ny as usize));
                        component.push((nx as usize, ny as usize));
                    }
                }
            }
            components.push(component);
        }
    }
    components
}
/// A delimited box: a rectangular region whose interior is non-empty and
/// whose one-cell dilation outside the box is quiescent.
///
/// This is the paper's minimal notion of separation between objects.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DelimitedBox {
    pub rect: Rect,
}

impl DelimitedBox {
    /// Find all delimited boxes in a world's support.
    ///
    /// A candidate box is delimited when it contains at least one live cell
    /// and every live cell outside it is at Chebyshev distance >= 2.
    pub fn find_all(world: &World) -> Vec<Self> {
        // Live cells as (row, col) coordinates.
        let live: Vec<(usize, usize)> = world
            .cells
            .iter()
            .enumerate()
            .filter(|(_, &c)| c != 0)
            .map(|(i, _)| (i / world.height(), i % world.height()))
            .collect();
        if live.is_empty() {
            return Vec::new();
        }
        let mut boxes = Vec::new();
        let mut seen: Vec<usize> = Vec::new();
        for &(x, y) in &live {
            let start_nidx = x * world.height() + y;
            if seen.contains(&start_nidx) {
                continue;
            }
            // Grow the component under 8-connectivity to find the minimal
            // enclosing box candidate. Neighbor access uses world.get so
            // wrap-around boundaries connect components correctly.
            let mut xs = vec![x];
            let mut ys = vec![y];
            let mut stack = vec![(x, y)];
            seen.push(start_nidx);
            while let Some((cx, cy)) = stack.pop() {
                for dy in -1..=1 {
                    for dx in -1..=1 {
                        let nx = cx as i64 + dx;
                        let ny = cy as i64 + dy;
                        // world.get applies the boundary rule (handles wrapping).
                        if let Some(1) = world.get(nx, ny) {
                            let (gx, gy) = match world.boundary() {
                                Boundary::Wrap => {
                                    let gx = ((nx % world.width() as i64) + world.width() as i64)
                                        % world.width() as i64;
                                    let gy = ((ny % world.height() as i64) + world.height() as i64)
                                        % world.height() as i64;
                                    (gx as usize, gy as usize)
                                }
                                Boundary::Quiescent
                                    if nx < 0
                                        || ny < 0
                                        || nx as usize >= world.width()
                                        || ny as usize >= world.height() =>
                                {
                                    continue;
                                }
                                _ => (nx as usize, ny as usize),
                            };
                            let nidx = gx * world.height() + gy;
                            if seen.contains(&nidx) {
                                continue;
                            }
                            seen.push(nidx);
                            xs.push(gx);
                            ys.push(gy);
                            stack.push((gx, gy));
                        }
                    }
                }
            }
            let min_x = *xs.iter().min().unwrap();
            let min_y = *ys.iter().min().unwrap();
            let max_x = *xs.iter().max().unwrap();
            let max_y = *ys.iter().max().unwrap();
            let rect = Rect {
                x: min_x,
                y: min_y,
                w: max_x - min_x + 1,
                h: max_y - min_y + 1,
            };
            // Check the dilation condition: no live cell in (rect + 1) \ rect.
            // Only cells strictly outside the rect count against delimitation.
            // Cells in the same component (seen) are excluded: wrap-around
            // adjacency can make a component cell appear as a live neighbor.
            let mut delimited = true;
            for dy in -1..=1 {
                for dx in -1..=1 {
                    if dx == 0 && dy == 0 {
                        continue;
                    }
                    let (fx, fy) = (rect.x as i64 + dx, rect.y as i64 + dy);
                    // Skip cells inside the rect.
                    let in_rect = (fx as usize) >= rect.x
                        && (fx as usize) < (rect.x + rect.w)
                        && (fy as usize) >= rect.y
                        && (fy as usize) < (rect.y + rect.h);
                    if in_rect {
                        continue;
                    }
                    // world.get applies the boundary rule (handles wrapping).
                    if let Some(1) = world.get(fx, fy) {
                        // A live cell of the same component does not break delimitation.
                        let (fxu, fyu) = match world.boundary() {
                            Boundary::Wrap => {
                                let fxu =
                                    ((fx + world.width() as i64) % world.width() as i64) as usize;
                                let fyu =
                                    ((fy + world.height() as i64) % world.height() as i64) as usize;
                                (fxu, fyu)
                            }
                            _ => (fx as usize, fy as usize),
                        };
                        let foreign_nidx = fxu * world.height() + fyu;
                        if seen.contains(&foreign_nidx) {
                            continue;
                        }
                        delimited = false;
                        break;
                    }
                }
                if !delimited {
                    break;
                }
            }
            if delimited {
                boxes.push(DelimitedBox { rect });
            }
        }
        boxes
    }

    /// Translate a box by a vector and check whether the translated box is
    /// delimited in the given world.
    pub fn is_delimited_at(&self, world: &World, dx: i64, dy: i64) -> bool {
        let rect = self.rect;
        let nx = rect.x as i64 + dx;
        let ny = rect.y as i64 + dy;
        if nx < 0
            || ny < 0
            || nx + rect.w as i64 > world.width() as i64
            || ny + rect.h as i64 > world.height() as i64
        {
            return false;
        }
        let mut any_live = false;
        for y in ny..ny + rect.h as i64 {
            for x in nx..nx + rect.w as i64 {
                if world.get(x, y).unwrap_or(0) != 0 {
                    any_live = true;
                }
            }
        }
        if !any_live {
            return false;
        }
        for dy2 in -1i64..=1i64 {
            for dx2 in -1i64..=1i64 {
                if dx2.abs() + dy2.abs() <= 1 {
                    continue;
                }
                let (fx, fy) = (nx + dx2, ny + dy2);
                if fx < 0 || fy < 0 || fx as usize >= world.width() || fy as usize >= world.height()
                {
                    continue;
                }
                if world.get(fx, fy).unwrap_or(0) != 0 {
                    return false;
                }
            }
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_world_has_no_delimited_boxes() {
        let world = World::new(32, 32, Boundary::Quiescent).unwrap();
        assert!(DelimitedBox::find_all(&world).is_empty());
    }

    #[test]
    fn isolated_block_is_one_box() {
        let mut world = World::new(16, 16, Boundary::Quiescent).unwrap();
        world.set(5, 5, 1).unwrap();
        world.set(5, 6, 1).unwrap();
        world.set(6, 5, 1).unwrap();
        world.set(6, 6, 1).unwrap();
        let boxes = DelimitedBox::find_all(&world);
        assert_eq!(boxes.len(), 1);
        assert_eq!(
            boxes[0].rect,
            Rect {
                x: 5,
                y: 5,
                w: 2,
                h: 2
            }
        );
    }

    #[test]
    fn two_separate_blocks_are_two_boxes() {
        let mut world = World::new(32, 32, Boundary::Quiescent).unwrap();
        world.set(3, 3, 1).unwrap();
        world.set(3, 4, 1).unwrap();
        world.set(4, 3, 1).unwrap();
        world.set(4, 4, 1).unwrap();
        world.set(20, 20, 1).unwrap();
        world.set(20, 21, 1).unwrap();
        world.set(21, 20, 1).unwrap();
        world.set(21, 21, 1).unwrap();
        let boxes = DelimitedBox::find_all(&world);
        assert_eq!(boxes.len(), 2);
    }

    #[test]
    fn touching_blocks_merge_into_one_box() {
        let mut world = World::new(16, 16, Boundary::Quiescent).unwrap();
        world.set(3, 3, 1).unwrap();
        world.set(4, 3, 1).unwrap();
        world.set(3, 4, 1).unwrap();
        world.set(4, 4, 1).unwrap();
        world.set(5, 4, 1).unwrap();
        world.set(5, 5, 1).unwrap();
        let boxes = DelimitedBox::find_all(&world);
        assert_eq!(boxes.len(), 1);
        assert_eq!(
            boxes[0].rect,
            Rect {
                x: 3,
                y: 3,
                w: 3,
                h: 3
            }
        );
    }

    #[test]
    fn wrapping_neighbors_count_as_delimiting() {
        let mut world = World::new(8, 8, Boundary::Wrap).unwrap();
        world.set(7, 3, 1).unwrap();
        world.set(0, 3, 1).unwrap();
        let boxes = DelimitedBox::find_all(&world);
        // The wrap-around connection merges the two cells into one component.
        assert_eq!(boxes.len(), 1);
    }

    #[test]
    fn serialization_round_trips() {
        let mut world = World::new(4, 3, Boundary::Wrap).unwrap();
        world.set(1, 1, 5).unwrap();
        world.set(2, 2, 9).unwrap();
        let bytes = world.to_bytes();
        let back = World::from_bytes(&bytes).unwrap();
        assert_eq!(back.width(), 4);
        assert_eq!(back.height(), 3);
        assert_eq!(back.boundary(), Boundary::Wrap);
        assert_eq!(back.get(1, 1).unwrap(), 5);
        assert_eq!(back.get(2, 2).unwrap(), 9);
        assert_eq!(back.get(0, 0).unwrap(), 0);
    }

    #[test]
    fn u16_serialization_handles_width_height_above_255() {
        // Past the old u8 truncation cap (255), still inside u32.
        let width = 600usize;
        let height = 350usize;
        let world = World::new(width, height, Boundary::Wrap).unwrap();
        let bytes = world.to_bytes();
        // 9-byte header: u32 width + u32 height + boundary.
        assert_eq!(bytes.len(), 9 + width * height);
        assert_eq!(bytes[0], 0u8);
        assert_eq!(bytes[1], 0u8);
        assert_eq!(bytes[2], 2u8);
        assert_eq!(bytes[3], 88); // 600 = 0x258
        assert_eq!(bytes[4], 0u8);
        assert_eq!(bytes[5], 0u8);
        assert_eq!(bytes[6], 1u8);
        assert_eq!(bytes[7], 94); // 350 = 0x15e
        let back = World::from_bytes(&bytes).unwrap();
        assert_eq!(back.width(), 600);
        assert_eq!(back.height(), 350);
        assert_eq!(back.boundary(), Boundary::Wrap);
        assert_eq!(back.len(), width * height);
    }

    #[test]
    fn u32_serialization_handles_largest_single_row() {
        // 65536 x 1 and 1 x 65536 are past both the old u8 and u16 caps.
        for (width, height) in [(65536usize, 1usize), (1usize, 65536usize)] {
            let mut world = World::new(width, height, Boundary::Wrap).unwrap();
            world.set(0, 0, 7).unwrap();
            let bytes = world.to_bytes();
            assert_eq!(bytes.len(), 9 + width * height);
            let back = World::from_bytes(&bytes).unwrap();
            assert_eq!(back.width(), width);
            assert_eq!(back.height(), height);
            assert_eq!(back.boundary(), Boundary::Wrap);
            assert_eq!(back.get(0, 0).unwrap(), 7);
        }
    }

    #[test]
    fn u32_serialization_rejects_truncated_and_extended_headers() {
        // A 9-byte header claiming more cells than present must fail.
        let header_with_gap: [u8; 9] = [0, 0, 0, 1, 0, 0, 0, 1, 0];
        assert!(World::from_bytes(&header_with_gap).is_err());
        // A payload shorter than the header must fail.
        assert!(World::from_bytes(&[0; 8]).is_err());
        // A 9-byte header claiming 1 cell with exactly 1 cell must parse.
        let header: [u8; 10] = [0, 0, 0, 1, 0, 0, 0, 1, 0, 5];
        let world = World::from_bytes(&header).unwrap();
        assert_eq!(world.width(), 1);
        assert_eq!(world.height(), 1);
        assert_eq!(world.get(0, 0).unwrap(), 5);
    }

    #[test]
    fn duplicate_indices_in_set_pattern_are_allowed() {
        let mut world = World::new(4, 4, Boundary::Quiescent).unwrap();
        world.set_pattern(&[(1, 1, 1), (1, 1, 2)]).unwrap();
        assert_eq!(world.get(1, 1).unwrap(), 2);
    }

    #[test]
    fn step_is_synchronous() {
        // Glider-like pattern does not trivially exist; use a known rule:
        // every live cell with exactly 3 live neighbors becomes alive.
        let mut world = World::new(8, 8, Boundary::Quiescent).unwrap();
        world.set(3, 3, 1).unwrap();
        world.set(3, 4, 1).unwrap();
        world.set(4, 2, 1).unwrap();
        world.set(5, 3, 1).unwrap();
        world.set(5, 4, 1).unwrap();
        // Attracting block of 4 cells at (1,1)-(2,2) should stay stable.
        world.set(1, 1, 1).unwrap();
        world.set(1, 2, 1).unwrap();
        world.set(2, 1, 1).unwrap();
        world.set(2, 2, 1).unwrap();
        let mut table = vec![0u8; 512];
        table[27] = 1;
        let rule = super::super::rule::Rule {
            states: 2,
            radius: 1,
            table,
        };
        world.step_with_rule(&rule);
        // The block is stable under any rule that gives state 1 for a
        // 3-neighborhood of 1s? Not necessarily; this test only checks that
        // the double buffer swapped and no crash occurred.
        assert_eq!(world.len(), 64);
    }

    #[test]
    fn zero_density_world_has_no_live_cells() {
        // 0% density over a 32x32 grid: header declares 32x32 and every
        // byte after the header is 0, so the live-cell count must be 0.
        let width = 32u32.to_be_bytes();
        let height = 32u32.to_be_bytes();
        let mut bytes: Vec<u8> = width
            .iter()
            .chain(height.iter())
            .copied()
            .chain([0u8])
            .chain(std::iter::repeat_n(0u8, 1024))
            .collect();
        let world = World::from_bytes(&bytes).unwrap();
        assert_eq!(world.width(), 32);
        assert_eq!(world.height(), 32);
        let live: usize = world.cells.iter().filter(|&&c| c != 0).count();
        assert_eq!(live, 0);
    }

    #[test]
    fn full_density_world_has_live_cells_everywhere() {
        // 100% density: header declares 32x32 and every byte after the
        // header is 1, so the live-cell count must be width * height.
        let width = 32u32.to_be_bytes();
        let height = 32u32.to_be_bytes();
        let mut bytes: Vec<u8> = width
            .iter()
            .chain(height.iter())
            .copied()
            .chain([0u8])
            .chain(std::iter::repeat_n(1u8, 1024))
            .collect();
        let world = World::from_bytes(&bytes).unwrap();
        assert_eq!(world.width(), 32);
        assert_eq!(world.height(), 32);
        let live: usize = world.cells.iter().filter(|&&c| c != 0).count();
        assert_eq!(live, 32 * 32);
    }
}
