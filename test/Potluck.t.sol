// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Potluck} from "../src/Potluck.sol";
import {ICompositeFactory} from "../src/interfaces/IComposite.sol";
import {MockERC20, FeeToken, MockLaunchToken, MockComposite, MockFactory} from "./mocks/Mocks.sol";

contract PotluckBase is Test {
    uint256 constant SHARES = 1e18 - 1e15;

    MockERC20 wrapped;
    MockFactory factory;
    Potluck potluck;
    address[] toks; // sorted

    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address carol = makeAddr("carol");
    address dave = makeAddr("dave");

    function setUp() public virtual {
        wrapped = new MockERC20("Wrapped HYPE", "WHYPE", 18);
        factory = new MockFactory(address(wrapped));
        potluck = new Potluck(ICompositeFactory(address(factory)));
        for (uint256 i; i < 4; ++i) {
            toks.push(address(new MockERC20("T", "T", 18)));
        }
        _sort(toks);
    }

    function _sort(address[] storage a) internal {
        for (uint256 i = 1; i < a.length; ++i) {
            for (uint256 j = i; j > 0 && a[j - 1] > a[j]; --j) {
                (a[j - 1], a[j]) = (a[j], a[j - 1]);
            }
        }
    }

    function _arr(address a, address b, address c) internal pure returns (address[] memory r) {
        r = new address[](3);
        (r[0], r[1], r[2]) = (a, b, c);
    }

    function _u(uint256 a, uint256 b, uint256 c) internal pure returns (uint256[] memory r) {
        r = new uint256[](3);
        (r[0], r[1], r[2]) = (a, b, c);
    }

    /// Opens a 3-leg pot over toks[0..2] with targets 1e18, 2e18, 3e18 and weights 50/30/20 %.
    function _open3() internal returns (uint256) {
        return potluck.open(
            "Holiday Pot",
            "XMAS",
            _arr(toks[0], toks[1], toks[2]),
            _u(1e18, 2e18, 3e18),
            _u(5000, 3000, 2000),
            0,
            uint64(block.timestamp + 1 days)
        );
    }

    function _bring(address who, uint256 potId, uint256 leg, uint256 amount) internal {
        (address[] memory assets,,,) = potluck.legs(potId);
        MockERC20(assets[leg]).mint(who, amount);
        vm.startPrank(who);
        IERC20(assets[leg]).approve(address(potluck), amount);
        potluck.contribute(potId, leg, amount);
        vm.stopPrank();
    }
}

