//! Manual test for the experiment code, bypassing wasm-bindgen.
use artificial_life_detector::experiment::*;
use artificial_life_detector::rule::Rule;
use artificial_life_detector::world::*;

fn main() {
    println!("Starting manual test...");
    test_world_serialization();
    test_rule_build();
    test_kappa_bound();
    test_condition_d1();
    test_find_descendants_empty();
    test_check_proliferation_empty();
    println!("All manual tests passed!");
}

fn test_world_serialization() {
    println!("test_world_serialization...");
    let mut world = World::new(4, 3, Boundary::Wrap).unwrap();
    world.set(1, 1, 5).unwrap();
    world.set(2, 2, 9).unwrap();
    let bytes = world.to_bytes();
    let back = World::from_bytes(&bytes).unwrap();
    assert_eq!(back.width(), 4);
    assert_eq!(back.height(), 3);
    assert_eq!(back.get(1, 1).unwrap(), 5);
    assert_eq!(back.get(2, 2).unwrap(), 9);
    println!("  PASS");
}

fn test_rule_build() {
    println!("test_rule_build...");
    let rule = Rule::from_table(2, vec![0u8; 512]).unwrap();
    assert_eq!(rule.states, 2);
    assert_eq!(rule.table.len(), 512);
    println!("  PASS");
}

fn test_kappa_bound() {
    println!("test_kappa_bound...");
    let rule = Rule::from_table(2, vec![0u8; 512]).unwrap();
    let parent = Rect {
        x: 0,
        y: 0,
        w: 4,
        h: 4,
    };
    let obs = Rect {
        x: 0,
        y: 0,
        w: 4,
        h: 4,
    };
    let frame = Frame::new(rule, 1, parent, obs);
    let env = vec![0u8; 9];
    let v = vec![0u8; 16];
    let k = kappa_bound(&frame, &env, &v);
    assert!(k > 0);
    println!("  kappa_bound = {k}");
    println!("  PASS");
}

fn test_condition_d1() {
    println!("test_condition_d1...");
    let rule = Rule::from_table(2, vec![0u8; 512]).unwrap();
    let parent = Rect {
        x: 0,
        y: 0,
        w: 4,
        h: 4,
    };
    let obs = Rect {
        x: 0,
        y: 0,
        w: 4,
        h: 4,
    };
    let frame = Frame::new(rule, 1, parent, obs);
    let x = vec![0u8; 16];
    let v = vec![0u8; 16];
    // Need generous k: frame_constant alone is ~164
    assert!(condition_d1(&frame, &x, &v, 500));
    println!("  PASS");
}

fn test_find_descendants_empty() {
    println!("test_find_descendants_empty...");
    let world = World::new(16, 16, Boundary::Quiescent).unwrap();
    let rule = Rule::from_table(2, vec![0u8; 512]).unwrap();
    let parent = Rect {
        x: 0,
        y: 0,
        w: 4,
        h: 4,
    };
    let x = vec![0u8; 16];
    let certs = find_descendants(
        &world,
        &rule,
        &Frame::new(rule.clone(), 5, parent, parent),
        &x,
        5,
        16,
    )
    .unwrap();
    assert!(certs.is_empty());
    println!("  PASS");
}

fn test_check_proliferation_empty() {
    println!("test_check_proliferation_empty...");
    let world = World::new(16, 16, Boundary::Quiescent).unwrap();
    let rule = Rule::from_table(2, vec![0u8; 512]).unwrap();
    let box_b = DelimitedBox {
        rect: Rect {
            x: 0,
            y: 0,
            w: 4,
            h: 4,
        },
    };
    let prolif = check_proliferation(&box_b, &world, &rule, 5, 5, 10).unwrap();
    assert_eq!(prolif.max_descendants, 0);
    assert!(!prolif.support);
    println!("  PASS");
}
