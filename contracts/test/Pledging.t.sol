// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {EscrowBase} from "./helpers/EscrowBase.sol";
import {CampaignEscrow} from "../src/CampaignEscrow.sol";

contract PledgingTest is EscrowBase {
    function test_contribute_recordsPledgeAndMovesUsdc() public {
        CampaignEscrow e = createDefault();
        fund(e, backers[0], 100 * USDC);

        vm.expectEmit(true, false, false, true);
        emit CampaignEscrow.Contributed(backers[0], 100 * USDC);
        vm.prank(backers[0]);
        e.contribute(100 * USDC);

        assertEq(e.pledged(backers[0]), 100 * USDC);
        assertEq(e.totalPledged(), 100 * USDC);
        assertEq(e.backerCount(), 1);
        assertEq(usdc.balanceOf(address(e)), 100 * USDC);
        assertStatus(e, CampaignEscrow.Status.Raising);
    }

    function test_contribute_sameBackerAddsUpWithoutCountingTwice() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        pledge(e, backers[0], 50 * USDC);

        assertEq(e.pledged(backers[0]), 150 * USDC);
        assertEq(e.totalPledged(), 150 * USDC);
        assertEq(e.backerCount(), 1);
    }

    function test_contribute_zeroAmountReverts() public {
        CampaignEscrow e = createDefault();
        vm.expectRevert(CampaignEscrow.ZeroAmount.selector);
        vm.prank(backers[0]);
        e.contribute(0);
    }

    function test_contribute_creatorCannotPledge() public {
        CampaignEscrow e = createDefault();
        fund(e, creator, 100 * USDC);
        vm.expectRevert(CampaignEscrow.CreatorCannotPledge.selector);
        vm.prank(creator);
        e.contribute(100 * USDC);
    }

    function test_contribute_refusedAtTheDeadline() public {
        CampaignEscrow e = createDefault();
        fund(e, backers[0], 100 * USDC);
        vm.warp(e.deadline());
        vm.expectRevert(CampaignEscrow.DeadlinePassed.selector);
        vm.prank(backers[0]);
        e.contribute(100 * USDC);
    }

    function test_contribute_acceptedOneSecondBeforeTheDeadline() public {
        CampaignEscrow e = createDefault();
        fund(e, backers[0], 100 * USDC);
        vm.warp(e.deadline() - 1);
        vm.prank(backers[0]);
        e.contribute(100 * USDC);
        assertEq(e.totalPledged(), 100 * USDC);
    }

    function test_contribute_refusesOverfunding() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 999 * USDC);
        fund(e, backers[1], 2 * USDC);
        vm.expectRevert(CampaignEscrow.ExceedsGoal.selector);
        vm.prank(backers[1]);
        e.contribute(2 * USDC);
    }

    function test_contribute_goalNeedsFiveBackers() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 250 * USDC);
        pledge(e, backers[1], 250 * USDC);
        pledge(e, backers[2], 250 * USDC);
        fund(e, backers[3], 250 * USDC);

        vm.expectRevert(CampaignEscrow.NeedMoreBackers.selector);
        vm.prank(backers[3]);
        e.contribute(250 * USDC);
        assertStatus(e, CampaignEscrow.Status.Raising);
    }

    function test_contribute_fifthBackerMeetsGoalAndReleasesMilestoneZero() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 250 * USDC);
        pledge(e, backers[1], 250 * USDC);
        pledge(e, backers[2], 250 * USDC);
        pledge(e, backers[3], 200 * USDC);
        fund(e, backers[4], 50 * USDC);

        vm.expectEmit(true, false, false, true);
        emit CampaignEscrow.MilestoneReleased(0, 350 * USDC);
        vm.prank(backers[4]);
        e.contribute(50 * USDC);

        assertStatus(e, CampaignEscrow.Status.Active);
        assertEq(e.totalPledged(), GOAL);
        assertEq(e.backerCount(), 5);
        assertEq(e.releasedTotal(), 350 * USDC);
        assertEq(e.withdrawable(), 350 * USDC);
        assertEq(e.nextMilestone(), 1);
        assertEq(e.lastActivity(), block.timestamp);
        // Reaching the goal sends nothing. The creator withdraws the 350 when ready.
        assertEq(usdc.balanceOf(payout), 0);
        assertEq(usdc.balanceOf(address(e)), GOAL);
    }

    function test_contribute_refusedOnceActive() public {
        CampaignEscrow e = activeCampaign();
        fund(e, backers[5], 1 * USDC);
        expectWrongStatus(CampaignEscrow.Status.Active);
        vm.prank(backers[5]);
        e.contribute(1 * USDC);
    }

    function test_contribute_needsAllowanceAndBalance() public {
        CampaignEscrow e = createDefault();
        usdc.mint(backers[0], 50 * USDC);
        vm.startPrank(backers[0]);
        usdc.approve(address(e), 100 * USDC);
        vm.expectRevert();
        e.contribute(100 * USDC);
        vm.stopPrank();
    }

    // ---- vote weight ----

    function test_pledgeWeight_cappedAtTwentyPercentOfGoal() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 300 * USDC);

        assertEq(e.pledged(backers[0]), 300 * USDC);
        assertEq(e.weightCap(), 200 * USDC);
        assertEq(e.pledgeWeight(backers[0]), 200 * USDC);
        assertEq(e.quorumThreshold(), 500 * USDC);
    }

    function test_pledgeWeight_exactlyAtCapIsUnchanged() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 200 * USDC);
        pledge(e, backers[1], 199 * USDC);
        assertEq(e.pledgeWeight(backers[0]), 200 * USDC);
        assertEq(e.pledgeWeight(backers[1]), 199 * USDC);
    }

    function test_pledgeWeight_zeroForNonBacker() public {
        CampaignEscrow e = createDefault();
        assertEq(e.pledgeWeight(backers[7]), 0);
    }
}
