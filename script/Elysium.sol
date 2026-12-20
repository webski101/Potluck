// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// Uniswap v4's PoolKey, as the zap takes it: (currency0, currency1, fee, tickSpacing, hooks).
struct PoolKey {
    address currency0;
    address currency1;
    uint24 fee;
    int24 tickSpacing;
    address hooks;
}

interface ICompositeZap {
    struct Buy {
        address composite;
        uint256 shares;
        PoolKey[][] routes;
        uint256[] maxSpend;
        address to;
        uint256 deadline;
    }

    function zapIn(Buy calldata b) external payable returns (uint256[] memory spent);
}

interface IWHYPE {
    function deposit() external payable;
    function withdraw(uint256) external;
}

interface IRegistry {
    function get(bytes32 key) external view returns (address);
}

/// Elysium (chain 99901) addresses, each checked on chain (see test/fork).
library Elysium {
    uint256 internal constant CHAIN_ID = 99901;
    address internal constant REGISTRY = 0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7;
    address internal constant FACTORY = 0x8263E6DA770ee872c48A57E934Fc633f519205ab;
    address internal constant ZAP = 0x8D92c4691A737840C7555Fc00FbbB84df5190490;
    address internal constant POOL_MANAGER = 0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1;
    address internal constant WHYPE = 0xbA876237B0F021A6c6D852d6c26E107997cC5E81;
    address internal constant MEGACAP = 0xC76051eC06D24F434D8CcA2929c90af32fEE3a66;
    address internal constant WNVDAX = 0x11265018bF2d5a99fb71EFaE73aD670203C1dF44;
    address internal constant WSPYX = 0x437c847644ff22Cbcf0eA56896aA25504Aad93b4;
    address internal constant WQQQX = 0x9039Ebd84eE2a0e198EB265E692390762995872C;
    address internal constant KNTQ = 0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0;
    address internal constant MONTRA = 0x063F7Cc5339f92a5FD7BaF3D22233044FdA1F327;

    /// The hookless native-HYPE pool of `token` at 0.30% / tick spacing 60.
    function hypePool(address token) internal pure returns (PoolKey memory) {
        return PoolKey({currency0: address(0), currency1: token, fee: 3000, tickSpacing: 60, hooks: address(0)});
    }

    /// A zapIn of MEGACAP (wNVDAx, wSPYx, wQQQx), each bought through its one HYPE pool.
    function megacapBuy(uint256 shares, uint256[] memory, uint256 maxEach, address to, uint256 deadline)
        internal
        pure
        returns (ICompositeZap.Buy memory b)
    {
        uint256[] memory maxSpend = new uint256[](3);
        (maxSpend[0], maxSpend[1], maxSpend[2]) = (maxEach, maxEach, maxEach);
        return megacapBuyBounded(shares, maxSpend, to, deadline);
    }

    function megacapBuyBounded(uint256 shares, uint256[] memory maxSpend, address to, uint256 deadline)
        internal
        pure
        returns (ICompositeZap.Buy memory b)
    {
        PoolKey[][] memory routes = new PoolKey[][](3);
        address[3] memory legs = [WNVDAX, WSPYX, WQQQX];
        for (uint256 i; i < 3; ++i) {
            routes[i] = new PoolKey[](1);
            routes[i][0] = hypePool(legs[i]);
        }
        b = ICompositeZap.Buy({
            composite: MEGACAP, shares: shares, routes: routes, maxSpend: maxSpend, to: to, deadline: deadline
        });
    }
}
