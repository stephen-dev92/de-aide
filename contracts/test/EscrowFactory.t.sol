// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {EscrowBase} from "./helpers/EscrowBase.sol";
import {CampaignEscrow} from "../src/CampaignEscrow.sol";
import {EscrowFactory} from "../src/EscrowFactory.sol";

contract EscrowFactoryTest is EscrowBase {
    function test_createCampaign_recordsCreatorAndTerms() public {
        uint64 deadline = uint64(block.timestamp + CAMPAIGN_SPAN);
        CampaignEscrow e = create(GOAL, deadline, payout, defaultAmounts());

        assertEq(e.creator(), creator);
        assertEq(e.goal(), GOAL);
        assertEq(e.deadline(), deadline);
        assertEq(e.payout(), payout);
        assertEq(address(e.usdc()), address(usdc));
        assertEq(e.milestoneCount(), 4);
        assertEq(e.milestone(0).amount, 350 * USDC);
        assertEq(e.nextMilestone(), 0);
        assertEq(e.totalPledged(), 0);
        assertEq(e.backerCount(), 0);
        assertStatus(e, CampaignEscrow.Status.Raising);
    }

    function test_createCampaign_registersEachCampaign() public {
        CampaignEscrow first = createDefault();
        CampaignEscrow second = createDefault();

        assertEq(factory.campaignCount(), 2);
        assertEq(factory.campaignAt(0), address(first));
        assertEq(factory.campaignAt(1), address(second));
        assertTrue(factory.isCampaign(address(first)));
        assertFalse(factory.isCampaign(makeAddr("stranger")));
    }

    function test_createCampaign_emitsCampaignCreated() public {
        uint64 deadline = uint64(block.timestamp + CAMPAIGN_SPAN);
        uint256[] memory amounts = defaultAmounts();

        vm.expectEmit(false, true, false, true);
        emit EscrowFactory.CampaignCreated(address(0), creator, GOAL, deadline, payout, amounts);
        create(GOAL, deadline, payout, amounts);
    }

    function test_factory_rejectsZeroUsdc() public {
        vm.expectRevert(EscrowFactory.ZeroAddress.selector);
        new EscrowFactory(IERC20(address(0)));
    }

    function test_factory_exposesUsdc() public view {
        assertEq(address(factory.usdc()), address(usdc));
    }

    // ---- goal ----

    function test_goal_minimumAndMaximumAccepted() public {
        uint64 deadline = uint64(block.timestamp + 1 days);
        create(100 * USDC, deadline, payout, twoMilestones(100 * USDC));
        create(1_000_000 * USDC, deadline, payout, twoMilestones(1_000_000 * USDC));
        assertEq(factory.campaignCount(), 2);
    }

    function test_goal_belowMinimumReverts() public {
        uint64 deadline = uint64(block.timestamp + 1 days);
        vm.expectRevert(CampaignEscrow.InvalidGoal.selector);
        create(100 * USDC - 1, deadline, payout, twoMilestones(100 * USDC - 1));
    }

    function test_goal_aboveMaximumReverts() public {
        uint64 deadline = uint64(block.timestamp + 1 days);
        vm.expectRevert(CampaignEscrow.InvalidGoal.selector);
        create(1_000_000 * USDC + 1, deadline, payout, twoMilestones(1_000_000 * USDC + 1));
    }

    // ---- deadline ----

    function test_deadline_mustBeInTheFuture() public {
        vm.expectRevert(CampaignEscrow.InvalidDeadline.selector);
        create(GOAL, uint64(block.timestamp), payout, defaultAmounts());
    }

    function test_deadline_oneSecondAheadAccepted() public {
        create(GOAL, uint64(block.timestamp + 1), payout, defaultAmounts());
        assertEq(factory.campaignCount(), 1);
    }

    function test_deadline_exactlyOneYearAccepted() public {
        create(GOAL, uint64(block.timestamp + 365 days), payout, defaultAmounts());
        assertEq(factory.campaignCount(), 1);
    }

    function test_deadline_beyondOneYearReverts() public {
        vm.expectRevert(CampaignEscrow.InvalidDeadline.selector);
        create(GOAL, uint64(block.timestamp + 365 days + 1), payout, defaultAmounts());
    }

    // ---- milestones ----

    function test_milestones_countMustBeTwoToFive() public {
        uint64 deadline = uint64(block.timestamp + 1 days);

        uint256[] memory one = new uint256[](1);
        one[0] = GOAL;
        vm.expectRevert(CampaignEscrow.InvalidMilestoneCount.selector);
        create(GOAL, deadline, payout, one);

        uint256[] memory six = new uint256[](6);
        six[0] = 350 * USDC;
        for (uint256 i = 1; i < 6; ++i) {
            six[i] = 130 * USDC;
        }
        vm.expectRevert(CampaignEscrow.InvalidMilestoneCount.selector);
        create(GOAL, deadline, payout, six);
    }

    function test_milestones_fiveAccepted() public {
        uint256[] memory five = new uint256[](5);
        five[0] = 350 * USDC;
        five[1] = 200 * USDC;
        five[2] = 200 * USDC;
        five[3] = 150 * USDC;
        five[4] = 100 * USDC;
        create(GOAL, uint64(block.timestamp + 1 days), payout, five);
        assertEq(factory.campaignCount(), 1);
    }

    function test_milestones_eachAtLeastOneUsdc() public {
        uint256[] memory tiny = new uint256[](2);
        tiny[0] = USDC - 1;
        tiny[1] = GOAL - tiny[0];
        vm.expectRevert(CampaignEscrow.InvalidMilestoneAmount.selector);
        create(GOAL, uint64(block.timestamp + 1 days), payout, tiny);
    }

    function test_milestones_exactlyOneUsdcAccepted() public {
        uint256[] memory one = new uint256[](2);
        one[0] = USDC;
        one[1] = GOAL - USDC;
        create(GOAL, uint64(block.timestamp + 1 days), payout, one);
        assertEq(factory.campaignCount(), 1);
    }

    function test_milestones_amountAboveGoalReverts() public {
        uint256[] memory big = new uint256[](2);
        big[0] = GOAL + USDC;
        big[1] = 0;
        vm.expectRevert(CampaignEscrow.InvalidMilestoneAmount.selector);
        create(GOAL, uint64(block.timestamp + 1 days), payout, big);
    }

    function test_milestones_sumMustEqualGoal() public {
        uint64 deadline = uint64(block.timestamp + 1 days);

        uint256[] memory short_ = defaultAmounts();
        short_[3] -= 1;
        vm.expectRevert(CampaignEscrow.MilestoneTotalMismatch.selector);
        create(GOAL, deadline, payout, short_);

        uint256[] memory over = defaultAmounts();
        over[3] += 1;
        vm.expectRevert(CampaignEscrow.MilestoneTotalMismatch.selector);
        create(GOAL, deadline, payout, over);
    }

    function test_firstMilestone_exactlyThirtyFivePercentAccepted() public {
        uint64 deadline = uint64(block.timestamp + 1 days);
        create(GOAL, deadline, payout, twoMilestones(GOAL));
        assertEq(factory.campaignCount(), 1);
    }

    function test_firstMilestone_oneUnitOverThirtyFivePercentReverts() public {
        uint256[] memory over = new uint256[](2);
        over[0] = 350 * USDC + 1;
        over[1] = 650 * USDC - 1;
        vm.expectRevert(CampaignEscrow.FirstMilestoneTooLarge.selector);
        create(GOAL, uint64(block.timestamp + 1 days), payout, over);
    }

    // ---- payout ----

    function test_payout_mustNotBeZero() public {
        vm.expectRevert(CampaignEscrow.ZeroAddress.selector);
        create(GOAL, uint64(block.timestamp + 1 days), address(0), defaultAmounts());
    }
}
