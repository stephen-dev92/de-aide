// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {EscrowBase} from "./helpers/EscrowBase.sol";
import {CampaignEscrow} from "../src/CampaignEscrow.sol";

/// @dev A refund claim opens refunds that are due, so no backer waits for someone else to call
///      openRefunds. A claim that is not yet due is refused, and a refused claim changes nothing.
contract RefundTimingTest is EscrowBase {
    // ---- a claim opens refunds that are due ----

    function test_claim_opensRefundsWhenTheGoalWasMissedAtTheDeadline() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 200 * USDC);
        pledge(e, backers[1], 200 * USDC);
        vm.warp(e.deadline());

        vm.expectEmit(false, false, false, true);
        emit CampaignEscrow.RefundsOpened(CampaignEscrow.RefundReason.GoalMissed, 400 * USDC);
        vm.prank(backers[0]);
        e.claimRefund();

        assertStatus(e, CampaignEscrow.Status.Refunding);
        assertEq(e.refundPool(), 400 * USDC);
        assertEq(usdc.balanceOf(backers[0]), 200 * USDC);
    }

    function test_claim_opensRefundsAfterThirtyIdleDays() public {
        CampaignEscrow e = activeCampaign();
        vm.warp(block.timestamp + 30 days);

        vm.expectEmit(false, false, false, true);
        emit CampaignEscrow.RefundsOpened(CampaignEscrow.RefundReason.Inactive, 650 * USDC);
        vm.prank(backers[0]);
        e.claimRefund();

        assertStatus(e, CampaignEscrow.Status.Refunding);
        assertEq(usdc.balanceOf(backers[0]), 130 * USDC);
    }

    function test_claim_everyBackerCanClaimAfterTheFirstClaimOpenedRefunds() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 200 * USDC);
        pledge(e, backers[1], 300 * USDC);
        pledge(e, backers[2], 100 * USDC);
        vm.warp(e.deadline());

        for (uint256 i; i < 3; ++i) {
            vm.prank(backers[i]);
            e.claimRefund();
        }

        assertEq(usdc.balanceOf(backers[0]), 200 * USDC);
        assertEq(usdc.balanceOf(backers[1]), 300 * USDC);
        assertEq(usdc.balanceOf(backers[2]), 100 * USDC);
        assertEq(usdc.balanceOf(address(e)), 0);
    }

    // ---- claims that are not yet due ----

    function test_claim_refusedOneSecondBeforeTheDeadlineWhileRaising() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        vm.warp(e.deadline() - 1);

        expectWrongStatus(CampaignEscrow.Status.Raising);
        vm.prank(backers[0]);
        e.claimRefund();

        assertStatus(e, CampaignEscrow.Status.Raising);
    }

    function test_claim_refusedBeforeThirtyIdleDays() public {
        CampaignEscrow e = activeCampaign();
        vm.warp(block.timestamp + 30 days - 1);

        expectWrongStatus(CampaignEscrow.Status.Active);
        vm.prank(backers[0]);
        e.claimRefund();

        assertStatus(e, CampaignEscrow.Status.Active);
    }

    function test_claim_aReleaseRestartsTheIdleClock() public {
        CampaignEscrow e = activeCampaign();
        passMilestone(e, 1);
        vm.warp(block.timestamp + 29 days);

        expectWrongStatus(CampaignEscrow.Status.Active);
        vm.prank(backers[0]);
        e.claimRefund();

        assertStatus(e, CampaignEscrow.Status.Active);
    }

    // ---- a refused claim changes nothing ----

    function test_claim_nonBackerCannotOpenRefundsByClaimingAfterTheDeadline() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        vm.warp(e.deadline());

        vm.expectRevert(CampaignEscrow.NothingToRefund.selector);
        vm.prank(backers[1]);
        e.claimRefund();

        assertStatus(e, CampaignEscrow.Status.Raising);
    }

    function test_claim_nonBackerCannotOpenIdleRefundsByClaiming() public {
        CampaignEscrow e = activeCampaign();
        vm.warp(block.timestamp + 30 days);

        vm.expectRevert(CampaignEscrow.NothingToRefund.selector);
        vm.prank(backers[7]);
        e.claimRefund();

        assertStatus(e, CampaignEscrow.Status.Active);
    }

    // ---- whatever the amount and the timing, a due claim pays ----

    /// @dev One backer pledges part of the goal. Before the deadline the claim is refused. From the
    ///      deadline on, the first claim opens refunds and pays the whole pledge, in one call.
    function testFuzz_claim_paysTheWholePledgeFromTheDeadlineOn(uint256 amount, uint256 waited) public {
        amount = bound(amount, 1 * USDC, 999 * USDC);
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], amount);
        vm.warp(block.timestamp + bound(waited, 0, 120 days));

        if (block.timestamp < e.deadline()) {
            expectWrongStatus(CampaignEscrow.Status.Raising);
            vm.prank(backers[0]);
            e.claimRefund();
            assertStatus(e, CampaignEscrow.Status.Raising);
        } else {
            vm.prank(backers[0]);
            e.claimRefund();
            assertStatus(e, CampaignEscrow.Status.Refunding);
            assertEq(usdc.balanceOf(backers[0]), amount);
            assertEq(usdc.balanceOf(address(e)), 0);
        }
    }

    /// @dev Five backers reach the goal. Before 30 idle days the claim is refused. From then on the
    ///      first claim opens the idle refunds and pays the backer's share of the locked money.
    function testFuzz_claim_paysTheShareFromThirtyIdleDaysOn(uint256 waited) public {
        CampaignEscrow e = activeCampaign();
        vm.warp(block.timestamp + bound(waited, 0, 90 days));

        if (block.timestamp < e.inactivityDeadline()) {
            expectWrongStatus(CampaignEscrow.Status.Active);
            vm.prank(backers[0]);
            e.claimRefund();
            assertStatus(e, CampaignEscrow.Status.Active);
        } else {
            vm.prank(backers[0]);
            e.claimRefund();
            assertStatus(e, CampaignEscrow.Status.Refunding);
            assertEq(usdc.balanceOf(backers[0]), 130 * USDC);
        }
    }
}
