// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console} from "forge-std/Script.sol";
import {Potluck} from "../src/Potluck.sol";
import {ICompositeFactory} from "../src/interfaces/IComposite.sol";
import {Elysium, IRegistry} from "./Elysium.sol";

/// forge script script/Deploy.s.sol --rpc-url elysium [--broadcast]
/// Deploys Potluck against the factory Montra's registry names today, after checking it is the one we tested.
contract Deploy is Script {
    function run() external returns (Potluck potluck) {
        require(block.chainid == Elysium.CHAIN_ID, "not Elysium");
        address f = IRegistry(Elysium.REGISTRY).get(bytes32("compositeFactory"));
        require(f == Elysium.FACTORY, "registry names another factory");
        require(ICompositeFactory(f).wrapped() == Elysium.WHYPE, "unexpected wrapped token");

        vm.startBroadcast();
        potluck = new Potluck(ICompositeFactory(f));
        vm.stopBroadcast();

        require(potluck.factory() == ICompositeFactory(f), "factory");
        console.log("Potluck deployed at", address(potluck));
    }
}
