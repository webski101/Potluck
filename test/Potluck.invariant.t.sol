// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Potluck} from "../src/Potluck.sol";
import {ICompositeFactory} from "../src/interfaces/IComposite.sol";
import {MockERC20, MockFactory} from "./mocks/Mocks.sol";

contract Handler is Test {
    Potluck public potluck;
    address[] public toks;
    address[] public users;
    uint256 public pots;
    uint256 public ghostCooks;
    uint256 public ghostClaims;
    uint256 public ghostRefunds;
    uint256 public ghostWithdraws;

    constructor(Potluck p, address[] memory t) {
        potluck = p;
        toks = t;
        for (uint256 i; i < 5; ++i) {
            users.push(address(uint160(0xA000 + i)));
        }
    }

    function open(uint256 seed) external {
        if (pots >= 6) return;
        // two legs out of four tokens, always sorted; tokens shared across pots
        uint256 a = seed % 3;
        uint256 b = a + 1 + (seed >> 8) % (3 - a);
        address[] memory as_ = new address[](2);
        (as_[0], as_[1]) = (toks[a], toks[b]);
        uint256[] memory t = new uint256[](2);
        t[0] = bound(seed >> 16, 1e6, 1e21);
        t[1] = bound(seed >> 80, 1e6, 1e21);
        uint256[] memory w = new uint256[](2);
        w[0] = bound(seed >> 144, 1, 9999);
        w[1] = 10_000 - w[0];
        potluck.open("P", "P", as_, t, w, 0, uint64(block.timestamp + 1 days));
        ++pots;
    }

    function contribute(uint256 potSeed, uint256 userSeed, uint256 leg, uint256 amount, bool fill) external {
        if (pots == 0) return;
        uint256 id = potSeed % pots;
        leg = leg % 2;
        address u = users[userSeed % users.length];
        Potluck.PotView memory v = potluck.pot(id);
        if (v.status != Potluck.Status.Open && v.status != Potluck.Status.Ready) return;
        if (block.timestamp > v.deadline) return;
        uint256 left = v.targets[leg] - v.filled[leg];
        if (left == 0) return;
        amount = fill ? left : bound(amount, 1, left);
        MockERC20(v.assets[leg]).mint(u, amount);
        vm.startPrank(u);
        IERC20(v.assets[leg]).approve(address(potluck), amount);
        potluck.contribute(id, leg, amount);
        vm.stopPrank();
    }

    function withdraw(uint256 potSeed, uint256 userSeed, uint256 leg, uint256 amount) external {
        if (pots == 0) return;
        uint256 id = potSeed % pots;
        leg = leg % 2;
        address u = users[userSeed % users.length];
        uint256 held = potluck.contribution(id, leg, u);
        if (held == 0 || potluck.pot(id).status == Potluck.Status.Cooked) return;
        vm.prank(u);
        potluck.withdraw(id, leg, bound(amount, 1, held));
        ++ghostWithdraws;
    }

    function cook(uint256 potSeed) external {
        if (pots == 0) return;
        uint256 id = potSeed % pots;
        if (potluck.pot(id).status != Potluck.Status.Ready) return;
        potluck.cook(id);
        ++ghostCooks;
    }

    function claim(uint256 potSeed, uint256 userSeed) external {
        if (pots == 0) return;
        uint256 id = potSeed % pots;
        address u = users[userSeed % users.length];
        if (potluck.claimable(id, u) == 0) return;
        vm.prank(u);
        potluck.claim(id);
        ++ghostClaims;
    }

    function refund(uint256 potSeed, uint256 userSeed) external {
        if (pots == 0) return;
        uint256 id = potSeed % pots;
        address u = users[userSeed % users.length];
        Potluck.PotView memory v = potluck.pot(id);
        if (v.status == Potluck.Status.Cooked || block.timestamp <= v.deadline) return;
        if (potluck.contribution(id, 0, u) + potluck.contribution(id, 1, u) == 0) return;
        vm.prank(u);
        potluck.refund(id);
        ++ghostRefunds;
    }

    function warp(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 1, 12 hours));
    }

    function userCount() external view returns (uint256) {
        return users.length;
    }
}

contract PotluckInvariantTest is Test {
    Potluck potluck;
    Handler handler;
    address[] toks;

    function setUp() public {
        MockERC20 wrapped = new MockERC20("W", "W", 18);
        MockFactory factory = new MockFactory(address(wrapped));
        potluck = new Potluck(ICompositeFactory(address(factory)));
        for (uint256 i; i < 4; ++i) {
            toks.push(address(new MockERC20("T", "T", 18)));
        }
        for (uint256 i = 1; i < 4; ++i) {
            for (uint256 j = i; j > 0 && toks[j - 1] > toks[j]; --j) {
                (toks[j - 1], toks[j]) = (toks[j], toks[j - 1]);
            }
        }
        handler = new Handler(potluck, toks);
        targetContract(address(handler));
    }

    /// The contract's balance of each token equals what uncooked pots hold of it (cooked pots hold none);
    /// each uncooked leg's filled equals the sum of its contributions.
    function invariant_balances_match_outstanding_contributions() public view {
        uint256 n = potluck.potCount();
        uint256 users = handler.userCount();
        for (uint256 k; k < toks.length; ++k) {
            uint256 outstanding;
            for (uint256 id; id < n; ++id) {
                Potluck.PotView memory v = potluck.pot(id);
                for (uint256 leg; leg < v.assets.length; ++leg) {
                    if (v.status == Potluck.Status.Cooked) continue;
                    uint256 sum;
                    for (uint256 u; u < users; ++u) {
                        sum += potluck.contribution(id, leg, handler.users(u));
                    }
                    assertEq(sum, v.filled[leg], "filled != sum of contributions");
                    if (v.assets[leg] == toks[k]) outstanding += v.filled[leg];
                }
            }
            assertEq(IERC20(toks[k]).balanceOf(address(potluck)), outstanding, "balance != outstanding");
        }
    }

    /// Shares: what the contract still holds of each composite is exactly what is unclaimed, never negative.
    function invariant_shares_accounting() public view {
        uint256 n = potluck.potCount();
        for (uint256 id; id < n; ++id) {
            Potluck.PotView memory v = potluck.pot(id);
            if (v.status != Potluck.Status.Cooked) {
                assertEq(v.sharesReceived, 0);
                continue;
            }
            assertEq(v.sharesReceived, 1e18 - 1e15);
            assertLe(v.sharesClaimed, v.sharesReceived);
            assertEq(IERC20(v.composite).balanceOf(address(potluck)), v.sharesReceived - v.sharesClaimed);
            uint256 pending;
            for (uint256 u; u < handler.userCount(); ++u) {
                pending += potluck.claimable(id, handler.users(u));
            }
            assertLe(v.sharesClaimed + pending, v.sharesReceived, "over-allocated");
        }
    }
}
