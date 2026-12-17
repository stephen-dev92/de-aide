// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {CampaignEscrow} from "./CampaignEscrow.sol";

/// @title EscrowFactory
/// @notice Creates one CampaignEscrow per campaign and keeps the list of them.
contract EscrowFactory {
    IERC20 public immutable usdc;

    address[] private _campaigns;
    mapping(address campaign => bool) public isCampaign;

    error ZeroAddress();

    event CampaignCreated(
        address indexed campaign,
        address indexed creator,
        uint256 goal,
        uint64 deadline,
        address payout,
        uint256[] amounts
    );

    constructor(IERC20 usdc_) {
        if (address(usdc_) == address(0)) revert ZeroAddress();
        usdc = usdc_;
    }

    /// @notice Create a campaign. The caller becomes its creator. Rules are checked by CampaignEscrow.
    function createCampaign(
        uint256 goal,
        uint64 deadline,
        address payout,
        uint256[] calldata amounts
    ) external returns (address campaign) {
        campaign = address(new CampaignEscrow(usdc, msg.sender, goal, deadline, payout, amounts));
        _campaigns.push(campaign);
        isCampaign[campaign] = true;
        emit CampaignCreated(campaign, msg.sender, goal, deadline, payout, amounts);
    }

    function campaignCount() external view returns (uint256) {
        return _campaigns.length;
    }

    function campaignAt(uint256 index) external view returns (address) {
        return _campaigns[index];
    }
}
