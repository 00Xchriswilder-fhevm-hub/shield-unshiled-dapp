// SPDX-License-Identifier: BSD-3-Clause
pragma solidity ^0.8.27;

import "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title ConfidentialTokenWrapper
/// @notice ERC-7984 wrapper: wraps a public ERC20 (e.g. USDC, USDT) into a confidential token
///         for shield/unshield and confidential transfers.
contract ConfidentialTokenWrapper is ZamaEthereumConfig, ERC7984ERC20Wrapper {
    constructor(
        address underlyingToken,
        string memory name,
        string memory symbol,
        string memory uri
    ) ERC7984(name, symbol, uri) ERC7984ERC20Wrapper(IERC20(underlyingToken)) {}
}
