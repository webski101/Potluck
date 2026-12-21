// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Potluck} from "../src/Potluck.sol";
import {Elysium, IWHYPE} from "./Elysium.sol";

/// A near-free live check before the real demo: one leg of 1e6 wei of WHYPE (the factory's floor), opened,
/// contributed, cooked and claimed by the deployer alone. Env: DEPLOYER_PK, POTLUCK.
contract Canary is Script {
    uint256 constant UNITS = 1e6; // 0.000000000001 WHYPE

    function run() external {
        require(block.chainid == Elysium.CHAIN_ID, "not Elysium");
        uint256 dk = vm.envUint("DEPLOYER_PK");
        Potluck potluck = Potluck(vm.envAddress("POTLUCK"));
        require(address(potluck.factory()) == Elysium.FACTORY, "not our Potluck");

        address[] memory a = new address[](1);
        a[0] = Elysium.WHYPE;
        uint256[] memory t = new uint256[](1);
        t[0] = UNITS;
        uint256[] memory w = new uint256[](1);
        w[0] = 10_000;

        vm.startBroadcast(dk);
        IWHYPE(Elysium.WHYPE).deposit{value: UNITS}();
        uint256 potId = potluck.open("Potluck canary", "CANARY", a, t, w, 0, uint64(block.timestamp + 1 days));
        IERC20(Elysium.WHYPE).approve(address(potluck), UNITS);
        potluck.contribute(potId, 0, UNITS);
        address composite = potluck.cook(potId);
        uint256 shares = potluck.claim(potId);
        vm.stopBroadcast();

        require(shares == 1e18 - 1e15, "unexpected shares");
        console.log("canary pot", potId);
        console.log("canary composite", composite);
        console.log("shares claimed", shares);
    }
}
