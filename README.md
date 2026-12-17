# De-Aide

**Funding that waits for proof.**

De-Aide ("decentralized assistance") is a crowdfunding app. Backers' money sits in a smart-contract escrow on Ethereum, and it leaves only by the rules below.

> **Where it stands:** the frontend runs on mock data. The escrow contracts are written and tested but not deployed, and no frontend code calls them yet. A GitHub Actions workflow checks them (build, tests and Slither). The API has a health check and the proof-upload helper so far. See [Status](#status).

## How the money is meant to move

- **Escrow.** Pledges in USDC go into the campaign's escrow contract and stay there until a milestone is released.
- **Milestones.** The first milestone is released when the goal is met, capped at 35% of the goal. The creator withdraws released money to the payout address. Each later milestone unlocks only after backers approve proof of the one before. The last one is a holdback, released after a completion report. A creator never holds more than one milestone of unproven money.
- **Votes.** A vote passes when it reaches quorum and a majority votes yes. A vote that closes without passing has failed.
- **Refunds.** A failed vote opens refunds for everything still locked. So do 30 days without a release request, counted from the last release or request, and a goal that is not met by the deadline. A backer's claim opens them when they are due. Refunds go back to the wallet the money came from.
- **Expired votes.** Anyone can close a vote after its window ends. The first call that needs the result closes it, so an unclosed vote never locks money.
- **Vote weight.** A backer's weight comes from their share of the whole campaign. In any one milestone vote, a backer counts for at most 20% of the vote.
- **Payout address.** Each campaign has one, set at creation. It can change at any time except during a vote. A payout address that rejects USDC cannot block pledges or votes.
- **No recovery phrases.** The app never asks for or shows one.

The full rules and their reasons are in [CLAUDE.md](CLAUDE.md#product-decisions).

## What is in this repo

| Part | Folder | Built with | State |
| --- | --- | --- | --- |
| Frontend | repo root | Vite 8, React 18, TypeScript, React Router 7, React Three Fiber 8 | Pages on mock data: Home, Explore, Campaign, Create, Dashboard. The wallet and IPFS uploads are mocks. |
| API | `api/` | Hono on Node, Drizzle ORM with PostgreSQL, Pinata for pinning | `GET /api/health` and the upload helper. No campaign routes, login or database schema yet. |
| Contracts | `contracts/` | Foundry, Solidity 0.8.28, OpenZeppelin 5.6.1, Slither | Written and tested, not deployed. No frontend code calls them yet. GitHub Actions checks them on every push. |

The wallet libraries (wagmi, viem, RainbowKit, TanStack Query) are installed, but no code uses them yet.

## Requirements

- Node.js 22.12 or newer. Node 18 does not work: `npm run dev` fails.
- npm (it comes with Node).
- PostgreSQL for the API (later).
- Foundry for the contracts. Setup and commands are in [contracts/README.md](contracts/README.md).

## Getting started

Run the frontend and the API in two terminals.

```bash
git clone https://github.com/stephen-dev92/de-aide.git
cd de-aide

# Frontend, from the repo root
npm install
npm run dev                             # http://localhost:5173
```

```bash
# API, from api/
cd api
npm install
cp .env.example .env                    # first time only, then fill in. Never commit .env.
npm run dev                             # listens on PORT (default 3001)
curl http://localhost:3001/api/health   # {"ok":true}
```

No frontend code reads the `VITE_` variables yet, so `.env.local` is optional for now. When you need it, copy `.env.example` to `.env.local` at the repo root.

## Environment files

Every folder that holds secrets has a `.env.example` with the same names and no values. Real `.env` files are git-ignored.

| File | Read by | Variables | Public? |
| --- | --- | --- | --- |
| `.env.local` (repo root) | Vite, which sends `VITE_*` values to the browser | `VITE_CHAIN_ID`, `VITE_API_URL`, `VITE_RPC_URL`, `VITE_WALLETCONNECT_PROJECT_ID`, `VITE_USDC_ADDRESS`. None is read by code yet. | Public only. |
| `api/.env` | The API | Read by code today: `PORT`, `PINNING_TOKEN`, `PINATA_GATEWAY`. Planned: `SIWE_DOMAIN`, `DATABASE_URL`, `SEPOLIA_RPC_URL`, `FACTORY_ADDRESS`, `DEPLOY_START_BLOCK`, `CONFIRMATIONS`, `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `USDC_ADDRESS`. | Secret. Server only. |
| `contracts/.env` | Foundry (`foundry.toml` and the deploy scripts) | `SEPOLIA_RPC_URL`, `ETHERSCAN_API_KEY`, `USDC_ADDRESS` | Secret. |

Rules:

- Nothing secret may start with `VITE_`. Vite puts every `VITE_` value into the JavaScript that anyone can read.
- The deployer key never goes in a `.env` file. It lives in Foundry's encrypted keystore.
- Run `git status` before every commit. No `.env` file should be listed.

## Scripts

Frontend (repo root):

- `npm run dev`: dev server with hot reload
- `npm run build`: type-check, then build into `dist/`
- `npm run preview`: serve the built site

API (`api/`):

- `npm run dev`: run the API with file watching, reading `api/.env`
- `npm run typecheck`: type-check without building

## Project layout

```
src/                 frontend
  pages/             Home, Explore, Campaign, Create, Dashboard, NotFound
  components/        campaign, create, dashboard, shell (nav, wallet, toasts, loader, dev tools), ui
  layout/            Layout: mounts the one persistent 3D canvas around every page
  scene/             the 3D vault: SceneCanvas, poses, money flow, carved coins
  services/          the only layer pages call; mock/ holds the fake data
  state/             wallet and toast contexts
  hooks/             React hooks for motion, drafts and transactions
  lib/               helper functions for drafts, campaign display and formatting
  styles/            tokens.css (brand values) and components.css (UI kit)
  types.ts           the shape of a campaign; mirrors the contract
api/                 the API, with its own package.json and lockfile
  src/index.ts       Hono app and server entry
  src/lib/pinata.ts  pins proof files to IPFS
contracts/           Foundry project: escrow contracts, tests and deploy scripts
```

## Rules for the code

- Pages call `src/services/index.ts` only. They never import mock data or call the chain.
- Money is whole USDC in the UI. The contract uses 6-decimal integers, and `services/` converts them.
- Colours, fonts and easing come from `src/styles/tokens.css`.
- Every pose change eases, and `prefers-reduced-motion` is respected.

The full list is in [CLAUDE.md](CLAUDE.md).

## Docs for coding agents

- **CLAUDE.md** holds the product rules and the code rules. Claude Code reads it.
- **AGENTS.md** is a copy for other coding tools that look for that file name. The two must match, so change both together.

## Status

- [x] Landing page ported to React Three Fiber
- [x] Explore, campaign page, create wizard and dashboard (mock data)
- [x] Foundry escrow contracts with tests
- [ ] Contract checks in GitHub Actions (build, tests, Slither): written, first run pending
- [ ] Deploy contracts to Sepolia (verified on Etherscan)
- [ ] Real wallet connection and Sign-In with Ethereum (the wallet is a mock)
- [ ] API: campaign routes, login sessions, database and indexer
- [ ] Frontend calls the chain and the API instead of mocks
- [ ] Frontend hosted on Vercel
- [ ] Case study

## Licence

Not yet chosen.
