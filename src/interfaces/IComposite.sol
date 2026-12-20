// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @notice The parts of Montra's CompositeFactory that Potluck calls.
/// @dev https://composites.montramarkets.xyz/docs/contracts
interface ICompositeFactory {
    function create(
        string calldata name,
        string calldata symbol,
        address[] calldata assets,
        uint256[] calldata units,
        uint256 claimMask
    ) external returns (address composite);

    function isComposite(address composite) external view returns (bool);
    function indexOf(address composite) external view returns (uint256);
    function count() external view returns (uint256);
    function MAX_ASSETS() external view returns (uint256);
    function MIN_UNITS() external view returns (uint256);
    function wrapped() external view returns (address);
}

/// @notice The parts of a Montra composite that Potluck (and its frontend) read.
interface IComposite {
    function assets() external view returns (address[] memory);
    function claimMask() external view returns (uint256);
    function previewMint(uint256 shares) external view returns (uint256[] memory amountsIn);
    function previewRedeem(uint256 shares) external view returns (uint256[] memory amountsOut);
    function mint(uint256 shares, address to, uint256[] calldata maxIn) external returns (uint256[] memory amountsIn);
    function redeem(uint256 shares, address to, uint256 skipMask, uint256[] calldata minOut)
        external
        returns (uint256[] memory amountsOut);
    function harvest(uint256 mask) external;
}

/// @notice A Montra launch token, as a claim leg declares it.
interface ILaunchToken {
    function rewardAsset() external view returns (address);
    function claimRewards(address to) external returns (uint256 amount);
}
