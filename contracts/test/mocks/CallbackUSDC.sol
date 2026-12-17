// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice Test-only token that calls a hook once, right after the next transfer that moves
///         tokens (not a mint). Used to check that the escrow refuses to be re-entered from a
///         token callback, and records what the hook returned.
contract CallbackUSDC is ERC20 {
    address public hookTarget;
    bytes public hookData;
    bool public hookArmed;
    uint256 public hookRuns;
    bool public lastHookSucceeded;
    bytes public lastHookReturn;

    constructor() ERC20("Callback USDC", "cUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    /// @notice Arm the hook: the next transfer calls `target` with `data`.
    function arm(address target, bytes calldata data) external {
        hookTarget = target;
        hookData = data;
        hookArmed = true;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);
        if (hookArmed && from != address(0)) {
            hookArmed = false;
            hookRuns += 1;
            (bool ok, bytes memory ret) = hookTarget.call(hookData);
            lastHookSucceeded = ok;
            lastHookReturn = ret;
        }
    }
}
