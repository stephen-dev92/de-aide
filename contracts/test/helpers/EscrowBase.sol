// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {CampaignEscrow} from "../../src/CampaignEscrow.sol";
import {EscrowFactory} from "../../src/EscrowFactory.sol";
import {MockUSDC} from "../mocks/MockUSDC.sol";

/// @dev Shared setup and helpers. Amounts are whole USDC times 1e6.
abstract contract EscrowBase is Test {
    uint256 internal constant USDC = 1e6;
    uint256 internal constant GOAL = 1_000 * USDC;
    uint64 internal constant CAMPAIGN_SPAN = 60 days;
    string internal constant PROOF = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

    MockUSDC internal usdc;
    EscrowFactory internal factory;
    address internal creator = makeAddr("creator");
    address internal payout = makeAddr("payout");
    address internal newPayout = makeAddr("newPayout");
    address[8] internal backers;

    function setUp() public virtual {
        vm.warp(1_700_000_000);
        usdc = new MockUSDC();
        factory = new EscrowFactory(IERC20(address(usdc)));
        for (uint256 i; i < backers.length; ++i) {
            backers[i] = makeAddr(string.concat("backer", vm.toString(i)));
        }
    }

    // ---- campaign setup ----

    /// @dev Four milestones that add up to the 1,000 USDC goal. Milestone 0 is exactly 35%.
    function defaultAmounts() internal pure returns (uint256[] memory a) {
        a = new uint256[](4);
        a[0] = 350 * USDC;
        a[1] = 250 * USDC;
        a[2] = 250 * USDC;
        a[3] = 150 * USDC;
    }

    /// @dev Two milestones: 35% then 65% of the goal.
    function twoMilestones(uint256 goal) internal pure returns (uint256[] memory a) {
        a = new uint256[](2);
        a[0] = goal * 35 / 100;
        a[1] = goal - a[0];
    }

    function createDefault() internal returns (CampaignEscrow) {
        return create(GOAL, uint64(block.timestamp + CAMPAIGN_SPAN), payout, defaultAmounts());
    }

    function create(uint256 goal, uint64 deadline, address pay, uint256[] memory amounts)
        internal
        returns (CampaignEscrow)
    {
        vm.prank(creator);
        return CampaignEscrow(factory.createCampaign(goal, deadline, pay, amounts));
    }

    // ---- backers ----

    /// @dev Mint USDC to `who` and approve the escrow for it.
    function fund(CampaignEscrow e, address who, uint256 amount) internal {
        usdc.mint(who, amount);
        vm.prank(who);
        usdc.approve(address(e), amount);
    }

    /// @dev Fund and pledge in one step.
    function pledge(CampaignEscrow e, address who, uint256 amount) internal {
        fund(e, who, amount);
        vm.prank(who);
        e.contribute(amount);
    }

    /// @dev Five backers at 200 USDC each. Each is exactly at the 20% cap, and the goal is met.
    function fillGoal(CampaignEscrow e) internal {
        for (uint256 i; i < 5; ++i) {
            pledge(e, backers[i], 200 * USDC);
        }
    }

    /// @dev A campaign with the goal met. Milestone 0 is released and waits for the creator to
    ///      withdraw it. Status is Active.
    function activeCampaign() internal returns (CampaignEscrow e) {
        e = createDefault();
        fillGoal(e);
    }

    // ---- milestones and votes ----

    function request(CampaignEscrow e, uint256 i) internal {
        vm.prank(creator);
        e.requestRelease(i, PROOF);
    }

    function vote(CampaignEscrow e, uint256 i, address who, bool yes) internal {
        vm.prank(who);
        e.vote(i, yes);
    }

    /// @dev Request milestone `i`, three backers vote yes (600 of 1,000 in capped weight),
    ///      the window closes, and the milestone is finalized. The money is released and waits
    ///      for the creator to withdraw it.
    function passMilestone(CampaignEscrow e, uint256 i) internal {
        request(e, i);
        for (uint256 k; k < 3; ++k) {
            vote(e, i, backers[k], true);
        }
        vm.warp(block.timestamp + 7 days);
        e.finalizeVote(i);
    }

    /// @dev The creator moves all released money to the payout address.
    function withdrawAll(CampaignEscrow e) internal {
        vm.prank(creator);
        e.withdraw();
    }

    // ---- assertions ----

    function assertStatus(CampaignEscrow e, CampaignEscrow.Status s) internal view {
        assertEq(uint256(e.status()), uint256(s), "status");
    }

    function expectWrongStatus(CampaignEscrow.Status current) internal {
        vm.expectRevert(abi.encodeWithSelector(CampaignEscrow.WrongStatus.selector, current));
    }
}