contract PotluckUnitTest is PotluckBase {
    // ------------------------------------------------------------------ open

    function test_open_stores_pot() public {
        uint256 id = _open3();
        assertEq(id, 0);
        assertEq(potluck.potCount(), 1);
        Potluck.PotView memory v = potluck.pot(id);
        assertEq(v.organizer, address(this));
        assertEq(v.name, "Holiday Pot");
        assertEq(v.symbol, "XMAS");
        assertEq(v.assets.length, 3);
        assertEq(v.targets[2], 3e18);
        assertEq(v.weightsBps[0], 5000);
        assertEq(uint8(v.status), uint8(Potluck.Status.Open));
    }

    function test_open_rejects_unsorted_and_duplicates() public {
        vm.expectRevert(Potluck.BadAssets.selector);
        potluck.open("a", "a", _arr(toks[1], toks[0], toks[2]), _u(1e6, 1e6, 1e6), _u(1, 1, 9998), 0, _dl());
        vm.expectRevert(Potluck.BadAssets.selector);
        potluck.open("a", "a", _arr(toks[0], toks[0], toks[2]), _u(1e6, 1e6, 1e6), _u(1, 1, 9998), 0, _dl());
        vm.expectRevert(Potluck.BadAssets.selector);
        potluck.open("a", "a", new address[](0), new uint256[](0), new uint256[](0), 0, _dl());
    }

    function test_open_rejects_more_than_16() public {
        address[] memory a = new address[](17);
        uint256[] memory t = new uint256[](17);
        uint256[] memory w = new uint256[](17);
        vm.expectRevert(Potluck.BadAssets.selector);
        potluck.open("a", "a", a, t, w, 0, _dl());
    }

    function test_open_rejects_bad_targets_weights_deadline_names() public {
        address[] memory a = _arr(toks[0], toks[1], toks[2]);
        vm.expectRevert(abi.encodeWithSelector(Potluck.BadTarget.selector, 1));
        potluck.open("a", "a", a, _u(1e6, 1e6 - 1, 1e6), _u(1, 1, 9998), 0, _dl());
        vm.expectRevert(Potluck.BadWeights.selector);
        potluck.open("a", "a", a, _u(1e6, 1e6, 1e6), _u(1, 1, 9997), 0, _dl());
        vm.expectRevert(Potluck.BadWeights.selector);
        potluck.open("a", "a", a, _u(1e6, 1e6, 1e6), _u(0, 1, 9999), 0, _dl());
        vm.expectRevert(Potluck.BadDeadline.selector);
        potluck.open("a", "a", a, _u(1e6, 1e6, 1e6), _u(1, 1, 9998), 0, uint64(block.timestamp));
        vm.expectRevert(Potluck.BadDeadline.selector);
        potluck.open("a", "a", a, _u(1e6, 1e6, 1e6), _u(1, 1, 9998), 0, uint64(block.timestamp + 30 days + 1));
        vm.expectRevert(Potluck.BadName.selector);
        potluck.open("", "a", a, _u(1e6, 1e6, 1e6), _u(1, 1, 9998), 0, _dl());
        vm.expectRevert(Potluck.BadName.selector);
        potluck.open("a", "ABCDEFGHIJKLMNOPQ", a, _u(1e6, 1e6, 1e6), _u(1, 1, 9998), 0, _dl());
        vm.expectRevert(Potluck.BadLength.selector);
        potluck.open("a", "a", a, _u(1e6, 1e6, 1e6), new uint256[](2), 0, _dl());
        vm.expectRevert(Potluck.BadMask.selector);
        potluck.open("a", "a", a, _u(1e6, 1e6, 1e6), _u(1, 1, 9998), 8, _dl());
    }

    function test_open_rejects_eoa_asset() public {
        address[] memory a = new address[](1);
        a[0] = address(0xBEEF);
        uint256[] memory t = new uint256[](1);
        t[0] = 1e6;
        uint256[] memory w = new uint256[](1);
        w[0] = 10_000;
        vm.expectRevert(abi.encodeWithSelector(Potluck.NoCode.selector, address(0xBEEF)));
        potluck.open("a", "a", a, t, w, 0, _dl());
    }

    function test_open_claim_leg_requires_reward_in_list() public {
        MockLaunchToken launch = new MockLaunchToken(address(wrapped)); // pays native → read as WHYPE
        address[] memory a = new address[](2);
        (a[0], a[1]) = address(launch) < toks[0] ? (address(launch), toks[0]) : (toks[0], address(launch));
        uint256 bit = a[0] == address(launch) ? 1 : 2;
        uint256[] memory t = new uint256[](2);
        (t[0], t[1]) = (1e18, 1e18);
        uint256[] memory w = new uint256[](2);
        (w[0], w[1]) = (5000, 5000);
        vm.expectRevert(abi.encodeWithSelector(Potluck.RewardNotHeld.selector, address(launch), address(wrapped)));
        potluck.open("a", "a", a, t, w, bit, _dl());
    }

    // ------------------------------------------------------------ contribute

    function test_contribute_and_views() public {
        uint256 id = _open3();
        _bring(alice, id, 0, 4e17);
        _bring(bob, id, 0, 6e17);
        _bring(bob, id, 1, 1e18);
        (,, uint256[] memory filled,) = potluck.legs(id);
        assertEq(filled[0], 1e18);
        assertEq(filled[1], 1e18);
        assertEq(potluck.contribution(id, 0, alice), 4e17);
        uint256[] memory c = potluck.contributionsOf(id, bob);
        assertEq(c[0], 6e17);
        assertEq(c[1], 1e18);
        assertEq(potluck.pot(id).contributors, 2);
        assertEq(potluck.joinerCount(id), 2);
        assertEq(potluck.joiners(id, 0, 10)[1], bob);
        assertEq(IERC20(toks[0]).balanceOf(address(potluck)), 1e18);
    }

    function test_contribute_cannot_exceed_target() public {
        uint256 id = _open3();
        _bring(alice, id, 0, 7e17);
        MockERC20(toks[0]).mint(bob, 4e17);
        vm.startPrank(bob);
        IERC20(toks[0]).approve(address(potluck), 4e17);
        vm.expectRevert(abi.encodeWithSelector(Potluck.OverTarget.selector, 0, 3e17));
        potluck.contribute(id, 0, 4e17);
        vm.stopPrank();
    }

    function test_contribute_rejects_after_deadline_bad_leg_zero() public {
        uint256 id = _open3();
        vm.expectRevert(abi.encodeWithSelector(Potluck.BadLeg.selector, 3));
        potluck.contribute(id, 3, 1);
        vm.expectRevert(Potluck.BadAmount.selector);
        potluck.contribute(id, 0, 0);
        vm.expectRevert(abi.encodeWithSelector(Potluck.UnknownPot.selector, 9));
        potluck.contribute(9, 0, 1);
        vm.warp(block.timestamp + 1 days + 1);
        vm.expectRevert(Potluck.PastDeadline.selector);
        potluck.contribute(id, 0, 1);
    }

    function test_contribute_rejects_fee_on_transfer() public {
        FeeToken fee = new FeeToken();
        address[] memory a = new address[](1);
        a[0] = address(fee);
        uint256[] memory t = new uint256[](1);
        t[0] = 1e18;
        uint256[] memory w = new uint256[](1);
        w[0] = 10_000;
        uint256 id = potluck.open("f", "F", a, t, w, 0, _dl());
        fee.mint(alice, 1e18);
        vm.startPrank(alice);
        fee.approve(address(potluck), 1e18);
        vm.expectRevert(abi.encodeWithSelector(Potluck.Inexact.selector, address(fee)));
        potluck.contribute(id, 0, 1e18);
        vm.stopPrank();
    }

    // -------------------------------------------------------------- withdraw

    function test_withdraw_partial_and_full() public {
        uint256 id = _open3();
        _bring(alice, id, 0, 5e17);
        vm.startPrank(alice);
        potluck.withdraw(id, 0, 2e17);
        assertEq(potluck.contribution(id, 0, alice), 3e17);
        assertEq(potluck.pot(id).contributors, 1);
        potluck.withdraw(id, 0, 3e17);
        vm.stopPrank();
        assertEq(potluck.pot(id).contributors, 0);
        assertEq(IERC20(toks[0]).balanceOf(alice), 5e17);
        assertEq(IERC20(toks[0]).balanceOf(address(potluck)), 0);
        (,, uint256[] memory filled,) = potluck.legs(id);
        assertEq(filled[0], 0);
    }

    function test_withdraw_more_than_held_reverts() public {
        uint256 id = _open3();
        _bring(alice, id, 0, 5e17);
        vm.prank(bob);
        vm.expectRevert(Potluck.BadAmount.selector);
        potluck.withdraw(id, 0, 1);
        vm.prank(alice);
        vm.expectRevert(Potluck.BadAmount.selector);
        potluck.withdraw(id, 0, 5e17 + 1);
    }

    // ------------------------------------------------------------------ cook

    function _fill3(uint256 id) internal {
        _bring(alice, id, 0, 1e18);
        _bring(bob, id, 1, 2e18);
        _bring(carol, id, 2, 1e18);
        _bring(dave, id, 2, 2e18);
    }

    function test_cook_creates_composite_and_claims_split_by_weights() public {
        uint256 id = _open3();
        _fill3(id);
        assertEq(uint8(potluck.status(id)), uint8(Potluck.Status.Ready));
        address c = potluck.cook(id);
        assertTrue(factory.isComposite(c));
        Potluck.PotView memory v = potluck.pot(id);
        assertEq(v.composite, c);
        assertEq(v.sharesReceived, SHARES);
        assertEq(uint8(v.status), uint8(Potluck.Status.Cooked));
        assertEq(IERC20(c).balanceOf(address(0xdEaD)), 1e15);
        for (uint256 i; i < 3; ++i) {
            assertEq(IERC20(toks[i]).balanceOf(address(potluck)), 0);
            assertEq(IERC20(toks[i]).allowance(address(potluck), address(factory)), 0);
        }
        assertEq(MockComposite(c).previewRedeem(1e18)[1], 2e18);

        vm.prank(alice);
        uint256 a = potluck.claim(id);
        vm.prank(bob);
        uint256 b = potluck.claim(id);
        vm.prank(carol);
        uint256 cc = potluck.claim(id);
        vm.prank(dave);
        uint256 d = potluck.claim(id);
        assertEq(a, SHARES * 5000 / 10_000);
        assertEq(b, SHARES * 3000 / 10_000);
        assertEq(cc, (SHARES * 2000 / 10_000) / 3);
        assertEq(d, (SHARES * 2000 / 10_000) * 2 / 3);
        assertLe(a + b + cc + d, SHARES);
        assertGe(a + b + cc + d + 4, SHARES);
        assertEq(IERC20(c).balanceOf(alice), a);
        assertEq(potluck.pot(id).sharesClaimed, a + b + cc + d);
    }

    function test_cook_reverts_unless_every_leg_full() public {
        uint256 id = _open3();
        _bring(alice, id, 0, 1e18);
        _bring(bob, id, 1, 2e18);
        _bring(carol, id, 2, 3e18 - 1);
        vm.expectRevert(abi.encodeWithSelector(Potluck.NotFull.selector, 2));
        potluck.cook(id);
    }

    function test_cook_twice_reverts_and_no_contribute_or_withdraw_after() public {
        uint256 id = _open3();
        _fill3(id);
        potluck.cook(id);
        vm.expectRevert(Potluck.AlreadyCooked.selector);
        potluck.cook(id);
        vm.prank(alice);
        vm.expectRevert(Potluck.AlreadyCooked.selector);
        potluck.withdraw(id, 0, 1);
        vm.expectRevert(Potluck.AlreadyCooked.selector);
        potluck.contribute(id, 0, 1);
    }

    function test_full_pot_can_cook_after_deadline_until_someone_leaves() public {
        uint256 id = _open3();
        _fill3(id);
        vm.warp(block.timestamp + 2 days);
        assertEq(uint8(potluck.status(id)), uint8(Potluck.Status.Ready));
        uint256 snap = vm.snapshotState();
        potluck.cook(id);
        vm.revertToState(snap);
        vm.prank(alice);
        potluck.refund(id);
        assertEq(uint8(potluck.status(id)), uint8(Potluck.Status.Expired));
        vm.expectRevert(abi.encodeWithSelector(Potluck.NotFull.selector, 0));
        potluck.cook(id);
    }

    function test_two_pots_same_token_are_isolated() public {
        uint256 id0 = _open3();
        uint256 id1 = _open3();
        _fill3(id0);
        _bring(alice, id1, 0, 1e18);
        potluck.cook(id0);
        assertEq(IERC20(toks[0]).balanceOf(address(potluck)), 1e18);
        vm.warp(block.timestamp + 2 days);
        vm.prank(alice);
        potluck.refund(id1);
        assertEq(IERC20(toks[0]).balanceOf(alice), 1e18);
    }

    // ----------------------------------------------------------------- claim

    function test_no_claim_before_cook_and_no_double_claim() public {
        uint256 id = _open3();
        _fill3(id);
        vm.prank(alice);
        vm.expectRevert(Potluck.NotCooked.selector);
        potluck.claim(id);
        assertEq(potluck.claimable(id, alice), 0);
        assertEq(potluck.projectedShares(id, alice, SHARES), SHARES / 2);
        potluck.cook(id);
        assertEq(potluck.claimable(id, alice), SHARES / 2);
        vm.startPrank(alice);
        potluck.claim(id);
        vm.expectRevert(Potluck.AlreadyClaimed.selector);
        potluck.claim(id);
        vm.stopPrank();
        assertEq(potluck.claimable(id, alice), 0);
        vm.prank(makeAddr("stranger"));
        vm.expectRevert(Potluck.NothingToClaim.selector);
        potluck.claim(id);
    }

    function test_holder_can_redeem_in_kind() public {
        uint256 id = _open3();
        _fill3(id);
        address c = potluck.cook(id);
        vm.startPrank(alice);
        uint256 s = potluck.claim(id);
        MockComposite(c).redeem(s, alice, 0, new uint256[](3));
        vm.stopPrank();
        // half the shares: about half of every leg, rounded down
        assertApproxEqAbs(IERC20(toks[0]).balanceOf(alice), uint256(1e18) / 2 * 1e18 / 1e18, 1e15);
        assertGt(IERC20(toks[2]).balanceOf(alice), 1.49e18);
    }

    // ---------------------------------------------------------------- refund

    function test_refund_returns_exact_amounts() public {
        uint256 id = _open3();
        _bring(alice, id, 0, 3e17);
        _bring(alice, id, 2, 5e17);
        _bring(bob, id, 1, 1e18);
        vm.prank(alice);
        vm.expectRevert(Potluck.NotExpired.selector);
        potluck.refund(id);
        vm.warp(block.timestamp + 1 days + 1);
        assertEq(uint8(potluck.status(id)), uint8(Potluck.Status.Expired));
        vm.prank(alice);
        uint256[] memory r = potluck.refund(id);
        assertEq(r[0], 3e17);
        assertEq(r[1], 0);
        assertEq(r[2], 5e17);
        assertEq(IERC20(toks[0]).balanceOf(alice), 3e17);
        assertEq(IERC20(toks[2]).balanceOf(alice), 5e17);
        vm.prank(alice);
        vm.expectRevert(Potluck.NothingToRefund.selector);
        potluck.refund(id);
        assertEq(potluck.pot(id).contributors, 1);
    }

    function test_no_refund_after_cook() public {
        uint256 id = _open3();
        _fill3(id);
        potluck.cook(id);
        vm.warp(block.timestamp + 2 days);
        vm.prank(alice);
        vm.expectRevert(Potluck.AlreadyCooked.selector);
        potluck.refund(id);
    }

    // ----------------------------------------------------------- claim legs

    function test_claim_leg_cooks_and_harvests() public {
        MockERC20 reward = new MockERC20("R", "R", 18);
        MockLaunchToken launch = new MockLaunchToken(address(reward));
        address[] memory a = new address[](2);
        bool launchFirst = address(launch) < address(reward);
        (a[0], a[1]) = launchFirst ? (address(launch), address(reward)) : (address(reward), address(launch));
        uint256 mask = launchFirst ? 1 : 2;
        uint256[] memory t = new uint256[](2);
        (t[0], t[1]) = (1e18, 1e6);
        uint256[] memory w = new uint256[](2);
        (w[0], w[1]) = launchFirst ? (uint256(9999), uint256(1)) : (uint256(1), uint256(9999));
        if (!launchFirst) (t[0], t[1]) = (1e6, 1e18);
        uint256 id = potluck.open("L", "L", a, t, w, mask, _dl());
        _bring(alice, id, launchFirst ? 0 : 1, 1e18);
        _bring(bob, id, launchFirst ? 1 : 0, 1e6);
        address c = potluck.cook(id);
        assertEq(MockComposite(c).claimMask(), mask);
        launch.accrue(c, 5e17);
        MockComposite(c).harvest(mask);
        assertEq(reward.balanceOf(c), 1e6 + 5e17);
    }

    function _dl() internal view returns (uint64) {
        return uint64(block.timestamp + 1 days);
    }
}

