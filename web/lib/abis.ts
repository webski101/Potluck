import { erc20Abi, parseAbi } from "viem";
export { erc20Abi };
export { potluckAbi } from "./potluckAbi";

export const compositeAbi = parseAbi([
  "function assets() view returns (address[])",
  "function previewRedeem(uint256 shares) view returns (uint256[])",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function redeem(uint256 shares, address to, uint256 skipMask, uint256[] minOut) returns (uint256[])",
]);

export const whypeAbi = parseAbi(["function deposit() payable", "function withdraw(uint256)"]);
