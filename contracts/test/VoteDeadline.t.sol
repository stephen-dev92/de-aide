// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {EscrowBase} from "./helpers/EscrowBase.sol";
import {CampaignEscrow} from "../src/CampaignEscrow.sol";

/// @dev A vote that closes with nobody calling finalizeVote must not lock money. Anyone can close it.
///      claimRefund, withdraw, requestRelease, openRefunds and setPayoutAddress each close an expired
///      vote first, so the call that needs the result can finish the job in one step.
contract VoteDeadlineTest is EscrowBase {
    address internal stranger = makeAddr("stranger");

    /// @dev Backers 0-2 vote no on milestone 1. Quorum is met and no is the majority, so it fails.
    ///      The window then closes. Nobody closes it.
    function _failedVoteAfterDeadline() internal returns (CampaignEscrow e) {
        e = activeCampaign();
        request(e, 1);
        vote(e, 1, backers[0], false);
        vote(e, 1, backers[1], false);
        vote(e, 1, backers[2], false);
        vm.warp(block.timestamp + 7 days);
    }

    /// @dev Backers 0-2 vote yes on milestone 1, so it passes once it is closed. The window then
    ///      closes. Nobody closes it.
    function _passedVoteAfterDeadline() internal returns (CampaignEscrow e) {
        e = activeCampaign();
        request(e, 1);
        vote(e, 1, backers[0], true);
        vote(e, 1, backers[1], true);
        vote(e, 1, backers[2], true);
        vm.warp(block.timestamp + 7 days);
    }

    // ---- a failed vote that nobody closed ----

    function test_failedVote_backerRefundsInOneCall() public {
        CampaignEscrow e = _failedVoteAfterDeadline();

        vm.prank(backers[3]);
        e.claimRefund();

        assertStatus(e, CampaignEscrow.Status.Refunding);
        assertEq(usdc.balanceOf(backers[3]), 130 * USDC);
    }

    function test_failedVote_anyoneOpensRefundsInOneCall() public {
        CampaignEscrow e = _failedVoteAfterDeadline();

        vm.prank(stranger);
        e.openRefunds();

        assertStatus(e, CampaignEscrow.Status.Refunding);
        assertEq(e.refundPool(), 650 * USDC);
    }

    function test_failedVote_withdrawPaysTheReleasedMilestoneAndClosesTheVote() public {
        CampaignEscrow e = _failedVoteAfterDeadline();

        withdrawAll(e);

        assertStatus(e, CampaignEscrow.Status.Refunding);
        assertEq(usdc.balanceOf(payout), 350 * USDC);
    }

    function test_failedVote_requestReleaseIsRefusedAndRefundsStillWork() public {
        CampaignEscrow e = _failedVoteAfterDeadline();

        // The request closes the vote, sees that refunds are open, and refuses. The refusal undoes
        // the close, which is fine: the refund call below closes it again.
        expectWrongStatus(CampaignEscrow.Status.Refunding);
        vm.prank(creator);
        e.requestRelease(2, PROOF);

        vm.prank(backers[0]);
        e.claimRefund();
        assertEq(usdc.balanceOf(backers[0]), 130 * USDC);
    }

    function test_failedVote_payoutChangeClosesTheVoteFirst() public {
        CampaignEscrow e = _failedVoteAfterDeadline();

        vm.prank(creator);
        e.setPayoutAddress(newPayout);

        assertStatus(e, CampaignEscrow.Status.Refunding);
        assertEq(e.payout(), newPayout);
    }

    // ---- a passed vote that nobody closed ----

    function test_passedVote_creatorWithdrawPaysEverythingInOneCall() public {
        CampaignEscrow e = _passedVoteAfterDeadline();

        withdrawAll(e);

        assertStatus(e, CampaignEscrow.Status.Active);
        assertEq(e.nextMilestone(), 2);
        assertEq(usdc.balanceOf(payout), 600 * USDC);
    }

    function test_passedVote_requestReleaseClosesItAndOpensTheNextVote() public {
        CampaignEscrow e = _passedVoteAfterDeadline();

        vm.prank(creator);
        e.requestRelease(2, PROOF);

        assertStatus(e, CampaignEscrow.Status.InVote);
        assertEq(e.nextMilestone(), 2);
        assertEq(e.releasedTotal(), 600 * USDC);
        assertEq(uint256(e.milestone(1).status), uint256(CampaignEscrow.MilestoneStatus.Released));
        assertEq(uint256(e.milestone(2).status), uint256(CampaignEscrow.MilestoneStatus.InVote));
    }

    function test_passedVote_backerClaimIsRefusedAndTheVoteStaysOpenForAnyone() public {
        CampaignEscrow e = _passedVoteAfterDeadline();

        // A passed vote never refunds. The claim closes the vote, sees it passed, and refuses.
        // The refusal undoes the close, so the vote is still open for anyone to close.
        expectWrongStatus(CampaignEscrow.Status.Active);
        vm.prank(backers[3]);
        e.claimRefund();
        assertStatus(e, CampaignEscrow.Status.InVote);

        vm.prank(stranger);
        e.finalizeVote(1);
        assertStatus(e, CampaignEscrow.Status.Active);
    }

    function test_passedVote_openRefundsIsRefusedAndLeavesTheVoteOpen() public {
        CampaignEscrow e = _passedVoteAfterDeadline();

        expectWrongStatus(CampaignEscrow.Status.Active);
        e.openRefunds();
        assertStatus(e, CampaignEscrow.Status.InVote);
    }

    function test_passedVote_payoutChangeClosesItFirst() public {
        CampaignEscrow e = _passedVoteAfterDeadline();

        vm.prank(creator);
        e.setPayoutAddress(newPayout);

        assertStatus(e, CampaignEscrow.Status.Active);
        assertEq(e.nextMilestone(), 2);
    }

    // ---- closing a vote directly ----

    function test_finalize_anyoneCanCloseAVoteAfterItsWindow() public {
        CampaignEscrow e = _passedVoteAfterDeadline();

        vm.prank(stranger);
        e.finalizeVote(1);

        assertStatus(e, CampaignEscrow.Status.Active);
        assertEq(e.nextMilestone(), 2);
    }

    function test_finalize_strangerCannotCloseAVoteEarly() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vote(e, 1, backers[0], true);
        vote(e, 1, backers[1], true);
        vote(e, 1, backers[2], true);

        vm.expectRevert(CampaignEscrow.VoteStillOpen.selector);
        vm.prank(stranger);
        e.finalizeVote(1);
    }

    // ---- whatever the votes, money moves after the deadline ----

    /// @dev Five backers vote at random (yes, no or abstain). The window closes after a random extra
    ///      delay. One caller, chosen at random, makes one call. Afterwards the vote is closed, and
    ///      the money has moved: refunds for the locked part if the vote failed, or the creator's
    ///      withdrawal of the released part if it passed. Nothing stays locked.
    function testFuzz_expiredVote_moneyMovesWhateverTheVotesAndCaller(uint256 votes, uint32 lateBy, uint8 path)
        public
    {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        for (uint256 k; k < 5; ++k) {
            uint256 choice = (votes >> (2 * k)) & 3; // 1 = yes, 2 = no, 0 and 3 = abstain
            if (choice == 1) vote(e, 1, backers[k], true);
            if (choice == 2) vote(e, 1, backers[k], false);
        }
        vm.warp(block.timestamp + 7 days + bound(lateBy, 0, 365 days));

        // One call by a random caller. It may be refused. It must not leave the vote unfinishable.
        uint256 p = path % 4;
        if (p == 0) {
            vm.prank(stranger);
            e.finalizeVote(1);
        } else if (p == 1) {
            vm.prank(backers[0]);
            try e.claimRefund() {} catch {}
        } else if (p == 2) {
            vm.prank(creator);
            try e.withdraw() {} catch {}
        } else {
            vm.prank(stranger);
            try e.openRefunds() {} catch {}
        }

        // If that call did not close the vote, anyone can.
        if (e.status() == CampaignEscrow.Status.InVote) {
            vm.prank(stranger);
            e.finalizeVote(1);
        }

        // Every backer with a claim takes it, and the creator takes what was released.
        for (uint256 k; k < 5; ++k) {
            if (e.claimable(backers[k]) > 0) {
                vm.prank(backers[k]);
                e.claimRefund();
            }
        }
        if (e.withdrawable() > 0) {
            withdrawAll(e);
        }

        // Released money has reached the payout address. What is left in the escrow is exactly what
        // is still locked for a later milestone, or nothing when refunds are complete.
        assertEq(usdc.balanceOf(payout), e.withdrawnTotal());
        assertEq(usdc.balanceOf(address(e)), e.totalPledged() - e.withdrawnTotal() - e.refundedTotal());
        if (e.status() == CampaignEscrow.Status.Refunding) {
            assertEq(e.refundedTotal(), 650 * USDC);
            assertEq(usdc.balanceOf(address(e)), 0);
        } else {
            assertEq(usdc.balanceOf(payout), e.releasedTotal());
        }
    }
}
