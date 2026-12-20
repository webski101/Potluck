// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Potluck} from "../src/Potluck.sol";
import {IComposite} from "../src/interfaces/IComposite.sol";
import {Elysium, ICompositeZap, IWHYPE} from "./Elysium.sol";

/// The demo pot, end to end, with real funds:
///   1. zap HYPE into 0.1 MEGACAP (bounds: the simulated cost of each leg + 5%), redeem it in kind
///   2. wrap a little HYPE
///   3. open a 4-leg holiday pot (weights from WEIGHTS_BPS, worked off chain from Montra's prices)
///   4. fund four fresh participants with gas and one token each; each approves and contributes
///   5. the deployer cooks; each participant claims
/// Env: DEPLOYER_PK, P1_PK..P4_PK, POTLUCK, WEIGHTS_BPS (4 comma-separated, in asset order).
contract Demo is Script {
    uint256 constant MEGACAP_SHARES = 0.1e18;
    uint256 constant WRAP = 0.005e18;
    uint256 constant GAS_EACH = 0.001e18;

    struct Plan {
        address[] assets;
        uint256[] targets;
        uint256[] weights;
        uint256[] pks;
    }

    function run() external {
        require(block.chainid == Elysium.CHAIN_ID, "not Elysium");
        uint256 dk = vm.envUint("DEPLOYER_PK");
        Potluck potluck = Potluck(vm.envAddress("POTLUCK"));
        require(address(potluck.factory()) == Elysium.FACTORY, "not our Potluck");
        Plan memory p = _plan();
        console.log("deployer", vm.addr(dk), "HYPE before", vm.addr(dk).balance);

        _zapAndRedeem(dk);
        uint256 potId = _openAndFund(dk, potluck, p);
        _bringDishes(potluck, potId, p);
        address composite = _cookAndClaim(dk, potluck, potId, p);

        console.log("pot id", potId);
        console.log("composite", composite);
        for (uint256 i; i < 4; ++i) {
            console.log("participant", vm.addr(p.pks[i]), "shares", IERC20(composite).balanceOf(vm.addr(p.pks[i])));
        }
        console.log("deployer HYPE after", vm.addr(dk).balance);
    }

    /// 1. Quote the zap by simulating it, bound each leg at +5%, zap, then redeem in kind.
    function _zapAndRedeem(uint256 dk) internal {
        address d = vm.addr(dk);
        ICompositeZap zap = ICompositeZap(Elysium.ZAP);
        uint256[] memory loose = new uint256[](3);
        (loose[0], loose[1], loose[2]) = (1 ether, 1 ether, 1 ether);
        uint256 snap = vm.snapshotState();
        vm.deal(d, d.balance + 1 ether);
        vm.prank(d);
        uint256[] memory quoted =
            zap.zapIn{value: 1 ether}(Elysium.megacapBuyBounded(MEGACAP_SHARES, loose, d, block.timestamp + 900));
        vm.revertToState(snap);
        uint256[] memory maxSpend = new uint256[](3);
        uint256 value;
        for (uint256 i; i < 3; ++i) {
            maxSpend[i] = quoted[i] * 105 / 100;
            value += maxSpend[i];
            console.log("zap leg", i, "quoted wei", quoted[i]);
        }
        console.log("zap value sent (unspent comes back)", value);

        vm.startBroadcast(dk);
        zap.zapIn{value: value}(Elysium.megacapBuyBounded(MEGACAP_SHARES, maxSpend, d, block.timestamp + 900));
        uint256[] memory minOut = IComposite(Elysium.MEGACAP).previewRedeem(MEGACAP_SHARES);
        for (uint256 i; i < 3; ++i) {
            minOut[i] = minOut[i] * 999 / 1000;
        }
        IComposite(Elysium.MEGACAP).redeem(MEGACAP_SHARES, d, 0, minOut);
        vm.stopBroadcast();
    }

    /// 2–4a. Wrap, open the pot, and hand each participant gas and one dish.
    function _openAndFund(uint256 dk, Potluck potluck, Plan memory p) internal returns (uint256 potId) {
        vm.startBroadcast(dk);
        IWHYPE(Elysium.WHYPE).deposit{value: WRAP}();
        potId = potluck.open(
            "Holiday Potluck", "POTLUCK", p.assets, p.targets, p.weights, 0, uint64(block.timestamp + 3 days)
        );
        for (uint256 i; i < 4; ++i) {
            address who = vm.addr(p.pks[i]);
            payable(who).transfer(GAS_EACH);
            IERC20(p.assets[i]).transfer(who, p.targets[i]);
        }
        vm.stopBroadcast();
    }

    /// 4b. Each participant approves and brings their dish.
    function _bringDishes(Potluck potluck, uint256 potId, Plan memory p) internal {
        for (uint256 i; i < 4; ++i) {
            vm.startBroadcast(p.pks[i]);
            IERC20(p.assets[i]).approve(address(potluck), p.targets[i]);
            potluck.contribute(potId, i, p.targets[i]);
            vm.stopBroadcast();
        }
    }

    /// 5. The deployer cooks; every participant claims.
    function _cookAndClaim(uint256 dk, Potluck potluck, uint256 potId, Plan memory p)
        internal
        returns (address composite)
    {
        vm.startBroadcast(dk);
        composite = potluck.cook(potId);
        vm.stopBroadcast();
        for (uint256 i; i < 4; ++i) {
            vm.startBroadcast(p.pks[i]);
            potluck.claim(potId);
            vm.stopBroadcast();
        }
    }

    function _plan() internal view returns (Plan memory p) {
        p.assets = new address[](4);
        (p.assets[0], p.assets[1], p.assets[2], p.assets[3]) =
        (Elysium.WNVDAX, Elysium.WSPYX, Elysium.WQQQX, Elysium.WHYPE); // rising by address
        p.targets = new uint256[](4);
        (p.targets[0], p.targets[1], p.targets[2], p.targets[3]) = (0.0021e18, 0.0005e18, 0.00044e18, WRAP);
        p.weights = vm.envUint("WEIGHTS_BPS", ",");
        require(p.weights.length == 4, "WEIGHTS_BPS");
        p.pks = new uint256[](4);
        (p.pks[0], p.pks[1], p.pks[2], p.pks[3]) =
        (vm.envUint("P1_PK"), vm.envUint("P2_PK"), vm.envUint("P3_PK"), vm.envUint("P4_PK"));
    }
}
