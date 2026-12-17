# De-Aide contracts

These contracts hold backers' USDC. Each campaign gets its own `CampaignEscrow`, and `EscrowFactory` creates them. The rules are in the root `CLAUDE.md`, under "Product decisions".

## What is here

- `src/CampaignEscrow.sol`: one campaign. Handles pledges, milestone votes, refunds and the payout address.
- `src/EscrowFactory.sol`: creates campaigns and keeps the list of them.
- `test/`: unit tests for each rule, fuzz tests, a reentrancy test and an invariant test.
- `script/Deploy.s.sol`: deploys the factory to a real network. It reads `USDC_ADDRESS`.
- `script/DeployLocal.s.sol`: deploys the factory with a test USDC, for local runs.

## Setup

You need Foundry (`forge`, `cast` and `anvil`). The two libraries are git submodules in `lib/`, pinned to:

- OpenZeppelin Contracts v5.6.1
- forge-std v1.18.0

Each library is a shallow git submodule. It holds only the pinned release, not the full history, so the download is small.

After you clone the repo, run this from the repo root:

```bash
git submodule update --init
```

Do not add `--recursive`. The OpenZeppelin repo has its own nested test libraries. The build does not need them, and they make the download bigger.

## Commands

Run these from the `contracts/` folder:

```bash
forge build
forge test
forge coverage
forge snapshot
forge script script/DeployLocal.s.sol
```

The last command simulates a local deployment. It sends nothing, because `--broadcast` is not given.

## Settings

Copy `.env.example` to `.env` and fill in the values. Never commit `.env`. The names are:

- `SEPOLIA_RPC_URL`: the Sepolia network address. It may contain a key, so keep it private.
- `ETHERSCAN_API_KEY`: used to verify contracts on Etherscan.
- `USDC_ADDRESS`: the USDC token address on the network you deploy to.

## Deploying (not run yet)

Deploying spends test ETH on Sepolia, so it waits for an explicit go-ahead.

1. Store the deployer key in Foundry's encrypted keystore. The key is typed into your terminal and never saved in a file:

   ```bash
   cast wallet import deployer --interactive
   ```

2. Deploy the factory to Sepolia:

   ```bash
   forge script script/Deploy.s.sol --rpc-url sepolia --account deployer --broadcast
   ```
