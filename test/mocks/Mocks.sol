// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

contract MockERC20 is ERC20 {
    uint8 internal immutable _dec;

    constructor(string memory n, string memory s, uint8 d) ERC20(n, s) {
        _dec = d;
    }

    function decimals() public view override returns (uint8) {
        return _dec;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @dev Takes 1% of every transfer: the factory and Potluck must refuse it.
contract FeeToken is MockERC20 {
    constructor() MockERC20("Fee", "FEE", 18) {}

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 fee = value / 100;
            super._update(from, address(0xFEE), fee);
            value -= fee;
        }
        super._update(from, to, value);
    }
}

/// @dev A Montra-style launch token: rewardAsset() names what it pays; claimRewards pays what is owed.
contract MockLaunchToken is MockERC20 {
    address public rewardAsset;
    mapping(address => uint256) public owed;

    constructor(address reward) MockERC20("Launch", "LAUNCH", 18) {
        rewardAsset = reward;
    }

    function accrue(address holder, uint256 amount) external {
        owed[holder] += amount;
    }

    function claimRewards(address to) external returns (uint256 amount) {
        amount = owed[msg.sender];
        owed[msg.sender] = 0;
        if (amount != 0) MockERC20(rewardAsset).mint(to, amount);
    }
}

/// @dev Mirrors Montra's Composite: in-kind mint (ceil) and redeem (floor), dead shares, exact arrival checks.
contract MockComposite is ERC20 {
    using SafeERC20 for IERC20;

    address public immutable factory;
    address[] internal _assets;
    uint256 public claimMask;
    bool internal _init;

    error NotFactory();
    error BadShares();
    error BadLength();
    error OverMax(address asset, uint256 amount, uint256 max);
    error UnderMin(address asset, uint256 amount, uint256 min);
    error Inexact(address asset);
    error NothingOut();
    error BadMask();

    constructor(string memory n, string memory s) ERC20(n, s) {
        factory = msg.sender;
    }

    function initialize(address[] calldata assets_, uint256 mask, address to) external {
        if (msg.sender != factory || _init) revert NotFactory();
        _init = true;
        _assets = assets_;
        claimMask = mask;
        _mint(0x000000000000000000000000000000000000dEaD, 1e15);
        _mint(to, 1e18 - 1e15);
    }

    function assets() external view returns (address[] memory) {
        return _assets;
    }

    function previewMint(uint256 shares) public view returns (uint256[] memory a) {
        uint256 s = totalSupply();
        a = new uint256[](_assets.length);
        for (uint256 i; i < a.length; ++i) {
            a[i] = Math.mulDiv(IERC20(_assets[i]).balanceOf(address(this)), shares, s, Math.Rounding.Ceil);
        }
    }

    function previewRedeem(uint256 shares) public view returns (uint256[] memory a) {
        uint256 s = totalSupply();
        a = new uint256[](_assets.length);
        for (uint256 i; i < a.length; ++i) {
            a[i] = Math.mulDiv(IERC20(_assets[i]).balanceOf(address(this)), shares, s);
        }
    }

    function harvest(uint256 mask) public {
        if (mask & ~claimMask != 0) revert BadMask();
        for (uint256 i; i < _assets.length; ++i) {
            if (mask & (1 << i) != 0) MockLaunchToken(_assets[i]).claimRewards(address(this));
        }
    }

    function mint(uint256 shares, address to, uint256[] calldata maxIn) external returns (uint256[] memory a) {
        if (shares == 0) revert BadShares();
        if (maxIn.length != _assets.length) revert BadLength();
        harvest(claimMask);
        a = previewMint(shares);
        for (uint256 i; i < a.length; ++i) {
            if (a[i] > maxIn[i]) revert OverMax(_assets[i], a[i], maxIn[i]);
        }
        for (uint256 i; i < a.length; ++i) {
            IERC20 t = IERC20(_assets[i]);
            uint256 b = t.balanceOf(address(this));
            t.safeTransferFrom(msg.sender, address(this), a[i]);
            if (t.balanceOf(address(this)) != b + a[i]) revert Inexact(address(t));
        }
        _mint(to, shares);
    }

    function redeem(uint256 shares, address to, uint256 skipMask, uint256[] calldata minOut)
        external
        returns (uint256[] memory a)
    {
        if (shares == 0) revert BadShares();
        if (minOut.length != _assets.length) revert BadLength();
        uint256 s = totalSupply();
        a = new uint256[](_assets.length);
        for (uint256 i; i < a.length; ++i) {
            if (skipMask & (1 << i) != 0) continue;
            a[i] = Math.mulDiv(IERC20(_assets[i]).balanceOf(address(this)), shares, s);
        }
        _burn(msg.sender, shares);
        bool any;
        for (uint256 i; i < a.length; ++i) {
            if (a[i] == 0) continue;
            if (a[i] < minOut[i]) revert UnderMin(_assets[i], a[i], minOut[i]);
            any = true;
            IERC20(_assets[i]).safeTransfer(to, a[i]);
        }
        if (!any) revert NothingOut();
    }
}

/// @dev Mirrors Montra's CompositeFactory.create checks, in order, and its seed pull from the caller.
contract MockFactory {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_ASSETS = 16;
    uint256 public constant MIN_UNITS = 1e6;
    address public immutable wrapped;
    uint256 public count;
    mapping(address => uint256) public indexOf;

    error BadLength();
    error BadAssets();
    error BelowFloor(address asset);
    error BadMask();
    error RewardNotHeld(address leg, address reward);
    error Inexact(address asset);

    constructor(address wrapped_) {
        wrapped = wrapped_;
    }

    function isComposite(address c) external view returns (bool) {
        return indexOf[c] != 0;
    }

    function create(
        string calldata name,
        string calldata symbol,
        address[] calldata assets,
        uint256[] calldata units,
        uint256 claimMask
    ) external returns (address composite) {
        uint256 n = assets.length;
        if (units.length != n) revert BadLength();
        if (n == 0 || n > MAX_ASSETS) revert BadAssets();
        address prev;
        for (uint256 i; i < n; ++i) {
            if (assets[i] <= prev) revert BadAssets();
            prev = assets[i];
        }
        for (uint256 i; i < n; ++i) {
            if (units[i] < MIN_UNITS) revert BelowFloor(assets[i]);
        }
        if (claimMask >> n != 0) revert BadMask();
        for (uint256 i; i < n; ++i) {
            if (claimMask & (1 << i) == 0) continue;
            address r = MockLaunchToken(assets[i]).rewardAsset();
            if (r == address(0)) r = wrapped;
            bool held;
            for (uint256 j; j < n; ++j) {
                if (assets[j] == r) held = true;
            }
            if (!held) revert RewardNotHeld(assets[i], r);
        }
        MockComposite c = new MockComposite(name, symbol);
        composite = address(c);
        indexOf[composite] = ++count;
        uint256[] memory b = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            b[i] = IERC20(assets[i]).balanceOf(composite);
            IERC20(assets[i]).safeTransferFrom(msg.sender, composite, units[i]);
        }
        for (uint256 i; i < n; ++i) {
            if (IERC20(assets[i]).balanceOf(composite) != b[i] + units[i]) revert Inexact(assets[i]);
        }
        c.initialize(assets, claimMask, msg.sender);
    }
}
