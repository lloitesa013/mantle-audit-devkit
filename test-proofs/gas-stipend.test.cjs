/**
 * Executable proof for mantle-001 (transfer()/send() 2300-gas stipend).
 * Run: npx hardhat test  (or npm run test:proofs)
 *
 * This is the "proof" referenced by the mantle-001 finding: a .transfer() into a
 * recipient whose receive() writes storage reverts (out of the 2300 stipend),
 * while the same value sent via call{value:}() succeeds. The auditor flags the
 * pattern; this test demonstrates the failure it warns about is real.
 */
const { expect } = require("chai");
const hre = require("hardhat");

describe("mantle-001: the 2300 gas stipend is real", function () {
  it("transfer() reverts into a storage-writing receiver; call{value} succeeds", async function () {
    const Recv = await hre.ethers.getContractFactory("GreedyReceiver");
    const recv = await Recv.deploy();
    await recv.waitForDeployment();

    const Sender = await hre.ethers.getContractFactory("Sender");
    const sender = await Sender.deploy();
    await sender.waitForDeployment();

    const recvAddr = await recv.getAddress();

    // .transfer() forwards only 2300 gas → the storage-writing receive() runs
    // out of gas → the whole call reverts.
    await expect(sender.sendViaTransfer(recvAddr, { value: 1n })).to.be.reverted;

    // call{value:}() forwards all available gas → succeeds, receiver state moves.
    await expect(sender.sendViaCall(recvAddr, { value: 1n })).to.not.be.reverted;
    expect(await recv.hits()).to.equal(1n);
  });
});
