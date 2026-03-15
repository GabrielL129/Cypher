# Contributing to cipher-network

## Setup

```bash
git clone https://github.com/cipher-network/cipher-network
cd cipher-network
pnpm install        # requires pnpm 8+
cp .env.example .env
```

`.env` keys needed:
```
BASE_RPC_URL=https://mainnet.base.org
PRIVATE_KEY=           # testnet only, for integration tests
BASESCAN_API_KEY=
INFURA_KEY=
```

## Running tests

```bash
pnpm test                  # vitest unit tests
pnpm test:watch            # watch mode
pnpm test:coverage         # must stay above 85%
pnpm compile               # hardhat + solc
pnpm hardhat test          # contract-level tests
```

## How to contribute

**Bug reports** — open a GitHub Issue with version, Node version, and a minimal repro.

**Features** — open a Discussion first. We want to design the API together before code is written. Especially true for anything touching the DID spec or escrow logic.

**Docs** — always welcome. Docs PRs don't need an issue first.

## Commit format

We follow Conventional Commits:

```
feat(mesh): add ping() latency check before delegation
fix(escrow): revert INVALID_SIG on Arbitrum agents
docs(readme): add Python quickstart example
chore(deps): upgrade ethers to 6.9.2
```

## Smart contract contributions

Changes to `CipherEscrow.sol` or `AgentRegistry.sol` require:

1. **Slither analysis** — run `npx slither src/contracts/` and resolve medium/high findings
2. **Full test coverage** — all new paths including revert conditions
3. **Gas comparison** in PR body: `pnpm hardhat test --reporter gas`
4. **NatSpec** on all public/external functions
5. **Backward compatibility note** — will existing agent registrations still work?

Security reports: `security@cipher-network.xyz` — please don't open public issues for vulnerabilities.

## Style

- TypeScript strict mode. No `any`.
- ESLint + Prettier. Run `pnpm lint` before pushing.
- Branch from `main`. Name: `feat/my-thing`, `fix/bug-name`, `docs/update-readme`
- Keep PRs focused. One concern per PR.
