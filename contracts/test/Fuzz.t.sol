// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {EscrowBase} from "./helpers/EscrowBase.sol";
import {CampaignEscrow} from "../src/CampaignEscrow.sol";

/// @dev Random inputs for the rules with many possible values: splits, pledges, votes, timing and
///      refunds. Each property is a rule from CLAUDE.md "Product decisions".
contract FuzzTest is EscrowBase {
    uint256 internal constant MIN_GOAL = 100 * USDC;
    uint256 internal constant MAX_GOAL = 1_000_000 * USDC;

    // ---- milestone split ----

    function testFuzz_firstMilestoneUpToThirtyFivePercentIsAccepted(uint256 goalSeed, uint256 firstSeed) public {
        uint256 goal = bound(goalSeed, MIN_GOAL, MAX_GOAL);
        uint256 first = bound(firstSeed, USDC, goal * 3_500 / 10_000);
        uint256[] memory amounts = new uint256[](2);
        amounts[0] = first;
        amounts[1] = goal - first;

        CampaignEscrow e = create(goal, uint64(block.timestamp + 1 days), payout, amounts);

        assertEq(e.milestone(0).amount, first);
        assertEq(e.quorumThreshold(), goal * 5_000 / 10_000);
        assertEq(e.weightCap(), goal * 2_000 / 10_000);
    }

    function testFuzz_firstMilestoneAboveThirtyFivePercentIsRefused(uint256 goalSeed, uint256 firstSeed) public {
        uint256 goal = bound(goalSeed, MIN_GOAL, MAX_GOAL);
        uint256 first = bound(firstSeed, goal * 3_500 / 10_000 + 1, goal - USDC);
        uint256[] memory amounts = new uint256[](2);
        amounts[0] = first;
        amounts[1] = goal - first;

        vm.expectRevert(CampaignEscrow.FirstMilestoneTooLarge.selector);
        create(goal, uint64(block.timestamp + 1 days), payout, amounts);
    }

    // ---- pledges ----

    function testFuzz_pledgeWeightIsThePledgeCappedAtTwentyPercent(uint256 amount) public {
        CampaignEscrow e = createDefault();
        amount = bound(amount, 1, GOAL - 1);
        pledge(e, backers[0], amount);

        uint256 cap = GOAL * 2_000 / 10_000;
        uint256 expected = amount < cap ? amount : cap;
        assertEq(e.pledgeWeight(backers[0]), expected);
        assertLe(e.pledgeWeight(backers[0]), e.weightCap());
    }

    function testFuzz_totalNeverPassesTheGoal(uint256[8] memory raw) public {
        CampaignEscrow e = createDefault();
        for (uint256 i; i < 8; ++i) {
            uint256 amount = bound(raw[i], 1, 400 * USDC);
            fund(e, backers[i], amount);
            vm.prank(backers[i]);
            try e.contribute(amount) {} catch {}
        }

        assertLe(e.totalPledged(), GOAL);
        if (e.status() == CampaignEscrow.Status.Active) {
            assertEq(e.totalPledged(), GOAL);
            assertGe(e.backerCount(), 5);
        } else {
            assertEq(uint256(e.status()), uint256(CampaignEscrow.Status.Raising));
            assertLt(e.totalPledged(), GOAL);
        }
    }

    // ---- voting ----

    /// @dev Five backers at 200 USDC each (weight 200). Two bits per backer: 1 = yes, 2 = no, else abstain.
    function testFuzz_voteOutcomeFollowsQuorumAndMajority(uint16 choices) public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);

        uint256 yes;
        uint256 no;
        for (uint256 i; i < 5; ++i) {
            uint256 choice = (uint256(choices) >> (2 * i)) & 3;
            if (choice == 1) {
                vote(e, 1, backers[i], true);
                yes += 200 * USDC;
            } else if (choice == 2) {
                vote(e, 1, backers[i], false);
                no += 200 * USDC;
            }
        }

        vm.warp(block.timestamp + 7 days);
        e.finalizeVote(1);

        bool passes = yes + no >= GOAL / 2 && yes > no;
        if (passes) {
            assertStatus(e, CampaignEscrow.Status.Active);
            assertEq(e.nextMilestone(), 2);
        } else {
            assertStatus(e, CampaignEscrow.Status.Refunding);
        }
    }

    // ---- clock ----

    function testFuzz_clockDecidesBetweenRequestAndRefunds(uint256 elapsed) public {
        elapsed = bound(elapsed, 0, 90 days);
        CampaignEscrow e = activeCampaign();
        vm.warp(block.timestamp + elapsed);

        if (elapsed < 30 days) {
            request(e, 1);
            assertStatus(e, CampaignEscrow.Status.InVote);
        } else {
            vm.expectRevert(CampaignEscrow.InactivityExpired.selector);
            vm.prank(creator);
            e.requestRelease(1, PROOF);

            e.openRefunds();
            assertStatus(e, CampaignEscrow.Status.Refunding);
        }
    }

    // ---- refunds ----

    /// @dev Goal missed: refunds return every pledge in full, because the pool is the whole total.
    function testFuzz_goalMissedRefundsReturnEveryPledgeExactly(uint256[5] memory raw) public {
        CampaignEscrow e = createDefault();
        uint256[5] memory p;
        for (uint256 i; i < 5; ++i) {
            p[i] = bound(raw[i], 1, 199 * USDC);
            pledge(e, backers[i], p[i]);
        }
        vm.warp(e.deadline());
        e.openRefunds();
        assertEq(e.refundPool(), e.totalPledged());

        for (uint256 i; i < 5; ++i) {
            vm.prank(backers[i]);
            e.claimRefund();
            assertEq(usdc.balanceOf(backers[i]), p[i]);
        }
        assertEq(usdc.balanceOf(address(e)), 0);
    }

    /// @dev Goal met, then the first vote fails: the 650 still locked splits pro-rata by pledge.
    function testFuzz_lockedMoneySplitsProRata(uint256[4] memory raw) public {
        CampaignEscrow e = createDefault();
        uint256[5] memory p;
        uint256 sum;
        for (uint256 i; i < 4; ++i) {
            p[i] = bound(raw[i], 1, 190 * USDC);
            sum += p[i];
        }
        p[4] = GOAL - sum; // sum is at most 760 USDC, so p[4] is at least 240 USDC
        for (uint256 i; i < 5; ++i) {
            pledge(e, backers[i], p[i]);
        }
        assertStatus(e, CampaignEscrow.Status.Active);

        // Nobody votes, so quorum is missed and the money still locked goes to refunds.
        request(e, 1);
        vm.warp(block.timestamp + 7 days);
        e.finalizeVote(1);
        assertStatus(e, CampaignEscrow.Status.Refunding);

        uint256 pool = e.refundPool();
        assertEq(pool, 650 * USDC);
        uint256 paid;
        for (uint256 i; i < 5; ++i) {
            uint256 expected = p[i] * pool / GOAL;
            assertEq(e.claimable(backers[i]), expected);
            vm.prank(backers[i]);
            e.claimRefund();
            paid += expected;
        }
        assertLe(paid, pool);
        // The 350 of milestone 0 is still in the contract, waiting for the creator to withdraw it.
        assertEq(usdc.balanceOf(address(e)), GOAL - paid);
    }
}
