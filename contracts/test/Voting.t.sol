// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {EscrowBase} from "./helpers/EscrowBase.sol";
import {CampaignEscrow} from "../src/CampaignEscrow.sol";

contract VotingTest is EscrowBase {
    // ---- requesting a release ----

    function test_requestRelease_opensVoteWithSevenDayWindow() public {
        CampaignEscrow e = activeCampaign();
        uint64 endsAt = uint64(block.timestamp + 7 days);

        vm.expectEmit(true, false, false, true);
        emit CampaignEscrow.ReleaseRequested(1, PROOF, endsAt);
        request(e, 1);

        assertStatus(e, CampaignEscrow.Status.InVote);
        CampaignEscrow.Milestone memory m = e.milestone(1);
        assertEq(uint256(m.status), uint256(CampaignEscrow.MilestoneStatus.InVote));
        assertEq(m.voteEndsAt, endsAt);
        assertEq(m.proofCid, PROOF);
        assertEq(m.quorumWeight, 500 * USDC);
        assertEq(e.lastActivity(), block.timestamp);
    }

    function test_requestRelease_onlyTheCreator() public {
        CampaignEscrow e = activeCampaign();
        vm.expectRevert(CampaignEscrow.NotCreator.selector);
        vm.prank(backers[0]);
        e.requestRelease(1, PROOF);
    }

    function test_requestRelease_mustBeTheNextMilestone() public {
        CampaignEscrow e = activeCampaign();
        vm.expectRevert(CampaignEscrow.WrongMilestone.selector);
        request(e, 2);
        vm.expectRevert(CampaignEscrow.WrongMilestone.selector);
        request(e, 0);
    }

    function test_requestRelease_needsAProof() public {
        CampaignEscrow e = activeCampaign();
        vm.expectRevert(CampaignEscrow.ProofRequired.selector);
        vm.prank(creator);
        e.requestRelease(1, "");
    }

    function test_requestRelease_refusedWhileRaising() public {
        CampaignEscrow e = createDefault();
        expectWrongStatus(CampaignEscrow.Status.Raising);
        request(e, 1);
    }

    function test_requestRelease_refusedDuringAVote() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        expectWrongStatus(CampaignEscrow.Status.InVote);
        request(e, 1);
    }

    // ---- casting votes ----

    function test_vote_tallysYesAndNoWeights() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);

        vm.expectEmit(true, true, false, true);
        emit CampaignEscrow.VoteCast(1, backers[0], true, 200 * USDC);
        vote(e, 1, backers[0], true);
        vote(e, 1, backers[1], false);

        CampaignEscrow.Milestone memory m = e.milestone(1);
        assertEq(m.yesWeight, 200 * USDC);
        assertEq(m.noWeight, 200 * USDC);
        assertTrue(e.hasVoted(1, backers[0]));
        assertTrue(e.hasVoted(1, backers[1]));
        assertFalse(e.hasVoted(1, backers[2]));
    }

    function test_vote_creatorCannotVote() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vm.expectRevert(CampaignEscrow.NotBacker.selector);
        vote(e, 1, creator, true);
    }

    function test_vote_nonBackerCannotVote() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vm.expectRevert(CampaignEscrow.NotBacker.selector);
        vote(e, 1, backers[7], true);
    }

    function test_vote_onePerBackerAndNoChanges() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vote(e, 1, backers[0], true);
        vm.expectRevert(CampaignEscrow.AlreadyVoted.selector);
        vote(e, 1, backers[0], false);
    }

    function test_vote_closesAtTheEndOfTheWindow() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vm.warp(block.timestamp + 7 days);
        vm.expectRevert(CampaignEscrow.VoteClosed.selector);
        vote(e, 1, backers[0], true);
    }

    function test_vote_acceptedOneSecondBeforeTheWindowCloses() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vm.warp(block.timestamp + 7 days - 1);
        vote(e, 1, backers[0], true);
        assertTrue(e.hasVoted(1, backers[0]));
    }

    function test_vote_refusedOutsideAVote() public {
        CampaignEscrow e = activeCampaign();
        expectWrongStatus(CampaignEscrow.Status.Active);
        vote(e, 1, backers[0], true);
    }

    function test_vote_wrongMilestoneReverts() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vm.expectRevert(CampaignEscrow.WrongMilestone.selector);
        vote(e, 2, backers[0], true);
    }

    // ---- closing a vote ----

    function test_finalize_refusedBeforeTheWindowEnds() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vm.expectRevert(CampaignEscrow.VoteStillOpen.selector);
        e.finalizeVote(1);
    }

    function test_finalize_refusedOutsideAVote() public {
        CampaignEscrow e = activeCampaign();
        expectWrongStatus(CampaignEscrow.Status.Active);
        e.finalizeVote(1);
    }

    function test_finalize_wrongMilestoneReverts() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vm.warp(block.timestamp + 7 days);
        vm.expectRevert(CampaignEscrow.WrongMilestone.selector);
        e.finalizeVote(2);
    }

    function test_finalize_passReleasesMilestoneAndMovesOn() public {
        CampaignEscrow e = activeCampaign();
        passMilestone(e, 1);

        assertStatus(e, CampaignEscrow.Status.Active);
        assertEq(e.nextMilestone(), 2);
        assertEq(e.releasedTotal(), 600 * USDC);
        assertEq(e.withdrawable(), 600 * USDC);
        assertEq(uint256(e.milestone(1).status), uint256(CampaignEscrow.MilestoneStatus.Released));
        // The vote moves no money. The creator withdraws the released 600 when ready.
        assertEq(usdc.balanceOf(payout), 0);
        withdrawAll(e);
        assertEq(usdc.balanceOf(payout), 600 * USDC);
    }

    function test_finalize_passEmitsMilestoneReleased() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        for (uint256 k; k < 3; ++k) {
            vote(e, 1, backers[k], true);
        }
        vm.warp(block.timestamp + 7 days);

        vm.expectEmit(true, false, false, true);
        emit CampaignEscrow.MilestoneReleased(1, 250 * USDC);
        e.finalizeVote(1);
    }

    function test_finalize_lastMilestoneCompletesTheCampaign() public {
        CampaignEscrow e = activeCampaign();
        passMilestone(e, 1);
        passMilestone(e, 2);
        passMilestone(e, 3);

        assertStatus(e, CampaignEscrow.Status.Complete);
        assertEq(e.releasedTotal(), GOAL);
        assertEq(usdc.balanceOf(address(e)), GOAL);
        withdrawAll(e);
        assertEq(usdc.balanceOf(payout), GOAL);
        assertEq(usdc.balanceOf(address(e)), 0);
    }

    function test_finalize_quorumMissedFailsAndOpensRefunds() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vote(e, 1, backers[0], true);
        vote(e, 1, backers[1], true);
        vm.warp(block.timestamp + 7 days);

        vm.expectEmit(false, false, false, true);
        emit CampaignEscrow.RefundsOpened(CampaignEscrow.RefundReason.VoteFailed, 650 * USDC);
        e.finalizeVote(1);

        assertStatus(e, CampaignEscrow.Status.Refunding);
        assertEq(e.refundPool(), 650 * USDC);
        assertEq(uint256(e.milestone(1).status), uint256(CampaignEscrow.MilestoneStatus.Locked));
    }

    function test_finalize_tieFails() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vote(e, 1, backers[0], true);
        vote(e, 1, backers[1], true);
        vote(e, 1, backers[2], false);
        vote(e, 1, backers[3], false);
        vm.warp(block.timestamp + 7 days);
        e.finalizeVote(1);
        assertStatus(e, CampaignEscrow.Status.Refunding);
    }

    function test_finalize_majorityOfNoFails() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vote(e, 1, backers[0], false);
        vote(e, 1, backers[1], false);
        vote(e, 1, backers[2], false);
        vote(e, 1, backers[3], true);
        vm.warp(block.timestamp + 7 days);
        e.finalizeVote(1);
        assertStatus(e, CampaignEscrow.Status.Refunding);
    }

    /// @dev Pledges 200, 200, 100, 300 (weight 200), 200: total 1,000. Weights are 200, 200, 100, 200, 200.
    function _campaignWithPledges(uint256 p2, uint256 p3) internal returns (CampaignEscrow e) {
        e = createDefault();
        pledge(e, backers[0], 200 * USDC);
        pledge(e, backers[1], 200 * USDC);
        pledge(e, backers[2], p2 * USDC);
        pledge(e, backers[3], p3 * USDC);
        pledge(e, backers[4], (1_000 - 200 - 200 - p2 - p3) * USDC);
        assertStatus(e, CampaignEscrow.Status.Active);
    }

    function test_finalize_quorumExactlyFiftyPercentPasses() public {
        // Weights 200 + 200 + 100 = 500 = 50% of the goal.
        CampaignEscrow e = _campaignWithPledges(100, 300);
        request(e, 1);
        vote(e, 1, backers[0], true);
        vote(e, 1, backers[1], true);
        vote(e, 1, backers[2], true);
        vm.warp(block.timestamp + 7 days);
        e.finalizeVote(1);
        assertStatus(e, CampaignEscrow.Status.Active);
        assertEq(e.nextMilestone(), 2);
    }

    function test_finalize_oneUnitBelowQuorumFails() public {
        // Weights 200 + 200 + 99 = 499, one unit short of quorum.
        CampaignEscrow e = _campaignWithPledges(99, 301);
        request(e, 1);
        vote(e, 1, backers[0], true);
        vote(e, 1, backers[1], true);
        vote(e, 1, backers[2], true);
        vm.warp(block.timestamp + 7 days);
        e.finalizeVote(1);
        assertStatus(e, CampaignEscrow.Status.Refunding);
    }
}
