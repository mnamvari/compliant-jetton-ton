# Compliant Jetton — Permissioned Token on TON

A minimal **permissioned token** on TON, written in FunC. Transfers only succeed when
both the sender and the recipient are on an admin-managed **allowlist** — the core
building block of regulated, compliant tokens.

> A focused, from-scratch demonstration of FunC development and on-chain compliance design.

**Live on TON testnet:** `kQA2mGiW7rsVQOLGB8xACG_ig6IZE8HDZa3r_91JoXXDDA_3` · [view on explorer](https://testnet.tonscan.org/jetton/kQA2mGiW7rsVQOLGB8xACG_ig6IZE8HDZa3r_91JoXXDDA_3)

---

## Features

- **Allowlist-gated transfers** — a transfer is rejected unless both parties are allowlisted.
- **Admin-managed allowlist** — the admin can add or remove addresses.
- **Owner-gated administration** — minting and allowlist changes are restricted to the admin.
- **Standard token operations** — mint, transfer, and balance lookups.

## Why this exists

Regulated assets — security tokens, stablecoins, tokenized real-world assets — need
on-chain controls that plain tokens lack: enforcing who is eligible to hold and transfer.
An allowlist is the simplest expression of that idea, implemented cleanly on TON.

## How it works

This is a standard TEP-74 jetton — two contracts, as the spec requires: a **Jetton Master**
(minter) and one **Jetton Wallet** per holder. The allowlist is enforced *within* this
existing model — there is no third compliance contract. That is the design point: compliance
without an extra contract or any cross-contract lookup in the transfer hot path.

Each Jetton Wallet caches an `allowed` flag in its own storage, alongside its balance. Every
wallet is **denied by default** (`allowed = false`); the admin explicitly grants permission via
`set_allowed` on the master, which forwards a `set_status` message to the target wallet. Each
wallet then checks only its *own* flag — a local, synchronous read — so transfers stay atomic.

- **Jetton Master storage:** `total_supply`, `admin_address`, `content`, `jetton_wallet_code`
- **Jetton Wallet storage:** `balance`, `owner_address`, `jetton_master_address`, `allowed`, `jetton_wallet_code`
- **Admin messages:** `mint`, `set_allowed(owner, bool)`, `change_admin`, `change_content`
- **Holder messages:** `transfer` (allowlist-guarded both sides), `burn`
- **Getters:** `get_jetton_data`, `get_wallet_address` (master); `get_wallet_data`, `get_allowed` (wallet)

```mermaid
flowchart TD
    A[transfer received] --> B{sender allowlisted?}
    B -- no --> R[reject]
    B -- yes --> C{recipient allowlisted?}
    C -- no --> R
    C -- yes --> D{sender balance >= amount?}
    D -- no --> R
    D -- yes --> E[debit sender, credit recipient]
```



The two allowlist checks happen in two different wallets, in two transactions: the **sender
wallet** checks its own flag before forwarding the transfer; the **receiver wallet** checks its
own flag on receipt and throws if denied, with the bounce re-crediting the sender.

**Onboarding a new holder:** admin calls `mint` (deploys the wallet with `allowed = false` and
credits a balance — mint itself bypasses the allowlist check), then `set_allowed(address, true)`
so the holder can transfer.

## Project structure

- `contracts` — FunC source (`jetton_master.fc`, `jetton_wallet.fc`, and shared helpers).
- `wrappers` — TypeScript wrappers (`@ton/core` `Contract` implementations) and `JettonConstants.ts` (op/error enums).
- `tests` — sandbox-based contract tests.
- `scripts` — Blueprint scripts: deployment (`deployJettonMaster`) and an interactive admin controller (`jettonMasterController`) for mint / allowlist / admin operations.

## Getting started

Built with [Blueprint](https://github.com/ton-org/blueprint).

```bash
npm install

# build
npx blueprint build

# test
npx blueprint test

# deploy / run a script
npx blueprint run
```

## Testnet deployment


|                  |                                                                                                     |
| ---------------- |-----------------------------------------------------------------------------------------------------|
| Contract address | `kQA2mGiW7rsVQOLGB8xACG_ig6IZE8HDZa3r_91JoXXDDA_3`                                                                                         |
| Network          | TON testnet                                                                                         |
| Explorer         | [link](https://testnet.tonscan.org/jetton/kQA2mGiW7rsVQOLGB8xACG_ig6IZE8HDZa3r_91JoXXDDA_3#holders) |


## Design & how this would scale

This demo implements one compliance slice — a flat allowlist — rather than a full standard.
The full picture is worth stating, since it's what a production system would need.

In a standard like **ERC-3643 (T-REX)** — originally an EVM standard, applied here as a
*concept* on TON — compliance is split across contracts: an **Identity Registry** linking
wallets to on-chain identities and verified claims, and a **modular Compliance** contract
that plugs in independent rule modules (country limits, max holders, transfer caps, lockups).

```mermaid
flowchart LR
    H[Token holder] -->|transfer| T[Token contract]
    T -->|verified?| IR[Identity Registry]
    T -->|allowed?| C[Modular Compliance]
    C --- M1[Country rule]
    C --- M2[Max-holders rule]
    C --- M3[Transfer-limit rule]
```



*Reference architecture — not implemented in this demo.*

Two things shaped the simplified design here:

1. **Scope** — the goal is to demonstrate FunC and compliance design clearly, not to ship a
  production compliance suite.
2. **A TON-specific constraint** — on TON, contracts communicate via *asynchronous* messages;
  a contract can't synchronously call an external registry mid-transfer the way an EVM
   contract can. The standard TON jetton (**TEP-74**) uses a master plus per-wallet contracts.
   A literal port of ERC-3643's external registry would force every transfer to message that
   registry and wait for a reply, breaking transfer atomicity. This demo sidesteps that by
   *caching* the allowed status inside each wallet, so the check is a local, synchronous read —
   the same caching pattern a production design would use.

A production design would keep the modular architecture but adapt to TON's model — for example
by caching verified status inside each wallet (updated by the registry), or using a two-step
settlement pattern for transfers that need an external check.

## Notes & limitations

A focused demonstration, not an audited production contract. It implements a single compliance
primitive within the standard two-contract jetton model, and exists to showcase FunC and on-chain
compliance design.

## Author

**Mohammad Sadegh Namvari** — Senior Full-Stack & Blockchain Engineer (.NET · React · TON/FunC)
[LinkedIn](https://linkedin.com/in/namvari)
