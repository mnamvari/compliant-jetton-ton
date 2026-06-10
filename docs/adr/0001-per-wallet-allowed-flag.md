# ADR 0001: Per-wallet cached `allowed` flag instead of a third compliance contract

**Status:** Accepted

## Context

Enforcing an allowlist on every transfer requires checking whether both sender and recipient are permitted. On EVM, a token contract can synchronously call an external Identity Registry mid-transfer. On TON, contracts communicate exclusively via asynchronous messages — a wallet cannot synchronously read another contract's state during transfer execution.

The naive port of ERC-3643 (a separate Compliance contract consulted on each transfer) would require wallets to send a query message and wait for a reply before completing the transfer. This breaks transfer atomicity and adds a full round-trip message to every transfer.

## Decision

Cache an `allowed` boolean flag inside each Jetton Wallet's own storage. Each wallet checks only its own flag — a local, synchronous read. The master manages the flag via a `set_status` message forwarded to the target wallet.

- Sender wallet checks its own `allowed` in `send_tokens`.
- Receiver wallet checks its own `allowed` in `receive_tokens` (wallet-to-wallet only; mint from master bypasses this check).

## Consequences

**Benefits:**
- Both checks remain local and synchronous — no cross-contract messaging in the transfer hot path.
- No third contract to deploy, audit, or manage.
- Fully TEP-74 compliant; the allowlist is an additive constraint on the existing two-contract model.

**Trade-offs:**
- Flag state lives in each wallet, not in one central registry. Revoking access requires sending a `set_status` message per wallet — one message per address, not a single registry update.
- A wallet that received tokens while allowed cannot be "retroactively blocked" from holding — only future transfers are gated.
- A production system with thousands of holders would need batch `set_allowed` operations; this demo does not implement batching.