contract PotluckFuzzTest is PotluckBase {
    /// Many contributors in each leg; claims sum to at most the shares and each is its weighted slice.
    function testFuzz_claims_proportional_and_bounded(uint256 seed, uint8 nUsers, uint16 w0, uint16 w1) public {
        nUsers = uint8(bound(nUsers, 1, 12));
        w0 = uint16(bound(w0, 1, 9998));
        w1 = uint16(bound(w1, 1, 9999 - w0));
        uint256[] memory w = _u(w0, w1, 10_000 - uint256(w0) - w1);
        uint256[] memory t = _u(
            bound(uint256(keccak256(abi.encode(seed, 1))), 1e6, 1e30),
            bound(uint256(keccak256(abi.encode(seed, 2))), 1e6, 1e30),
            bound(uint256(keccak256(abi.encode(seed, 3))), 1e6, 1e30)
        );
        uint256 id = potluck.open("F", "F", _arr(toks[0], toks[1], toks[2]), t, w, 0, uint64(block.timestamp + 1));

        address[] memory users = new address[](nUsers);
        for (uint256 u; u < nUsers; ++u) {
            users[u] = address(uint160(0x10000 + u));
        }
        // fill each leg by random chunks; the last user tops up
        for (uint256 leg; leg < 3; ++leg) {
            uint256 left = t[leg];
            for (uint256 u; u < nUsers && left > 0; ++u) {
                uint256 amt = u == nUsers - 1 ? left : bound(uint256(keccak256(abi.encode(seed, leg, u))), 0, left);
                if (amt == 0) continue;
                _bring(users[u], id, leg, amt);
                left -= amt;
            }
        }
        address c = potluck.cook(id);

        uint256 total;
        for (uint256 u; u < nUsers; ++u) {
            uint256 expected;
            for (uint256 leg; leg < 3; ++leg) {
                uint256 legShares = SHARES * w[leg] / 10_000;
                expected += legShares * potluck.contribution(id, leg, users[u]) / t[leg];
            }
            uint256 owed = potluck.claimable(id, users[u]);
            assertEq(owed, expected);
            // the exact real-valued slice, minus at most one wei per leg
            if (owed == 0) continue;
            vm.prank(users[u]);
            potluck.claim(id);
            total += owed;
        }
        assertLe(total, SHARES);
        // dust: one wei per leg from the leg split, plus under one wei per (user, leg) slice
        assertGe(total + 3 + 3 * uint256(nUsers), SHARES);
        assertEq(IERC20(c).balanceOf(address(potluck)), SHARES - total);
    }

    function testFuzz_refund_returns_exact(uint256 a0, uint256 a1, uint256 a2) public {
        uint256 id = _open3();
        a0 = bound(a0, 0, 1e18);
        a1 = bound(a1, 0, 2e18);
        a2 = bound(a2, 0, 3e18 - 1); // never full
        if (a0 > 0) _bring(alice, id, 0, a0);
        if (a1 > 0) _bring(alice, id, 1, a1);
        if (a2 > 0) _bring(alice, id, 2, a2);
        vm.warp(block.timestamp + 1 days + 1);
        vm.prank(alice);
        if (a0 + a1 + a2 == 0) {
            vm.expectRevert(Potluck.NothingToRefund.selector);
            potluck.refund(id);
            return;
        }
        potluck.refund(id);
        assertEq(IERC20(toks[0]).balanceOf(alice), a0);
        assertEq(IERC20(toks[1]).balanceOf(alice), a1);
        assertEq(IERC20(toks[2]).balanceOf(alice), a2);
        for (uint256 i; i < 3; ++i) {
            assertEq(IERC20(toks[i]).balanceOf(address(potluck)), 0);
        }
    }

    function testFuzz_contribute_cannot_exceed_target(uint256 first, uint256 second) public {
        uint256 id = _open3();
        first = bound(first, 1, 1e18);
        second = bound(second, 1, 2e18);
        _bring(alice, id, 0, first);
        MockERC20(toks[0]).mint(bob, second);
        vm.startPrank(bob);
        IERC20(toks[0]).approve(address(potluck), second);
        if (first + second > 1e18) {
            vm.expectRevert(abi.encodeWithSelector(Potluck.OverTarget.selector, 0, 1e18 - first));
        }
        potluck.contribute(id, 0, second);
        vm.stopPrank();
        (,, uint256[] memory filled,) = potluck.legs(id);
        assertLe(filled[0], 1e18);
    }

    function testFuzz_cook_reverts_unless_full(uint256 a0, uint256 a1, uint256 a2) public {
        uint256 id = _open3();
        a0 = bound(a0, 1, 1e18);
        a1 = bound(a1, 1, 2e18);
        a2 = bound(a2, 1, 3e18);
        _bring(alice, id, 0, a0);
        _bring(bob, id, 1, a1);
        _bring(carol, id, 2, a2);
        if (a0 != 1e18 || a1 != 2e18 || a2 != 3e18) {
            vm.expectRevert();
            potluck.cook(id);
            vm.prank(alice);
            vm.expectRevert(Potluck.NotCooked.selector);
            potluck.claim(id);
        } else {
            potluck.cook(id);
        }
    }
}
