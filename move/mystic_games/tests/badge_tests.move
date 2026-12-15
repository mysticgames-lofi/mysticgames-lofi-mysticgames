#[test_only]
module mystic_games::badge_tests;

use mystic_games::badge::{Self, Badge, Registry};
use sui::test_scenario as ts;

const ALICE: address = @0xA11CE;
const BOB: address = @0xB0B;

#[test]
fun claim_gives_numbered_badges() {
    let mut s = ts::begin(ALICE);
    badge::init_for_testing(s.ctx());

    s.next_tx(ALICE);
    let mut reg = s.take_shared<Registry>();
    badge::claim(&mut reg, s.ctx());
    ts::return_shared(reg);

    s.next_tx(BOB);
    let mut reg = s.take_shared<Registry>();
    badge::claim(&mut reg, s.ctx());
    assert!(reg.minted() == 2);
    assert!(reg.has_badge(ALICE) && reg.has_badge(BOB));
    ts::return_shared(reg);

    s.next_tx(ALICE);
    let a = s.take_from_sender<Badge>();
    assert!(a.number() == 1);
    s.return_to_sender(a);

    s.next_tx(BOB);
    let b = s.take_from_sender<Badge>();
    assert!(b.number() == 2);
    s.return_to_sender(b);
    s.end();
}

#[test, expected_failure(abort_code = badge::EAlreadyClaimed)]
fun one_badge_per_wallet() {
    let mut s = ts::begin(ALICE);
    badge::init_for_testing(s.ctx());
    s.next_tx(ALICE);
    let mut reg = s.take_shared<Registry>();
    badge::claim(&mut reg, s.ctx());
    badge::claim(&mut reg, s.ctx());
    ts::return_shared(reg);
    s.end();
}
