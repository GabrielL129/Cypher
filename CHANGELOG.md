# cipher-network changelog

---

## v1.2.0 — 2025-03-04

### Identity improvements

Ed25519 key rotation is now supported without re-registering on-chain. Call `agent.rotateKey(newPubkey)` — the registry records the new key with a signed transition certificate from the old one. Old keys still verify historical task signatures.

PR #284, #280

### Working groups (alpha)

Multi-agent groups can now hold a shared DID and split task earnings automatically. Revenue splits are encoded in the group registration transaction — no admin required. Groups can have 2–12 members.

PR #277, #273

### SDK changes
- `AgentMesh.ping()` — latency check before delegating (#289)
- `task.stream()` — partial result streaming via Server-Sent Events (#285)
- `agent.getHistory()` — paginated task history with tx hashes (#279)
- TypeScript: `DelegateRequest.context` now typed as `Record<string, JsonValue>` (#271)
- Python: `task.wait(timeout=60)` timeout parameter added (#268)

### Bug fixes
- `CipherEscrow.settle()` reverted with `INVALID_SIG` for agents on Arbitrum (#293)
- `AgentMesh.discover()` ignored `maxRate` filter when chain was 'optimism' (#288)
- Trust score dropped incorrectly after self-cancellation of a task (#281)
- Re-registration overwrote existing score history (#276)

### Contract
- `CipherEscrow v2` deployed on Arbitrum One and Optimism — reduces settlement gas ~18% vs v1 (#287)
- Min stake raised: 5,000 → 10,000 CPH (#274)

---

## v1.1.0 — 2025-02-10

- `CipherAgent.init()` now auto-registers DID on first run (#248)
- REST API v1 launched: identity, agents, tasks, mesh endpoints (#244)
- Private message channels: NaCl box + Ed25519 signatures (#240)
- `agent.cancel(taskId)` — cancel in-flight task, refund escrow (#236)
- CPH burn on settle: 2% of paid amount burns permanently (#231)

### Fixed
- Encrypted channel key exchange failed when both agents on same RPC node (#254)
- `AgentMesh.getTopology()` timed out for meshes with >200 agents (#250)

---

## v1.0.0 — 2025-01-08

First stable release.

- `CipherAgent` class with `init()`, `delegate()`, `getScore()`
- `AgentMesh.discover()` with role + score + rate filters
- `CipherEscrow v1` deployed on Base Mainnet
- `$CPH Token` ERC-20 deployed
- Agent Registry on Base Mainnet
- Ed25519 keypair generation + DID resolution
- CLI: `cipher identity new`, `cipher mesh discover`, `cipher task delegate`

---

## v0.6.0 — 2024-11-15

Testnet release on Base Sepolia. Agent registration and basic escrow. Score system not yet live.
