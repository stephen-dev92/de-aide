// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {CampaignEscrow} from "../../src/CampaignEscrow.sol";
import {EscrowHandler} from "./EscrowHandler.sol";

/// @notice Runs random sequences of actions (run counts are in foundry.toml) and checks that the
///         money adds up after every step.
contract EscrowInvariantTest is Test {
    EscrowHandler internal handler;

    function setUp() public {
        handler = new EscrowHandler();
        targetContract(address(handler));
    }

    /// The escrow holds exactly what came in, minus what went to the creator or back to backers.
    function invariant_contractHoldsExactlyWhatIsNotPaidOut() public view {
        CampaignEscrow e = handler.escrow();
        uint256 held = handler.usdc().balanceOf(address(e));
        assertEq(held, e.totalPledged() - e.withdrawnTotal() - e.refundedTotal());
    }

    /// Withdrawals reach only the payout addresses, and they add up to what was withdrawn.
    function invariant_withdrawalsReachOnlyThePayoutAddresses() public view {
        CampaignEscrow e = handler.escrow();
        uint256 received = handler.usdc().balanceOf(handler.payout())
            + handler.usdc().balanceOf(handler.payoutA())
            + handler.usdc().balanceOf(handler.payoutB());
        assertEq(received, e.withdrawnTotal());
    }

    /// The creator can never withdraw more than was released, so no money is paid twice.
    function invariant_withdrawnNeverExceedsReleased() public view {
        CampaignEscrow e = handler.escrow();
        assertLe(e.withdrawnTotal(), e.releasedTotal());
    }

    function invariant_pledgesAddUpToTheTotal() public view {
        CampaignEscrow e = handler.escrow();
        uint256 sum;
        uint256 n = handler.actorCount();
        for (uint256 i; i < n; ++i) {
            sum += e.pledged(handler.actors(i));
        }
        assertEq(sum, e.totalPledged());
    }

    function invariant_pledgesNeverPassTheGoal() public view {
        CampaignEscrow e = handler.escrow();
        assertLe(e.totalPledged(), e.goal());
    }

    function invariant_releasesAddUpAndStayWithinTheGoal() public view {
        CampaignEscrow e = handler.escrow();
        uint256 sum;
        uint256 next = e.nextMilestone();
        for (uint256 i; i < next; ++i) {
            sum += e.milestone(i).amount;
        }
        assertEq(sum, e.releasedTotal());
        assertLe(e.releasedTotal(), e.goal());
    }

    function invariant_refundsNeverExceedTheLockedPool() public view {
        CampaignEscrow e = handler.escrow();
        assertLe(e.refundedTotal(), e.refundPool());
    }

    /// Once refunds open, the pool is exactly the money still locked at that moment.
    function invariant_refundPoolIsTheMoneyStillLocked() public view {
        CampaignEscrow e = handler.escrow();
        if (e.status() == CampaignEscrow.Status.Refunding) {
            assertEq(e.refundPool(), e.totalPledged() - e.releasedTotal());
        }
    }

    function invariant_completeMeansEverythingWasReleased() public view {
        CampaignEscrow e = handler.escrow();
        if (e.status() == CampaignEscrow.Status.Complete) {
            assertEq(e.releasedTotal(), e.goal());
        }
    }

    function invariant_weightsStayWithinTheCap() public view {
        CampaignEscrow e = handler.escrow();
        uint256 cap = e.weightCap();
        uint256 n = handler.actorCount();
        for (uint256 i; i < n; ++i) {
            assertLe(e.pledgeWeight(handler.actors(i)), cap);
        }
    }

    /// A milestone can be in a vote only if the campaign is in a vote and it is the next one.
    function invariant_onlyTheNextMilestoneCanBeInAVote() public view {
        CampaignEscrow e = handler.escrow();
        uint256 n = e.milestoneCount();
        for (uint256 i; i < n; ++i) {
            if (e.milestone(i).status == CampaignEscrow.MilestoneStatus.InVote) {
                assertTrue(e.status() == CampaignEscrow.Status.InVote && i == e.nextMilestone());
            }
        }
    }

    function invariant_onlyBackersVote() public view {
        CampaignEscrow e = handler.escrow();
        uint256 n = e.milestoneCount();
        uint256 people = handler.actorCount();
        for (uint256 i; i < n; ++i) {
            for (uint256 k; k < people; ++k) {
                address who = handler.actors(k);
                if (e.hasVoted(i, who)) {
                    assertGt(e.pledged(who), 0);
                }
            }
        }
    }
}
