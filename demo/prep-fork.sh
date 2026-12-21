#!/usr/bin/env bash
# For the demo video: on a fresh anvil fork (e2e/setup-fork.sh), open a 3-leg pot with fair weights and let two of the
# three participants bring their leg, so the recording can show the last one bringing, then cook and claim.
set -euo pipefail
cd "$(dirname "$0")/.."
RPC=http://127.0.0.1:8545
POTLUCK=$(bash e2e/setup-fork.sh | tail -1)
WHYPE=0xbA876237B0F021A6c6D852d6c26E107997cC5E81
WNVDAX=0x11265018bF2d5a99fb71EFaE73aD670203C1dF44
WSPYX=0x437c847644ff22Cbcf0eA56896aA25504Aad93b4
A0=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266; A1=0x70997970C51812dc3A010C7d01b50e0d17dc79C8; A2=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
# weights from Montra's live prices, largest remainder (legs in address order: wNVDAx, wSPYx, WHYPE)
W=$(curl -s https://api.montramarkets.xyz/api/composites/assets | python3 -I -c "
import json,sys
a={x['symbol']:x['usd'] for x in json.load(sys.stdin)['assets']}
u=[a['wNVDAx']*0.0021,a['wSPYx']*0.0005,a['WHYPE']*0.005]; t=sum(u); r=[x/t*10000 for x in u]; w=[int(x) for x in r]
for i in sorted(range(3),key=lambda i:-(r[i]-int(r[i])))[:10000-sum(w)]: w[i]+=1
print('['+','.join(map(str,w))+']')")
DL=$(( $(date +%s) + 3*86400 ))
cast send $POTLUCK "open(string,string,address[],uint256[],uint256[],uint256,uint64)" "Winter Potluck" "WINTER" \
  "[$WNVDAX,$WSPYX,$WHYPE]" "[2100000000000000,500000000000000,5000000000000000]" "$W" 0 $DL \
  --from $A0 --unlocked --rpc-url $RPC >/dev/null
cast send $WHYPE "approve(address,uint256)" $POTLUCK 5000000000000000 --from $A1 --unlocked --rpc-url $RPC >/dev/null
cast send $POTLUCK "contribute(uint256,uint256,uint256)" 0 2 5000000000000000 --from $A1 --unlocked --rpc-url $RPC >/dev/null
cast send $WNVDAX "approve(address,uint256)" $POTLUCK 2100000000000000 --from $A2 --unlocked --rpc-url $RPC >/dev/null
cast send $POTLUCK "contribute(uint256,uint256,uint256)" 0 0 2100000000000000 --from $A2 --unlocked --rpc-url $RPC >/dev/null
echo "weights $W"
cast call $POTLUCK "status(uint256)(uint8)" 0 --rpc-url $RPC
echo $POTLUCK
