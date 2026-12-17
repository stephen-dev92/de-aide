// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {EscrowBase} from "./helpers/EscrowBase.sol";
import {CampaignEscrow} from "../src/CampaignEscrow.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";

/// @dev Released money leaves a campaign only through the creator's withdraw(). Each release is paid
///      once. A payout address that rejects USDC cannot block a pledge, a vote or a refund. These tests
///      block the address the way USDC blocks sanctioned wallets.
contract PayoutTest is EscrowBase {
    address internal frozen = makeAddr("frozen");

    /// @dev A campaign whose payout address is blocked before any pledge arrives.
    function _campaignToFrozenPayout() internal returns (CampaignEscrow e) {
        usdc.setBlocked(frozen, true);
        e = create(GOAL, uint64(block.timestamp + CAMPAIGN_SPAN), frozen, defaultAmounts());
    }

    // ---- release and withdraw ----

    function test_goal_sendsNothingToThePayoutAddress() public {
        CampaignEscrow e = activeCampaign();

        assertEq(usdc.balanceOf(payout), 0);
        assertEq(usdc.balanceOf(address(e)), GOAL);
        assertEq(e.withdrawable(), 350 * USDC);
    }

    function test_withdraw_paysTheReleasedMilestoneToThePayoutAddress() public {
        CampaignEscrow e = activeCampaign();

        vm.expectEmit(true, false, false, true);
        emit CampaignEscrow.FundsWithdrawn(payout, 350 * USDC);
        withdrawAll(e);

        assertEq(usdc.balanceOf(payout), 350 * USDC);
        assertEq(usdc.balanceOf(address(e)), 650 * USDC);
        assertEq(e.withdrawnTotal(), 350 * USDC);
        assertEq(e.withdrawable(), 0);
    }

    function test_withdraw_onlyTheCreator() public {
        CampaignEscrow e = activeCampaign();

        vm.expectRevert(CampaignEscrow.NotCreator.selector);
        vm.prank(backers[0]);
        e.withdraw();
    }

    function test_withdraw_refusedWhenNothingIsReleased() public {
        CampaignEscrow e = createDefault();
        pledge(e, backers[0], 100 * USDC);

        vm.expectRevert(CampaignEscrow.NothingToWithdraw.selector);
        vm.prank(creator);
        e.withdraw();
    }

    function test_withdraw_cannotBeRepeatedForTheSameRelease() public {
        CampaignEscrow e = activeCampaign();
        withdrawAll(e);

        vm.expectRevert(CampaignEscrow.NothingToWithdraw.selector);
        vm.prank(creator);
        e.withdraw();

        assertEq(usdc.balanceOf(payout), 350 * USDC);
    }

    function test_withdraw_cannotPayAgainAfterThePayoutAddressChanges() public {
        CampaignEscrow e = activeCampaign();
        withdrawAll(e);

        vm.prank(creator);
        e.setPayoutAddress(newPayout);

        vm.expectRevert(CampaignEscrow.NothingToWithdraw.selector);
        vm.prank(creator);
        e.withdraw();

        assertEq(usdc.balanceOf(newPayout), 0);
        assertEq(usdc.balanceOf(payout), 350 * USDC);
    }

    function test_withdraw_eachReleaseIsPaidOnce() public {
        CampaignEscrow e = activeCampaign();
        withdrawAll(e);
        assertEq(usdc.balanceOf(payout), 350 * USDC);

        passMilestone(e, 1);
        assertEq(e.withdrawable(), 250 * USDC);
        withdrawAll(e);
        assertEq(usdc.balanceOf(payout), 600 * USDC);

        vm.expectRevert(CampaignEscrow.NothingToWithdraw.selector);
        vm.prank(creator);
        e.withdraw();
        assertEq(usdc.balanceOf(payout), 600 * USDC);
    }

    function test_withdraw_stillWorksAfterRefundsOpen() public {
        CampaignEscrow e = activeCampaign();
        request(e, 1);
        vote(e, 1, backers[0], false);
        vote(e, 1, backers[1], false);
        vote(e, 1, backers[2], false);
        vm.warp(block.timestamp + 7 days);
        e.finalizeVote(1);
        assertStatus(e, CampaignEscrow.Status.Refunding);
        assertEq(e.refundPool(), 650 * USDC);

        // The released 350 is not part of the refund pool, so withdrawing it leaves the pool alone.
        withdrawAll(e);
        assertEq(usdc.balanceOf(payout), 350 * USDC);

        for (uint256 i; i < 5; ++i) {
            vm.prank(backers[i]);
            e.claimRefund();
            assertEq(usdc.balanceOf(backers[i]), 130 * USDC);
        }
        assertEq(usdc.balanceOf(address(e)), 0);
    }

    // ---- a payout address that rejects USDC ----

    function test_frozenPayout_doesNotBlockThePledgeThatMeetsTheGoal() public {
        CampaignEscrow e = _campaignToFrozenPayout();

        fillGoal(e);

        assertStatus(e, CampaignEscrow.Status.Active);
        assertEq(e.totalPledged(), GOAL);
        assertEq(e.withdrawable(), 350 * USDC);
    }

    function test_frozenPayout_doesNotBlockAVote() public {
        CampaignEscrow e = _campaignToFrozenPayout();
        fillGoal(e);

        passMilestone(e, 1);

        assertStatus(e, CampaignEscrow.Status.Active);
        assertEq(e.nextMilestone(), 2);
        assertEq(e.withdrawable(), 600 * USDC);
    }

    function test_frozenPayout_doesNotBlockRefunds() public {
        CampaignEscrow e = _campaignToFrozenPayout();
        pledge(e, backers[0], 300 * USDC);
        vm.warp(e.deadline());
        e.openRefunds();

        vm.prank(backers[0]);
        e.claimRefund();

        assertEq(usdc.balanceOf(backers[0]), 300 * USDC);
    }

    function test_frozenPayout_withdrawWaitsUntilTheCreatorMovesToANewAddress() public {
        CampaignEscrow e = _campaignToFrozenPayout();
        fillGoal(e);

        vm.expectRevert(abi.encodeWithSelector(MockUSDC.Blocked.selector, frozen));
        vm.prank(creator);
        e.withdraw();
        assertEq(e.withdrawable(), 350 * USDC);

        vm.prank(creator);
        e.setPayoutAddress(newPayout);
        withdrawAll(e);

        assertEq(usdc.balanceOf(newPayout), 350 * USDC);
        assertEq(usdc.balanceOf(frozen), 0);
        assertEq(e.withdrawable(), 0);
    }
}
