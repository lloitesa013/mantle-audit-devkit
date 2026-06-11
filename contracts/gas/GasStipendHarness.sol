// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * Executable proof for the mantle-001 finding (.transfer()/.send() 2300-gas
 * stipend). GreedyReceiver's receive() writes a storage slot (~22,100 gas cold,
 * far above the 2300 stipend), so a .transfer() into it runs out of gas and
 * reverts, while a call{value:}() forwards enough gas and succeeds.
 * Proven in test/gas-stipend.test.cjs.
 */
contract GreedyReceiver {
    uint256 public hits;
    receive() external payable {
        hits += 1; // storage write costs far more than the 2300 stipend
    }
}

contract Sender {
    function sendViaTransfer(address payable to) external payable {
        to.transfer(msg.value); // forwards only 2300 gas → reverts into GreedyReceiver
    }

    function sendViaCall(address payable to) external payable {
        (bool ok, ) = to.call{value: msg.value}("");
        require(ok, "call failed");
    }

    receive() external payable {}
}
