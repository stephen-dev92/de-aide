// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {EscrowFactory} from "../src/EscrowFactory.sol";

/// @notice Deploys EscrowFactory on a real network, pointed at the USDC address in USDC_ADDRESS.
///         No keys in this file: the signer is chosen on the command line with --account, which
///         reads an encrypted keystore entry.
contract Deploy is Script {
    function run() external returns (EscrowFactory factory) {
        address usdc = vm.envAddress("USDC_ADDRESS");
        require(usdc != address(0), "USDC_ADDRESS is not set");

        vm.startBroadcast();
        factory = new EscrowFactory(IERC20(usdc));
        vm.stopBroadcast();

        console2.log("EscrowFactory deployed at", address(factory));
    }
}
