# Compliant Jetton — Domain Glossary

## Jetton

A fungible token on TON, defined by TEP-74. Every Jetton consists of exactly two contracts: a **Jetton Master** and one **Jetton Wallet** per holder. This two-contract structure is mandatory for TEP-74 compliance — it is not negotiable.

## Jetton Master

The minter contract. Owns `total_supply`, `admin_address`, metadata (`content`), and the `jetton_wallet_code` used to derive wallet addresses. Responsible for `mint`, `burn_notification`, wallet-address discovery (TEP-89), and admin operations (`change_admin`, `change_content`, `set_allowed`).

## Jetton Wallet

A per-holder contract deployed on first mint. Owns the holder's `balance`, `owner_address`, `jetton_master_address`, `jetton_wallet_code`, and an `allowed` flag. Handles outgoing `transfer`, incoming `internal_transfer`, `burn`, bounce recovery, and `set_status` (from master only).

## Allowlist

A set of addresses permitted to send and receive tokens. Implemented as an `allowed` flag cached in each Jetton Wallet's storage. **Deny by default** — every wallet starts with `allowed = false`. Only an explicit `set_allowed` from the admin grants permission.

The full invariant: a transfer succeeds only when the sender's wallet is allowed (checked in `send_tokens`) AND the receiver's wallet is allowed (checked in `receive_tokens`). Both checks are local and synchronous within each respective wallet — no cross-contract lookup is needed.

## Allowed Flag

A boolean stored in each Jetton Wallet. `false` (0) by default. Set to `true` only via a `set_status` message originating from the Jetton Master. Exposed via the `get_allowed` getter (separate from `get_wallet_data`, which is reserved for TEP-74 standard fields).

## set_allowed (admin operation)

An op sent by the admin to the Jetton Master: `set_allowed(owner_address, bool)`. The master computes the owner's wallet address and forwards a `set_status` message to that wallet. The wallet authorizes `set_status` only when the sender equals its stored `jetton_master_address`.

`set_allowed` assumes the target wallet **already exists** (i.e. the owner has been minted to). It does not attach state_init or deploy an absent wallet — a never-deployed wallet is already effectively denied under deny-by-default, so there is nothing to flip. This fixes the onboarding order: `mint` first, then `set_allowed`.

## set_status (internal operation)

An internal master→wallet message. Payload: `query_id:uint64 allowed:Bool`. Not callable by external actors — the wallet rejects it from any sender other than its master.

## Mint

An admin-only operation that deploys a Jetton Wallet (via state_init) and credits an initial balance. The resulting `internal_transfer` originates from the master and **bypasses the allowlist check** in `receive_tokens`. The wallet is deployed with `allowed = false`; the admin must subsequently call `set_allowed` before the holder can transfer.

## Transfer

A holder-initiated operation. The sender wallet checks its own `allowed` flag before forwarding an `internal_transfer`. The receiver wallet checks its own `allowed` flag on receipt. Either failure throws `error::not_allowed`.

## Compliance (scope of this demo)

A flat allowlist enforced within the standard two-contract jetton model. No third compliance contract. This is deliberately simpler than ERC-3643 (T-REX), which uses an external Identity Registry and modular Compliance contract — an architecture that does not map cleanly to TON's async message model without per-wallet caching anyway.
