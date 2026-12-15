/// Mystic Games: the "100B MC Explorer" badge.
///
/// Players who find the hidden 100B MC flag on the moon in Road to 100B
/// (https://mysticgames.tech/games/moon/) can claim this badge as an NFT.
/// One badge per wallet. Every badge gets a number in claim order.
///
/// Note: the easter egg is found in the browser game, so the contract cannot
/// check how a player found it. The badge is a fun collectible, not a prize.
module mystic_games::badge;

use std::string::String;
use sui::display_registry::{Self, DisplayRegistry};
use sui::event;
use sui::table::{Self, Table};

/// The wallet already has a badge.
const EAlreadyClaimed: u64 = 0;

const NAME: vector<u8> = b"100B MC Explorer";
const DESCRIPTION: vector<u8> =
    b"Found the hidden 100B MC flag on the moon in Road to 100B, the main game of Mystic Games, the Sui meme arcade hosted by Lofi the Yeti.";
const IMAGE_URL: vector<u8> = b"https://mysticgames.tech/assets/badge-100b.png";
const PROJECT_URL: vector<u8> = b"https://mysticgames.tech/games/moon/";

/// The collectible itself.
public struct Badge has key, store {
    id: UID,
    name: String,
    description: String,
    image_url: String,
    /// 1 for the first player to claim, 2 for the second, and so on.
    number: u64,
}

/// Shared object that remembers who already has a badge.
public struct Registry has key {
    id: UID,
    minted: u64,
    owners: Table<address, ID>,
}

/// Lets the publisher set up how wallets and explorers show the badge.
public struct AdminCap has key, store { id: UID }

public struct BadgeClaimed has copy, drop {
    badge_id: ID,
    owner: address,
    number: u64,
}

fun init(ctx: &mut TxContext) {
    transfer::share_object(Registry {
        id: object::new(ctx),
        minted: 0,
        owners: table::new(ctx),
    });
    transfer::public_transfer(AdminCap { id: object::new(ctx) }, ctx.sender());
}

/// Claim the badge. It goes to the wallet that signs the transaction.
entry fun claim(registry: &mut Registry, ctx: &mut TxContext) {
    let badge = mint(registry, ctx);
    transfer::public_transfer(badge, ctx.sender());
}

fun mint(registry: &mut Registry, ctx: &mut TxContext): Badge {
    let owner = ctx.sender();
    assert!(!registry.owners.contains(owner), EAlreadyClaimed);
    registry.minted = registry.minted + 1;
    let badge = Badge {
        id: object::new(ctx),
        name: NAME.to_string(),
        description: DESCRIPTION.to_string(),
        image_url: IMAGE_URL.to_string(),
        number: registry.minted,
    };
    let badge_id = object::id(&badge);
    registry.owners.add(owner, badge_id);
    event::emit(BadgeClaimed { badge_id, owner, number: registry.minted });
    badge
}

/// One time, after publishing: tell wallets and explorers how to show a badge.
entry fun setup_display(_: &AdminCap, display_reg: &mut DisplayRegistry, ctx: &mut TxContext) {
    let (mut display, cap) = display_registry::new<Badge>(
        display_reg,
        std::internal::permit<Badge>(),
        ctx,
    );
    display.set(&cap, b"name".to_string(), b"{name} #{number}".to_string());
    display.set(&cap, b"description".to_string(), b"{description}".to_string());
    display.set(&cap, b"image_url".to_string(), b"{image_url}".to_string());
    display.set(&cap, b"project_url".to_string(), PROJECT_URL.to_string());
    display.set(&cap, b"creator".to_string(), b"Mystic Games".to_string());
    display.share();
    transfer::public_transfer(cap, ctx.sender());
}

// === Read ===

public fun number(badge: &Badge): u64 { badge.number }

public fun minted(registry: &Registry): u64 { registry.minted }

public fun has_badge(registry: &Registry, owner: address): bool { registry.owners.contains(owner) }

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) { init(ctx) }
