// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test, console} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Potluck} from "../../src/Potluck.sol";
import {ICompositeFactory, IComposite} from "../../src/interfaces/IComposite.sol";
import {Elysium, IWHYPE, ICompositeZap, IRegistry, PoolKey} from "../../script/Elysium.sol";

/// Runs against Elysium at a pinned block: `forge test --match-path 'test/fork/*'`.
contract PotluckForkTest is Test {
    uint256 constant FORK_BLOCK = 28_108_380;
    uint256 constant SHARES = 1e18 - 1e15;

    ICompositeFactory factory = ICompositeFactory(Elysium.FACTORY);
    Potluck potluck;

    address alice = makeAddr("alice"); // brings WHYPE
    address bob = makeAddr("bob"); // brings wNVDAx
    address carol = makeAddr("carol"); // brings wSPYx

    function setUp() public {
        uint256 blk = vm.envOr("FORK_BLOCK", FORK_BLOCK);
        if (blk == 0) vm.createSelectFork("elysium");
        else vm.createSelectFork("elysium", blk);
        potluck = new Potluck(factory);
    }

    function test_fork_registry_and_addresses() public view {
        IRegistry r = IRegistry(Elysium.REGISTRY);
        assertEq(r.get(bytes32("compositeFactory")), Elysium.FACTORY);
        assertEq(r.get(bytes32("compositeZap")), Elysium.ZAP);
        assertEq(r.get(bytes32("poolManager")), Elysium.POOL_MANAGER);
        assertEq(factory.wrapped(), Elysium.WHYPE);
        assertEq(potluck.wrapped(), Elysium.WHYPE);
        assertEq(factory.MAX_ASSETS(), 16);
        assertEq(factory.MIN_UNITS(), 1e6);
        assertTrue(factory.isComposite(Elysium.MEGACAP));
        address[] memory a = IComposite(Elysium.MEGACAP).assets();
        assertEq(a[0], Elysium.WNVDAX);
        assertEq(a[1], Elysium.WSPYX);
        assertEq(a[2], Elysium.WQQQX);
    }

    function _fromPoolManager(address token, address to, uint256 amount) internal {
        vm.prank(Elysium.POOL_MANAGER);
        IERC20(token).transfer(to, amount);
    }

    function _bring(address who, uint256 id, uint256 leg, address token, uint256 amount) internal {
        vm.startPrank(who);
        IERC20(token).approve(address(potluck), amount);
        potluck.contribute(id, leg, amount);
        vm.stopPrank();
    }

    /// Three wallets each bring one token; cook makes a real composite through the real factory.
    function test_fork_three_wallets_cook_claim_redeem() public {
        // WHYPE 0x bA87 < wNVDAx 0x1126? no: sort by address
        address[] memory assets = new address[](3);
        assets[0] = Elysium.WNVDAX; // 0x1126…
        assets[1] = Elysium.WSPYX; // 0x437c…
        assets[2] = Elysium.WHYPE; // 0xbA87…
        uint256[] memory targets = new uint256[](3);
        targets[0] = 0.0021e18;
        targets[1] = 0.0005e18;
        targets[2] = 0.005e18;
        uint256[] memory w = new uint256[](3);
        (w[0], w[1], w[2]) = (3400, 3300, 3300);

        uint256 countBefore = factory.count();
        uint256 id = potluck.open("Holiday Potluck", "POTLUCK", assets, targets, w, 0, uint64(block.timestamp + 3 days));

        vm.deal(alice, 1 ether);
        vm.prank(alice);
        IWHYPE(Elysium.WHYPE).deposit{value: 0.005e18}();
        _fromPoolManager(Elysium.WNVDAX, bob, 0.0021e18);
        _fromPoolManager(Elysium.WSPYX, carol, 0.0005e18);

        _bring(alice, id, 2, Elysium.WHYPE, 0.005e18);
        _bring(bob, id, 0, Elysium.WNVDAX, 0.0021e18);
        _bring(carol, id, 1, Elysium.WSPYX, 0.0005e18);
        assertEq(uint8(potluck.status(id)), uint8(Potluck.Status.Ready));

        uint256 g = gasleft();
        address c = potluck.cook(id);
        console.log("cook gas (3 legs, real factory):", g - gasleft());

        assertTrue(factory.isComposite(c));
        assertEq(factory.count(), countBefore + 1);
        assertEq(factory.indexOf(c), countBefore + 1);
        assertEq(IERC20(c).totalSupply(), 1e18);
        assertEq(IERC20(c).balanceOf(address(0xdEaD)), 1e15);
        assertEq(IERC20(c).balanceOf(address(potluck)), SHARES);
        address[] memory held = IComposite(c).assets();
        assertEq(held.length, 3);
        assertEq(held[2], Elysium.WHYPE);
        uint256[] memory perShare = IComposite(c).previewRedeem(1e18);
        assertEq(perShare[0], 0.0021e18);
        assertEq(perShare[1], 0.0005e18);
        assertEq(perShare[2], 0.005e18);
        for (uint256 i; i < 3; ++i) {
            assertEq(IERC20(assets[i]).balanceOf(address(potluck)), 0);
            assertEq(IERC20(assets[i]).allowance(address(potluck), Elysium.FACTORY), 0);
        }

        uint256 total;
        address[3] memory who = [alice, bob, carol];
        for (uint256 k; k < 3; ++k) {
            vm.prank(who[k]);
            total += potluck.claim(id);
        }
        assertLe(total, SHARES);
        assertGe(total + 6, SHARES);
        assertEq(IERC20(c).balanceOf(bob), SHARES * 3400 / 10_000);

        // each holder redeems in kind through the real composite
        for (uint256 k; k < 3; ++k) {
            uint256 s = IERC20(c).balanceOf(who[k]);
            uint256[] memory expect = IComposite(c).previewRedeem(s);
            vm.prank(who[k]);
            uint256[] memory out = IComposite(c).redeem(s, who[k], 0, expect);
            for (uint256 i; i < 3; ++i) {
                assertEq(out[i], expect[i]);
            }
            assertEq(IERC20(c).balanceOf(who[k]), 0);
            assertGt(IERC20(Elysium.WSPYX).balanceOf(who[k]), 0);
        }
        // after a full exit the composite keeps only its locked slice (and rounding)
        assertEq(IERC20(c).totalSupply(), 1e15 + (SHARES - total));
    }

    /// The real factory pulls from its caller (Potluck), which must approve the factory, not the composite.
    function test_fork_factory_pulls_from_caller_with_factory_approval() public {
        vm.deal(address(this), 1 ether);
        IWHYPE(Elysium.WHYPE).deposit{value: 1e6}();
        address[] memory a = new address[](1);
        a[0] = Elysium.WHYPE;
        uint256[] memory u = new uint256[](1);
        u[0] = 1e6;
        vm.expectRevert(); // no approval: the pull fails
        factory.create("x", "x", a, u, 0);
        IERC20(Elysium.WHYPE).approve(Elysium.FACTORY, 1e6);
        address c = factory.create("x", "x", a, u, 0);
        assertEq(IERC20(c).balanceOf(address(this)), SHARES);
        assertEq(IERC20(Elysium.WHYPE).balanceOf(c), 1e6);
    }

    /// MONTRA is a Montra launch token whose reward asset is KNTQ: a real claim leg.
    function test_fork_claim_leg_montra_with_kntq() public {
        assertEq(ILaunch(Elysium.MONTRA).rewardAsset(), Elysium.KNTQ);
        address[] memory a = new address[](2);
        a[0] = Elysium.MONTRA; // 0x063f…
        a[1] = Elysium.KNTQ; // 0xe45a…
        uint256[] memory t = new uint256[](2);
        t[0] = 50e18;
        t[1] = 1e6; // a reward leg at the floor
        uint256[] memory w = new uint256[](2);
        (w[0], w[1]) = (9999, 1);
        uint256 id = potluck.open("Launch Pot", "LPOT", a, t, w, 1, uint64(block.timestamp + 1 days));

        _fromPoolManager(Elysium.MONTRA, alice, 50e18);
        _fromPoolManager(Elysium.KNTQ, bob, 1e6);
        _bring(alice, id, 0, Elysium.MONTRA, 50e18);
        _bring(bob, id, 1, Elysium.KNTQ, 1e6);
        address c = potluck.cook(id);
        assertTrue(factory.isComposite(c));
        assertEq(IComposite(c).claimMask(), 1);

        // anyone can harvest the flagged leg for everyone; rewards land as balance
        vm.roll(block.number + 1000);
        vm.warp(block.timestamp + 1 hours);
        uint256 before = IERC20(Elysium.KNTQ).balanceOf(c);
        IComposite(c).harvest(1);
        assertGe(IERC20(Elysium.KNTQ).balanceOf(c), before);
        vm.prank(alice);
        assertEq(potluck.claim(id), SHARES * 9999 / 10_000);
    }

    /// Flagging MONTRA without KNTQ in the list: Potluck refuses at open, as the factory would at create.
    function test_fork_reward_not_held() public {
        address[] memory a = new address[](2);
        a[0] = Elysium.MONTRA;
        a[1] = Elysium.WHYPE;
        uint256[] memory t = new uint256[](2);
        (t[0], t[1]) = (1e18, 1e6);
        uint256[] memory w = new uint256[](2);
        (w[0], w[1]) = (5000, 5000);
        vm.expectRevert(abi.encodeWithSelector(Potluck.RewardNotHeld.selector, Elysium.MONTRA, Elysium.KNTQ));
        potluck.open("Bad", "BAD", a, t, w, 1, uint64(block.timestamp + 1 days));

        // and the real factory agrees
        _fromPoolManager(Elysium.MONTRA, address(this), 1e18);
        vm.deal(address(this), 1 ether);
        IWHYPE(Elysium.WHYPE).deposit{value: 1e6}();
        IERC20(Elysium.MONTRA).approve(Elysium.FACTORY, 1e18);
        IERC20(Elysium.WHYPE).approve(Elysium.FACTORY, 1e6);
        vm.expectRevert(abi.encodeWithSignature("RewardNotHeld(address,address)", Elysium.MONTRA, Elysium.KNTQ));
        factory.create("Bad", "BAD", a, t, 1);
    }

    /// The demo's token source: zap HYPE into MEGACAP, then redeem in kind for the three stock tokens.
    function test_fork_zap_megacap_then_redeem_in_kind() public {
        address me = makeAddr("deployer");
        vm.deal(me, 1 ether);
        uint256 shares = 0.1e18;
        uint256[] memory need = IComposite(Elysium.MEGACAP).previewMint(shares);
        ICompositeZap.Buy memory b = Elysium.megacapBuy(shares, need, type(uint128).max, me, block.timestamp + 600);
        // first, simulate with loose bounds to learn the real cost of each leg
        vm.prank(me);
        uint256[] memory spent = ICompositeZap(Elysium.ZAP).zapIn{value: 0.05 ether}(b);
        uint256 sum;
        for (uint256 i; i < spent.length; ++i) {
            console.log("leg", i, "spent wei", spent[i]);
            sum += spent[i];
        }
        console.log("zapIn total HYPE wei:", sum);
        assertEq(IERC20(Elysium.MEGACAP).balanceOf(me), shares);

        vm.prank(me);
        uint256[] memory out = IComposite(Elysium.MEGACAP).redeem(shares, me, 0, new uint256[](3));
        assertEq(IERC20(Elysium.WNVDAX).balanceOf(me), out[0]);
        assertEq(IERC20(Elysium.WSPYX).balanceOf(me), out[1]);
        assertEq(IERC20(Elysium.WQQQX).balanceOf(me), out[2]);
        console.log("redeemed wNVDAx, wSPYx, wQQQx:", out[0], out[1], out[2]);
    }
}

interface ILaunch {
    function rewardAsset() external view returns (address);
}
