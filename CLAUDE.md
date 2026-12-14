# CLAUDE.md — De-Aide frontend

De-Aide is a crowdfunding dapp: backers' money sits in a smart-contract escrow and is released per milestone only when backers vote yes. This repo is the frontend (Vite + React + TypeScript + React Router + React Three Fiber). Contracts live elsewhere (not yet written).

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
- Check each page at desktop width and at 360px before committing.
- Commit messages: imperative summary, then a short body on why.

## Out of scope for now
- Real wallets, WalletConnect projects and SIWE verification (the mock only builds the message).
- Smart contracts and the Sepolia deployment.
