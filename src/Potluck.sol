// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ICompositeFactory, ILaunchToken} from "./interfaces/IComposite.sol";

/// @title Potluck: crowd-built Montra composites
/// @notice Many people each bring one token. When every leg of the recipe is full, anyone may `cook` the pot: Potluck
///         seeds a new Montra composite with exactly the pooled tokens and splits the first share among the people who
///         brought them, by the organiser's stated weights. No swap, no oracle, no price read: composites mint in kind.
/// @dev    The split is `Σ_i contribution_i / target_i × weight_i × shares / 10_000`, rounded down. Weights are the
///         organiser's statement of what each leg is worth; joining a pot is consent to them. The frontend shows each
///         leg's value share at Montra's prices beside its weight.
contract Potluck is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------------------------------------------------------
    // Constants
    // ---------------------------------------------------------------------------------------------------------------

    uint256 public constant BPS = 10_000;
    /// @notice The factory's MAX_ASSETS.
    uint256 public constant MAX_LEGS = 16;
    /// @notice The factory's MIN_UNITS: the least base units of each asset in a composite's first share.
    uint256 public constant MIN_UNITS = 1e6;
    /// @notice An upper bound on a leg's target, far above any real seed; keeps every product well inside 256 bits.
    uint256 public constant MAX_TARGET = 1e36;
    uint256 public constant MAX_DURATION = 30 days;
    uint256 public constant MAX_NAME_BYTES = 64;
    uint256 public constant MAX_SYMBOL_BYTES = 16;

    // ---------------------------------------------------------------------------------------------------------------
    // Types
    // ---------------------------------------------------------------------------------------------------------------

    enum Status {
        Open, // taking contributions, not every leg full
        Ready, // every leg full: anyone may cook
        Cooked, // the composite exists; contributors claim their shares
        Expired // past the deadline and not full: contributors take their tokens back
    }

    struct Pot {
        address organizer;
        uint64 openedAt;
        uint64 deadline;
        bool cooked;
        address composite;
        uint32 contributors; // addresses holding a non-zero contribution in at least one leg
        uint256 claimMask;
        uint256 sharesReceived;
        uint256 sharesClaimed;
        string name;
        string symbol;
        address[] assets;
        uint256[] targets;
        uint256[] weightsBps;
        uint256[] filled;
        uint256[] legShares; // set at cook: sharesReceived × weight_i / BPS, rounded down
    }

    struct PotView {
        uint256 id;
        address organizer;
        uint64 openedAt;
        uint64 deadline;
        Status status;
        address composite;
        uint256 contributors;
        uint256 claimMask;
        uint256 sharesReceived;
        uint256 sharesClaimed;
        string name;
        string symbol;
        address[] assets;
        uint256[] targets;
        uint256[] filled;
        uint256[] weightsBps;
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Storage
    // ---------------------------------------------------------------------------------------------------------------

    /// @notice Montra's CompositeFactory. Fixed at construction.
    ICompositeFactory public immutable factory;
    /// @notice The factory's wrapped native token: the reward asset of a claim leg that pays native HYPE.
    address public immutable wrapped;

    Pot[] internal _pots;

    /// @notice contribution[potId][leg][user]: what `user` has brought to `leg` and not taken back.
    mapping(uint256 => mapping(uint256 => mapping(address => uint256))) public contribution;
    /// @notice claimed[potId][user]: whether `user` has taken their shares.
    mapping(uint256 => mapping(address => bool)) public claimed;

    mapping(uint256 => mapping(address => uint256)) internal _legsHeld;
    mapping(uint256 => address[]) internal _joiners;
    mapping(uint256 => mapping(address => bool)) internal _joined;

    // ---------------------------------------------------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------------------------------------------------

    event PotOpened(
        uint256 indexed potId,
        address indexed organizer,
        string name,
        string symbol,
        address[] assets,
        uint256[] targets,
        uint256[] weightsBps,
        uint256 claimMask,
        uint64 deadline
    );
    event Contributed(uint256 indexed potId, uint256 indexed leg, address indexed user, uint256 amount);
    event Withdrawn(uint256 indexed potId, uint256 indexed leg, address indexed user, uint256 amount);
    event Cooked(uint256 indexed potId, address indexed composite, address indexed cook, uint256 shares);
    event Claimed(uint256 indexed potId, address indexed user, uint256 shares);
    event Refunded(uint256 indexed potId, address indexed user, uint256[] amounts);

    // ---------------------------------------------------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------------------------------------------------

    error NoCode(address account);
    error BadLength();
    error BadAssets();
    error BadTarget(uint256 leg);
    error BadWeights();
    error BadDeadline();
    error BadName();
    error BadMask();
    error RewardNotHeld(address leg, address reward);
    error UnknownPot(uint256 potId);
    error BadLeg(uint256 leg);
    error BadAmount();
    error PastDeadline();
    error NotExpired();
    error AlreadyCooked();
    error NotCooked();
    error NotFull(uint256 leg);
    error OverTarget(uint256 leg, uint256 remaining);
    error Inexact(address asset);
    error NotComposite(address composite);
    error NoShares();
    error AlreadyClaimed();
    error NothingToClaim();
    error NothingToRefund();

    constructor(ICompositeFactory factory_) {
        if (address(factory_).code.length == 0) revert NoCode(address(factory_));
        factory = factory_;
        wrapped = factory_.wrapped();
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Actions
    // ---------------------------------------------------------------------------------------------------------------

    /// @notice Opens a pot: the recipe of a composite's first share and how its shares will be split.
    /// @param assets     1–16 tokens, strictly rising by address (the factory's own rule).
    /// @param targets    targets[i]: base units of assets[i] in the first share; each at least MIN_UNITS.
    /// @param weightsBps weightsBps[i]: the part of the shares that leg i's contributors share; positive, summing to
    ///                   10,000.
    /// @param claimMask  bit i flags assets[i] as a launch token whose rewards the composite collects; its reward
    ///                   asset must be in the list.
    /// @param deadline   the last second contributions are taken; in the future and at most 30 days out.
    function open(
        string calldata name,
        string calldata symbol,
        address[] calldata assets,
        uint256[] calldata targets,
        uint256[] calldata weightsBps,
        uint256 claimMask,
        uint64 deadline
    ) external nonReentrant returns (uint256 potId) {
        _checkHeader(name, symbol, deadline);
        _checkLegs(assets, targets, weightsBps, claimMask);

        potId = _pots.length;
        Pot storage p = _pots.push();
        p.organizer = msg.sender;
        p.openedAt = uint64(block.timestamp);
        p.deadline = deadline;
        p.claimMask = claimMask;
        p.name = name;
        p.symbol = symbol;
        p.assets = assets;
        p.targets = targets;
        p.weightsBps = weightsBps;
        p.filled = new uint256[](assets.length);

        _emitOpened(potId, p);
    }

    /// @notice Brings `amount` of leg `leg`'s token to pot `potId`. The caller approves this contract beforehand.
    ///         Anything that does not arrive exactly (a transfer tax, a short delivery) reverts.
    function contribute(uint256 potId, uint256 leg, uint256 amount) external nonReentrant {
        Pot storage p = _pot(potId);
        if (p.cooked) revert AlreadyCooked();
        if (block.timestamp > p.deadline) revert PastDeadline();
        if (leg >= p.assets.length) revert BadLeg(leg);
        if (amount == 0) revert BadAmount();
        uint256 remaining = p.targets[leg] - p.filled[leg];
        if (amount > remaining) revert OverTarget(leg, remaining);

        IERC20 token = IERC20(p.assets[leg]);
        uint256 before = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        if (token.balanceOf(address(this)) != before + amount) revert Inexact(address(token));

        p.filled[leg] += amount;
        uint256 prior = contribution[potId][leg][msg.sender];
        contribution[potId][leg][msg.sender] = prior + amount;
        if (prior == 0) {
            if (_legsHeld[potId][msg.sender]++ == 0) ++p.contributors;
            if (!_joined[potId][msg.sender]) {
                _joined[potId][msg.sender] = true;
                _joiners[potId].push(msg.sender);
            }
        }
        emit Contributed(potId, leg, msg.sender, amount);
    }

    /// @notice Takes back `amount` of what the caller brought to leg `leg`. Open any time before the pot is cooked.
    function withdraw(uint256 potId, uint256 leg, uint256 amount) external nonReentrant {
        Pot storage p = _pot(potId);
        if (p.cooked) revert AlreadyCooked();
        if (leg >= p.assets.length) revert BadLeg(leg);
        uint256 held = contribution[potId][leg][msg.sender];
        if (amount == 0 || amount > held) revert BadAmount();

        _take(p, potId, leg, msg.sender, held, amount);
        IERC20(p.assets[leg]).safeTransfer(msg.sender, amount);
        emit Withdrawn(potId, leg, msg.sender, amount);
    }

    /// @notice Past the deadline, if the pot was not cooked, returns everything the caller brought, leg by leg.
    function refund(uint256 potId) external nonReentrant returns (uint256[] memory amounts) {
        Pot storage p = _pot(potId);
        if (p.cooked) revert AlreadyCooked();
        if (block.timestamp <= p.deadline) revert NotExpired();

        uint256 n = p.assets.length;
        amounts = new uint256[](n);
        bool any;
        for (uint256 i; i < n; ++i) {
            uint256 held = contribution[potId][i][msg.sender];
            if (held == 0) continue;
            any = true;
            amounts[i] = held;
            _take(p, potId, i, msg.sender, held, held);
        }
        if (!any) revert NothingToRefund();
        for (uint256 i; i < n; ++i) {
            if (amounts[i] != 0) IERC20(p.assets[i]).safeTransfer(msg.sender, amounts[i]);
        }
        emit Refunded(potId, msg.sender, amounts);
    }

    /// @notice Once every leg is full, anyone may cook: the pooled tokens seed a new composite through Montra's
    ///         factory, and its first share (1e18 − 1e15 share-wei) is held here for the contributors to claim.
    ///         A full pot can be cooked after its deadline too, until someone takes tokens back from it.
    function cook(uint256 potId) external nonReentrant returns (address composite) {
        Pot storage p = _pot(potId);
        if (p.cooked) revert AlreadyCooked();
        uint256 n = p.assets.length;
        address[] memory assets = p.assets;
        uint256[] memory targets = p.targets;
        uint256[] memory before = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            if (p.filled[i] != targets[i]) revert NotFull(i);
            before[i] = IERC20(assets[i]).balanceOf(address(this));
        }
        p.cooked = true;

        for (uint256 i; i < n; ++i) {
            IERC20(assets[i]).forceApprove(address(factory), targets[i]);
        }
        composite = factory.create(p.name, p.symbol, assets, targets, p.claimMask);
        if (!factory.isComposite(composite)) revert NotComposite(composite);
        for (uint256 i; i < n; ++i) {
            IERC20(assets[i]).forceApprove(address(factory), 0);
            // the factory must have taken exactly this pot's tokens: no more, so other pots stay whole
            if (before[i] - IERC20(assets[i]).balanceOf(address(this)) != targets[i]) revert Inexact(assets[i]);
        }

        uint256 shares = IERC20(composite).balanceOf(address(this));
        if (shares == 0) revert NoShares();
        p.composite = composite;
        p.sharesReceived = shares;
        uint256[] memory weights = p.weightsBps;
        uint256[] storage legShares = p.legShares;
        for (uint256 i; i < n; ++i) {
            legShares.push(Math.mulDiv(shares, weights[i], BPS));
        }
        emit Cooked(potId, composite, msg.sender, shares);
    }

    /// @notice After the pot is cooked, sends the caller their part of its shares. Once per address.
    function claim(uint256 potId) external nonReentrant returns (uint256 shares) {
        Pot storage p = _pot(potId);
        if (!p.cooked) revert NotCooked();
        if (claimed[potId][msg.sender]) revert AlreadyClaimed();
        shares = _owed(p, potId, msg.sender);
        if (shares == 0) revert NothingToClaim();
        claimed[potId][msg.sender] = true;
        p.sharesClaimed += shares;
        IERC20(p.composite).safeTransfer(msg.sender, shares);
        emit Claimed(potId, msg.sender, shares);
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------------------------------------------------

    function potCount() external view returns (uint256) {
        return _pots.length;
    }

    function pot(uint256 potId) public view returns (PotView memory v) {
        Pot storage p = _pot(potId);
        v.id = potId;
        v.organizer = p.organizer;
        v.openedAt = p.openedAt;
        v.deadline = p.deadline;
        v.status = _status(p);
        v.composite = p.composite;
        v.contributors = p.contributors;
        v.claimMask = p.claimMask;
        v.sharesReceived = p.sharesReceived;
        v.sharesClaimed = p.sharesClaimed;
        v.name = p.name;
        v.symbol = p.symbol;
        v.assets = p.assets;
        v.targets = p.targets;
        v.filled = p.filled;
        v.weightsBps = p.weightsBps;
    }

    /// @notice Pots [start, start + n), clamped to those that exist.
    function potsPage(uint256 start, uint256 n) external view returns (PotView[] memory page) {
        uint256 total = _pots.length;
        if (start >= total) return page;
        uint256 end = start + n > total ? total : start + n;
        page = new PotView[](end - start);
        for (uint256 i = start; i < end; ++i) {
            page[i - start] = pot(i);
        }
    }

    function status(uint256 potId) external view returns (Status) {
        return _status(_pot(potId));
    }

    function legs(uint256 potId)
        external
        view
        returns (address[] memory assets, uint256[] memory targets, uint256[] memory filled, uint256[] memory weights)
    {
        Pot storage p = _pot(potId);
        return (p.assets, p.targets, p.filled, p.weightsBps);
    }

    /// @notice What `user` has brought to each leg of pot `potId` (kept after cooking, for the record).
    function contributionsOf(uint256 potId, address user) external view returns (uint256[] memory amounts) {
        uint256 n = _pot(potId).assets.length;
        amounts = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            amounts[i] = contribution[potId][i][user];
        }
    }

    /// @notice The shares `user` would receive from `claim` now: zero before cooking and after claiming.
    function claimable(uint256 potId, address user) external view returns (uint256) {
        Pot storage p = _pot(potId);
        if (!p.cooked || claimed[potId][user]) return 0;
        return _owed(p, potId, user);
    }

    /// @notice The shares `user` is entitled to if the pot cooked now with exactly `sharesIfCooked` share-wei.
    ///         Lets the frontend show a contributor's slice before cooking (the real figure is 1e18 − 1e15).
    function projectedShares(uint256 potId, address user, uint256 sharesIfCooked) external view returns (uint256 s) {
        Pot storage p = _pot(potId);
        uint256 n = p.assets.length;
        for (uint256 i; i < n; ++i) {
            uint256 c = contribution[potId][i][user];
            if (c != 0) s += Math.mulDiv(Math.mulDiv(sharesIfCooked, p.weightsBps[i], BPS), c, p.targets[i]);
        }
    }

    /// @notice Every address that has ever contributed to pot `potId`, in order of first contribution, paged.
    function joiners(uint256 potId, uint256 start, uint256 n) external view returns (address[] memory page) {
        _pot(potId);
        address[] storage all = _joiners[potId];
        uint256 total = all.length;
        if (start >= total) return page;
        uint256 end = start + n > total ? total : start + n;
        page = new address[](end - start);
        for (uint256 i = start; i < end; ++i) {
            page[i - start] = all[i];
        }
    }

    function joinerCount(uint256 potId) external view returns (uint256) {
        _pot(potId);
        return _joiners[potId].length;
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------------------------------------------------

    function _pot(uint256 potId) internal view returns (Pot storage) {
        if (potId >= _pots.length) revert UnknownPot(potId);
        return _pots[potId];
    }

    function _status(Pot storage p) internal view returns (Status) {
        if (p.cooked) return Status.Cooked;
        uint256 n = p.assets.length;
        bool full = true;
        for (uint256 i; i < n; ++i) {
            if (p.filled[i] != p.targets[i]) {
                full = false;
                break;
            }
        }
        if (full) return Status.Ready;
        return block.timestamp > p.deadline ? Status.Expired : Status.Open;
    }

    /// @dev Σ_i floor(floor(shares × w_i / BPS) × c_i / target_i). Each leg's slices sum to at most its legShares,
    ///      since the contributions to a cooked leg sum to exactly its target.
    function _owed(Pot storage p, uint256 potId, address user) internal view returns (uint256 s) {
        uint256 n = p.assets.length;
        for (uint256 i; i < n; ++i) {
            uint256 c = contribution[potId][i][user];
            if (c != 0) s += Math.mulDiv(p.legShares[i], c, p.targets[i]);
        }
    }

    function _take(Pot storage p, uint256 potId, uint256 leg, address user, uint256 held, uint256 amount) internal {
        contribution[potId][leg][user] = held - amount;
        p.filled[leg] -= amount;
        if (held == amount && --_legsHeld[potId][user] == 0) --p.contributors;
    }

    function _emitOpened(uint256 potId, Pot storage p) internal {
        emit PotOpened(potId, p.organizer, p.name, p.symbol, p.assets, p.targets, p.weightsBps, p.claimMask, p.deadline);
    }

    function _checkHeader(string calldata name, string calldata symbol, uint64 deadline) internal view {
        if (bytes(name).length == 0 || bytes(name).length > MAX_NAME_BYTES) revert BadName();
        if (bytes(symbol).length == 0 || bytes(symbol).length > MAX_SYMBOL_BYTES) revert BadName();
        if (deadline <= block.timestamp || deadline > block.timestamp + MAX_DURATION) revert BadDeadline();
    }

    function _checkLegs(
        address[] calldata assets,
        uint256[] calldata targets,
        uint256[] calldata weightsBps,
        uint256 claimMask
    ) internal view {
        uint256 n = assets.length;
        if (targets.length != n || weightsBps.length != n) revert BadLength();
        if (n == 0 || n > MAX_LEGS) revert BadAssets();
        if (claimMask >> n != 0) revert BadMask();
        uint256 weightSum;
        address prev;
        for (uint256 i; i < n; ++i) {
            address a = assets[i];
            if (a <= prev) revert BadAssets(); // strictly rising, and above the zero address
            if (a.code.length == 0) revert NoCode(a);
            prev = a;
            if (targets[i] < MIN_UNITS || targets[i] > MAX_TARGET) revert BadTarget(i);
            if (weightsBps[i] == 0) revert BadWeights();
            weightSum += weightsBps[i];
        }
        if (weightSum != BPS) revert BadWeights();
        if (claimMask != 0) _checkClaimLegs(assets, claimMask);
    }

    /// @dev The factory reverts RewardNotHeld at create; checking here fails a doomed pot before anyone joins it.
    function _checkClaimLegs(address[] calldata assets, uint256 claimMask) internal view {
        uint256 n = assets.length;
        for (uint256 i; i < n; ++i) {
            if (claimMask & (1 << i) == 0) continue;
            address reward = ILaunchToken(assets[i]).rewardAsset();
            if (reward == address(0)) reward = wrapped;
            bool held;
            for (uint256 j; j < n; ++j) {
                if (assets[j] == reward) {
                    held = true;
                    break;
                }
            }
            if (!held) revert RewardNotHeld(assets[i], reward);
        }
    }
}
