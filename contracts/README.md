# De-Aide contracts

These contracts hold backers' USDC. Each campaign gets its own `CampaignEscrow`, and `EscrowFactory` creates them. The rules are in the root `CLAUDE.md`, under "Product decisions".

## What is here

- `src/CampaignEscrow.sol`: one campaign. Handles pledges, milestone votes, refunds, withdrawals and the payout address.
- `src/EscrowFactory.sol`: creates campaigns and keeps the list of them.
- `test/`: unit tests for each rule, fuzz tests, a reentrancy test and an invariant test. `VoteDeadline.t.sol` covers votes that nobody closed. `RefundTiming.t.sol` covers refund claims that open refunds. `Payout.t.sol` covers withdrawals and payout addresses that reject USDC.
- `script/Deploy.s.sol`: deploys the factory to a real network. It reads `USDC_ADDRESS`.
- `script/DeployLocal.s.sol`: deploys the factory with a test USDC, for local runs.

## How money leaves

- Reaching the goal or passing a vote marks a milestone as released. It moves no money.
- The creator calls `withdraw()` to send released money to the payout address. Each release is paid once.
- Refunds go to the wallet that pledged. Each backer gets a share of the money still locked.
- Anyone can close a vote after its window ends. `claimRefund`, `withdraw`, `requestRelease`, `openRefunds` and `setPayoutAddress` close an expired vote first.
- A refund claim also opens refunds that are due: the goal was missed at the deadline, or 30 days passed with no release or request. So a backer gets their money back in one call.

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

## Continuous checks

`.github/workflows/contracts.yml` runs on every push and pull request. It runs `forge build` and `forge test`, then Slither. Slither fails the check on high-impact findings only, and skips library, test and script code.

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

## Known limitations

- A backer whose wallet cannot receive USDC cannot claim their refund. Their share stays in the contract. Nobody can move it, not even the creator. Accepted for v1.
- **Wallet splitting and creator self-backing.** The 20% cap applies to each wallet, not to each person, and the contract cannot tell which wallets belong to the same person. So one backer can split a pledge across wallets to get past the cap. The creator cannot pledge from the creator's own address, but can pledge from other wallets they control. Those pledges count toward the goal, and their votes count too. Example, with a goal of 10,000 USDC: the cap is 2,000 USDC per wallet, a vote needs at least 5,000 USDC of weight and more yes than no, and the goal needs at least five wallets. Three creator wallets with 2,000 USDC each (6,000 USDC in all) can pass every milestone vote on their own. Two other backers with 2,000 USDC each complete the goal. The creator's wallets can then pass every milestone, so the creator can withdraw all 10,000 USDC, and the two backers lose the 4,000 USDC they paid in. Accepted for v1. A full fix needs more than contract code, such as checking who owns each wallet.
