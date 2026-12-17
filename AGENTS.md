# AGENTS.md — De-Aide frontend

De-Aide is a crowdfunding dapp: backers' money sits in a smart-contract escrow. The first milestone is released when the goal is met, and each later one only after backers approve proof of the one before (see Product decisions). This repo is the frontend (Vite + React + TypeScript + React Router + React Three Fiber) and the escrow contracts in `contracts/` (Foundry, Solidity).

## Product decisions
- Tranches are released one step ahead of the work: tranche 1 auto-releases when the
  goal is met (capped at 35% of the goal). Each later tranche unlocks after backers
  approve proof of how the PREVIOUS tranche was spent. The final tranche is a holdback
  released after a completion report. Creators never hold more than one tranche of
  unproven money.
- The word in code and UI is "milestone", not "tranche". The first milestone is the goal milestone and the last one is the final holdback. Roles come from position in the list.
- A vote passes when it reaches quorum and a majority votes yes. Quorum is half the goal, counted in the same capped weights. Proofs and the completion report use the same rule. A vote that closes without passing has failed.
- A failed vote opens refunds for everything still locked.
- If 30 days pass without the creator requesting the next release, refunds open for everything still locked. The 30 days count from the last release or request.
- An expired vote never locks money. Anyone can close a vote once its window has ended. `claimRefund`, `withdraw`, `requestRelease`, `openRefunds` and `setPayoutAddress` close an expired vote first, so the call that needs the result finishes in one step. A refund claim also opens refunds that are due: the goal was missed at the deadline, or 30 days passed with no release or request.
- Payouts are pulled. Reaching the goal or passing a vote only marks a milestone as released. The creator calls `withdraw()` to send released money to the payout address. A payout address that rejects USDC cannot block a pledge, a vote or a refund.
- Vote weight comes from each backer's contribution to the whole campaign. In any single milestone vote, one backer counts for at most 20% of the goal, however much they gave.
- Refunds go back to the wallet the money came from. Backers are told this before they pay, so they keep access to that wallet.
- Each campaign has one payout address, set when it is created. The creator can change it at any time except during a vote. Money already released is paid to whichever address is set when the creator withdraws.
- The app never asks for or shows a wallet's recovery phrase.

## Source of truth for the look
- `src/styles/tokens.css` holds every brand value (colour, font, radius, space, motion). Never hard-code a colour, font or easing in a component; add a token instead.
- `src/index.css` is the ported landing page. `src/styles/components.css` holds the shell and UI kit.
- The original design reference is `DEAIDE.html` (outside the repo). Match its tone: mature, dark, orange accent, no charity imagery.

## Architecture rules
- **UI never imports mock data or calls the chain directly.** Pages call `src/services/index.ts` only. Mocks live in `src/services/mock/`. Replacing a mock with real contract calls must not change a page.
- **Money is whole USDC in the UI.** The contract uses 6-decimal integers; convert in `services/` only.
- **Types mirror the contract.** `src/types.ts` is the contract's shape. Change it only together with the contract.
- **One persistent scene.** `Layout` mounts a single `<Canvas>`. Pages do not mount their own. A page sets the vault pose with `usePose(pose)` (`src/scene/usePose.ts`); poses are built in `src/scene/poses.ts`.
- **Motion.** Every pose change eases (damped). Respect `prefers-reduced-motion`. Pause rendering when the tab is hidden.
- **Transactions go through `runTransaction`** (`src/services/transactions.ts`). It drives the toast states: waiting for wallet, pending (with hash), confirmed, failed.
- **Wallet-gated actions** call `requireWallet(then)` from `WalletContext`. This opens the wallet modal first.

## Quality bar
- Fully responsive down to 360px. On phones the vault sits in a band above the content and never behind text.
- Real `button` and `a` elements, labelled inputs, visible focus (`--focus`), 44px minimum tap targets, WCAG AA contrast.
- Every data page has loading (skeleton), empty and error states.

## Workflow
- Dev server: `npm run dev` (port 5173 or the next free port).
- Before committing: `npm run build` must pass (it runs `tsc --noEmit`).
- Contracts: `forge build` and `forge test` must pass before committing contract changes. Run them in `contracts/`. CI runs them and Slither on every push and pull request.
- Check each page at desktop width and at 360px before committing.
- Commit messages: imperative summary, then a short body on why.

## Out of scope for now
- Real wallets, WalletConnect projects and SIWE verification (the mock only builds the message).
- When real wallets are connected, re-add these four packages to package.json: `wagmi`, `viem`, `@rainbow-me/rainbowkit` and `@tanstack/react-query`. `wagmi` needs `viem` and `@tanstack/react-query` as peer dependencies, and `@rainbow-me/rainbowkit` needs all three others. They were removed while the wallet is still a mock, because nothing in `src/` imported them.
- Deploying the contracts to Sepolia. It needs a separate go-ahead.
