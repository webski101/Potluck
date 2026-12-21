// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console} from "forge-std/Script.sol";
import {Potluck} from "../src/Potluck.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Elysium, IWHYPE} from "./Elysium.sol";

/// Opens pot #2, the public "Holiday Potluck #2", for anyone to bring a dish to (see POST.md).
/// Opening moves no tokens: it only writes the recipe, so it costs the deployer gas and nothing else.
/// Same recipe as pot #1: wNVDAx 0.0021 · wSPYx 0.0005 · wQQQx 0.00044 · WHYPE 0.005 (≈ $1.30 for the first share).
/// Env: DEPLOYER_PK, POTLUCK, WEIGHTS_BPS (4 comma-separated, in asset order, from Montra's live prices),
///      DEADLINE (unix seconds, at most 30 days out),
///      SEED_WHYPE (optional, wei): the organiser wraps this much HYPE and brings it to the WHYPE leg, so the pot
///      does not start empty. It stays in the pot until the cook (shares) or the deadline (refund).
contract Pot2 is Script {
    function run() external returns (uint256 potId) {
        require(block.chainid == Elysium.CHAIN_ID, "not Elysium");
        Potluck potluck = Potluck(vm.envAddress("POTLUCK"));
        require(potluck.potCount() == 2, "pot #2 is not next");

        address[] memory assets = new address[](4);
        (assets[0], assets[1], assets[2], assets[3]) = (Elysium.WNVDAX, Elysium.WSPYX, Elysium.WQQQX, Elysium.WHYPE);
        uint256[] memory targets = new uint256[](4);
        (targets[0], targets[1], targets[2], targets[3]) = (0.0021e18, 0.0005e18, 0.00044e18, 0.005e18);
        uint256[] memory weights = vm.envUint("WEIGHTS_BPS", ",");
        require(weights.length == 4, "WEIGHTS_BPS");
        uint64 deadline = uint64(vm.envUint("DEADLINE"));

        vm.startBroadcast(vm.envUint("DEPLOYER_PK"));
        potId = potluck.open("Holiday Potluck #2", "POTLUCK2", assets, targets, weights, 0, deadline);
        require(potId == 2, "unexpected pot id");
        uint256 seed = vm.envOr("SEED_WHYPE", uint256(0));
        if (seed > 0) {
            IWHYPE(Elysium.WHYPE).deposit{value: seed}();
            IERC20(Elysium.WHYPE).approve(address(potluck), seed);
            potluck.contribute(potId, 3, seed);
            console.log("seeded WHYPE leg with", seed);
        }
        vm.stopBroadcast();
        console.log("opened pot", potId);
    }
}
