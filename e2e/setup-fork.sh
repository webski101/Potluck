#!/usr/bin/env bash
# Starts an anvil fork of Elysium on :8545, deploys Potluck, and funds three participants with one token each.
# Prints the Potluck address on the last line.
set -euo pipefail
cd "$(dirname "$0")/.."
RPC=http://127.0.0.1:8545
FORK_URL=${FORK_URL:-https://rpc.montramarkets.xyz}
PM=0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1
WHYPE=0xbA876237B0F021A6c6D852d6c26E107997cC5E81
WNVDAX=0x11265018bF2d5a99fb71EFaE73aD670203C1dF44
WSPYX=0x437c847644ff22Cbcf0eA56896aA25504Aad93b4
# anvil's default accounts (well-known test keys, never used on a real chain)
K0=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
A1=0x70997970C51812dc3A010C7d01b50e0d17dc79C8
K1=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
A2=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
A3=0x90F79bf6EB2c4f870365E785982E1f101E93b906

if ! cast chain-id --rpc-url $RPC >/dev/null 2>&1; then
  nohup anvil --fork-url "$FORK_URL" --port 8545 --silent > /tmp/claude-anvil.log 2>&1 &
  for i in $(seq 1 60); do cast chain-id --rpc-url $RPC >/dev/null 2>&1 && break; sleep 0.5; done
fi
cast chain-id --rpc-url $RPC

OUT=$(forge script script/Deploy.s.sol --rpc-url $RPC --private-key $K0 --broadcast 2>&1)
# The fork has Elysium's chain id, so forge just overwrote the committed mainnet broadcast record: put it back.
git checkout -q -- broadcast/Deploy.s.sol/99901 2>/dev/null || true
POTLUCK=$(echo "$OUT" | grep -oE "Potluck deployed at 0x[0-9a-fA-F]{40}" | awk '{print $4}')

# Alice wraps HYPE; Bob and Carol receive stock tokens from the pool manager (impersonated)
cast send $WHYPE "deposit()" --value 0.01ether --rpc-url $RPC --private-key $K1 >/dev/null
cast rpc anvil_impersonateAccount $PM --rpc-url $RPC >/dev/null
cast rpc anvil_setBalance $PM 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null
cast send $WNVDAX "transfer(address,uint256)" $A2 3000000000000000 --from $PM --unlocked --rpc-url $RPC >/dev/null
cast send $WSPYX "transfer(address,uint256)" $A3 1000000000000000 --from $PM --unlocked --rpc-url $RPC >/dev/null
cast rpc anvil_stopImpersonatingAccount $PM --rpc-url $RPC >/dev/null
echo "$POTLUCK"
