// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {EscrowBase} from "./helpers/EscrowBase.sol";
import {CampaignEscrow} from "../src/CampaignEscrow.sol";

contract ClockTest is EscrowBase {
    // ---- the 30-day inactivity clock ----

    function test_clock_startsWhenTheGoalIsMet() public {
        CampaignEscrow e = activeCampaign();
        assertEq(e.lastActivity(), block.timestamp);
        assertEq(e.inactivityDeadline(), block.timestamp + 30 days);
    }

    function test_clock_requestStillAllowedAtTwentyNineDays() public {
        CampaignEscrow e = activeCampaign();
        vm.warp(block.timestamp + 30 days - 1);
        request(e, 1);
        assertStatus(e, CampaignEscrow.Status.InVote);
    }

    function test_clock_requestRefusedAtThirtyDays() public {
        CampaignEscrow e = activeCampaign();
        vm.warp(block.timestamp + 30 days);
        vm.expectRevert(CampaignEscrow.InactivityExpired.selector);
        vm.prank(creator);
        e.requestRelease(1, PROOF);
    }

    function test_clock_refundsRefusedBeforeThirtyDays() public {
        CampaignEscrow e = activeCampaign();
        vm.warp(block.timestamp + 30 days - 1);
        vm.expectRevert(CampaignEscrow.RefundsNotAllowed.selector);
        e.openRefunds();
    }

    function test_clock_refundsOpenAtThirtyDaysWithReasonInactive() public {
        CampaignEscrow e = activeCampaign();
        vm.warp(block.timestamp + 30 days);

        vm.expectEmit(false, false, false, true);
        emit CampaignEscrow.RefundsOpened(CampaignEscrow.RefundReason.Inactive, 650 * USDC);
        e.openRefunds();

        assertStatus(e, CampaignEscrow.Status.Refunding);
        assertEq(e.refundPool(), 650 * USDC);
    }

    function test_clock_releaseRestartsTheClock() public {
        CampaignEscrow e = activeCampaign();
        passMilestone(e, 1);
        uint256 releasedAt = block.timestamp;

        // 29 days after the last release, the creator can still request.
        vm.warp(releasedAt + 29 days);
        request(e, 2);
        assertStatus(e, CampaignEscrow.Status.InVote);
        // The request itself restarts the clock, so it counts from now.
        assertEq(e.inactivityDeadline(), block.timestamp + 30 days);
    }

    function test_clock_requestRestartsTheClock() public {
        CampaignEscrow e = activeCampaign();
        vm.warp(block.timestamp + 10 days);
        request(e, 1);
        assertEq(e.lastActivity(), block.timestamp);
    }

    // ---- payout address ----

    function test_payout_canChangeWhileRaising() public {
        CampaignEscrow e = createDefault();

        vm.expectEmit(false, false, false, true);
        emit CampaignEscrow.PayoutAddressChanged(payout, newPayout);
        vm.prank(creator);
        e.setPayoutAddress(newPayout);

        assertEq(e.payout(), newPayout);
    }

    /// @dev Released money goes to whichever address is set when the creator withdraws.
    function test_payout_canChangeWhileActiveAndWithdrawalGoesThere() public {
        CampaignEscrow e = activeCampaign();
        vm.prank(creator);
        e.setPayoutAddress(newPayout);
        passMilestone(e, 1);

        withdrawAll(e);
        assertEq(usdc.balanceOf(newPayout), 600 * USDC);
        assertEq(usdc.balanceOf(payout), 0);
    }

    /// @dev Money withdrawn before the change stays with the old address. The next release goes to the new one.
    function test_payout_nextReleaseAfterAChangeGoesToTheNewAddress() public {
        CampaignEscrow e = activeCampaign();
        withdrawAll(e);
        assertEq(usdc.balanceOf(payout), 350 * USDC);

        vm.prank(creator);
        e.setPayoutAddress(newPayout);
        passMilestone(e, 1);
        withdrawAll(e);

        assertEq(usdc.balanceOf(newPayout), 250 * USDC);
        assertEq(usdc.balanceOf(payout), 350 * USDC);
    }

    function test_payout_refusedDuringAVote() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        expectWrongStatus(CampaignEscrow.Status.InVote);
        vm.prank(creator);
        e.setPayoutAddress(newPayout);
    }

    function test_payout_canChangeWhileRefunding() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        vm.warp(e.deadline());
        e.openRefunds();

        vm.prank(creator);
        e.setPayoutAddress(newPayout);
        assertEq(e.payout(), newPayout);
    }

    function test_payout_canChangeWhenComplete() public {
        CampaignEscrow e = activeCampaign();
        passMilestone(e, 1);
        passMilestone(e, 2);
        passMilestone(e, 3);

        vm.prank(creator);
        e.setPayoutAddress(newPayout);
        assertEq(e.payout(), newPayout);
    }

    function test_payout_mustNotBeZero() public {
        CampaignEscrow e = createDefault();
        vm.expectRevert(CampaignEscrow.ZeroAddress.selector);
        vm.prank(creator);
        e.setPayoutAddress(address(0));
    }

    function test_payout_onlyTheCreatorCanChangeIt() public {
        CampaignEscrow e = createDefault();
        vm.expectRevert(CampaignEscrow.NotCreator.selector);
        vm.prank(backers[0]);
        e.setPayoutAddress(newPayout);
    }
}
