# Compliant Jetton — Permissioned Token on TON

A minimal **permissioned token** on TON, written in FunC. Transfers only succeed when
both the sender and the recipient are on an admin-managed **allowlist** — the core
building block of regulated, compliant tokens.

> A focused, from-scratch demonstration of FunC development and on-chain compliance design.

**Live on TON testnet:** `[contract address goes here]` · [view on explorer]( [link to exploer] )

---

## Features

- **Allowlist-gated transfers** — a transfer is rejected unless both parties are allowlisted.
- **Admin-managed allowlist** — the owner can add or remove addresses.
- **Owner-gated administration** — minting and allowlist changes are restricted to the admin.
- **Standard token operations** — mint, transfer, and balance lookups.

## Why this exists

Regulated assets — security tokens, stablecoins, tokenized real-world assets — need
on-chain controls that plain tokens lack: enforcing who is eligible to hold and transfer.
An allowlist is the simplest expression of that idea, implemented cleanly on TON.

## How it works

To keep transfers atomic and self-contained, the token is a **single contract** holding
balances and the allowlist together. Each transfer checks the allowlist synchronously, in
the same message, before moving balances — no cross-contract calls in the hot path.

- **Storage:** admin address, total supply, balances (address → amount), allowlist (address → flag)
- **Messages:** `mint` (admin), `set_allowed` (admin), `transfer` (allowlist-guarded)
- **Getters:** `balance_of`, `is_allowed`, `total_supply`, `admin`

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

## Project structure

- `contracts` — FunC source for the smart contract.
- `wrappers` — TypeScript wrapper (implements `Contract` from `@ton/core`), with [de]serialization and compile config.
- `tests` — contract tests.
- `scripts` — deployment scripts.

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

| | |
|---|---|
| Contract address | `[address]` |
| Network | TON testnet |
| Explorer | [link] |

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
   contract can. The standard TON jetton (**TEP-74**) uses a master plus per-wallet contracts;
   enforcing an allowlist on every transfer there would require wallets to consult shared state
   across messages, breaking transfer atomicity. Collapsing balances and the allowlist into one
   contract sidesteps that.

A production design would keep the modular architecture but adapt to TON's model — for example
by caching verified status inside each wallet (updated by the registry), or using a two-step
settlement pattern for transfers that need an external check.

## Notes & limitations

A focused demonstration, not an audited production contract. It implements a single compliance
primitive in a simplified single-contract token model, and exists to showcase FunC and on-chain
compliance design.

## Author

**Mohammad Sadegh Namvari** — Senior Full-Stack & Blockchain Engineer (.NET · React · TON/FunC)
[LinkedIn](https://linkedin.com/in/namvari)
