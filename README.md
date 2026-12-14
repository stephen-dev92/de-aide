# De-Aide

**Funding that waits for proof.**

De-Aide ("decentralized assistance") is a crowdfunding app where backers' money is held in a smart-contract escrow and released to the creator one milestone at a time, only when backers vote yes. No middleman, not even the platform.

This repository currently contains the **landing page**: a scroll-driven 3D product site built with React Three Fiber. The escrow contracts and the full dapp come next.

## How the escrow is meant to work

- **Vault, not wallet.** Pledges go into the campaign's smart contract. The creator can see them; nobody can spend them yet.
- **Milestones up front.** The creator splits the goal into tranches before any money moves. Each tranche is locked on its own.
- **Backer votes.** The creator posts proof (an IPFS link). Backers vote, weighted by what they gave. A passed vote releases one tranche.
- **Refunds.** A failed vote, or 30 days of creator silence, opens refunds for everything still locked. Refunds use a pull pattern (`claimRefund()`), so no loop over backers.
- **Stablecoin pledges.** Contributions are in USDC to avoid price swings.
- **Login = wallet.** Connect a wallet to pledge or vote. Sign-In with Ethereum is planned only for off-chain data such as profiles and creator updates. Users are pseudonymous.

## The landing page

The vault is three glossy slabs (one per tranche) with coins spiralling into a slot. Scrolling drives six scenes: hero, vault, milestone split, backer vote, release, and call to action.

Built-in behaviour:
- cursor parallax and bloom (desktop only)
- pixel ratio capped (2 on desktop, 1.5 on mobile)
- respects `prefers-reduced-motion`
- falls back to a CSS glow when WebGL 2 is unavailable
- the loader never traps the user (9-second timeout)
- rendering pauses when the tab is hidden

## Tech stack

| Layer | Now | Planned |
| --- | --- | --- |
| Landing page | Vite 5, React 18, TypeScript, Three.js 0.170, React Three Fiber 8, drei 9, @react-three/postprocessing 2 | — |
| Contracts | — | Solidity, Foundry (unit, fuzz and invariant tests), Slither, OpenZeppelin SafeERC20 and ReentrancyGuard |
| dApp | — | wagmi, viem, RainbowKit |
| Deploy | — | Sepolia testnet (verified on Etherscan), frontend on Vercel |

## Getting started

Requirements: Node.js 18 or newer and npm.

```bash
git clone https://github.com/stephen-dev92/de-aide.git
cd de-aide
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

Other scripts:

```bash
npm run build     # type-check, then production build into dist/
npm run preview   # serve the production build locally
```

## Project structure

```
index.html                 HTML shell, fonts, favicon
src/
  main.tsx                 React entry point
  App.tsx                  page layout, loader, scroll and reveal wiring
  index.css                global styles (ported from the original page)
  components/
    Nav.tsx                top navigation and wallet button (demo)
    Hero.tsx               hero copy and rotating pledge ticker
    Chapter.tsx            full-height scroll section wrapper
    VoteBox.tsx            sample vote card
    Loader.tsx             progress overlay
  scene/
    Vault.tsx              the 3D vault: slabs, coins, vote particles, rings, dust
    progress.ts            scroll keyframes (one per section) and sampling
    env.ts                 pointer state, small-screen and reduced-motion checks
public/
  logo-mark.png            hexagon logo mark (nav and favicon)
  favicon-512.png          larger icon for touch devices
```

### Editing the scroll choreography

Scene keyframes live in the `K` object in `src/scene/progress.ts`. Each array has one value per section, in the order of the `data-i` attributes in `App.tsx`. Values are damped toward their targets every frame, so changes blend smoothly.

## Status

- [x] Landing page ported to React Three Fiber
- [ ] Foundry escrow contracts with tests
- [ ] Deploy contracts to Sepolia
- [ ] Campaign page, create-campaign flow, "My pledges" dashboard
- [ ] Case study

## Licence

Not yet chosen.
