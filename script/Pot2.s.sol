// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console} from "forge-std/Script.sol";
import {Potluck} from "../src/Potluck.sol";
import {Elysium} from "./Elysium.sol";

/// Opens pot #2, the public "Holiday Potluck #2", for anyone to bring a dish to (see POST.md).
/// Opening moves no tokens: it only writes the recipe, so it costs the deployer gas and nothing else.
/// Same recipe as pot #1: wNVDAx 0.0021 · wSPYx 0.0005 · wQQQx 0.00044 · WHYPE 0.005 (≈ $1.30 for the first share).
/// Env: DEPLOYER_PK, POTLUCK, WEIGHTS_BPS (4 comma-separated, in asset order, from Montra's live prices),
///      DEADLINE (unix seconds, at most 30 days out).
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
        vm.stopBroadcast();
        require(potId == 2, "unexpected pot id");
        console.log("opened pot", potId);
    }
}
