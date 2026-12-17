// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title CampaignEscrow
/// @notice Holds one campaign's USDC. Money leaves only by these routes:
///         milestone 0 when the goal is met, each later milestone after a passed vote,
///         and pro-rata refunds of whatever is still locked.
/// @dev Amounts and weights are USDC base units (6 decimals). See CLAUDE.md, "Product decisions".
contract CampaignEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status {
        Raising,
        Active,
        InVote,
        Refunding,
        Complete
    }

    enum MilestoneStatus {
        Locked,
        InVote,
        Released
    }

    enum RefundReason {
        GoalMissed,
        VoteFailed,
        Inactive
    }

    struct Milestone {
        uint256 amount;
        MilestoneStatus status;
        string proofCid;
        uint64 voteEndsAt;
        uint256 yesWeight;
        uint256 noWeight;
        uint256 quorumWeight;
    }

    uint256 public constant GOAL_MIN = 100e6;
    uint256 public constant GOAL_MAX = 1_000_000e6;
    uint256 public constant MIN_MILESTONES = 2;
    uint256 public constant MAX_MILESTONES = 5;
    uint256 public constant MIN_MILESTONE_AMOUNT = 1e6;
    /// @notice Milestone 0 is capped at 35% of the goal.
    uint256 public constant FIRST_MILESTONE_BPS = 3_500;
    /// @notice One backer counts for at most 20% of the goal in any vote.
    uint256 public constant CAP_BPS = 2_000;
    /// @notice A vote needs capped weight of at least 50% of the goal.
    uint256 public constant QUORUM_BPS = 5_000;
    uint256 public constant MIN_BACKERS = 5;
    uint256 public constant BPS = 10_000;
    uint64 public constant MAX_DEADLINE = 365 days;
    uint64 public constant VOTE_WINDOW = 7 days;
    uint64 public constant INACTIVITY_WINDOW = 30 days;

    IERC20 public immutable usdc;
    address public immutable creator;
    uint256 public immutable goal;
    uint64 public immutable deadline;

    address public payout;
    Status public status;
    uint256 public totalPledged;
    uint256 public backerCount;
    uint256 public releasedTotal;
    uint256 public refundPool;
    uint256 public refundedTotal;
    /// @notice Index of the next milestone that is not yet released.
    uint256 public nextMilestone;
    /// @notice Last release or request. The 30-day inactivity clock counts from here.
    uint64 public lastActivity;

    mapping(address backer => uint256) public pledged;
    mapping(address backer => bool) public refunded;
    mapping(uint256 milestone => mapping(address backer => bool)) public hasVoted;

    Milestone[] private _milestones;

    error ZeroAddress();
    error InvalidGoal();
    error InvalidDeadline();
    error InvalidMilestoneCount();
    error InvalidMilestoneAmount();
    error MilestoneTotalMismatch();
    error FirstMilestoneTooLarge();
    error WrongStatus(Status current);
    error ZeroAmount();
    error CreatorCannotPledge();
    error DeadlinePassed();
    error ExceedsGoal();
    error NeedMoreBackers();
    error NotCreator();
    error NotBacker();
    error WrongMilestone();
    error ProofRequired();
    error InactivityExpired();
    error VoteClosed();
    error VoteStillOpen();
    error AlreadyVoted();
    error RefundsNotAllowed();
    error NothingToRefund();
    error AlreadyRefunded();

    event Contributed(address indexed backer, uint256 amount);
    event ReleaseRequested(uint256 indexed milestone, string proofCid, uint64 voteEndsAt);
    event VoteCast(uint256 indexed milestone, address indexed backer, bool yes, uint256 weight);
    event FundsReleased(uint256 indexed milestone, address indexed to, uint256 amount);
    event RefundsOpened(RefundReason reason, uint256 pool);
    event RefundClaimed(address indexed backer, uint256 amount);
    event PayoutAddressChanged(address previous, address next);

    constructor(
        IERC20 usdc_,
        address creator_,
        uint256 goal_,
        uint64 deadline_,
        address payout_,
        uint256[] memory amounts_
    ) {
        if (address(usdc_) == address(0) || creator_ == address(0) || payout_ == address(0)) {
            revert ZeroAddress();
        }
        if (goal_ < GOAL_MIN || goal_ > GOAL_MAX) revert InvalidGoal();
        if (deadline_ <= block.timestamp || deadline_ > block.timestamp + MAX_DEADLINE) {
            revert InvalidDeadline();
        }

        uint256 n = amounts_.length;
        if (n < MIN_MILESTONES || n > MAX_MILESTONES) revert InvalidMilestoneCount();

        uint256 threshold = goal_ * QUORUM_BPS / BPS;
        uint256 total;
        for (uint256 i; i < n; ++i) {
            uint256 amount = amounts_[i];
            if (amount < MIN_MILESTONE_AMOUNT || amount > goal_) revert InvalidMilestoneAmount();
            total += amount;
            _milestones.push(
                Milestone({
                    amount: amount,
                    status: MilestoneStatus.Locked,
                    proofCid: "",
                    voteEndsAt: 0,
                    yesWeight: 0,
                    noWeight: 0,
                    quorumWeight: threshold
                })
            );
        }
        if (total != goal_) revert MilestoneTotalMismatch();
        if (amounts_[0] * BPS > goal_ * FIRST_MILESTONE_BPS) revert FirstMilestoneTooLarge();

        usdc = usdc_;
        creator = creator_;
        goal = goal_;
        deadline = deadline_;
        payout = payout_;
    }

    /// @notice Pledge USDC. Refused after the deadline, for the creator, and for any amount
    ///         that would push the total past the goal. Reaching the goal needs at least
    ///         MIN_BACKERS different wallets; the goal milestone is paid in the same call.
    function contribute(uint256 amount) external nonReentrant {
        if (status != Status.Raising) revert WrongStatus(status);
        if (msg.sender == creator) revert CreatorCannotPledge();
        if (block.timestamp >= deadline) revert DeadlinePassed();
        if (amount == 0) revert ZeroAmount();

        uint256 newTotal = totalPledged + amount;
        if (newTotal > goal) revert ExceedsGoal();

        uint256 newBackers = backerCount;
        if (pledged[msg.sender] == 0) newBackers += 1;
        bool reachesGoal = newTotal == goal;
        if (reachesGoal && newBackers < MIN_BACKERS) revert NeedMoreBackers();

        // Effects first. Any revert below undoes all of them.
        pledged[msg.sender] += amount;
        backerCount = newBackers;
        totalPledged = newTotal;
        emit Contributed(msg.sender, amount);

        uint256 firstAmount;
        if (reachesGoal) {
            status = Status.Active;
            firstAmount = _markReleased(0);
        }

        usdc.safeTransferFrom(msg.sender, address(this), amount);
        if (reachesGoal) _payOut(0, firstAmount);
    }

    /// @notice The creator asks to release milestone `i` with a proof of how the milestone
    ///         before it was spent. Opens a vote that closes VOTE_WINDOW later.
    function requestRelease(uint256 i, string calldata proofCid) external nonReentrant {
        if (msg.sender != creator) revert NotCreator();
        if (status != Status.Active) revert WrongStatus(status);
        if (i != nextMilestone) revert WrongMilestone();
        if (block.timestamp >= uint256(lastActivity) + INACTIVITY_WINDOW) revert InactivityExpired();
        if (bytes(proofCid).length == 0) revert ProofRequired();

        Milestone storage m = _milestones[i];
        uint64 endsAt = uint64(block.timestamp + VOTE_WINDOW);
        m.status = MilestoneStatus.InVote;
        m.proofCid = proofCid;
        m.voteEndsAt = endsAt;
        status = Status.InVote;
        lastActivity = uint64(block.timestamp);
        emit ReleaseRequested(i, proofCid, endsAt);
    }

    /// @notice Vote yes or no on the open milestone. Weight is the backer's pledge, capped at
    ///         CAP_BPS of the goal. One vote per backer per milestone; votes cannot change.
    function vote(uint256 i, bool yes) external nonReentrant {
        if (status != Status.InVote) revert WrongStatus(status);
        if (i != nextMilestone) revert WrongMilestone();
        Milestone storage m = _milestones[i];
        if (block.timestamp >= m.voteEndsAt) revert VoteClosed();

        uint256 weight = pledgeWeight(msg.sender);
        if (weight == 0) revert NotBacker();
        if (hasVoted[i][msg.sender]) revert AlreadyVoted();

        hasVoted[i][msg.sender] = true;
        if (yes) {
            m.yesWeight += weight;
        } else {
            m.noWeight += weight;
        }
        emit VoteCast(i, msg.sender, yes, weight);
    }

    /// @notice Close the open vote after its window. Anyone can call it.
    ///         Passes when capped votes reach quorum and yes is a strict majority.
    ///         A pass releases the milestone (or completes the campaign). A fail opens refunds.
    function finalizeVote(uint256 i) external nonReentrant {
        if (status != Status.InVote) revert WrongStatus(status);
        if (i != nextMilestone) revert WrongMilestone();
        Milestone storage m = _milestones[i];
        if (block.timestamp < m.voteEndsAt) revert VoteStillOpen();

        bool reachedQuorum = m.yesWeight + m.noWeight >= m.quorumWeight;
        if (!reachedQuorum || m.yesWeight <= m.noWeight) {
            m.status = MilestoneStatus.Locked;
            _openRefunds(RefundReason.VoteFailed);
            return;
        }

        uint256 amount = _markReleased(i);
        status = i + 1 == _milestones.length ? Status.Complete : Status.Active;
        _payOut(i, amount);
    }

    /// @notice Open refunds when the goal was missed at the deadline, or when 30 days pass
    ///         with no release or request. Anyone can call it.
    function openRefunds() external nonReentrant {
        if (status == Status.Raising) {
            if (block.timestamp < deadline) revert RefundsNotAllowed();
            _openRefunds(RefundReason.GoalMissed);
        } else if (status == Status.Active) {
            if (block.timestamp < uint256(lastActivity) + INACTIVITY_WINDOW) revert RefundsNotAllowed();
            _openRefunds(RefundReason.Inactive);
        } else {
            revert WrongStatus(status);
        }
    }

    /// @notice Take back your share of the money still locked. Paid to the wallet that pledged.
    function claimRefund() external nonReentrant {
        if (status != Status.Refunding) revert WrongStatus(status);
        if (pledged[msg.sender] == 0) revert NothingToRefund();
        if (refunded[msg.sender]) revert AlreadyRefunded();

        uint256 share = pledged[msg.sender] * refundPool / totalPledged;
        refunded[msg.sender] = true;
        refundedTotal += share;
        emit RefundClaimed(msg.sender, share);
        usdc.safeTransfer(msg.sender, share);
    }

    /// @notice Change where milestones are paid. Only while raising or active, never during a vote.
    function setPayoutAddress(address next) external nonReentrant {
        if (msg.sender != creator) revert NotCreator();
        if (status != Status.Raising && status != Status.Active) revert WrongStatus(status);
        if (next == address(0)) revert ZeroAddress();
        emit PayoutAddressChanged(payout, next);
        payout = next;
    }

    function milestoneCount() external view returns (uint256) {
        return _milestones.length;
    }

    function milestone(uint256 i) external view returns (Milestone memory) {
        return _milestones[i];
    }

    /// @notice Largest weight one backer can carry in a vote.
    function weightCap() public view returns (uint256) {
        return goal * CAP_BPS / BPS;
    }

    /// @notice Capped weight a vote needs to pass its quorum.
    function quorumThreshold() public view returns (uint256) {
        return goal * QUORUM_BPS / BPS;
    }

    /// @notice A backer's vote weight: their total pledge, capped at weightCap().
    function pledgeWeight(address backer) public view returns (uint256) {
        uint256 cap = weightCap();
        uint256 p = pledged[backer];
        return p < cap ? p : cap;
    }

    /// @notice When the inactivity clock runs out, if no release or request happens first.
    function inactivityDeadline() external view returns (uint256) {
        return uint256(lastActivity) + INACTIVITY_WINDOW;
    }

    /// @notice What a backer can still claim. Zero unless refunds are open and not yet claimed.
    function claimable(address backer) external view returns (uint256) {
        if (status != Status.Refunding || refunded[backer]) return 0;
        uint256 mine = pledged[backer];
        if (mine == 0) return 0;
        return mine * refundPool / totalPledged;
    }

    /// @dev Marks milestone `i` released and updates the accounting. Does not move money.
    function _markReleased(uint256 i) private returns (uint256 amount) {
        Milestone storage m = _milestones[i];
        m.status = MilestoneStatus.Released;
        amount = m.amount;
        releasedTotal += amount;
        nextMilestone = i + 1;
        lastActivity = uint64(block.timestamp);
    }

    function _payOut(uint256 i, uint256 amount) private {
        emit FundsReleased(i, payout, amount);
        usdc.safeTransfer(payout, amount);
    }

    function _openRefunds(RefundReason reason) private {
        status = Status.Refunding;
        refundPool = totalPledged - releasedTotal;
        emit RefundsOpened(reason, refundPool);
    }
}
