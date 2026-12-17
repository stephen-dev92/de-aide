// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {EscrowBase} from "./helpers/EscrowBase.sol";
import {CampaignEscrow} from "../src/CampaignEscrow.sol";

contract RefundsTest is EscrowBase {
    // ---- opening refunds ----

    function test_openRefunds_refusedBeforeTheDeadlineWhileRaising() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        vm.expectRevert(CampaignEscrow.RefundsNotAllowed.selector);
        e.openRefunds();
    }

    function test_openRefunds_afterDeadlineWhenGoalMissed() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 200 * USDC);
        pledge(e, backers[1], 200 * USDC);
        pledge(e, backers[2], 200 * USDC);
        vm.warp(e.deadline());

        vm.expectEmit(false, false, false, true);
        emit CampaignEscrow.RefundsOpened(CampaignEscrow.RefundReason.GoalMissed, 600 * USDC);
        e.openRefunds();

        assertStatus(e, CampaignEscrow.Status.Refunding);
        assertEq(e.refundPool(), 600 * USDC);
    }

    function test_openRefunds_refusedDuringAVote() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        expectWrongStatus(CampaignEscrow.Status.InVote);
        e.openRefunds();
    }

    function test_openRefunds_refusedWhenComplete() public {
        CampaignEscrow e = activeCampaign();
        passMilestone(e, 1);
        passMilestone(e, 2);
        passMilestone(e, 3);
        expectWrongStatus(CampaignEscrow.Status.Complete);
        e.openRefunds();
    }

    function test_openRefunds_refusedOnceAlreadyOpen() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        vm.warp(e.deadline());
        e.openRefunds();
        expectWrongStatus(CampaignEscrow.Status.Refunding);
        e.openRefunds();
    }

    // ---- claiming ----

    function test_claim_goalMissedReturnsEveryPledge() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 200 * USDC);
        pledge(e, backers[1], 200 * USDC);
        pledge(e, backers[2], 200 * USDC);
        vm.warp(e.deadline());
        e.openRefunds();

        for (uint256 i; i < 3; ++i) {
            vm.prank(backers[i]);
            e.claimRefund();
            assertEq(usdc.balanceOf(backers[i]), 200 * USDC);
        }
        assertEq(usdc.balanceOf(address(e)), 0);
    }

    function test_claim_afterFailedVoteSharesLockedMoneyProRata() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vote(e, 1, backers[0], true);
        vote(e, 1, backers[1], true);
        vm.warp(block.timestamp + 7 days);
        e.finalizeVote(1);

        // 350 went out at the goal. The 650 still locked splits 130 per 200 pledged.
        assertEq(e.refundPool(), 650 * USDC);
        for (uint256 i; i < 5; ++i) {
            assertEq(e.claimable(backers[i]), 130 * USDC);
            vm.prank(backers[i]);
            e.claimRefund();
            assertEq(usdc.balanceOf(backers[i]), 130 * USDC);
        }
        // The released 350 is still the creator's to withdraw. Only the locked 650 was refunded.
        assertEq(usdc.balanceOf(address(e)), 350 * USDC);
        assertEq(e.withdrawable(), 350 * USDC);
        assertEq(e.refundedTotal(), 650 * USDC);
    }

    function test_claim_paysTheWalletThatPledged() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        vm.warp(e.deadline());
        e.openRefunds();

        vm.expectEmit(true, false, false, true);
        emit CampaignEscrow.RefundClaimed(backers[0], 100 * USDC);
        vm.prank(backers[0]);
        e.claimRefund();
        assertEq(usdc.balanceOf(backers[0]), 100 * USDC);
    }

    function test_claim_onlyOncePerBacker() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        vm.warp(e.deadline());
        e.openRefunds();

        vm.prank(backers[0]);
        e.claimRefund();
        vm.expectRevert(CampaignEscrow.AlreadyRefunded.selector);
        vm.prank(backers[0]);
        e.claimRefund();
    }

    function test_claim_nonBackerHasNothingToClaim() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        vm.warp(e.deadline());
        e.openRefunds();

        vm.expectRevert(CampaignEscrow.NothingToRefund.selector);
        vm.prank(backers[1]);
        e.claimRefund();
    }

    function test_claim_refusedBeforeRefundsOpen() public {
        CampaignEscrow e = activeCampaign();
        expectWrongStatus(CampaignEscrow.Status.Active);
        vm.prank(backers[0]);
        e.claimRefund();
    }

    function test_claimable_isZeroAfterClaiming() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        vm.warp(e.deadline());
        e.openRefunds();

        assertEq(e.claimable(backers[0]), 100 * USDC);
        vm.prank(backers[0]);
        e.claimRefund();
        assertEq(e.claimable(backers[0]), 0);
    }

    function test_claimable_isZeroForAWalletThatNeverPledged() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);
        vm.warp(e.deadline());
        e.openRefunds();

        assertEq(e.claimable(backers[1]), 0);
    }
}
