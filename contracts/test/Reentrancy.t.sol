// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {EscrowBase} from "./helpers/EscrowBase.sol";
import {CallbackUSDC} from "./mocks/CallbackUSDC.sol";
import {CampaignEscrow} from "../src/CampaignEscrow.sol";
import {EscrowFactory} from "../src/EscrowFactory.sol";

/// @dev The token here calls back into the caller during a transfer, as some token standards do.
///      Each callback tries to re-enter the escrow. The escrow must refuse, and the refusal must be
///      the reentrancy guard's own error, which runs before any other check.
contract ReentrancyTest is EscrowBase {
    CallbackUSDC internal cb;
    EscrowFactory internal cbFactory;

    function setUp() public override {
        super.setUp();
        cb = new CallbackUSDC();
        cbFactory = new EscrowFactory(IERC20(address(cb)));
    }

    function _guardError() internal pure returns (bytes memory) {
        return abi.encodeWithSignature("ReentrancyGuardReentrantCall()");
    }

    function _cbCampaign() internal returns (CampaignEscrow e) {
        vm.prank(creator);
        e = CampaignEscrow(
            cbFactory.createCampaign(GOAL, uint64(block.timestamp + CAMPAIGN_SPAN), payout, defaultAmounts())
        );
    }

    function _cbPledge(CampaignEscrow e, address who, uint256 amount) internal {
        cb.mint(who, amount);
        vm.prank(who);
        cb.approve(address(e), amount);
        vm.prank(who);
        e.contribute(amount);
    }

    /// @dev A refund payout calls back into claimRefund. The second claim must be refused by the guard.
    function test_claimRefund_cannotBeReenteredFromTokenCallback() public {
        CampaignEscrow e = _cbCampaign();
        _cbPledge(e, backers[0], 300 * USDC);
        vm.warp(e.deadline());
        e.openRefunds();

        cb.arm(address(e), abi.encodeCall(CampaignEscrow.claimRefund, ()));
        vm.prank(backers[0]);
        e.claimRefund();

        assertEq(cb.hookRuns(), 1);
        assertFalse(cb.lastHookSucceeded());
        assertEq(cb.lastHookReturn(), _guardError());
        assertEq(cb.balanceOf(backers[0]), 300 * USDC);
        assertEq(cb.balanceOf(address(e)), 0);
        assertEq(e.refundedTotal(), 300 * USDC);
    }

    /// @dev The creator's withdrawal pays through a token that calls back into withdraw. The
    ///      callback must be refused by the guard, and the withdrawal must still pay exactly once.
    function test_withdraw_cannotBeReenteredFromTokenCallback() public {
        CampaignEscrow e = _cbCampaign();
        for (uint256 i; i < 5; ++i) {
            _cbPledge(e, backers[i], 200 * USDC);
        }
        request(e, 1);
        vote(e, 1, backers[0], true);
        vote(e, 1, backers[1], true);
        vote(e, 1, backers[2], true);
        vm.warp(block.timestamp + 7 days);
        e.finalizeVote(1);
        // 350 from the goal and 250 from milestone 1 are released and not yet withdrawn.

        cb.arm(address(e), abi.encodeCall(CampaignEscrow.withdraw, ()));
        vm.prank(creator);
        e.withdraw();

        assertEq(cb.hookRuns(), 1);
        assertFalse(cb.lastHookSucceeded());
        assertEq(cb.lastHookReturn(), _guardError());
        assertEq(cb.balanceOf(payout), 600 * USDC);
        assertEq(e.withdrawnTotal(), 600 * USDC);
        assertEq(e.withdrawable(), 0);
    }

    /// @dev The fifth pledge's money is arriving when the callback tries to pledge again.
    function test_contribute_cannotBeReenteredFromTokenCallback() public {
        CampaignEscrow e = _cbCampaign();
        for (uint256 i; i < 4; ++i) {
            _cbPledge(e, backers[i], 200 * USDC);
        }
        cb.mint(backers[4], 200 * USDC);
        vm.prank(backers[4]);
        cb.approve(address(e), 200 * USDC);

        cb.arm(address(e), abi.encodeCall(CampaignEscrow.contribute, (1 * USDC)));
        vm.prank(backers[4]);
        e.contribute(200 * USDC);

        assertEq(cb.hookRuns(), 1);
        assertFalse(cb.lastHookSucceeded());
        assertEq(cb.lastHookReturn(), _guardError());
        assertStatus(e, CampaignEscrow.Status.Active);
        assertEq(e.totalPledged(), GOAL);
        assertEq(e.backerCount(), 5);
        // The 350 from the goal is released but not paid. It waits for the creator to withdraw it.
        assertEq(cb.balanceOf(payout), 0);
        assertEq(e.withdrawable(), 350 * USDC);
    }
}
