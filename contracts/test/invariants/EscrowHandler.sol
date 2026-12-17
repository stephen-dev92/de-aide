// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {CampaignEscrow} from "../../src/CampaignEscrow.sol";
import {EscrowFactory} from "../../src/EscrowFactory.sol";
import {MockUSDC} from "../mocks/MockUSDC.sol";

/// @dev The fuzzer calls these in random order. Each one acts as a backer, the creator or anyone,
///      and swallows refusals so the run keeps going. The invariant tests check the money after
///      every step. Reads that the next call depends on are made before `vm.prank`, so the prank
///      reaches the call it is meant for.
contract EscrowHandler is Test {
    uint256 internal constant USDC = 1e6;
    uint256 internal constant GOAL = 1_000 * USDC;

    MockUSDC public usdc;
    CampaignEscrow public escrow;
    address public creator;
    address public payout;
    address public payoutA;
    address public payoutB;
    address[] public actors;

    constructor() {
        vm.warp(1_700_000_000);
        creator = makeAddr("creator");
        payout = makeAddr("payout");
        payoutA = makeAddr("payoutA");
        payoutB = makeAddr("payoutB");

        MockUSDC token = new MockUSDC();
        usdc = token;
        EscrowFactory factory = new EscrowFactory(IERC20(address(token)));

        uint256[] memory amounts = new uint256[](4);
        amounts[0] = 350 * USDC;
        amounts[1] = 250 * USDC;
        amounts[2] = 250 * USDC;
        amounts[3] = 150 * USDC;
        address campaignPayout = payout;
        // Short deadline, so goal-missed refunds are reachable within a random run.
        uint64 deadline = uint64(block.timestamp + 30 days);
        vm.prank(creator);
        escrow = CampaignEscrow(factory.createCampaign(GOAL, deadline, campaignPayout, amounts));

        for (uint256 i; i < 8; ++i) {
            address who = makeAddr(string.concat("actor", vm.toString(i)));
            actors.push(who);
            token.mint(who, 10_000 * USDC);
            vm.prank(who);
            token.approve(address(escrow), type(uint256).max);
        }
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    /// @dev Up to six backers pledge in a row, so the goal can be reached within a short run.
    ///      A quarter of the time a backer pledges exactly what is left; otherwise at most a third
    ///      of what is left, so the goal stays reachable for the backers after them.
    function pledge(uint256 seed) external {
        uint256 rounds = 1 + seed % 6;
        for (uint256 j; j < rounds; ++j) {
            uint256 s = uint256(keccak256(abi.encode(seed, j)));
            address who = actors[s % actors.length];
            uint256 left = GOAL - escrow.totalPledged();
            if (left == 0) break;
            uint256 amount = s % 4 == 0 ? left : bound(s >> 8, 1, left / 3 + 1);
            vm.prank(who);
            try escrow.contribute(amount) {} catch {}
        }
    }

    function requestNext() external {
        uint256 i = escrow.nextMilestone();
        vm.prank(creator);
        try escrow.requestRelease(i, "bafy-proof") {} catch {}
    }

    /// @dev Every backer gets a chance to vote on the open milestone. About a third abstain, and
    ///      most of the rest vote yes, so some votes pass and some fail.
    function castVote(uint256 seed) external {
        uint256 i = escrow.nextMilestone();
        for (uint256 k; k < actors.length; ++k) {
            uint256 s = uint256(keccak256(abi.encode(seed, k)));
            if (s % 3 == 0) continue;
            bool yes = (s >> 8) % 5 != 0;
            vm.prank(actors[k]);
            try escrow.vote(i, yes) {} catch {}
        }
    }

    function finalize() external {
        uint256 i = escrow.nextMilestone();
        try escrow.finalizeVote(i) {} catch {}
    }

    function tryOpenRefunds() external {
        try escrow.openRefunds() {} catch {}
    }

    function claim(uint256 actorSeed) external {
        address who = _actor(actorSeed);
        vm.prank(who);
        try escrow.claimRefund() {} catch {}
    }

    /// @dev The creator moves whatever has been released to the payout address.
    function withdrawFunds() external {
        vm.prank(creator);
        try escrow.withdraw() {} catch {}
    }

    function changePayout(uint256 seed) external {
        address next = seed % 2 == 0 ? payoutA : payoutB;
        vm.prank(creator);
        try escrow.setPayoutAddress(next) {} catch {}
    }

    function advanceTime(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 1 hours, 10 days));
    }

    function _actor(uint256 seed) internal view returns (address) {
        return actors[seed % actors.length];
    }
}
