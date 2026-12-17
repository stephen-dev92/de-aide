// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {EscrowFactory} from "../src/EscrowFactory.sol";
import {MockUSDC} from "../test/mocks/MockUSDC.sol";

/// @notice Deploys a test USDC and EscrowFactory for local runs. Never use on a real network.
///         Without --broadcast this only simulates the deployment.
contract DeployLocal is Script {
    function run() external returns (EscrowFactory factory) {
        vm.startBroadcast();
        MockUSDC usdc = new MockUSDC();
        factory = new EscrowFactory(IERC20(address(usdc)));
        vm.stopBroadcast();

        console2.log("MockUSDC deployed at", address(usdc));
        console2.log("EscrowFactory deployed at", address(factory));
    }
}
